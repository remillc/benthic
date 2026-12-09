// SPDX-License-Identifier: GPL-2.0
// The Google Play listing's graphics of Benthic Dive Log (app.benthicdivelog), made from the real app, in English and French.
//
//   node site/screenshots/store.mjs [--lang en,fr] [--only icon|feature|phone|tablet]
//
// It writes into build/store/ (not in git):
//   - icon-512.png                 512 × 512, 32-bit PNG, square full bleed (Google applies its own mask), from
//                                  docs/brand/benthic-icon-light-fullbleed.svg;
//   - feature-<lang>.png           1024 × 500, no transparency: the logo, the name and the site's headline, rendered from a
//                                  small HTML page in headless Chrome (the theme's ink, white and ocean-night blue);
//   - phone-<lang>-<n>.png         1236 × 2472 (412 × 824 CSS pixels at 3, ratio 2:1), the Android phone look (Material):
//                                  1 the logbook, 2 a dive's details with its profile (« Lock 23 »), 3 the statistics,
//                                  4 the planner's result (30 m for 30 min on air), 5 the gas tools (best mix);
//   - tablet7-<lang>-<n>.png       1920 × 1200 (1280 × 800 dp at 1.5), and tablet10-<lang>-<n>.png 2560 × 1600 (the same
//                                  1280 × 800 dp at 2), the Android tablet look with two panes (from 840 × 680 dp, so not
//                                  960 × 600): 1 the logbook with a dive's details beside it, 2 the statistics with the
//                                  « dives per year » chart in the pane, 3 the planner (30 m for 30 min on air) and its result.
// Google's rules: each side 320–3840 px, the long side at most twice the short one, each file under 8 MB (printed).
//
// It runs the app as tests/e2e/navigation.mjs runs it (imported for its harness: the development server, the core host
// BENTHIC_HOST of the desktop build holding the sample logbook, Chrome, CHROME; see that file), without the development
// switches of app/.env.local (route badge, performance overlay, development accounts), like site/screenshots/capture.mjs.
// In a worktree, run tools/dev/worktree-setup.sh and `npm ci` in app/ first. ImageMagick 7 (`magick`) checks the sizes
// and flattens the feature graphic. No map screen: CDP screenshots do not render the WebGL maps.

import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const langs = (opt('lang') ?? 'en,fr').split(',');
const only = opt('only');
const want = (part) => !only || only === part;
const outDir = path.join(root, 'build', 'store');
mkdirSync(outDir, { recursive: true });

const PHONE = { width: 412, height: 824, scale: 3 };
const TABLETS = [
  { name: 'tablet7', width: 1280, height: 800, scale: 1.5 },
  { name: 'tablet10', width: 1280, height: 800, scale: 2 },
];
/** The site's headline, per language (site/build.mjs). */
const HEADLINE = {
  en: 'Your dive log, on all your devices.',
  fr: 'Votre carnet de plongée, sur tous vos appareils.',
};
const FONT_STACK = "'Source Sans 3', Roboto, system-ui, sans-serif";

// A picture given to the store has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
// The sample logbook plus one dive made for the store: a decompression dive on the Kinghorn wreck, the newest of the
// logbook, so that its profile shows the temperature, the tissues and the ceiling. The shipped sample is unchanged.
process.env.BENTHIC_SAMPLE = storeLogbook();
const { openTab, blankTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  if (want('icon')) await icon();
  for (const lang of want('feature') ? langs : []) await feature(lang);
  for (const lang of want('phone') ? langs : []) await phone(lang);
  for (const lang of want('tablet') ? langs : []) for (const t of TABLETS) await tablet(lang, t);
} finally {
  cleanup();
}
process.exit(0);

// --- The pictures -------------------------------------------------------------------------------------------------

/** icon-512.png: the Benthic logo, the wave on a round badge (docs/brand/benthic-logo-1024.png), at 512 px, as a
 * 32-bit PNG (RGBA) with its transparent corners. */
async function icon() {
  const file = path.join(outDir, 'icon-512.png');
  magick([path.join(root, 'docs/brand/benthic-logo-1024.png'), '-filter', 'Lanczos', '-resize', '512x512', '-strip', 'PNG32:' + file]);
  report(file);
}

/** feature-<lang>.png: 1024 × 500, rendered from an HTML page, flattened (no alpha). */
async function feature(lang) {
  const file = await render(`feature-${lang}`, 1024, 500, featureHtml(lang));
  magick([file, '-background', '#FFFFFF', '-alpha', 'remove', '-alpha', 'off', '-strip', 'PNG24:' + file]);
  report(file);
}

