// SPDX-License-Identifier: GPL-2.0
// Mock-up and app side by side (AGENTS.md, « The mock-ups come first »).
//
//   node tests/visual/compare.mjs --list tests/visual/settings.json [--only <text>[,<text>…]] [--out <folder>]
//   node tests/visual/compare.mjs --mockup docs/mockups/reglages-unites-android.dc.html [--frame 0] \
//        --route /settings/units --device phone|iphone|tablet|tablet-portrait|ipad|desktop [--out <folder>]
//
// For each entry it renders one frame of a mock-up board (a .dc.html file of docs/mockups*) in Chrome, the app at the
// same CSS size on the device asked, and writes three PNGs to the output folder (outside the repository by default,
// <tmp>/bc-visual):
//   <name>__<device>.mockup.png   the frame of the mock-up, cropped to it;
//   <name>__<device>.app.png      the app;
//   <name>__<device>.png          both side by side, the mock-up on the left;
// and index.html, which shows every side-by-side image with its name and its score. The score is the share of pixels
// that differ by more than 10 % (ImageMagick 7, `magick compare -metric AE -fuzz 10%`): a hint, never the decision.
//
// Frames: the top-level elements of the board (children of <x-dc> or <body>) with a width and a height in pixels in
// their inline style; `frame` is the index among them (0 by default). The app's viewport is the frame's size: a phone
// frame taller than 844 px (a page drawn scrolled) gives a taller phone. The mock-ups' fonts (« /_blob/<hash> ») are
// served from docs/brand/fonts by weight. The system bars a mock-up draws are given to the app too: the status bar as
// --f7-safe-area-top (32 px Android phone, 54 iPhone, 24 tablets); the desktop window's title bar is the app's,
// with the system's three buttons drawn over it
// (macOS: the 24 px menu bar, and the window's buttons drawn over the app where the system draws them, desktop/windows.cjs). In Git Bash, set MSYS_NO_PATHCONV=1 so that --route /settings/… stays a route.
//
// The app runs as tests/e2e/navigation.mjs runs it (it is imported for its harness: the development server on
// BC_E2E_PORT, the core host BENTHIC_HOST, the sample logbook, Chrome).
//
// A list file is a JSON array of entries:
//   { "name"?: "…", "mockup": "docs/…dc.html", "frame"?: 0, "route": "/settings/units", "device": "phone",
//     "theme"?: "md"|"ios", "plus"?: true, "setup"?: [step…], "skip"?: "why", "note"?: "…", "category"?: "units",
//     "chrome"?: 36, "frameStyle"?: "width: 980px", "platform"?: "darwin", "query"?: "profile-window", "access"?: { "noLogbook"?: true, "signedIn"?: true, "granted"?: true, "plan"?: "bureau" }, "crop"?: { "selector": "…", "text"?: "<regex>", "top"?: 16 },
//     "window"?: { "top": 1360, "height": 800 }, "animationsAt"?: 2000, "overlays"?: true, "initScript"?: "<script>", "frameWidth"?: true }
// Steps, run in order after the route is open (each waits a little after itself):
//   { "click": "<selector>", "text"?: "<regex>" }   clicks the first visible match (whose text matches);
//   { "eval": "<expression>" }                      runs in the page (awaited);
//   { "navigate": "<path>" }                        the router of the view on screen;
//   { "detail": "<path>" }                          the Account view's detail pane (tablet Réglages);
//   { "scroll": "<selector>", "y": 400 }            scrolls an element (the current page's content by default);
//   { "wait": 500 }.
// With "direct": true only the steps run. Without setup: phone and iPhone open the route over the current section; tablet and iPad open Réglages and put the
// route in its detail pane; the desktop opens Réglages and clicks the category `category` (an entry field).
// `animationsAt`: a screen that animates as it appears is caught on both sides at the
// same moment: every CSS animation and every SVG animation of the page is paused that many ms after its start, so a still
// capture shows the same frame of the sequence in the mock-up and in the app (keep the setup's waits short: an animation
// that ended before the pause is no longer listed).
// `overlays`: a board whose dialog, sheet or alert is drawn after the frame with position: fixed (centred on the board's
// page, so outside the frame): those elements are moved into the frame, which becomes their containing block.
// `initScript` runs in the page before the app (a fixed clock, for example: tests/visual/flight-banner-683.json).
// `initScript` runs in the page before the app (a fixed clock, for example: tests/visual/flight-banner-683.json).
// `frameWidth`: the app runs at the frame's width instead of the device's (a tablet board drawn wider than 1280 px, task 2026-12-30-694).
// `access` puts the desktop app in a state of its right and plan (the options of tests/e2e/navigation.mjs openTab, task 483).

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { MAC_WINDOW } = createRequire(import.meta.url)('../../desktop/windows.cjs');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const out = path.resolve(opt('out') ?? path.join(tmpdir(), 'bc-visual'));
const only = opt('only');

