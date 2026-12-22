// SPDX-License-Identifier: GPL-2.0
// The purchase page of Benthic Desktop (task 541) and its mock-ups side by side, in each of its six states, on a
// computer (1440 px) and a phone (390 px). It needs the site built with Paddle settings (any values: Paddle itself is
// never reached) and Chrome:
//
//   PADDLE_CLIENT_TOKEN=test_stub PADDLE_PRICE_ID=pri_stub node site/build.mjs
//   CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node tests/visual/site-purchase.mjs [--out <folder>] [--lang fr|en]
//
// Paddle's script is answered with tests/visual/paddle-stub.js (the real page code runs against it); the error state
// fails that request, as a content blocker does. For each state it writes, in the output folder (<tmp>/bc-visual-site
// by default): <state>__<device>.mockup.png, .site.png and the two side by side (.png, the mock-up on the left).
// ImageMagick 7 (`magick`) joins the pictures.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (/** @type {string} */ name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const out = path.resolve(opt('out') ?? path.join(tmpdir(), 'bc-visual-site'));
const lang = opt('lang') ?? 'fr';
mkdirSync(out, { recursive: true });
const site = path.join(root, 'build', 'site');
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(path.join(site, 'desktop', 'buy.html')) || !existsSync(chromePath)) {
  console.log('site-purchase: build the site first and set CHROME');
  process.exit(2);
}
const stub = readFileSync(path.join(root, 'tests', 'visual', 'paddle-stub.js'));

// --- One server: the built site at /, the mock-ups at /docs/mockups/ with their fonts (as tests/visual/compare.mjs) ---
const fonts = path.join(root, 'docs/brand/fonts');
const blobs = new Map();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const blob = url.match(/^\/_blob\/([0-9a-f]+)/)?.[1];
  let file = blob ? blobs.get(blob) : url.startsWith('/docs/') ? path.join(root, url) : path.join(site, url);
  if (file && !path.extname(file) && existsSync(`${file}.html`)) file = `${file}.html`;
  if (!file || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
  const body = readFileSync(file);
  if (file.endsWith('.dc.html')) {
    for (const m of body.toString('utf8').matchAll(/@font-face\{([^}]*)\}/g)) {
      const hash = m[1].match(/_blob\/([0-9a-f]+)/)?.[1];
      const weight = m[1].match(/font-weight:\s*(\d+)/)?.[1] ?? '400';
      if (hash) blobs.set(hash, /outfit/i.test(m[1]) ? path.join(fonts, 'outfit-latin-variable.woff2') : path.join(fonts, `source-sans-3-latin-${weight}-normal.woff2`));
    }
  }
  res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
  res.end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// --- Chrome over the DevTools protocol ---
const profile = mkdtempSync(path.join(tmpdir(), 'bc-site-chrome-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let port = 0;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = Number(readFileSync(f, 'utf8').split('\n')[0]);
}

async function newTab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  const handlers = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } else handlers.forEach((h) => h(msg));
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const run = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
  return { ws, send, run, on: (h) => handlers.push(h), close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}

/** Screenshot of the whole page (or a clip) at a width. */
async function shoot(tab, file, width, scale, clip) {
  const height = clip?.height ?? (await tab.run('Math.ceil(document.documentElement.scrollHeight)'));
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 500 });
  await sleep(300);
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: clip?.x ?? 0, y: clip?.y ?? 0, width, height, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(file, Buffer.from(data, 'base64'));
}

const STATES = [
  { name: 'contact', mockup: 'site-bureau-achat' },
  { name: 'loading', mockup: 'site-bureau-achat-chargement', hold: true },
  { name: 'payment', mockup: 'site-bureau-achat-paiement', go: ['payment'] },
  { name: 'declined', mockup: 'site-bureau-achat-refus', go: ['payment', 'declined'] },
  { name: 'in-progress', mockup: 'site-bureau-achat-en-cours', go: ['payment', 'inprogress'] },
  { name: 'error', mockup: 'site-bureau-achat-erreur', block: true },
];
const DEVICES = [
  { name: 'desktop', width: 1440, scale: 1, prefix: 'site-' },
  { name: 'phone', width: 390, scale: 2, prefix: 'site-m-' },
];
const pagePath = lang === 'fr' ? '/fr/bureau/achat' : '/desktop/buy';

for (const d of DEVICES) {
  for (const s of STATES) {
    const name = `${s.name}__${d.name}`;
    const files = { mockup: path.join(out, `${name}.mockup.png`), site: path.join(out, `${name}.site.png`), side: path.join(out, `${name}.png`) };
    // The mock-up: its board, found by its inline width and height.
    const m = await newTab();
    await m.send('Emulation.setDeviceMetricsOverride', { width: d.width, height: 900, deviceScaleFactor: d.scale, mobile: false });
    await m.send('Page.enable');
    await m.send('Page.navigate', { url: `${base}/docs/mockups/${s.mockup.replace('site-', d.prefix)}.dc.html` });
    await sleep(1500);
    const frame = await m.run(`(() => { const el = [...document.querySelectorAll('[style]')].find((e) => /width:\\s*\\d+px/.test(e.getAttribute('style')) && /min-height:\\s*\\d+px/.test(e.getAttribute('style'))); const r = el.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, height: Math.ceil(r.height) }; })()`);
    await shoot(m, files.mockup, d.width, d.scale, frame);
    await m.close();
    // The site, with the stub in place of Paddle.
    const t = await newTab();
    await t.send('Fetch.enable', { patterns: [{ urlPattern: 'https://cdn.paddle.com/*' }] });
    t.on((msg) => {
      if (msg.method !== 'Fetch.requestPaused') return;
      const requestId = msg.params.requestId;
      if (s.block) t.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      else t.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: stub.toString('base64') });
    });
    await t.send('Emulation.setDeviceMetricsOverride', { width: d.width, height: 900, deviceScaleFactor: d.scale, mobile: d.width < 500 });
    await t.send('Page.enable');
    if (s.hold) await t.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__paddleStubHold = true;' });
    await t.send('Page.navigate', { url: `${base}${pagePath}` });
    await sleep(1500);
    for (const g of s.go ?? []) { await t.run(`window.__paddleStub.go(${JSON.stringify(g)})`); await sleep(500); }
    await t.run('document.fonts.ready.then(() => 1)');
    await t.run(`(() => { const s = document.querySelector('.bc-buy-loading--spinner'); if (s) s.style.animation = 'none'; return 1; })()`);
    await sleep(300);
    await shoot(t, files.site, d.width, d.scale);
    await t.close();
    spawnSync('magick', [files.mockup, '(', '-size', `${12 * d.scale}x10`, 'xc:#D0245E', ')', files.site, '-background', '#FFFFFF', '-gravity', 'north', '+append', files.side]);
    console.log(files.side);
  }
}
chrome.kill();
server.close();