/** Draws an HTML page in headless Chrome at width × height CSS pixels (scale 1) into build/store/<name>.png. */
async function render(name, width, height, html) {
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const page = path.join(tmpdir(), `bc-store-${name}.html`);
    writeFileSync(page, html);
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
    rmSync(page);
    const file = path.join(outDir, `${name}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  } finally {
    tab.ws.close();
  }
}

/** The feature graphic's page: the blue band of the app's header with its light rays, the icon, the name and the headline. */
function featureHtml(lang) {
  const iconSvg = readFileSync(path.join(root, 'docs/brand/benthic-icon-light-fullbleed.svg'), 'utf8');
  const font = pathToFileURL(path.join(root, 'docs/brand/fonts')).href;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><style>
${fontFaces(font)}
html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
/* The site's hero (site/site.css, --bc-hero): the brand's ocean-night blue. */
body { background: linear-gradient(180deg, #2A6FB0 0%, #1F5C99 30%, #0C3866 100%); color: #FFFFFF; font-family: ${FONT_STACK}; display: flex; align-items: center; justify-content: center; position: relative; }
/* The site's light rays (site/build.mjs, HELP_RAYS; site/site.css, .bc-help-contact--rays): the app's drawing scaled by
   the width / 390 from the top left, the sun far beyond the top right corner, blurred 2 px, fading out at 65 %. */
.bc-store-feature--rays { position: absolute; inset: 0; width: 100%; height: 100%; filter: blur(2px); mask-image: linear-gradient(180deg, #000 0, transparent 65%); }
.bc-store-feature { display: flex; align-items: center; gap: 48px; padding: 0 96px; position: relative; }
.bc-store-feature--icon { width: 168px; height: 168px; border-radius: 38px; overflow: hidden; flex: none; box-shadow: 0 0 0 2px rgba(255,255,255,.14); }
.bc-store-feature--icon svg { width: 100%; height: 100%; display: block; }
.bc-store-feature--name { font-family: 'Outfit', ${FONT_STACK}; font-size: 72px; font-weight: 600; letter-spacing: -0.5px; margin: 0 0 14px; line-height: 1; }
.bc-store-feature--headline { font-size: 32px; font-weight: 400; line-height: 1.25; margin: 0; max-width: 560px; color: #E3ECF6; }
</style></head><body>${rays()}<div class="bc-store-feature">
<div class="bc-store-feature--icon">${iconSvg}</div>
<div><p class="bc-store-feature--name">Benthic</p><p class="bc-store-feature--headline">${HEADLINE[lang]}</p></div>
</div></body></html>`;
}
/** The rays, copied from site/build.mjs (HELP_RAYS). */
function rays() { return '<svg class="bc-store-feature--rays" aria-hidden="true" viewBox="0 0 390 1000" preserveAspectRatio="xMinYMin slice"><g fill="#fff"><polygon points="760,-900 -414,1000 -591.6,1000" fill-opacity="0.05"/><polygon points="760,-900 -190,1000 -290.4,1000" fill-opacity="0.045"/><polygon points="760,-900 72.6,1000 -112.8,1000" fill-opacity="0.06"/><polygon points="760,-900 188.5,1000 10.8,1000" fill-opacity="0.05"/></g></svg>'; }
/** The brand's fonts (docs/brand/fonts): Outfit for the wordmark, Source Sans 3 for the text. @param {string} base */
function fontFaces(base) {
  return `@font-face { font-family: 'Outfit'; font-weight: 100 900; src: url('${base}/outfit-latin-variable.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400; src: url('${base}/source-sans-3-latin-400-normal.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 600; src: url('${base}/source-sans-3-latin-600-normal.woff2') format('woff2'); }`;
}

/** phone-<lang>-<n>.png: five screens of the Android phone look. */
async function phone(lang) {
  const { width, height, scale } = PHONE;
  const tab = await openTab(width, height, true, false, false, { theme: 'md', scale });
  const save = (n) => capture(tab, `phone-${lang}-${n}`, width, height);
  try {
    await setLanguage(tab, lang);
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row--link').length > 3);
    await sleep(800);
    await save(1);
    await openDive(tab);
    await save(2);
    await backToList(tab);
    await toTab(tab, 'statistics');
    await save(3);
    await toPlanner(tab, true);
    await save(4);
    await toGasTool(tab);
    await save(5);
  } finally {
    tab.ws.close();
  }
}

/** tablet<size>-<lang>-<n>.png: three screens of the Android tablet look. */
async function tablet(lang, { name, width, height, scale }) {
  const tab = await openTab(width, height, false, false, false, { theme: 'md', scale });
  const save = (n) => capture(tab, `${name}-${lang}-${n}`, width, height);
  try {
    await setLanguage(tab, lang);
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row--link').length > 3);
    await openDive(tab);
    await save(1);
    await toTab(tab, 'statistics');
    await openChart(tab);
    await save(2);
    await toPlanner(tab);
    await save(3);
  } finally {
    tab.ws.close();
  }
}

// --- The store's logbook -----------------------------------------------------------------------------------------

/** Writes the sample logbook with the Kinghorn dive added, in the temporary folder, and returns its path. */
function storeLogbook() {
  const sample = readFileSync(path.join(root, 'core/sample/SampleLogbook.ssrf'), 'utf8');
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} min`;
  // The depth (m) at each turn of the dive: descent to the bow, along the deck, the stern, then the stops.
  const END = 2280; // 38 min: with the core's padding after the surface the axis ends at 40 min, so the profile fills the width.
  const plan = [[0, 0], [150, 24], [240, 27.4], [540, 28.6], [900, 26.8], [1260, 28.1], [1500, 25.2], [1620, 21],
    [1740, 12], [1800, 6], [1980, 6], [2010, 3], [2220, 3], [END, 0]];
  const at = (t) => {
    const i = plan.findIndex(([pt]) => pt >= t);
    if (i <= 0) return plan[Math.max(0, i)][1];
    const [t0, d0] = plan[i - 1], [t1, d1] = plan[i];
    return d0 + ((d1 - d0) * (t - t0)) / (t1 - t0);
  };
  let seed = 41;
  const wobble = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 0.5;
  let samples = '';
  let temp = 23;
  let sum = 0;
  let max = 0;
  for (let t = 0; t <= END; t += 10) {
    const depth = t === 0 || t === END ? 0 : Math.max(0, at(t) + (at(t) > 4 && at(t) < 22 ? 0 : wobble()));
    // The St. Lawrence in August: 23 °C at the surface, 20.5 °C on the wreck, read by a sensor that lags (3 min).
    temp += (23 - Math.min(2.5, depth * 0.09) - temp) * (10 / 180);
    sum += depth;
    max = Math.max(max, depth);
    samples += `  <sample time='${mmss(t)}' depth='${depth.toFixed(2)} m'${t % 60 === 0 ? ` temp='${temp.toFixed(1)} C'` : ''} />\n`;
  }
  const dive = `<dive number='41' divesiteid='a1b20009' date='2026-08-22' time='10:15:00' duration='${mmss(END)}'>
  <buddy>Alex</buddy>
  <cylinder size='11.094 l' workpressure='206.843 bar' description='AL80' start='207.0 bar' end='52.0 bar' />
  <divecomputer model='Sample'>
  <depth max='${max.toFixed(2)} m' mean='${(sum / (END / 10 + 1)).toFixed(2)} m' />
  <temperature water='20.5 C' />
  <water salinity='1000 g/l' />
${samples}  </divecomputer>
</dive>
`;
  const log = sample
    .replace('</divesites>', "<site uuid='a1b20009' name='Kinghorn' gps='44.3800 -75.9300'>\n</site>\n</divesites>")
    .replace('</dives>', `${dive}</dives>`);
  const file = path.join(tmpdir(), 'benthic-store-logbook.ssrf');
  writeFileSync(file, log);
  return file;
}

// --- Steps in the app ---------------------------------------------------------------------------------------------

async function setLanguage(tab, lang) {
  await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
  await sleep(800);
}

/** Polls the page until `check` is true. */
async function waitFor(tab, check, arg, label = 'a condition') {
  for (let i = 0; i < 100; i++) {
    if (await tab.run(check, arg).catch(() => false)) return;
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${label}`);
}

