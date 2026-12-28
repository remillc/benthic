// SPDX-License-Identifier: GPL-2.0
// The feature carousels of the public site and the menu order (task 2026-12-17-616), in Chrome: the arrows (disabled at the
// ends, no looping), the dots, ← and →, a swipe on a phone, no autoplay, no animation with prefers-reduced-motion, what
// screen readers get (WAI-ARIA carousel pattern); the plan
// cards of the comparison page and of the home page; then the pictures beside the mock-ups.
//
//   node site/build.mjs
//   node tests/visual/site-carousel.mjs [--out <folder>]
//
// Nothing leaves the computer: https://benthicdivelog.app is served from build/site, every other request is refused.
// ImageMagick 7 (`magick`) joins the pictures: <page>__<device>.png (mock-up left, French page right) and
// <page>-slides__<device>.png (the mock-up's strip of slides on top, then each language's slides, one row per language).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const i = process.argv.indexOf('--out');
const out = path.resolve(i > 0 ? process.argv[i + 1] : path.join(tmpdir(), 'bc-visual-carousel'));
mkdirSync(out, { recursive: true });
const site = path.join(root, 'build', 'site');
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
if (!existsSync(path.join(site, 'index.html')) || !existsSync(chromePath)) {
  console.log('site-carousel: build the site first and set CHROME');
  process.exit(2);
}
const HOST = 'https://benthicdivelog.app';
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

const profile = mkdtempSync(path.join(tmpdir(), 'bc-carousel-chrome-'));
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
    if (url.origin === HOST) {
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

const LANGS = /** @type {const} */ (['fr', 'en', 'de', 'es']);
const PAGES = {
  home: { fr: '/fr/', en: '/', de: '/de/', es: '/es/', mockup: 'accueil', strip: 'accueil-carrousel', slides: 5 },
  compare: { fr: '/fr/comparer', en: '/compare', de: '/de/vergleich', es: '/es/comparar', mockup: 'comparer', strip: { desktop: ['btplus-carrousel-1', 'btplus-carrousel-2'], phone: ['btplus-carrousel'] }, slides: 7 },
  desktop: { fr: '/fr/bureau', en: '/desktop', de: '/de/desktop', es: '/es/escritorio', mockup: 'bureau', strip: 'bureau-carrousel', slides: 5 },
};
const NO_ANALYTICS = '?no-analytics';
const state = `(() => { const box = document.querySelector('[data-carousel]'); const dots = [...box.querySelectorAll('.bc-feature-carousel--dot')];
  return { current: dots.findIndex((d) => d.getAttribute('aria-current') === 'true'), prev: box.querySelector('.bc-feature-carousel--prev').getAttribute('aria-disabled'),
    next: box.querySelector('.bc-feature-carousel--next').getAttribute('aria-disabled'), left: Math.round(box.querySelector('.bc-feature-carousel--track').scrollLeft),
    width: box.querySelector('.bc-feature-carousel--track').clientWidth }; })()`;

await check('the menu: Benthic+ before Benthic Desktop, then What’s new and Help, on every page and language', async () => {
  const pages = readdirSync(site, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.html'));
  let n = 0;
  for (const f of pages) {
    const nav = readFileSync(path.join(site, f), 'utf8').match(/<nav class="bc-site-header--nav">([\s\S]*?)<details/)?.[1];
    if (!nav) continue;
    const links = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(links.length, 4, f);
    assert.match(links[0], /\/(compare|comparer|vergleich|comparar|confronta)$/, f);
    assert.match(links[1], /\/(desktop|bureau|escritorio)$/, f);
    n++;
  }
  console.log(`     ${n} pages`);
});

for (const [key, p] of Object.entries(PAGES))
  for (const lang of LANGS)
    await check(`${key} (${lang}): the arrows, the dots, ← →, no looping, no autoplay`, async (t) => {
      await t.go(p[lang] + NO_ANALYTICS);
      assert.equal(await t.run("document.querySelectorAll('[data-carousel]').length"), 1);
      assert.equal(await t.run("document.querySelectorAll('[data-carousel] .bc-feature-carousel--slide').length"), p.slides);
      assert.equal(await t.run("document.querySelector('[data-carousel]').getAttribute('aria-roledescription') !== null && document.querySelectorAll('[data-carousel] [role=group][aria-label]').length"), p.slides + 1);
      let s = await t.run(state);
      assert.deepEqual([s.current, s.prev, s.next, s.left], [0, 'true', 'false', 0]);
      await t.run("document.querySelector('.bc-feature-carousel--prev').click()");
      await sleep(300);
      assert.equal((await t.run(state)).current, 0, 'the previous arrow does nothing on the first slide');
      for (let k = 1; k < p.slides; k++) {
        await t.run("document.querySelector('.bc-feature-carousel--next').click()");
        await sleep(700);
        s = await t.run(state);
        assert.equal(s.current, k);
        assert.equal(s.left, k * s.width, `slide ${k + 1} is shown`);
      }
      assert.deepEqual([s.prev, s.next], ['false', 'true']);
      await t.run("document.querySelector('.bc-feature-carousel--next').click()");
      await sleep(700);
      assert.equal((await t.run(state)).current, p.slides - 1, 'no looping');
      // ← and → while the focus is in the carousel.
      await t.run("document.querySelector('.bc-feature-carousel--next').focus()");
      for (const key of ['ArrowLeft', 'ArrowLeft']) {
        await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: 37 });
        await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: 37 });
      }
      await sleep(800);
      assert.equal((await t.run(state)).current, p.slides - 3);
      await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await sleep(800);
      assert.equal((await t.run(state)).current, p.slides - 2);
      // A dot.
      await t.run("document.querySelectorAll('.bc-feature-carousel--dot')[0].click()");
      await sleep(2000);
      s = await t.run(state);
      assert.deepEqual([s.current, s.left, s.prev], [0, 0, 'true']);
      // No autoplay.
      await sleep(3000);
      assert.equal((await t.run(state)).current, 0);
      assert.equal(await t.run("[...document.querySelectorAll('.bc-feature-carousel--arrow, .bc-feature-carousel--dot')].every((b) => b.tagName === 'BUTTON' && b.type === 'button')"), true);
    });

