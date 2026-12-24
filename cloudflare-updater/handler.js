const DEFAULT_REPO = 'ruoyemu/travel-ledger';
const ALLOWED_EXT_RE = /^[A-Za-z0-9._-]+\.(apk|zip|json)$/i;
const SAFE_TAG_RE = /^v[0-9]+\.[0-9]+\.[0-9]+([-.][A-Za-z0-9.]+)?$/;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, ETag',
};

function jsonResponse(payload, status = 200, maxAge = 60) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      ...CORS_HEADERS,
    },
  });
}

function parseVersionCode(version) {
  const m = String(version || '').replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function buildGithubHeaders(env, accept = 'application/vnd.github+json') {
  const headers = {
    'User-Agent': 'travel-ledger-updater/1.0',
    Accept: accept,
  };
  if (env && env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchLatestRelease(repo, env) {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: buildGithubHeaders(env),
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}`);
  }
  return res.json();
}

async function fetchOptionalManifest(asset, env) {
  if (!asset || !asset.browser_download_url) return null;
  try {
    const res = await fetch(asset.browser_download_url, {
      headers: buildGithubHeaders(env, 'application/json'),
      redirect: 'follow',
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function parseNotesAndForce(rawBody, manifestNotes, manifestForce) {
  const source = (rawBody && rawBody.trim()) || (manifestNotes && manifestNotes.trim()) || '';
  const hasForceTag = /\[force\]/i.test(source);
  const cleaned = source.replace(/\[force\]/gi, '').trim();
  return {
    force: Boolean(manifestForce || hasForceTag),
    notes: cleaned,
  };
}

async function handleLatestJson(request, env, repo, basePrefix) {
  const release = await fetchLatestRelease(repo, env);
  const tag = String(release.tag_name || '').trim();
  const version = tag.replace(/^v/i, '');
  const assets = Array.isArray(release.assets) ? release.assets : [];

  const manifestAsset = assets.find((a) => a.name === 'update.json');
  const bundleAsset = assets.find((a) => a.name === 'web-bundle.zip') || assets.find((a) => /\.zip$/i.test(a.name));
  const apkAsset = assets.find((a) => /\.apk$/i.test(a.name));

  const manifest = await fetchOptionalManifest(manifestAsset, env);
  const urlObj = new URL(request.url);
  const assetBase = `${urlObj.origin}${basePrefix}/asset`;
  const tagQuery = tag ? `?tag=${encodeURIComponent(tag)}` : '';

  const { force, notes } = parseNotesAndForce(release.body, manifest?.notes, manifest?.force);
  const versionCode = Number(manifest?.versionCode) || parseVersionCode(version);
  const minNativeVersionCode = Number(manifest?.minNativeVersionCode) || 20400;

  const payload = {
    version: manifest?.version || version,
    tag,
    versionCode,
    minNativeVersionCode,
    force,
    notes,
    publishedAt: release.published_at || manifest?.publishedAt || new Date().toISOString(),
    releaseUrl: release.html_url || `https://github.com/${repo}/releases/tag/${tag}`,
    source: 'cloudflare-proxy',
    webBundle: bundleAsset
      ? {
          fileName: bundleAsset.name,
          size: Number(manifest?.webBundle?.size) || Number(bundleAsset.size) || 0,
          sha256: manifest?.webBundle?.sha256 || '',
          url: `${assetBase}/${encodeURIComponent(bundleAsset.name)}${tagQuery}`,
          fallbackUrl: bundleAsset.browser_download_url,
        }
      : null,
    apk: apkAsset
      ? {
          fileName: apkAsset.name,
          size: Number(manifest?.apk?.size) || Number(apkAsset.size) || 0,
          sha256: manifest?.apk?.sha256 || '',
          url: `${assetBase}/${encodeURIComponent(apkAsset.name)}${tagQuery}`,
          fallbackUrl: apkAsset.browser_download_url,
        }
      : null,
  };

  return jsonResponse(payload, 200, 60);
}

async function handleAssetProxy(request, env, repo, fileName) {
  if (!ALLOWED_EXT_RE.test(fileName)) {
    return jsonResponse({ error: 'Invalid asset filename' }, 400, 0);
  }

  const urlObj = new URL(request.url);
  let tag = urlObj.searchParams.get('tag') || '';
  if (tag && !SAFE_TAG_RE.test(tag)) {
    return jsonResponse({ error: 'Invalid tag format' }, 400, 0);
  }

  let upstreamUrl = '';
  if (tag) {
    upstreamUrl = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(fileName)}`;
  } else {
    const release = await fetchLatestRelease(repo, env);
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const matched = assets.find((a) => a.name === fileName);
    if (!matched || !matched.browser_download_url) {
      return jsonResponse({ error: 'Asset not found in latest release' }, 404, 30);
    }
    upstreamUrl = matched.browser_download_url;
  }

  const upstreamHeaders = buildGithubHeaders(env, 'application/octet-stream');
  const range = request.headers.get('Range');
  if (range) {
    upstreamHeaders.Range = range;
  }

  const upstream = await fetch(upstreamUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: upstreamHeaders,
    redirect: 'follow',
    cf: { cacheTtl: 86400, cacheEverything: true },
  });

  if (!upstream.ok && upstream.status !== 206) {
    return jsonResponse({ error: `Upstream returned ${upstream.status}` }, upstream.status, 15);
  }

  const respHeaders = new Headers(CORS_HEADERS);
  const contentLength = upstream.headers.get('Content-Length');
  const contentRange = upstream.headers.get('Content-Range');
  const etag = upstream.headers.get('ETag');
  if (contentLength) respHeaders.set('Content-Length', contentLength);
  if (contentRange) respHeaders.set('Content-Range', contentRange);
  if (etag) respHeaders.set('ETag', etag);
  respHeaders.set('Accept-Ranges', 'bytes');
  respHeaders.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');

  if (fileName.endsWith('.apk')) {
    respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
    respHeaders.set('Content-Disposition', `attachment; filename="${fileName}"`);
  } else if (fileName.endsWith('.zip')) {
    respHeaders.set('Content-Type', 'application/zip');
  } else {
    respHeaders.set('Content-Type', 'application/json; charset=utf-8');
  }

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

export async function handleUpdaterRequest(request, env, options = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }

  const repo = (env && env.GITHUB_REPO) || DEFAULT_REPO;
  const basePrefix = (options.basePrefix || '').replace(/\/+$/, '');
  const urlObj = new URL(request.url);
  let relPath = urlObj.pathname;
  if (basePrefix && relPath.startsWith(basePrefix)) {
    relPath = relPath.slice(basePrefix.length);
  }
  relPath = relPath.replace(/^\/+/, '');

  try {
    if (relPath === '' || relPath === 'health') {
      return jsonResponse({ ok: true, service: 'travel-ledger-updater', repo }, 200, 60);
    }
    if (relPath === 'latest.json') {
      return await handleLatestJson(request, env, repo, basePrefix);
    }
    if (relPath.startsWith('asset/')) {
      const fileName = decodeURIComponent(relPath.slice('asset/'.length));
      return await handleAssetProxy(request, env, repo, fileName);
    }
    return jsonResponse({ error: 'Not found' }, 404, 30);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Updater proxy failed' },
      502,
      0
    );
  }
}