/** Opens the store's dive « Kinghorn » (else the first one), waits for its profile and turns on its temperature,
 * tissues and ceiling layers. */
async function openDive(tab) {
  await tab.run(() => {
    const rows = [...document.querySelectorAll('.bc-dive-row--link')].filter((n) => n.getClientRects().length);
    const row = rows.find((n) => /Kinghorn/.test(n.textContent ?? '')) ?? rows[0];
    /** @type {HTMLElement} */ (row).click();
    return 1;
  });
  await waitFor(tab, () => !!document.querySelector('.page-current svg path, .page-current canvas'), undefined, 'the dive profile');
  await sleep(1000);
  // The layers are remembered for the session: a second call (the tablet) finds them on and leaves them.
  await tab.run(() => {
    for (const button of document.querySelectorAll('.bc-dive-profile--filter')) {
      if (!button.getClientRects().length) continue;
      const on = /^(Temp.|Tissu|Tissue|Plafond|Ceiling)/.test(button.textContent?.trim() ?? '');
      if (on && button.getAttribute('aria-pressed') !== 'true') /** @type {HTMLElement} */ (button).click();
    }
    return 1;
  });
  await sleep(1500);
}

/** Shows one of the main views (logbook, statistics, tools), as a tap on the navigation bar or the rail does. */
async function toTab(tab, which) {
  await tab.run(async (w) => (await import('/src/lib/navigation.svelte.js')).showSection(w), which);
  await sleep(2000);
}

