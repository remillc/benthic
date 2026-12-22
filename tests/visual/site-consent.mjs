// SPDX-License-Identifier: GPL-2.0
// The banner of Google Analytics on the public site (task 2026-12-14-602), in Chrome: what is sent to Google, the cookies, the
// choice and its 12 months, « Témoins », `?no-analytics`, then the pictures beside the mock-ups.
//
//   PADDLE_CLIENT_TOKEN=stub PADDLE_PRICE_ID=pri_stub PADDLE_ENVIRONMENT=production node site/build.mjs
//   node tests/visual/site-consent.mjs [--out <folder>]
//
// Nothing leaves the computer: every request of the tab is answered here, https://benthicdivelog.app from build/site, Google's
// script by a stub that sets a `_ga` cookie, as the real one does. ImageMagick 7 (`magick`) joins the pictures.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const i = process.argv.indexOf('--out');
const out = path.resolve(i > 0 ? process.argv[i + 1] : path.join(tmpdir(), 'bc-visual-consent'));
mkdirSync(out, { recursive: true });
const site = path.join(root, 'build', 'site');
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(path.join(site, 'index.html')) || !existsSync(chromePath)) {
  console.log('site-consent: build the site first and set CHROME');
  process.exit(2);
}
const HOST = 'https://benthicdivelog.app';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.js': 'text/javascript' };
const STUB = "window.__gtagLoaded = true; document.cookie = '_ga=stub; path=/; domain=.benthicdivelog.app; max-age=9999'; document.cookie = '_ga_YLDTTJQ5FG=stub; path=/; domain=.benthicdivelog.app; max-age=9999';";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(path.join(tmpdir(), 'bc-consent-chrome-'));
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
for (const m of ['site-temoins', 'site-m-temoins', 'site-temoins-langues', 'site-m-temoins-langues'])
  for (const [, face] of readFileSync(path.join(root, `docs/mockups/${m}.dc.html`), 'utf8').matchAll(/@font-face\{([^}]*)\}/g)) {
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
  return found ?? path.join(site, /^\/dive\//.test(p) ? 'open.html' : '404.html');
}

async function newTab(width = 1440, height = 900, scale = 1) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  /** @type {string[]} */
  const google = [];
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
    const reply = (type, body) => send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(body).toString('base64') }).catch(() => {});
    if (url.origin === HOST) {
      const file = fileOf(decodeURIComponent(url.pathname));
      void reply(types[path.extname(file)] ?? 'application/octet-stream', readFileSync(file));
    } else {
      if (/google/.test(url.hostname)) google.push(request.url);
      if (url.hostname === 'cdn.paddle.com') void reply('text/javascript', readFileSync(path.join(root, 'tests/visual/paddle-stub.js')));
      else if (url.hostname === 'www.googletagmanager.com') void reply('text/javascript', STUB);
      else void send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    }
  });
  const run = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 500 });
  await send('Page.enable');
  const go = async (p) => { await send('Page.navigate', { url: HOST + p }); await sleep(900); };
  const press = async (selector) => { await run(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(400); };
  const shot = async (file) => writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const banner = () => run("!document.querySelector('.bc-consent').hidden");
  const cookies = () => run('document.cookie');
  const reset = async () => { await run('localStorage.clear(); sessionStorage.clear()'); await send('Network.clearBrowserCookies'); google.length = 0; };
  return { send, run, go, press, shot, banner, cookies, reset, google, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}

const NO = '[data-choice="no"]';
const YES = '[data-choice="yes"]';
const LINK = '.bc-site-footer--consent';
let failed = 0;
const check = async (name, fn) => {
  const t = await newTab();
  try { await t.go('/fr/?no-analytics'); await t.reset(); await fn(t); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
  await t.close();
};

await check('before a choice: the banner, nothing sent, no cookie', async (t) => {
  await t.go('/fr/');
  assert.equal(await t.banner(), true);
  await t.go('/fr/telecharger');
  assert.equal(await t.banner(), true);
  assert.deepEqual([t.google, await t.cookies()], [[], '']);
});
await check('« Refuser »: nothing sent, no banner on the next pages', async (t) => {
  await t.go('/fr/');
  await t.press(NO);
  assert.equal(await t.banner(), false);
  await t.go('/fr/benthic-plus');
  assert.equal(await t.banner(), false);
  assert.deepEqual([t.google, await t.cookies()], [[], '']);
});
await check('« Accepter »: measured now and on the next pages; the address without its parameters', async (t) => {
  await t.go('/fr/?code=secret&utm_source=forum');
  await t.press(YES);
  assert.equal(await t.banner(), false);
  assert.deepEqual(t.google, ['https://www.googletagmanager.com/gtag/js?id=G-YLDTTJQ5FG']);
  const config = () => t.run("JSON.stringify([...dataLayer].map((a) => [...a]).find((a) => a[0] === 'config'))").then(JSON.parse);
  assert.equal((await config())[2].page_location, `${HOST}/fr/?utm_source=forum`);
  await t.go('/en-page-inconnue'); // 404: never measured
  await t.go('/dive/42?token=secret'); // a link of the app: never measured
  assert.equal(t.google.length, 1);
  await t.run("location.href = '/fr/telecharger'");
  await sleep(900);
  assert.equal(t.google.length, 2);
  assert.equal((await config())[2].page_referrer, `${HOST}/`);
});
await check('« Témoins » then « Refuser »: the cookies go, the measurement stops', async (t) => {
  await t.go('/fr/');
  await t.press(YES);
  assert.match(await t.cookies(), /_ga=.*_ga_YLDTTJQ5FG=/);
  await t.press(LINK);
  assert.equal(await t.banner(), true);
  assert.equal(await t.run('document.activeElement.dataset.choice'), 'no');
  await t.press(NO);
  assert.equal(await t.cookies(), '');
  assert.equal(await t.run("window['ga-disable-G-YLDTTJQ5FG']"), true);
  assert.equal(await t.run(`document.activeElement.matches('${LINK}')`), true);
  await t.go('/fr/');
  assert.equal(t.google.length, 1);
});
await check('the choice is asked again after 12 months', async (t) => {
  for (const [months, asked] of [[11, false], [13, true]]) {
    await t.run(`const d = new Date(); d.setMonth(d.getMonth() - ${months}); localStorage.setItem('bc.analytics', 'yes ' + d.getTime())`);
    await t.go('/fr/');
    assert.equal(await t.banner(), asked, `${months} months`);
  }
});
await check('?no-analytics: no banner, nothing sent even after « Accepter », for the whole tab', async (t) => {
  await t.go('/fr/');
  await t.press(YES);
  await t.run("document.cookie = '_ga=; max-age=0; path=/; domain=.benthicdivelog.app'; 1");
  t.google.length = 0;
  await t.go('/fr/?no-analytics');
  await t.go('/fr/telecharger');
  assert.equal(await t.banner(), false);
  assert.match(await t.run("localStorage.getItem('bc.analytics')"), /^yes /);
  await t.press(LINK);
  await t.press(YES);
  assert.deepEqual(t.google, []);
});
await check('« Témoins » is on every page, right after the privacy policy', async (t) => {
  const pages = (await (await import('node:fs/promises')).readdir(site, { recursive: true })).map((f) => f.replace(/\\/g, '/')).filter((f) => f.endsWith('.html'));
  for (const f of pages) {
    const html = readFileSync(path.join(site, f), 'utf8');
    if (!html.includes('bc-site-footer"')) { console.log(`     no footer: ${f}`); continue; }
    assert.match(html, /\/privacy">[^<]+<\/a>\s*<button type="button" class="bc-site-footer--consent">(Témoins|Cookies)<\/button>/, f);
  }
  console.log(`     ${pages.length} pages`);
});
await check('the banner never hides the end of the page, nor floats on a short one', async (t) => {
  for (const [w, h] of [[1440, 900], [390, 844], [1440, 3000]]) {
    await t.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
    await t.go('/fr/telecharger');
    const r = await t.run("(scrollTo({ top: 1e6, behavior: 'instant' }), (() => { const b = document.querySelector('.bc-consent').getBoundingClientRect(), f = document.querySelector('.bc-site-footer').getBoundingClientRect(); return { over: f.bottom - b.top, bottom: Math.round(b.bottom), wide: document.documentElement.scrollWidth - innerWidth }; })())");
    assert.ok(r.over <= 0.5 && r.bottom === h && r.wide <= 0, `${w}×${h}: ${JSON.stringify(r)}`);
  }
});

await check('the purchase of Benthic Desktop: each step once, with the amount, nothing about the buyer', async (t) => {
  const events = () => t.run("JSON.stringify((window.dataLayer || []).map((a) => [...a]).filter((a) => a[0] === 'event').map(([, n, p]) => [n, { ...p, event_callback: undefined }]))").then(JSON.parse);
  await t.go('/fr/bureau');
  assert.deepEqual(await events(), []);
  await t.press(YES);
  assert.deepEqual(await events(), [['view_item', { currency: 'USD', value: 29.99, items: [{ item_id: 'benthic-bureau', item_name: 'Benthic Desktop', quantity: 1, price: 29.99 }] }]]);
  await t.go('/fr/telecharger');
  await t.run("document.addEventListener('click', (e) => e.preventDefault()); document.querySelector('a[href$=\"/desktop/latest/linux\"]').click()");
  assert.deepEqual(await events(), [['desktop_download', { system: 'linux' }]]);
  await t.go('/fr/bureau/achat');
  if (!(await t.run('!!window.__paddleStub'))) { console.log('     purchase page skipped: build with PADDLE_CLIENT_TOKEN, PADDLE_PRICE_ID and PADDLE_ENVIRONMENT=production (any values)'); return; }
  for (const s of ['payment', 'declined', 'payment']) await t.run(`window.__paddleStub.go('${s}')`);
  // The last event is read before the page leaves for the thank-you page (600 ms at most, Google's stub never answers).
  await t.run("window.__paddleStub.go('completed')");
  const got = await events();
  assert.deepEqual(got.map(([n]) => n), ['begin_checkout', 'add_payment_info', 'checkout_error', 'purchase']);
  assert.deepEqual([got[0][1].currency, got[0][1].value], ['USD', 29.99]);
  const { items, ...purchase } = got[3][1];
  assert.deepEqual(purchase, { transaction_id: 'txn_stub', tax: 5.99, currency: 'CAD', value: 39.99 });
  assert.doesNotMatch(JSON.stringify(got), /marie|H2X/);
  await sleep(1200);
  assert.match(await t.run('location.href'), /\/fr\/bureau\/merci\?email=/);
  const config = JSON.parse(await t.run("JSON.stringify([...dataLayer].map((a) => [...a]).find((a) => a[0] === 'config'))"));
  assert.equal(config[2].page_location, `${HOST}/fr/bureau/merci`);
});
await check('a purchase without « Accepter »: nothing sent, and no wait before the thank-you page', async (t) => {
  await t.go('/fr/bureau/achat');
  if (!(await t.run('!!window.__paddleStub'))) return;
  await t.press(NO);
  await t.run("window.__paddleStub.go('payment'); window.__paddleStub.go('completed')");
  await sleep(900);
  assert.match(await t.run('location.pathname'), /merci/);
  assert.deepEqual(t.google, []);
});

// --- The pictures ------------------------------------------------------------------------
for (const [width, height, scale, device] of [[1440, 900, 1, 'desktop'], [390, 844, 2, 'phone']]) {
  for (const [lang, home] of [['fr', '/fr/'], ['en', '/'], ['de', '/de/'], ['es', '/es/']]) {
    const t = await newTab(width, height, scale);
    await t.go(home);
    await t.reset();
    await t.go(home);
    await t.run('document.fonts.ready.then(() => 1)');
    await t.shot(path.join(out, `${lang}__${device}.site.png`));
    console.log(lang, device, JSON.stringify(await t.run("[...document.querySelectorAll('.bc-consent--button')].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, r.width, r.height]; }).concat([['banner', document.querySelector('.bc-consent').getBoundingClientRect().height]])")));
    await t.close();
  }
  const prefix = device === 'phone' ? 'site-m-' : 'site-';
  for (const [name, h] of [['temoins', height], ['temoins-langues', device === 'phone' ? 699 : 503]]) {
    const t = await newTab(width, h, scale);
    // The mock-ups have no viewport tag: a phone would lay them out 980 px wide.
    await t.send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: scale, mobile: false });
    await t.go(`/docs/mockups/${prefix}${name}.dc.html`);
    await sleep(1000);
    await t.shot(path.join(out, `${name}__${device}.mockup.png`));
    await t.close();
  }
  const sep = ['(', '-size', `${12 * scale}x10`, 'xc:#D0245E', ')'];
  const p = (f) => path.join(out, f);
  spawnSync('magick', [p(`temoins__${device}.mockup.png`), ...sep, p(`fr__${device}.site.png`), '-background', '#FFFFFF', '+append', p(`temoins__${device}.png`)]);
  // The bottom of each language's page, one above the other, beside the mock-up of the three languages.
  spawnSync('magick', [p(`temoins-langues__${device}.mockup.png`), ...sep, '(', ...['en', 'de', 'es'].flatMap((l) => ['(', p(`${l}__${device}.site.png`), '-gravity', 'south', '-crop', `x${(device === 'phone' ? 215 : 145) * scale}+0+0`, '+repage', ')']), '-append', ')', '-gravity', 'north', '-background', '#FFFFFF', '+append', p(`temoins-langues__${device}.png`)]);
}
chrome.kill();
process.exitCode = failed ? 1 : 0;
