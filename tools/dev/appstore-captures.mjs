// The App Store screenshots of Benthic Dive Log, rendered from the design canvas « Benthic — Captures des stores »
// (docs/mockups-release/store/project: capture-iphone-1..9 at 1290 × 2796, capture-ipad-1..9 at 2752 × 2064), in every
// language of the App Store listing. The screens inside are drawings of the app from the mock-ups, not live captures.
//
//   node tools/dev/appstore-captures.mjs [--lang en,fr,de,es,it,ja,ko,zh] [--only iphone|ipad] [--capture 3]
//   node tools/dev/appstore-captures.mjs --extract      (prints every French text of the captures, for the translation table)
//
// It serves the canvas's files on a local port, with the canvas runtime (artifact-type/dc-runtime.js) as the `support.js`
// the files load, opens each capture in headless Chrome (CHROME, else the usual install paths) at its size, then replaces
// each French text node by its translation from tools/dev/appstore-captures.json: `texts` holds the exact texts (trimmed),
// `parts` substrings replaced inside longer texts (dates, units). A French text with no translation in a language other
// than French is listed and fails the run. It then checks that no text overflows its box and writes
// build/store/appstore/<lang>/{iphone,ipad}/NN-<name>.png, flattened without alpha (ImageMagick 7, `magick`).
// The header image (header.png) is left as it is. Upload: tools/dev/appstore-media.mjs.
// WORK IN PROGRESS: not run yet; the mock-ups are being changed.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'docs/mockups-release/store');
const tableFile = path.join(ROOT, 'tools/dev/appstore-captures.json');
const TABLE = existsSync(tableFile) ? JSON.parse(readFileSync(tableFile, 'utf8')) : { texts: {}, parts: {} };
const { values: opt } = parseArgs({
  options: {
    lang: { type: 'string', default: 'en,fr,de,es,it,ja,ko,zh' }, only: { type: 'string' }, capture: { type: 'string' },
    extract: { type: 'boolean', default: false }, out: { type: 'string', default: path.join(ROOT, 'build/store/appstore') },
  },
});

/** The file name each capture gets in the set (to be checked against the final canvas). */
const NAMES = ['logbook', 'dive', 'species', 'service', 'sync', 'sites', 'statistics', 'planner', 'trip'];
const DEVICES = [
  { folder: 'iphone', prefix: 'capture-iphone', width: 1290, height: 2796 },
  { folder: 'ipad', prefix: 'capture-ipad', width: 2752, height: 2064 },
].filter((d) => !opt.only || opt.only === d.folder);
const numbers = opt.capture ? opt.capture.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9];
const langs = opt.extract ? ['fr'] : opt.lang.split(',');
const HTML_LANG = { en: 'en', fr: 'fr', de: 'de', es: 'es', it: 'it', ja: 'ja', ko: 'ko', zh: 'zh-Hans' };
/** Outfit and the Latin system fonts have no CJK glyphs: each CJK language adds its Noto font after the design's own. */
const CJK_FONT = { ja: 'Noto Sans JP', ko: 'Noto Sans KR', zh: 'Noto Sans SC' };