// Screen readers (WAI-ARIA Authoring Practices, carousel pattern): the names and roles, the slides not shown out of reach,
// the change announced, the pictures described once, the focus visible.
const ROLES = { fr: ['carrousel', 'diapositive', 'sur'], en: ['carousel', 'slide', 'of'], de: ['Karussell', 'Folie', 'von'], es: ['carrusel', 'diapositiva', 'de'] };
const axState = `(() => { const box = document.querySelector('[data-carousel]'); const slides = [...box.querySelectorAll('.bc-feature-carousel--slide')];
  return { tag: box.tagName, role: box.getAttribute('aria-roledescription'), label: box.getAttribute('aria-label'),
    slides: slides.map((x) => [x.getAttribute('role'), x.getAttribute('aria-roledescription'), x.getAttribute('aria-label'), x.inert]),
    pictures: slides.map((x) => { const a = x.querySelector('.bc-feature-art'); return [a.getAttribute('role'), a.getAttribute('aria-label')]; }),
    buttons: [...box.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')),
    status: [box.querySelector('[aria-live]').getAttribute('aria-live'), box.querySelector('[aria-live]').textContent],
    titles: slides.map((x) => x.querySelector('h2').textContent) }; })()`;
for (const [key, p] of Object.entries(PAGES))
  for (const lang of LANGS)
    await check(`${key} (${lang}): screen readers: roles, names, hidden slides, the change announced, pictures, focus`, async (t) => {
      const [carousel, slide, of] = ROLES[lang];
      await t.go(p[lang] + NO_ANALYTICS);
      let a = await t.run(axState);
      assert.equal(a.tag, 'SECTION');
      assert.equal(a.role, carousel);
      assert.ok(a.label);
      assert.deepEqual(a.slides, a.slides.map((_, i) => ['group', slide, `${i + 1} ${of} ${p.slides}`, i !== 0]));
      assert.ok(a.pictures.every(([r, l]) => r === 'img' && l && l.length < 120), 'each picture: role img and a short name');
      assert.equal(new Set(a.pictures.map(([, l]) => l)).size, p.slides, 'each picture its own name');
      assert.ok(a.buttons.every(Boolean), 'every button has a name');
      assert.deepEqual(a.status, ['polite', ''], 'nothing announced on load');
      // The accessibility tree: the slide not shown and the words drawn in a picture are not read.
      const tree = (await t.send('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored);
      const names = tree.map((n) => n.name?.value ?? '');
      assert.ok(names.includes(a.titles[0]), 'the first slide is read');
      assert.ok(!names.includes(a.titles[1]), 'the second slide is not read while hidden');
      assert.ok(tree.some((n) => n.role?.value === 'image' && n.name?.value === a.pictures[0][1]), 'the picture is read by its name');
      const drawn = await t.run("[...document.querySelectorAll('.bc-feature-carousel--slide')[0].querySelectorAll('.bc-feature-art *')].filter((e) => !e.children.length).map((e) => e.textContent.trim()).filter((x) => x.length > 3).filter((x) => { const b = document.body.cloneNode(true); b.querySelectorAll('.bc-feature-art').forEach((e) => e.remove()); return !b.textContent.includes(x); })"); // only the words found nowhere else on the page
      assert.ok(drawn.length > 0 && drawn.every((w) => !tree.some((n) => n.role?.value === 'StaticText' && n.name?.value === w)), 'the words of the picture are not read');
      // The next arrow: the second slide is reachable, the first is not, the change is announced.
      await t.run("document.querySelector('.bc-feature-carousel--next').click()");
      await sleep(700);
      a = await t.run(axState);
      assert.deepEqual(a.slides.map((x) => x[3]), a.slides.map((_, i) => i !== 1));
      assert.equal(a.status[1], `2 ${of} ${p.slides}${lang === 'fr' ? '\u00a0: ' : ': '}${a.titles[1]}`);
      // The keyboard: Tab from the slides reaches the previous arrow, its outline shows.
      await t.run("document.querySelector('.bc-feature-carousel--track').focus()");
      await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      const f = await t.run("(() => { const e = document.activeElement; const c = getComputedStyle(e); return [e.className, c.outlineStyle, c.outlineWidth]; })()");
      assert.deepEqual(f, ['bc-feature-carousel--arrow bc-feature-carousel--prev', 'solid', '2px']);
    });

await check('reduced motion: the slide changes at once', async (t) => {
  await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await t.go(`/fr/${NO_ANALYTICS}`);
  await t.run("document.querySelector('.bc-feature-carousel--next').click()");
  const s = await t.run(state);
  assert.equal(s.left, s.width);
});
await check('without reduced motion, the slide glides', async (t) => {
  await t.go(`/fr/${NO_ANALYTICS}`);
  await t.run("document.querySelector('.bc-feature-carousel--next').click()");
  const s = await t.run(state);
  assert.ok(s.left < s.width, `${s.left}`);
});

await check('phone: no arrows, a swipe moves the slides and the dots follow, the dots under the illustration', async (t) => {
  for (const lang of LANGS) {
    await t.go(PAGES.compare[lang] + NO_ANALYTICS);
    assert.equal(await t.run("[...document.querySelectorAll('.bc-feature-carousel--arrow')].every((b) => getComputedStyle(b).display === 'none')"), true);
    await t.run("document.querySelector('.bc-feature-carousel--track').scrollIntoView({ block: 'center', behavior: 'instant' })");
    await sleep(200);
    const box = await t.run("(() => { const r = document.querySelector('.bc-feature-carousel--track').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()");
    for (const step of [1, 2]) {
      // A finger from the right of the track to its left.
      const y = Math.round(box.y + Math.min(box.h / 2, 300));
      const from = Math.round(box.x + box.w * 0.85);
      await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
      for (let k = 1; k <= 10; k++) {
        await t.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from - Math.round((box.w * 0.6 * k) / 10), y }] });
        await sleep(16);
      }
      await sleep(150); // no fling: the finger stops before it leaves
      await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(900);
      assert.equal((await t.run(state)).current, step, `${lang}: swipe ${step}`);
    }
    assert.equal(await t.run("(() => { const d = document.querySelector('.bc-feature-carousel--dots').getBoundingClientRect(), a = document.querySelector('.bc-feature-carousel--track').getBoundingClientRect(); return d.top >= a.bottom; })()"), true);
  }
}, [390, 844, 2, true]);

