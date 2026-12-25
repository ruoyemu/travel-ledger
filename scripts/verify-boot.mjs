import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function parseArgs(argv) {
  const opts = {
    dir: path.resolve('web/dist'),
    screenshotDir: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      opts.dir = path.resolve(argv[++i]);
    } else if (argv[i] === '--screenshot-dir' && argv[i + 1]) {
      opts.screenshotDir = path.resolve(argv[++i]);
    }
  }
  return opts;
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Chrome/Edge binary found. Set CHROME_PATH.');
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let filePath = path.join(rootDir, decodeURIComponent(reqUrl.pathname));
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function waitForDebugPort(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for DevTools port. Output:\n${stderr}`));
    }, timeoutMs);

    const onData = (chunk) => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ wsUrl: m[1], port: Number(m[2]) });
      }
    };
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early with code ${code}. Output:\n${stderr}`));
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

const NATIVE_BRIDGE_MOCK = `
(() => {
  const calls = { notifyAppReady: 0, getAppInfo: 0, addListener: [] };
  window.__verifyBridgeCalls = calls;
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      AppUpdater: {
        getAppInfo: async () => {
          calls.getAppInfo += 1;
          return {
            nativeVersionName: '2.4.3',
            nativeVersionCode: 20403,
            activeBundleVersion: '2.4.3',
            isUsingOta: false,
            failedVersions: [],
          };
        },
        notifyAppReady: async () => {
          calls.notifyAppReady += 1;
          return { confirmed: true };
        },
        resetToBuiltinBundle: async () => ({ reset: true }),
        // Faithfully mirrors real Capacitor native-bridge.js: returns a SYNC plain object, NOT a Promise!
        addListener: (eventName, fn) => {
          calls.addListener.push(eventName);
          return { remove: async () => {} };
        },
      },
    },
  };
})();
`;

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runCase({ port, url, name, injectScript, clickTab, screenshotPath }) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const cdp = new CdpClient(target.webSocketDebuggerUrl);
  const pageErrors = [];
  const consoleErrors = [];

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'Unknown exception';
      pageErrors.push(desc);
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    if (injectScript) {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: injectScript });
    }

    await cdp.send('Page.navigate', { url });
    await sleep(2200);

    let tabClickResult = null;
    if (clickTab) {
      const clickEval = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const btns = Array.from(document.querySelectorAll('nav button, button'));
          const target = btns.find((b) => (b.textContent || '').trim() === '票夹') ||
            btns.find((b) => (b.textContent || '').trim() === '行囊');
          if (!target) return { clicked: false, label: '' };
          const label = (target.textContent || '').trim();
          target.click();
          return { clicked: true, label };
        })()`,
        returnByValue: true,
      });
      tabClickResult = clickEval.result?.value || { clicked: false };
      await sleep(1000);
    }

    const probe = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const root = document.getElementById('root');
        const text = (root?.innerText || '').trim();
        const hasBootShell = Boolean(document.querySelector('.boot-shell'));
        return {
          textLength: text.length,
          hasTitle: text.includes('旅费账簿') || text.includes('行程') || text.includes('票夹') || text.includes('行囊'),
          hasBootShell,
          snippet: text.slice(0, 120).replace(/\\s+/g, ' '),
          bridgeCalls: window.__verifyBridgeCalls || null,
        };
      })()`,
      returnByValue: true,
    });
    const info = probe.result?.value || {};

    if (screenshotPath) {
      fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(screenshotPath, Buffer.from(shot.data, 'base64'));
    }

    const failures = [];
    if (pageErrors.length > 0) failures.push(`Uncaught errors (${pageErrors.length}): ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`Console errors (${consoleErrors.length}): ${consoleErrors.join(' | ')}`);
    if (info.hasBootShell) failures.push('Stuck on .boot-shell');
    if ((info.textLength || 0) <= 50) failures.push(`Root text too short (${info.textLength}), snippet="${info.snippet}"`);
    if (!info.hasTitle) failures.push(`Expected app content not found, snippet="${info.snippet}"`);
    if (injectScript) {
      const bc = info.bridgeCalls || {};
      if ((bc.notifyAppReady || 0) < 1) failures.push('notifyAppReady was not called');
      if ((bc.getAppInfo || 0) < 1) failures.push('getAppInfo was not called');
      if (!(bc.addListener || []).includes('downloadProgress')) failures.push('addListener(downloadProgress) was not called');
    }
    if (clickTab && !tabClickResult?.clicked) {
      failures.push('Could not find bottom nav tab (票夹 / 行囊) to verify interaction');
    }

    return { name, ok: failures.length === 0, failures, info, tabClickResult, screenshotPath };
  } finally {
    cdp.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(path.join(opts.dir, 'index.html'))) {
    throw new Error(`index.html not found in ${opts.dir}`);
  }

  const browserPath = findBrowser();
  const { server, url } = await startStaticServer(opts.dir);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-verify-'));
  const proc = spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  try {
    const { port } = await waitForDebugPort(proc);
    const results = [];
    results.push(
      await runCase({
        port,
        url,
        name: 'Capacitor Android native-bridge cold boot (sync addListener)',
        injectScript: NATIVE_BRIDGE_MOCK,
        clickTab: false,
        screenshotPath: opts.screenshotDir ? path.join(opts.screenshotDir, 'prove-it-native-boot.png') : '',
      })
    );
    results.push(
      await runCase({
        port,
        url,
        name: 'Mobile Web/PWA cold boot + tab switch',
        injectScript: '',
        clickTab: true,
        screenshotPath: opts.screenshotDir ? path.join(opts.screenshotDir, 'prove-it-web-boot.png') : '',
      })
    );

    let failed = 0;
    console.log(`Target dir: ${opts.dir}`);
    for (const r of results) {
      if (r.ok) {
        console.log(`PASS: ${r.name} (textLen=${r.info.textLength}${r.tabClickResult ? `, tab=${r.tabClickResult.label}` : ''})`);
      } else {
        failed += 1;
        console.error(`FAIL: ${r.name}`);
        for (const f of r.failures) console.error(`  - ${f}`);
      }
      if (r.screenshotPath) console.log(`  screenshot: ${r.screenshotPath}`);
    }
    if (failed > 0) process.exitCode = 1;
  } finally {
    proc.kill();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup lock on Windows
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