const server = createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
  const file = name === 'support.js' ? path.join(SRC, 'artifact-type/dc-runtime.js') : path.join(SRC, 'project', name);
  if (!file.startsWith(SRC) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const chromePath = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
if (!chromePath) throw new Error('no Chrome (set CHROME)');
const profile = mkdtempSync(path.join(tmpdir(), 'bc-captures-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
const portFile = path.join(profile, 'DevToolsActivePort');
for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); i++) {
  if (i > 100) throw new Error('Chrome did not start');
  await new Promise((r) => setTimeout(r, 100));
}
const [port] = readFileSync(portFile, 'utf8').split('\n');
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else for (const l of listeners) l(msg);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const errors = [];
listeners.add((msg) => {
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
await send('Page.enable');
await send('Runtime.enable');

/** Waits until the page has drawn every import and loaded its fonts: the DOM stays the same for a second. */
const settle = () => evaluate(`(async () => {
  await document.fonts.ready;
  let last = '', same = 0;
  for (let i = 0; i < 100 && same < 4; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const now = document.body.innerHTML.length + ':' + document.querySelectorAll('*').length;
    same = now === last ? same + 1 : 0;
    last = now;
  }
  await document.fonts.ready;
  return document.body.innerText.includes('{{');
})()`);

/** In the page: every visible text node. */
const TEXT_NODES = `(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const p = n.parentElement;
    if (!p || p.closest('script,style,helmet,title')) continue;
    if (n.nodeValue.trim()) out.push(n);
  }
  return out;
})()`;

const missing = new Map();
const overflow = [];
for (const lang of langs) {
  const texts = TABLE.texts?.[lang] ?? {};
  const parts = TABLE.parts?.[lang] ?? [];
  for (const d of DEVICES) {
    const dir = path.join(opt.out, lang, d.folder);
    if (!opt.extract && !opt.capture) rmSync(dir, { recursive: true, force: true });
    if (!opt.extract) mkdirSync(dir, { recursive: true });
    for (const n of numbers) {
      const file = `${d.prefix}-${n}.dc.html`;
      await send('Emulation.setDeviceMetricsOverride', { width: d.width, height: d.height, deviceScaleFactor: 1, mobile: false });
      const loaded = new Promise((r) => { const l = (m) => { if (m.method === 'Page.loadEventFired') { listeners.delete(l); r(); } }; listeners.add(l); });
      await send('Page.navigate', { url: `${base}/${file}` });
      await loaded;
      if (await settle()) throw new Error(`${file}: a {{hole}} is shown as text`);
      if (opt.extract) {
        const found = await evaluate(`${TEXT_NODES}.map((n) => n.nodeValue.trim())`);
        console.log(JSON.stringify({ file, texts: [...new Set(found)] }));
        continue;
      }
      const result = await evaluate(`(async () => {
        const texts = ${JSON.stringify(texts)}, parts = ${JSON.stringify(parts)}, lang = ${JSON.stringify(lang)};
        const missing = [];
        document.documentElement.lang = ${JSON.stringify(HTML_LANG[lang])};
        const cjk = ${JSON.stringify(CJK_FONT[lang] ?? null)};
        if (cjk) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'https://fonts.googleapis.com/css2?family=' + cjk.replace(/ /g, '+') + ':wght@400;500;600;700;800&display=block';
          document.head.append(link);
          await new Promise((r) => { link.onload = r; link.onerror = r; });
        }
        for (const n of ${TEXT_NODES}) {
          const raw = n.nodeValue, key = raw.trim();
          let value = Object.hasOwn(texts, key) ? texts[key] : null;
          if (value === null) {
            let v = key;
            for (const [from, to] of parts) v = v.split(from).join(to);
            if (v !== key) value = v;
          }
          if (value === null) { if (lang !== 'fr' && /\\p{L}{2,}/u.test(key)) missing.push(key); continue; }
          n.nodeValue = raw.replace(key, value);
        }
        if (cjk) {
          for (const el of document.querySelectorAll('body *')) {
            const ff = getComputedStyle(el).fontFamily;
            if (ff && !ff.includes(cjk)) el.style.fontFamily = ff + ', "' + cjk + '"';
          }
          await document.fonts.ready;
          await new Promise((r) => setTimeout(r, 1500));
          await document.fonts.ready;
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const over = [];
        for (const el of document.querySelectorAll('body *')) {
          if (![...el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim())) continue;
          const cs = getComputedStyle(el);
          const clips = cs.overflow !== 'visible' || cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap';
          if (el.scrollWidth > el.clientWidth + 1 && clips && el.clientWidth > 0) over.push(el.textContent.trim().slice(0, 60) + ' [w ' + el.scrollWidth + '>' + el.clientWidth + ']');
          else if (el.scrollHeight > el.clientHeight + 2 && cs.overflow !== 'visible' && el.clientHeight > 0) over.push(el.textContent.trim().slice(0, 60) + ' [h ' + el.scrollHeight + '>' + el.clientHeight + ']');
        }
        const r = document.querySelector('h1')?.getBoundingClientRect();
        return { missing, over, caption: r ? Math.round(r.bottom) : 0 };
      })()`);
      for (const m of result.missing) missing.set(m, [...(missing.get(m) ?? []), `${lang}/${file}`]);
      for (const o of result.over) overflow.push(`${lang}/${file}: ${o}`);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const out = path.join(dir, `${String(n).padStart(2, '0')}-${NAMES[n - 1]}.png`);
      writeFileSync(out, Buffer.from(shot.data, 'base64'));
      const m = spawnSync('magick', [out, '-background', '#FFFFFF', '-alpha', 'remove', '-alpha', 'off', '-strip', 'PNG24:' + out]);
      if (m.status !== 0) throw new Error(`magick failed on ${out}`);
      console.log(`${lang}/${d.folder}/${path.basename(out)}  caption ends at ${result.caption}`);
    }
  }
}

ws.close();
chrome.kill();
server.close();
setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
if (errors.length) console.log(`console errors:\n  ${[...new Set(errors)].join('\n  ')}`);
if (overflow.length) console.log(`text past its box:\n  ${overflow.join('\n  ')}`);
if (missing.size) {
  console.log(`no translation:\n${[...missing].map(([k, v]) => `  ${JSON.stringify(k)}  (${v[0]}${v.length > 1 ? ` +${v.length - 1}` : ''})`).join('\n')}`);
  process.exitCode = 1;
}