/**
 * Runs in the page: pauses every CSS animation `ms` after its start, and every SVG animation (SMIL) `ms` after it began.
 * @param {number} ms
 */
function freezeAnimations(ms) {
  for (const a of document.getAnimations()) {
    a.pause();
    a.currentTime = ms;
  }
  for (const svg of document.querySelectorAll('svg')) {
    const animate = svg.querySelector('animate, animateTransform, animateMotion, set');
    if (!animate || svg.ownerSVGElement) continue;
    let start = 0;
    try {
      start = /** @type {any} */ (animate).getStartTime();
    } catch {}
    svg.pauseAnimations();
    svg.setCurrentTime(start + ms / 1000);
  }
  return 1;
}

/** @typedef {{ name?: string, mockup: string, frame?: number, route: string, device: string, theme?: string, plus?: boolean, setup?: any[], skip?: string, note?: string, category?: string, chrome?: number, frameStyle?: string, platform?: string, query?: string, access?: Record<string, any>, crop?: { selector: string, text?: string, top?: number }, direct?: boolean, window?: { top?: number, height: number }, animationsAt?: number, overlays?: boolean, frameWidth?: boolean }} Entry */
/** @type {Entry[]} */
let entries;
if (opt('list')) entries = JSON.parse(readFileSync(path.resolve(opt('list')), 'utf8'));
else if (opt('mockup') && opt('route')) entries = [{ mockup: opt('mockup'), frame: Number(opt('frame') ?? 0), route: opt('route'), device: opt('device') ?? 'phone', theme: opt('theme') }];
else {
  console.log('usage: node tests/visual/compare.mjs --list <file.json> [--only <text>] [--out <folder>]\n   or: node tests/visual/compare.mjs --mockup <file.dc.html> --route <path> [--device phone] [--frame 0] [--out <folder>]');
  process.exit(2);
}
const nameOf = (/** @type {Entry} */ e) => e.name ?? `${path.basename(e.mockup).replace(/\.dc\.html$/, '')}${e.frame ? `-${e.frame}` : ''}`;
// --only: one or several texts, comma separated; an entry is kept when its « <name>__<device> » contains one of them.
entries = entries.filter((e) => !e.skip && (!only || only.split(',').some((o) => `${nameOf(e)}__${e.device}`.includes(o))));

const DEVICES = {
  phone: { width: 390, height: 844, theme: 'md', mobile: true, desktop: false, scale: 2, inset: 32 },
  iphone: { width: 390, height: 844, theme: 'ios', mobile: true, desktop: false, scale: 2, inset: 54 },
  // An iPhone with a home button (SE, 375x667, 20 px status bar) and a small Android phone (360x640) (task 2026-12-10-569).
  'iphone-se': { width: 375, height: 667, theme: 'ios', mobile: true, desktop: false, scale: 2, inset: 20 },
  'phone-360': { width: 360, height: 640, theme: 'md', mobile: true, desktop: false, scale: 2, inset: 32 },
  // Phones held sideways, status bar hidden (task 2026-12-18-626: the profile full screen).
  'phone-landscape': { width: 844, height: 390, theme: 'md', mobile: true, desktop: false, scale: 2, inset: 0 },
  'iphone-landscape': { width: 852, height: 393, theme: 'ios', mobile: true, desktop: false, scale: 2, inset: 0 },
  tablet: { width: 1280, height: 800, theme: 'md', mobile: false, desktop: false, scale: 1, inset: 24 },
  'tablet-portrait': { width: 800, height: 1280, theme: 'md', mobile: false, desktop: false, scale: 1, inset: 24 },
  ipad: { width: 1180, height: 820, theme: 'ios', mobile: false, desktop: false, scale: 1, inset: 24 },
  desktop: { width: 1440, height: 900, theme: 'md', mobile: false, desktop: true, scale: 1, inset: 0 },
};

