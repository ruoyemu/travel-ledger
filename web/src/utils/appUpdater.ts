import { isCapacitorNative } from './format';
import { APP_VERSION } from './ledgerBackup';

const GITHUB_REPO = 'ruoyemu/travel-ledger';
const IGNORED_VERSION_KEY = 'travel_ledger_ignored_update_version';
const CONFIGURED_PROXY_BASE = ((import.meta.env.VITE_UPDATER_BASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');

export interface UpdateAssetInfo {
  fileName: string;
  size: number;
  sha256: string;
  url: string;
  fallbackUrl: string;
}

export interface UpdateManifest {
  version: string;
  tag: string;
  versionCode: number;
  minNativeVersionCode: number;
  force: boolean;
  notes: string;
  publishedAt: string;
  releaseUrl: string;
  source: 'cloudflare-proxy' | 'github-direct';
  webBundle: UpdateAssetInfo | null;
  apk: UpdateAssetInfo | null;
}

export interface NativeAppInfo {
  nativeVersionName: string;
  nativeVersionCode: number;
  activeBundleVersion: string;
  isUsingOta: boolean;
  failedVersions: string[];
}

export interface DownloadProgressEvent {
  kind: 'web' | 'apk';
  percent: number;
  loaded: number;
  total: number;
  stage: 'downloading' | 'verifying' | 'extracting';
}

export type UpdateChannel = 'web' | 'apk' | 'pwa';

export interface ResolvedUpdatePlan {
  hasUpdate: boolean;
  channel: UpdateChannel;
  currentVersion: string;
  latest: UpdateManifest;
  asset: UpdateAssetInfo | null;
  reason?: string;
}

interface NativePluginListenerHandle {
  remove: () => Promise<void>;
}

interface AppUpdaterNativePlugin {
  getAppInfo: () => Promise<NativeAppInfo>;
  notifyAppReady: () => Promise<{ confirmed: boolean }>;
  downloadAndApplyWebBundle: (opts: {
    version: string;
    url: string;
    fallbackUrl?: string;
    sha256?: string;
  }) => Promise<{ readyToReload: boolean; version: string }>;
  reloadToPendingBundle: () => Promise<{ reloaded: boolean; version: string }>;
  downloadAndInstallApk: (opts: {
    version: string;
    url: string;
    fallbackUrl?: string;
    sha256?: string;
    fileName?: string;
  }) => Promise<{ status: 'installing' | 'needs_permission'; filePath: string }>;
  installDownloadedApk: (opts?: { filePath?: string }) => Promise<{ status: 'installing' | 'needs_permission'; filePath: string }>;
  resetToBuiltinBundle: () => Promise<{ reset: boolean }>;
  addListener: (
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ) => NativePluginListenerHandle | Promise<NativePluginListenerHandle>;
}

export function getNativeUpdaterPlugin(): AppUpdaterNativePlugin | null {
  if (!isCapacitorNative()) return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { AppUpdater?: AppUpdaterNativePlugin } };
  }).Capacitor;
  return cap?.Plugins?.AppUpdater ?? null;
}

function normalizeVersion(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^IS\s+/i, '')
    .replace(/^v/i, '');
}

function versionToCode(raw: string): number {
  const m = normalizeVersion(raw).match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split(/[^\d]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((n) => Number(n) || 0);
  const pb = normalizeVersion(b)
    .split(/[^\d]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getCurrentCleanVersion(): string {
  return normalizeVersion(APP_VERSION);
}

export function getIgnoredUpdateVersion(): string {
  try {
    return localStorage.getItem(IGNORED_VERSION_KEY) || '';
  } catch {
    return '';
  }
}

export function setIgnoredUpdateVersion(version: string): void {
  try {
    if (!version) {
      localStorage.removeItem(IGNORED_VERSION_KEY);
    } else {
      localStorage.setItem(IGNORED_VERSION_KEY, normalizeVersion(version));
    }
  } catch {
    // ignore storage errors
  }
}

export async function notifyNativeAppReady(): Promise<void> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin) return;
  try {
    await plugin.notifyAppReady();
  } catch {
    // ignore on unsupported builds
  }
}

export async function readNativeAppInfo(): Promise<NativeAppInfo | null> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getAppInfo();
  } catch {
    return null;
  }
}

