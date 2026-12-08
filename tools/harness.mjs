/* Minimal static file server + headless Chrome CDP driver.
   No npm dependencies: uses Node's built-in http and WebSocket. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8899);
const CHROME = process.env.CHROME ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

export function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
    let file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not found: ' + url);
        return;
      }
      res.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store'
      });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((resolve) => {
    server.listen(PORT, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${PORT}` }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome(debugPort = 9333) {
  const userDir = path.join(ROOT, '.tmp', 'chrome-profile-' + debugPort);
  fs.mkdirSync(userDir, { recursive: true });
  const args = [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--allow-file-access-from-files',
    '--font-render-hinting=none',
    'about:blank'
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore', detached: false });
  let version = null;
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
      version = await res.json();
      break;
    } catch { await sleep(120); }
  }
  if (!version) throw new Error('Chrome did not expose CDP on port ' + debugPort);
  return { proc, wsUrl: version.webSocketDebuggerUrl, userDir };
}

export class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || '')));
        else resolve(msg.result);
      } else if (msg.method) {
        const list = this.handlers.get(msg.method);
        if (list) list.forEach((fn) => fn(msg.params));
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CDP(ws);
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }
      }, 45000);
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  close() {
    for (const { reject } of this.pending.values()) reject(new Error('CDP closed'));
    this.pending.clear();
    this.handlers.clear();
    try {
      this.ws.close();
    } catch (e) {
      /* already gone */
    }
  }
}

export async function openPage(cdp, url, { width = 393, height = 852, scale = 3, mobile = true } = {}) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const page = {
    sessionId,
    targetId,
    send: (m, p) => cdp.send(m, p, sessionId),
    on: (m, fn) => cdp.on(m, fn)
  };
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Log.enable');
  /* A reused Chrome profile will happily serve a stale cached script, which
     makes a live-site check pass against yesterday's build. */
  await page.send('Network.enable').catch(() => {});
  await page.send('Network.setCacheDisabled', { cacheDisabled: true }).catch(() => {});
  await page.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: scale, mobile,
    screenWidth: width, screenHeight: height
  });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 });
  await page.send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone'
  });
  const logs = [];
  const errors = [];
  page.on('Runtime.consoleAPICalled', (p) => {
    const text = (p.args || []).map((a) => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
    logs.push(`${p.type}: ${text}`);
  });
  page.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails;
    errors.push(`${d.text} ${d.exception?.description || ''}`.trim());
  });
  page.on('Log.entryAdded', (p) => {
    if (p.entry.level === 'error') errors.push(p.entry.text + ' ' + (p.entry.url || ''));
  });
  const loaded = new Promise((resolve) => {
    const t = setTimeout(resolve, 12000);
    page.on('Page.loadEventFired', () => { clearTimeout(t); resolve(); });
  });
  await page.send('Page.navigate', { url });
  await loaded;
  await sleep(500);
  page.logs = logs;
  page.errors = errors;
  return page;
}

export async function evaluate(page, expression) {
  const res = await page.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  });
  if (res.exceptionDetails) {
    throw new Error('eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
  }
  return res.result.value;
}

export async function screenshot(page, file, opts = {}) {
  const params = {
    format: 'png',
    captureBeyondViewport: opts.fullPage || false,
    fromSurface: true
  };
  if (opts.clip) params.clip = { ...opts.clip, scale: 1 };
  const res = await page.send('Page.captureScreenshot', params);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
  return file;
}

export async function closeChrome(proc) {
  try { proc.kill(); } catch { /* noop */ }
  await sleep(400);
}

export { sleep, ROOT, CHROME };