// --- The mock-ups, served with their fonts ------------------------------------------------------------------------

const fonts = path.join(root, 'docs/brand/fonts');
/** @type {Map<string, string>} the font file of each « /_blob/<hash> » met in a served mock-up */
const blobs = new Map();
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const blob = url.match(/^\/_blob\/([0-9a-f]+)/)?.[1];
  const file = blob ? blobs.get(blob) : path.join(root, url);
  if (!file || !file.startsWith(root) || !existsSync(file)) {
    res.statusCode = 404;
    res.end();
    return;
  }
  let body = readFileSync(file);
  if (file.endsWith('.html')) {
    // Each @font-face rule names its weight and its blob: the blob is answered with the font file of that weight.
    for (const m of body.toString('utf8').matchAll(/@font-face\{([^}]*)\}/g)) {
      const hash = m[1].match(/_blob\/([0-9a-f]+)/)?.[1];
      const weight = m[1].match(/font-weight:\s*(\d+)/)?.[1] ?? '400';
      if (!hash) continue;
      blobs.set(hash, /outfit/i.test(m[1]) ? path.join(fonts, 'outfit-latin-variable.woff2') : path.join(fonts, `source-sans-3-latin-${weight}-normal.woff2`));
    }
  }
  res.setHeader('Content-Type', file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  res.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const mockupBase = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;

// --- The app ------------------------------------------------------------------------------------------------------

// A build given to users has no debug overlay: neither do the pictures (app/.env.local may switch them on).
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
const harness = await import('../e2e/navigation.mjs');
const { blankTab, openTab, openPlusTab, sleep, cleanup } = harness;

/** The frames of a board, measured in the page: { x, y, width, height } of each. */
function framesOf() {
  const host = document.querySelector('x-dc') ?? document.body;
  return [...host.children]
    .filter((el) => !/^(HELMET|SCRIPT|STYLE)$/.test(el.tagName) && /width:\s*\d+px/.test(el.getAttribute('style') ?? '') && /height:\s*\d+px/.test(el.getAttribute('style') ?? ''))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, width: Math.round(r.width), height: Math.round(r.height) };
    });
}

/** @param {any} tab @param {string} file @param {{ x: number, y: number, width: number, height: number }} clip @param {number} scale */
async function capture(tab, file, clip, scale, beyond = false) {
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 }, captureBeyondViewport: beyond });
  writeFileSync(file, Buffer.from(data, 'base64'));
  void scale;
}

/** Renders the mock-up; resolves with the frame's size. */
async function renderMockup(/** @type {Entry} */ e, /** @type {string} */ file, /** @type {number} */ scale) {
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 2000, height: 1200, deviceScaleFactor: scale, mobile: false });
    await tab.send('Page.navigate', { url: `${mockupBase}/${e.mockup.replace(/\\/g, '/')}` });
    for (let i = 0; i < 50 && !(await tab.run(() => document.readyState === 'complete').catch(() => false)); i++) await sleep(100);
    await tab.run(() => document.fonts.ready.then(() => true));
    if (e.animationsAt != null) await tab.run(freezeAnimations, e.animationsAt);
    await sleep(200);
    if (e.overlays) {
      await tab.run((index) => {
        const host = document.querySelector('x-dc') ?? document.body;
        const tops = [...host.children].filter((el) => !/^(HELMET|SCRIPT|STYLE)$/.test(el.tagName) && /width:\s*\d+px/.test(el.getAttribute('style') ?? '') && /height:\s*\d+px/.test(el.getAttribute('style') ?? ''));
        const frame = /** @type {HTMLElement} */ (tops[index]);
        frame.style.transform = 'translateZ(0)';
        for (const el of [...host.children]) if (el !== frame && !tops.includes(el) && getComputedStyle(el).position === 'fixed') frame.appendChild(el);
        return 1;
      }, e.frame ?? 0);
      await sleep(100);
    }
    // `frameStyle`: a frame drawn inside another (the Mac's separate settings window over its main window), found by a
    // text of its inline style.
    const frames = e.frameStyle
      ? await tab.run((text) => [...document.querySelectorAll('[style]')].filter((el) => (el.getAttribute('style') ?? '').includes(text)).map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: Math.round(r.width), height: Math.round(r.height) };
        }), e.frameStyle)
      : await tab.run(framesOf);
    let frame = frames[e.frame ?? 0];
    if (!frame) throw new Error(`${e.mockup}: no frame ${e.frame ?? 0} (${frames.length} found)`);
    // `window`: a board drawn taller than the screen (a page shown whole): only the band [top, top + height] is compared,
    // and the app runs at that height (scroll it with a step to reach the same band).
    if (e.window) frame = { ...frame, y: frame.y + (e.window.top ?? 0), height: e.window.height };
    await tab.send('Emulation.setDeviceMetricsOverride', { width: Math.max(2000, Math.ceil(frame.x + frame.width)), height: Math.ceil(frame.y + frame.height), deviceScaleFactor: scale, mobile: false });
    await sleep(200);
    await capture(tab, file, frame, scale);
    return frame;
  } finally {
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
}