export function subscribeNativeDownloadProgress(
  listener: (event: DownloadProgressEvent) => void
): () => void {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.addListener) return () => {};

  let disposed = false;
  let removeHandle: (() => void | Promise<void>) | undefined;

  try {
    const maybeHandle = plugin.addListener('downloadProgress', listener);
    void Promise.resolve(maybeHandle)
      .then((handle) => {
        if (!handle || typeof handle.remove !== 'function') return;
        if (disposed) {
          try {
            void Promise.resolve(handle.remove()).catch(() => {});
          } catch {
            // ignore cleanup errors
          }
          return;
        }
        removeHandle = handle.remove;
      })
      .catch(() => {});
  } catch {
    // Never let native bridge listener errors crash app startup
  }

  return () => {
    disposed = true;
    if (!removeHandle) return;
    try {
      void Promise.resolve(removeHandle()).catch(() => {});
    } catch {
      // ignore cleanup errors
    }
  };
}

export async function resetNativeToBuiltinBundle(): Promise<boolean> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.resetToBuiltinBundle) return false;
  try {
    const res = await plugin.resetToBuiltinBundle();
    return Boolean(res?.reset);
  } catch {
    return false;
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function parseNotesForce(rawNotes: string, explicitForce?: boolean): { notes: string; force: boolean } {
  const text = String(rawNotes || '').trim();
  const hasTag = /\[force\]/i.test(text);
  return {
    force: Boolean(explicitForce || hasTag),
    notes: text.replace(/\[force\]/gi, '').trim(),
  };
}

function isWebHostedProxyEligible(): boolean {
  if (isCapacitorNative()) return false;
  const { protocol, hostname } = window.location;
  if (protocol !== 'https:') return false;
  return hostname !== 'localhost' && hostname !== '127.0.0.1';
}

interface GithubReleasePayload {
  tag_name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: Array<{
    name: string;
    size: number;
    browser_download_url: string;
  }>;
}

async function fetchManifestFromGithubDirect(): Promise<UpdateManifest> {
  const rel = await fetchJsonWithTimeout<GithubReleasePayload>(
    `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
    9000
  );
  const tag = String(rel.tag_name || '').trim();
  const version = normalizeVersion(tag);
  if (!version) throw new Error('Invalid GitHub release tag');

  const assets = Array.isArray(rel.assets) ? rel.assets : [];
  const bundleAsset = assets.find((a) => a.name === 'web-bundle.zip') || assets.find((a) => /\.zip$/i.test(a.name));
  const apkAsset = assets.find((a) => /\.apk$/i.test(a.name));
  const manifestAsset = assets.find((a) => a.name === 'update.json');

  let embedded: Partial<UpdateManifest> | null = null;
  if (manifestAsset?.browser_download_url) {
    try {
      embedded = await fetchJsonWithTimeout<Partial<UpdateManifest>>(manifestAsset.browser_download_url, 6000);
    } catch {
      embedded = null;
    }
  }

  const parsedNotes = parseNotesForce(rel.body || embedded?.notes || '', embedded?.force);

  return {
    version: normalizeVersion(embedded?.version || version),
    tag,
    versionCode: Number(embedded?.versionCode) || versionToCode(version),
    minNativeVersionCode: Number(embedded?.minNativeVersionCode) || 20500,
    force: parsedNotes.force,
    notes: parsedNotes.notes,
    publishedAt: rel.published_at || embedded?.publishedAt || '',
    releaseUrl: rel.html_url || `https://github.com/${GITHUB_REPO}/releases/tag/${tag}`,
    source: 'github-direct',
    webBundle: bundleAsset
      ? {
          fileName: bundleAsset.name,
          size: Number(embedded?.webBundle?.size) || Number(bundleAsset.size) || 0,
          sha256: embedded?.webBundle?.sha256 || '',
          url: bundleAsset.browser_download_url,
          fallbackUrl: bundleAsset.browser_download_url,
        }
      : null,
    apk: apkAsset
      ? {
          fileName: apkAsset.name,
          size: Number(embedded?.apk?.size) || Number(apkAsset.size) || 0,
          sha256: embedded?.apk?.sha256 || '',
          url: apkAsset.browser_download_url,
          fallbackUrl: apkAsset.browser_download_url,
        }
      : null,
  };
}

export async function fetchLatestUpdateManifest(): Promise<UpdateManifest> {
  const proxyUrls: string[] = [];
  if (CONFIGURED_PROXY_BASE) {
    proxyUrls.push(`${CONFIGURED_PROXY_BASE}/latest.json`);
  }
  if (isWebHostedProxyEligible()) {
    const sameOriginUrl = `${window.location.origin}/updater/latest.json`;
    if (!proxyUrls.includes(sameOriginUrl)) {
      proxyUrls.push(sameOriginUrl);
    }
  }

  for (const url of proxyUrls) {
    try {
      const raw = await fetchJsonWithTimeout<UpdateManifest>(url, 7000);
      if (raw && raw.version) {
        const parsedNotes = parseNotesForce(raw.notes || '', raw.force);
        return {
          ...raw,
          version: normalizeVersion(raw.version),
          notes: parsedNotes.notes,
          force: parsedNotes.force,
          source: 'cloudflare-proxy',
        };
      }
    } catch {
      // Fall through to next proxy or direct GitHub
    }
  }

  return fetchManifestFromGithubDirect();
}

export function resolveUpdatePlan(
  manifest: UpdateManifest,
  nativeInfo: NativeAppInfo | null
): ResolvedUpdatePlan {
  const native = isCapacitorNative();
  const currentVersion = native
    ? normalizeVersion(nativeInfo?.activeBundleVersion || getCurrentCleanVersion())
    : getCurrentCleanVersion();

  const isNewer = compareVersions(manifest.version, currentVersion) > 0;
  if (!native) {
    return {
      hasUpdate: isNewer,
      channel: 'pwa',
      currentVersion,
      latest: manifest,
      asset: manifest.apk,
    };
  }

  const nativeCode = nativeInfo?.nativeVersionCode || versionToCode(currentVersion);
  const failedList = nativeInfo?.failedVersions || [];
  const missingVerifiedChecksum =
    manifest.source === 'github-direct' && Boolean(manifest.webBundle) && !manifest.webBundle?.sha256;
  const needsNativeUpgrade =
    nativeCode < manifest.minNativeVersionCode ||
    !manifest.webBundle ||
    missingVerifiedChecksum ||
    failedList.includes(manifest.version);

  if (needsNativeUpgrade) {
    return {
      hasUpdate: isNewer && Boolean(manifest.apk),
      channel: 'apk',
      currentVersion,
      latest: manifest,
      asset: manifest.apk,
      reason:
        nativeCode < manifest.minNativeVersionCode
          ? '包含底层原生升级，需覆盖安装新版安装包'
          : missingVerifiedChecksum
            ? '未能获取校验签名，已自动切换为完整安装包升级'
            : failedList.includes(manifest.version)
              ? '检测到上次轻量更新异常，已自动切换为完整安装包升级'
              : undefined,
    };
  }

  return {
    hasUpdate: isNewer,
    channel: 'web',
    currentVersion,
    latest: manifest,
    asset: manifest.webBundle,
  };
}

export function getLatestApkFallbackPageUrl(): string {
  return `https://github.com/${GITHUB_REPO}/releases/latest`;
}