await check('comparison page: Benthic, Benthic+, Benthic Desktop; badges and button at the same height, centred', async (t) => {
  for (const lang of LANGS) {
    await t.go(PAGES.compare[lang] + NO_ANALYTICS);
    const r = await t.run(`(() => { const cards = [...document.querySelectorAll('.bc-compare-plan')];
      const box = (e) => e.getBoundingClientRect();
      const action = cards.map((c) => c.querySelector('.bc-store-badges, .bc-compare-plan--button'));
      const notes = cards.slice(1).map((c) => box(c.querySelector('.bc-compare-plan--note')).top);
      return { names: cards.map((c) => c.querySelector('.bc-compare-plan--name').textContent.trim()), tops: action.map((a) => Math.round(box(a).top)), notes,
        centred: cards.map((c, i) => { const a = action[i].matches('.bc-store-badges') ? [...action[i].children] : [action[i]]; const l = Math.min(...a.map((x) => box(x).left)), rr = Math.max(...a.map((x) => box(x).right)); const cb = box(c); return Math.abs((l - cb.left) - (cb.right - rr)) < 2; }) }; })()`);
    assert.deepEqual(r.names, ['Benthic', 'Benthic+', 'Benthic Desktop'], lang);
    assert.equal(new Set(r.tops).size, 1, `${lang}: ${r.tops}`);
    assert.ok(Math.abs(r.notes[0] - r.notes[1]) < 1, `${lang}: notes ${r.notes}`);
    assert.deepEqual(r.centred, [true, true, true], lang);
  }
});
await check('phone comparison page: Benthic, Benthic Desktop, Benthic+ (site-m-comparer)', async (t) => {
  await t.go(`/fr/comparer${NO_ANALYTICS}`);
  const names = await t.run("[...document.querySelectorAll('.bc-compare-plan')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((c) => c.querySelector('.bc-compare-plan--name').textContent.trim())");
  assert.deepEqual(names, ['Benthic', 'Benthic Desktop', 'Benthic+']);
}, [390, 844, 2, true]);
await check('home: the badges and « Découvrez Benthic Desktop » centred in their card', async (t) => {
  await t.go(`/fr/${NO_ANALYTICS}`);
  const r = await t.run(`[...document.querySelectorAll('.bc-plan-card')].map((c) => { const a = [...c.querySelector('.bc-plan-card--action').querySelectorAll('.bc-store-badges--link, .bc-site-button')]; const cb = c.getBoundingClientRect(); const l = Math.min(...a.map((x) => x.getBoundingClientRect().left)), rr = Math.max(...a.map((x) => x.getBoundingClientRect().right)); return [Math.abs((l - cb.left) - (cb.right - rr)) < 2, c.querySelector('.bc-site-button')?.textContent.trim()]; })`);
  assert.deepEqual(r.map(([c]) => c), [true, true, true]);
  assert.equal(r[2][1], 'Découvrez Benthic Desktop');
});