/** Runs the setup steps of an entry in the app. */
async function setUp(tab, /** @type {Entry} */ e, device) {
  const go = (p) => tab.run(async (p) => { (await import('/src/lib/navigation.svelte.js')).openOver(p); return 1; }, p);
  // `direct`: the steps alone open the screen (a page reached from another section, as the planner's settings).
  if (e.direct) {
    // nothing before the steps
  } else if (device === 'tablet' || device === 'tablet-portrait' || device === 'ipad') {
    await go('/settings/');
    await sleep(900);
    if (e.route !== '/settings/') {
      if (/^\/settings\/[a-z]+$/.test(e.route)) await tab.run((p) => { document.querySelector('#view-account').f7View.router.navigate(p, { reloadDetail: true }); return 1; }, e.route);
      else await go(e.route);
    }
  } else if (device === 'desktop') {
    await go('/settings/');
    await sleep(900);
    if (e.category) await tab.run((c) => { /** @type {HTMLElement} */ (document.querySelector(`.bc-desktop-settings--category[data-category="${c}"]`))?.click(); return 1; }, e.category);
    if (e.route !== '/settings/') await go(e.route);
  } else await go(e.route);
  await sleep(1000);
  for (const step of e.setup ?? []) {
    if (process.env.BC_VISUAL_DEBUG) console.log(`  step ${JSON.stringify(step)}`);
    if (step.click) {
      const ok = await tab.run((sel, text) => {
        const re = text ? new RegExp(text) : null;
        const el = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length && (!re || re.test(n.textContent ?? '')));
        /** @type {HTMLElement|undefined} */ (el)?.click();
        return !!el;
      }, step.click, step.text ?? '');
      if (!ok) console.log(`  setup: nothing to click for ${step.click}${step.text ? ` (${step.text})` : ''}`);
    } else if (step.eval) {
      const value = await tab.run(new Function(`return (async () => (${step.eval}))()`));
      if (process.env.BC_VISUAL_DEBUG) console.log(`  = ${JSON.stringify(value)}`);
    }
    else if (step.navigate) await tab.run((p) => { document.querySelector('.views > .view.tab-active').f7View.router.navigate(p); return 1; }, step.navigate);
    else if (step.detail) await tab.run((p) => { document.querySelector('#view-account').f7View.router.navigate(p, { reloadDetail: true }); return 1; }, step.detail);
    else if (step.scroll !== undefined || step.y !== undefined) {
      await tab.run((sel, y) => {
        const el = sel ? document.querySelector(sel) : [...document.querySelectorAll('.page-current .page-content')].pop();
        if (el) el.scrollTop = y;
        return 1;
      }, step.scroll ?? '', step.y ?? 0);
    }
    await sleep(step.wait ?? 600);
  }
  // Nothing moving when the picture is taken.
  await tab.run(() => document.fonts.ready.then(() => 1));
  await sleep(400);
}