/** The tablet's statistics: the first chart card (dives per year) opened larger in the pane beside the list. */
async function openChart(tab) {
  await waitFor(tab, () => !!document.querySelector('.page-master a.bc-statistics--chart-link'), undefined, 'the chart cards');
  await tab.run(() => {
    /** @type {HTMLElement} */ (document.querySelector('.page-master a.bc-statistics--chart-link')).click();
    return 1;
  });
  await waitFor(tab, () => !!document.querySelector('.bc-statistics-chart .bc-bar-chart--value'), undefined, 'the chart in the pane');
  await sleep(1500);
}

/** Back to the logbook's list on the phone, where the navigation bar shows. */
async function backToList(tab) {
  await tab.run(() => {
    document.querySelector('#view-logbook').f7View.router.back();
    return 1;
  });
  await waitFor(tab, () => document.querySelector('#view-logbook').f7View.router.history.length <= 1, undefined, 'the logbook list');
  await sleep(800);
}

/**
 * The planner from the Tools view: a new plan of 30 m for 30 min on air (the default gas), typed into its level fields
 * as a diver would, once its result is computed. With `scroll`, the page is scrolled to the result (the phone).
 */
async function toPlanner(tab, scroll = false) {
  await toTab(tab, 'tools');
  await tab.run(() => {
    document.querySelector('#view-tools').f7View.router.navigate('/plan/new');
    return 1;
  });
  await waitFor(tab, () => document.querySelectorAll('#view-tools .page-current .bc-planner--pair input').length >= 2, undefined, 'the planner');
  await sleep(1500);
  const levels = await tab.run(() => {
    const fields = [...document.querySelectorAll('#view-tools .page-current .bc-planner--pair input')];
    return fields.length;
  });
  if (levels < 2) {
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, 'planner-failed.png'), Buffer.from(data, 'base64'));
    throw new Error(`no level fields in the planner (${await tab.run(() => [...document.querySelectorAll('.page-current input')].map((n) => n.parentElement.className).join(' | '))})`);
  }
  for (const [i, text] of [[0, '30'], [1, '30']]) {
    await tab.run((n) => {
      const el = /** @type {HTMLInputElement} */ ([...document.querySelectorAll('#view-tools .page-current .bc-planner--pair input')][n]);
      el.focus();
      el.select();
      return 1;
    }, i);
    await tab.send('Input.insertText', { text });
    await sleep(300);
  }
  await tab.run(() => {
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
    return 1;
  });
  await sleep(4000);
  if (scroll) {
    await tab.run(() => {
      const title = document.querySelector('#view-tools .page-current .bc-planner--result-title');
      const content = title.closest('.page-content');
      content.scrollTop += title.getBoundingClientRect().top - 70;
      return 1;
    });
    await sleep(800);
  }
}

/** The gas tools: best mix. */
async function toGasTool(tab) {
  await toTab(tab, 'tools');
  await tab.run(() => {
    document.querySelector('#view-tools').f7View.router.navigate('/tools/best-mix');
    return 1;
  });
  await sleep(2500);
}

// --- Files --------------------------------------------------------------------------------------------------------

async function capture(tab, name, width, height) {
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
  const file = path.join(outDir, `${name}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  report(file);
}

/** Prints a picture's pixel size and file size; Google refuses files of 8 MB or more. */
function report(file) {
  const r = spawnSync('magick', ['identify', '-format', '%w × %h %[channels]', file], { encoding: 'utf8' });
  const kb = Math.round(statSync(file).size / 1024);
  console.log(`${path.relative(root, file)}: ${r.stdout.trim()}, ${kb} KB${kb >= 8 * 1024 ? '  (over 8 MB)' : ''}`);
}

function magick(args) {
  const r = spawnSync('magick', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`magick: ${r.stderr}`);
}