// --- The pictures ------------------------------------------------------------------------
const p = (f) => path.join(out, f);
const sep = (scale) => ['(', '-size', `${12 * scale}x10`, 'xc:#D0245E', ')'];
for (const [device, width, height, scale, prefix] of /** @type {const} */ ([['desktop', 1440, 900, 1, 'site-'], ['phone', 390, 844, 2, 'site-m-']])) {
  for (const [key, pg] of Object.entries(PAGES)) {
    // The whole page, beside its mock-up.
    const board = sizeOf(`${prefix}${pg.mockup}.dc.html`);
    let t = await newTab(board.w, board.h, scale, false);
    await t.go(`/docs/mockups/${prefix}${pg.mockup}.dc.html`);
    await t.shot(p(`${key}__${device}.mockup.png`), { x: 0, y: 0, width: board.w, height: board.h });
    await t.close();
    t = await newTab(width, height, scale);
    await t.go(pg.fr + NO_ANALYTICS);
    const h = await t.run('document.documentElement.scrollHeight');
    await t.shot(p(`${key}__${device}.site.png`), { x: 0, y: 0, width, height: h });
    await t.close();
    spawnSync('magick', [p(`${key}__${device}.mockup.png`), ...sep(scale), p(`${key}__${device}.site.png`), '-gravity', 'north', '-background', '#FFFFFF', '+append', p(`${key}__${device}.png`)]);
    // Every slide in each language, under the mock-up's strip.
    // The Benthic+ carousel's mock-up is two boards on a computer (task 2026-12-28-688): put side by side.
    const parts = [];
    for (const name of typeof pg.strip === 'string' ? [pg.strip] : pg.strip[device]) {
      const strip = sizeOf(`${prefix}${name}.dc.html`);
      t = await newTab(strip.w, strip.h, scale, false);
      await t.go(`/docs/mockups/${prefix}${name}.dc.html`);
      parts.push(p(`${key}-${name}__${device}.mockup.png`));
      await t.shot(parts[parts.length - 1], { x: 0, y: 0, width: strip.w, height: strip.h });
      await t.close();
    }
    spawnSync('magick', [...parts, '+append', p(`${key}-slides__${device}.mockup.png`)]);
    const rows = [];
    for (const lang of LANGS) {
      // A window taller than the carousel: the picture is taken without resizing it, which would move the slides back.
      t = await newTab(width, 1600, scale);
      await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await t.go(pg[lang] + NO_ANALYTICS);
      await t.run("document.querySelector('[data-carousel]').scrollIntoView({ block: 'start', behavior: 'instant' })");
      await sleep(200);
      const r = await t.run("(() => { const b = document.querySelector('[data-carousel]').getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, w: b.width, h: b.height }; })()");
      const files = [];
      for (let k = 0; k < pg.slides; k++) {
        await t.run(`document.querySelectorAll('.bc-feature-carousel--dot')[${k}].click()`);
        await sleep(200);
        const f = p(`${key}-${lang}-${k + 1}__${device}.site.png`);
        await t.shot(f, { x: r.x, y: r.y, width: r.w, height: r.h }, false);
        files.push(f);
      }
      await t.close();
      const row = p(`${key}-${lang}__${device}.row.png`);
      spawnSync('magick', [...files.flatMap((f) => [f, '(', '-size', '2x10', 'xc:#E3E1DC', ')']), '+append', row]);
      rows.push(row);
    }
    spawnSync('magick', [p(`${key}-slides__${device}.mockup.png`), '(', '-size', `10x${12 * scale}`, 'xc:#D0245E', ')', ...rows, '-gravity', 'west', '-background', '#FFFFFF', '-append', p(`${key}-slides__${device}.png`)]);
    console.log(`     pictures: ${key}, ${device}`);
  }
}
chrome.kill();
console.log(`pictures in ${out}`);
process.exitCode = failed ? 1 : 0;