/** The share of pixels that differ by more than 10 %, or null when magick is missing. */
function score(a, b) {
  const r = spawnSync('magick', ['compare', '-metric', 'AE', '-fuzz', '10%', a, b, 'null:'], { encoding: 'utf8' });
  const n = Number(String(r.stderr).trim().split(/\s/)[0]);
  if (!Number.isFinite(n)) return null;
  const size = spawnSync('magick', ['identify', '-format', '%w %h', a], { encoding: 'utf8' }).stdout.split(' ').map(Number);
  return n / (size[0] * size[1]);
}

/** The Mac's three window buttons, as the system draws them over the app: 12 px discs, 20 px apart, in 14 x 16 px buttons. */
function drawWindowButtons(/** @type {{ x: number, y: number }} */ at) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:${at.x + 1}px;top:${at.y + 2}px;z-index:2147483647;display:flex;gap:8px;pointer-events:none`;
  for (const c of ['#FF5F57', '#FEBC2E', '#28C840']) el.insertAdjacentHTML('beforeend', `<span style="width:12px;height:12px;border-radius:6px;background:${c}"></span>`);
  document.documentElement.append(el);
  return 1;
}

/** Réduire, Agrandir and Fermer, as Windows draws them over the app's title bar (`titleBarOverlay`, desktop/windows.cjs): 46 x 36 px each. */
function drawCaptionButtons() {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;right:0;top:0;height:36px;z-index:2147483647;display:flex;pointer-events:none;color:${getComputedStyle(document.body).color}`;
  for (const d of ['M0 5.5h10', 'M.5 .5h9v9h-9z', 'M0 0l10 10M10 0L0 10'])
    el.insertAdjacentHTML('beforeend', `<svg width="46" height="36" viewBox="-18 -13 46 36" fill="none" stroke="currentColor"><path d="${d}"/></svg>`);
  document.documentElement.append(el);
  return 1;
}

mkdirSync(out, { recursive: true });
// A first tab warms the development server: the dependencies it optimises on first sight would otherwise reload the
// first entry's page halfway (« Failed to fetch dynamically imported module »).
{
  const warm = await openTab(390, 844, true, false, false, { theme: 'md' });
  await warm.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/settings/'); return 1; }).catch(() => {});
  await sleep(2500);
  await warm.send('Page.close').catch(() => {});
  warm.ws.close();
}
/** @type {{ name: string, device: string, file: string, score: number|null, note?: string, error?: string }[]} */
const results = [];
for (const e of entries) {
  const d = DEVICES[e.device];
  if (!d) throw new Error(`unknown device ${e.device}`);
  const base = `${nameOf(e)}__${e.device}`;
  const files = { mockup: path.join(out, `${base}.mockup.png`), app: path.join(out, `${base}.app.png`), side: path.join(out, `${base}.png`) };
  try {
    const frame = await renderMockup(e, files.mockup, d.scale);
    const width = e.frameWidth || d.desktop || d.width === frame.width ? frame.width : d.width;
    // A frame that draws only a part of a screen (a row and its menu, a dialog alone): the app runs at its usual height
    // and the picture is cut around `crop.selector`, `crop.top` px above it, as high as the frame.
    // The title bar a Windows mock-up draws is the app's own (task 2026-12-14-601); only the system's three buttons are drawn here.
    // A side window (query « …-window ») keeps the system's: the app gets the rest of the frame, under a blank bar of 36 px.
    // On the Mac, the 24 px of the system's menu bar; the window has no title bar.
    const macWindow = e.platform === 'darwin' && !/-window/.test(e.query ?? '');
    const sideWindow = d.desktop && /-window/.test(e.query ?? '');
    const chrome = e.chrome ?? (macWindow ? 24 : sideWindow ? 36 : 0);
    const height = e.crop ? Math.max(d.height, frame.height) : frame.height - chrome;
    const open = e.plus ? openPlusTab : openTab;
    const tab = await open(width, height, d.mobile, false, d.desktop, { theme: e.theme ?? d.theme, scale: d.scale, platform: e.platform, query: e.query, access: e.access, initScript: e.initScript });
    try {
      // The system bars a mock-up draws (status bar): the same room at the top of the app.
      // --bc-safe-top too: the app's own panes (the profile's, ProfileFrame) read it, as on the device where both are the same.
      if (d.inset) await tab.run((px) => { document.documentElement.style.setProperty('--f7-safe-area-top', `${px}px`); document.documentElement.style.setProperty('--bc-safe-top', `${px}px`); return 1; }, d.inset);
      await setUp(tab, e, e.device);
      if (e.animationsAt != null) await tab.run(freezeAnimations, e.animationsAt);
      if (macWindow) await tab.run(drawWindowButtons, MAC_WINDOW.trafficLightPosition);
      else if (d.desktop && !sideWindow) await tab.run(drawCaptionButtons);
      let y = 0;
      if (e.crop) {
        y = await tab.run((sel, text, top) => {
          const re = text ? new RegExp(text) : null;
          const el = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length && (!re || re.test(n.textContent ?? '')));
          return el ? Math.max(0, el.getBoundingClientRect().top - top) : -1;
        }, e.crop.selector, e.crop.text ?? '', e.crop.top ?? 0);
        if (y < 0) throw new Error(`nothing to crop around: ${e.crop.selector}`);
        y = Math.min(y, height - frame.height);
      }
      const where = await tab.run(() => [...document.querySelectorAll('.view.tab-active')].map((v) => `${v.id}:${v.f7View?.router?.currentRoute?.url ?? ''}`).join(' '));
      if (process.env.BC_VISUAL_DEBUG) console.log(`  ${where}${tab.logs.length ? `\n  errors: ${tab.logs.join(' | ')}` : ''}`);
      await capture(tab, files.app, { x: 0, y, width, height: frame.height - (e.crop ? 0 : chrome) }, d.scale);
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
    if (chrome && !e.crop) spawnSync('magick', [files.app, '-background', '#ECEAE4', '-gravity', 'north', '-splice', `0x${chrome * d.scale}`, files.app]);
    // Side by side, a 12 px gutter between them; the mock-up on the left.
    const h = frame.height * d.scale;
    spawnSync('magick', [files.mockup, '(', '-size', `${12 * d.scale}x${h}`, 'xc:#D0245E', ')', files.app, '-background', '#FFFFFF', '-gravity', 'north', '+append', files.side]);
    const s = width === frame.width ? score(files.mockup, files.app) : null;
    results.push({ name: nameOf(e), device: e.device, file: path.basename(files.side), score: s, note: e.note });
    console.log(`  ${base.padEnd(60)} ${s === null ? '   -' : `${(s * 100).toFixed(1).padStart(5)} %`}`);
  } catch (err) {
    results.push({ name: nameOf(e), device: e.device, file: '', score: null, error: String(err?.message ?? err) });
    console.log(`  ${base.padEnd(60)} ERROR ${err?.message ?? err}`);
  }
}

