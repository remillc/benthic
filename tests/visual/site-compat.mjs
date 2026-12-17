// SPDX-License-Identifier: GPL-2.0
// The compatibility page of the public site (task 2026-12-17-617), in Chrome: every model libdivecomputer supports (no
// infrared-only model, no FIT), a picture, a logo or the generic silhouette on each tile (task 2026-12-17-619: the 7
// models with neither picture nor logo, and the fallback when a picture or a logo does not load), the search reaching
// « Autres marques »; then the
// pictures beside the mock-ups, and the home page's « Dive computers » slide.
//
//   node site/build.mjs
//   node tests/visual/site-compat.mjs [--out <folder>]
//
// Nothing leaves the computer: https://benthicdivelog.app is served from build/site, every other request is refused.
// ImageMagick 7 (`magick`) joins the pictures: compat__<device>.png (mock-up left, French page right).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const i = process.argv.indexOf('--out');
const out = path.resolve(i > 0 ? process.argv[i + 1] : path.join(tmpdir(), 'bc-visual-compat'));
mkdirSync(out, { recursive: true });
const site = path.join(root, 'build', 'site');
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(path.join(site, 'index.html')) || !existsSync(chromePath)) {
  console.log('site-compat: build the site first and set CHROME');
  process.exit(2);
}
const HOST = 'https://benthicdivelog.app';
// The pictures of the dive computers, served at https://api.benthicdivelog.app/v1/dc-images/ from the folders of
// BC_DC_IMAGES (separated by ';'), the first that has the file: by default the output of tools/dc-images/build.mjs, then
// the copy of benthic-server beside this repository.
const API = 'https://api.benthicdivelog.app';
const dcDirs = (process.env.BC_DC_IMAGES ?? [path.join(process.env.DC_ORIGINALS ?? 'F:/projets/dc-images-originals', 'out'), path.join(root, '..', 'benthic-server', 'api', 'data', 'dc-images'), 'F:/projets/benthic-server/api/data/dc-images'].join(';')).split(';');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.js': 'text/javascript' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const canvas = JSON.parse(readFileSync(path.join(root, 'docs/mockups/site-canvas.json'), 'utf8')).boards;
/** The size of a board: the file's own preview size (site-canvas.json can be older), else the canvas's. @param {string} name */
const sizeOf = (name) => {
  const preview = readFileSync(path.join(root, 'docs/mockups', name), 'utf8').match(/data-props='([^']+)'/);
  if (!preview) return canvas[name];
  const { width, height } = JSON.parse(preview[1]).$preview;
  return { w: width, h: height };
};

const profile = mkdtempSync(path.join(tmpdir(), 'bc-compat-chrome-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let port = 0;
for (let n = 0; n < 100 && !port; n++) {
  await sleep(100);
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = Number(readFileSync(f, 'utf8').split('\n')[0]);
}

// The mock-ups at /docs/mockups/, with the fonts they name by a hash (as tests/visual/compare.mjs).
const fonts = path.join(root, 'docs/brand/fonts');
/** @type {Map<string, string>} */
const blobs = new Map();
for (const m of readdirSync(path.join(root, 'docs/mockups')).filter((f) => /^site-.*\.dc\.html$/.test(f)))
  for (const [, face] of readFileSync(path.join(root, 'docs/mockups', m), 'utf8').matchAll(/@font-face\{([^}]*)\}/g)) {
    const hash = face.match(/_blob\/([0-9a-f]+)/)?.[1];
    const weight = face.match(/font-weight:\s*(\d+)/)?.[1] ?? '400';
    if (hash) blobs.set(hash, /outfit/i.test(face) ? path.join(fonts, 'outfit-latin-variable.woff2') : path.join(fonts, `source-sans-3-latin-${weight}-normal.woff2`));
  }

/** The file of a path of the site, as Cloudflare Pages serves it. @param {string} p */
function fileOf(p) {
  const blob = blobs.get(p.match(/^\/_blob\/([0-9a-f]+)/)?.[1] ?? '');
  if (blob) return blob;
  if (p.startsWith('/docs/') && existsSync(path.join(root, p))) return path.join(root, p);
  const found = [p, `${p}.html`, `${p}/index.html`].map((x) => path.join(site, x)).find((x) => existsSync(x) && statSync(x).isFile());
  return found ?? path.join(site, '404.html');
}

async function newTab(width = 1440, height = 900, scale = 1, mobile = width < 500) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = msg.params;
    const url = new URL(request.url);
    const dc = url.origin === API && url.pathname.match(/^\/v1\/dc-images\/(.+)$/)?.[1];
    const dcFile = dc && dcDirs.map((d) => path.join(d, dc)).find((f) => existsSync(f));
    if (dcFile) {
      void send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: types[path.extname(dcFile)] ?? 'application/octet-stream' }], body: readFileSync(dcFile).toString('base64') }).catch(() => {});
    } else if (url.origin === HOST) {
      const file = fileOf(decodeURIComponent(url.pathname));
      void send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: types[path.extname(file)] ?? 'application/octet-stream' }], body: readFileSync(file).toString('base64') }).catch(() => {});
    } else void send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  const run = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
  await send('Page.enable');
  const go = async (p) => { await send('Page.navigate', { url: HOST + p }); await sleep(900); await run('document.fonts.ready.then(() => 1)'); };
  /** A picture of the page, or of a rectangle of it (CSS pixels, page coordinates). */
  const shot = async (file, clip, beyond = true) => writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: beyond, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) })).data, 'base64'));
  return { send, run, go, shot, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}