// index.html shows every picture of the folder: this run's, and those of earlier runs (--only) kept in results.json.
const kept = path.join(out, 'results.json');
/** @type {typeof results} */
let all = [];
try { all = JSON.parse(readFileSync(kept, 'utf8')); } catch {}
for (const r of results) {
  const i = all.findIndex((o) => o.name === r.name && o.device === r.device);
  if (i >= 0) all[i] = r;
  else all.push(r);
}
writeFileSync(kept, JSON.stringify(all, null, 1));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
writeFileSync(
  path.join(out, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Mock-up and app</title>
<style>body{font:14px system-ui;margin:16px;background:#F5F4F0}figure{margin:0 0 32px}figcaption{font-weight:600;margin:0 0 6px}img{max-width:100%;max-height:90vh;border:1px solid #C8C6BF;background:#fff}.s{font-weight:400;color:#555}</style>
<p>Mock-up on the left, app on the right. Score: share of pixels that differ by more than 10 % (a hint, not the decision).</p>
${all.map((r) => `<figure><figcaption>${esc(r.name)} · ${esc(r.device)} <span class="s">${r.score === null ? '' : `${(r.score * 100).toFixed(1)} %`}${r.note ? ` · ${esc(r.note)}` : ''}${r.error ? ` · error: ${esc(r.error)}` : ''}</span></figcaption>${r.file ? `<img src="${esc(r.file)}" loading="lazy">` : ''}</figure>`).join('\n')}
`,
);
console.log(`\n${results.length} frame(s), ${results.filter((r) => r.error).length} error(s): ${out}`);
server.close();
cleanup();
setTimeout(() => process.exit(results.some((r) => r.error) ? 1 : 0), 300);