let failed = 0;
const check = async (name, fn, size = [1440, 900]) => {
  const t = await newTab(...size);
  try { await fn(t); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
  await t.close();
};


const NO_ANALYTICS = '?no-analytics';
const PAGES = { fr: '/fr/ordinateurs-compatibles', en: '/compatible-dive-computers', de: '/de/kompatible-tauchcomputer', es: '/es/ordenadores-compatibles' };
/** Loads every picture of the page now (they are lazy), and gives the tiles whose picture did not load. */
const loadAll = `(async () => {
  const imgs = [...document.querySelectorAll('.bc-compat-tile img')];
  imgs.forEach((i) => { i.loading = 'eager'; });
  await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
  await new Promise((r) => setTimeout(r, 300));
  return imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.alt);
})()`;

for (const [lang, url] of Object.entries(PAGES))
  await check(`${lang}: 336 models of 39 brands, each tile with a picture, a logo or the silhouette`, async (t) => {
    await t.go(url + NO_ANALYTICS);
    const r = await t.run(`(() => { const tiles = [...document.querySelectorAll('.bc-compat-tile')];
      return { n: tiles.length, brands: document.querySelectorAll('.bc-compat-brands a').length,
        bare: tiles.filter((x) => !x.querySelector('img.bc-compat-tile--picture')).length,
        names: tiles.map((x) => x.getAttribute('data-search')) }; })()`);
    assert.equal(r.n, 336);
    assert.equal(r.brands, 39);
    assert.equal(r.bare, 0);
    assert.ok(!r.names.some((n) => /^uwatec (galileo sol|aladin (sport|one|2g|tec 2g))$/.test(n)), 'an infrared-only Uwatec model');
    assert.ok(!r.names.some((n) => /\bfit\b/.test(n)), 'a FIT entry');
    assert.deepEqual(await t.run(loadAll), []);
  });
/** The 7 models with neither a picture nor a logo (task 2026-12-17-619). */
const BARE = ['Aeris Elite T3', 'Cochran Commander I', 'Cochran Commander II', 'Cochran Commander TM', 'Cochran EMC-14', 'Cochran EMC-16', 'Cochran EMC-20H'];
/** What each tile shows once loaded: its name, the address shown, whether it loaded. */
const tilesShown = `(() => [...document.querySelectorAll('.bc-compat-tile--picture')].map((i) => ({ alt: i.alt, src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0 })))()`;
await check('the models with neither picture nor logo show the silhouette, named by the model', async (t) => {
  await t.go(PAGES.fr + NO_ANALYTICS);
  await t.run(loadAll);
  const tiles = await t.run(tilesShown);
  const silhouettes = tiles.filter((x) => /\/assets\/dc-silhouette\.svg/.test(x.src));
  assert.deepEqual(silhouettes.map((x) => x.alt).sort(), BARE);
  assert.ok(silhouettes.every((x) => x.ok), 'the silhouette loads from the site');
  // The Garmin models libdivecomputer lists apart from the catalogue's names have their own picture (task 619).
  for (const g of ['Garmin Descent™ G2', 'Garmin Descent™ Mk1', 'Garmin Descent™ X50i'])
    assert.match(tiles.find((x) => x.alt === g)?.src ?? '', /\/v1\/dc-images\/128\/garmin-descent-(g2|mk1|x50i)\.webp$/, g);
});
await check('a model with a logo but no picture shows its brand logo (Mares Airlab)', async (t) => {
  await t.go(PAGES.fr + NO_ANALYTICS);
  await t.run(loadAll);
  const airlab = (await t.run(tilesShown)).find((x) => x.alt === 'Mares Airlab');
  assert.match(airlab.src, /\/v1\/dc-images\/128\/logo-mares\.webp$/);
  assert.ok(airlab.ok);
});
await check('a picture that does not load falls back to the logo, then to the silhouette', async (t) => {
  await t.go(PAGES.fr + NO_ANALYTICS);
  const r = await t.run(`(async () => {
    const wait = (img, test) => new Promise((done) => { const t0 = Date.now(); const tick = () => (test(img) || Date.now() - t0 > 4000 ? done() : setTimeout(tick, 50)); tick(); });
    const tiles = [...document.querySelectorAll('.bc-compat-tile--picture[data-logo]')];
    // A picture that fails: its brand's logo.
    const a = tiles[0];
    a.loading = 'eager';
    const logo = a.getAttribute('data-logo');
    a.src = '${API}/v1/dc-images/128/missing-619.webp';
    await wait(a, (i) => i.getAttribute('src') === logo && i.complete && i.naturalWidth > 0);
    // A picture and a logo that both fail: the silhouette.
    const b = tiles[1];
    b.loading = 'eager';
    b.setAttribute('data-logo', '${API}/v1/dc-images/128/logo-missing-619.webp');
    b.src = '${API}/v1/dc-images/128/missing-619-b.webp';
    await wait(b, (i) => /dc-silhouette/.test(i.getAttribute('src')) && i.complete && i.naturalWidth > 0);
    return { a: a.getAttribute('src') === logo && a.naturalWidth > 0, aAlt: a.alt, b: b.getAttribute('src'), bLoaded: b.naturalWidth > 0, bAlt: b.alt, bName: b.closest('.bc-compat-tile').getAttribute('data-search') };
  })()`);
  assert.ok(r.a, 'the logo after the picture');
  assert.ok(!/silhouette/i.test(r.aAlt));
  assert.match(r.b, /\/assets\/dc-silhouette\.svg/);
  assert.ok(r.bLoaded);
  assert.equal(r.bAlt.toLowerCase(), r.bName, 'the name stays the model');
});
await check('the search finds a model of « Autres marques » and hides the rest', async (t) => {
  await t.go(PAGES.fr + NO_ANALYTICS);
  await t.run("(() => { const i = document.querySelector('.bc-compat-search--input'); i.value = 'halcyon'; i.dispatchEvent(new Event('input')); })()");
  const r = await t.run(`(() => { const shown = [...document.querySelectorAll('.bc-compat-tile')].filter((x) => !x.hidden);
    return { names: shown.map((x) => x.querySelector('.bc-compat-tile--name').textContent), section: shown[0]?.closest('.bc-compat-brand').id,
      visible: shown.every((x) => x.getBoundingClientRect().height > 0), none: document.querySelector('.bc-compat-list--none').hidden }; })()`);
  assert.deepEqual(r.names, ['HalcyonSymbios Handset', 'HalcyonSymbios HUD']);
  assert.equal(r.section, 'autres');
  assert.ok(r.visible);
  assert.ok(r.none);
});
// Task 2026-12-17-620: the home slide gives the exact count the Compatibility page computes, in the four languages.
const HOMES = { fr: ['/fr/', /^(\d+) modèles de (\d+) marques se téléchargent/], en: ['/', /^(\d+) models from (\d+) brands download/], de: ['/de/', /^(\d+) Modelle von (\d+) Marken werden/], es: ['/es/', /^(\d+) modelos de (\d+) marcas se descargan/] };
for (const [lang, [home, sentence]] of Object.entries(HOMES))
  await check(`${lang}: the home « Dive computers » slide and the Compatibility page give the same count`, async (t) => {
    await t.go(PAGES[lang] + NO_ANALYTICS);
    const page = await t.run(`(() => ({ tab: document.querySelector('.bc-compat-jump a span').textContent.trim(), tiles: document.querySelectorAll('.bc-compat-tile').length, brands: document.querySelectorAll('.bc-compat-brands a').length }))()`);
    assert.equal(Number(page.tab), page.tiles);
    await t.go(home + NO_ANALYTICS);
    const slide = await t.run(`(() => { const s = document.querySelectorAll('.bc-feature-carousel--slide')[2]; return { para: s.querySelector('.bc-feature-carousel--para').textContent.replace(/\\s+/g, ' ').trim(), art: s.querySelector('.bc-feature-art').textContent.replace(/\\s+/g, ' ') }; })()`);
    const m = slide.para.match(sentence);
    assert.ok(m, slide.para);
    assert.deepEqual([Number(m[1]), Number(m[2])], [page.tiles, page.brands]);
    assert.ok(slide.art.includes(String(page.tiles)), slide.art);
  });

// --- The pictures ------------------------------------------------------------------------
const p = (f) => path.join(out, f);
for (const [device, width, height, scale, prefix] of /** @type {const} */ ([['desktop', 1440, 900, 1, 'site-'], ['phone', 390, 844, 2, 'site-m-']])) {
  const board = sizeOf(`${prefix}compatibles.dc.html`);
  let t = await newTab(board.w, board.h, scale, false);
  await t.go(`/docs/mockups/${prefix}compatibles.dc.html`);
  await t.shot(p(`compat__${device}.mockup.png`), { x: 0, y: 0, width: board.w, height: board.h });
  await t.close();
  t = await newTab(width, height, scale);
  await t.go(PAGES.fr + NO_ANALYTICS);
  await t.run(loadAll);
  const h = await t.run('document.documentElement.scrollHeight');
  await t.shot(p(`compat__${device}.site.png`), { x: 0, y: 0, width, height: Math.min(h, board.h) });
  await t.close();
  spawnSync('magick', [p(`compat__${device}.mockup.png`), '(', '-size', `${12 * scale}x10`, 'xc:#D0245E', ')', p(`compat__${device}.site.png`), '-gravity', 'north', '-background', '#FFFFFF', '+append', p(`compat__${device}.png`)]);
  console.log(`     pictures: compat, ${device}`);
}
chrome.kill();
console.log(`pictures in ${out}`);
process.exitCode = failed ? 1 : 0;
