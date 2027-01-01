// SPDX-License-Identifier: GPL-2.0
// The store listings' graphics of Benthic Dive Log (app.benthicdivelog), made from the real app, in English, French, German,
// Spanish, Japanese, Italian, Korean and Simplified Chinese: Google Play's (the default), the App Store's (`--store apple`)
// and the Microsoft Store's, for Benthic Desktop (`--store microsoft`).
//
//   node site/screenshots/store.mjs [--store play] [--lang en,fr,de,es,ja,it,ko,zh] [--only icon|phone|tablet]
//   node site/screenshots/store.mjs --store apple [--lang en,fr,de,es,ja,it,ko,zh] [--only iphone|ipad|header]
//   node site/screenshots/store.mjs --store microsoft [--lang en,fr,de,es,ja,it,ko,zh]
//
// For Google Play it writes into build/store/ (not in git), every file a PNG without alpha:
//   - icon-512.png                 512 × 512: the app's icon full bleed (docs/brand/benthic-icon-dark-fullbleed.svg), the
//                                  ocean-night blue to the edges and the white wave in the middle, no corners drawn: Google
//                                  applies its own rounded mask (on its search results a round badge showed as a small disc
//                                  in a white tile, 1 January 2027);
//   - phone-<lang>-<n>.png, tablet10-<lang>-<n>.png and feature-<lang>.png: the nine phone (1236 × 2472) and nine tablet
//                                  (2560 × 1600) screenshots and the feature graphic (1024 × 500) of docs/mockups/google-play
//                                  (task 2027-01-01-699), made by site/screenshots/appstore.mjs --play, which this script runs
//                                  for each language (see it): the App Store's scenes, captions and demo logbook in the
//                                  Android look.
// Google's rules: each side 320–3840 px, the long side at most twice the short one, each file under 8 MB (printed).
//
// For the App Store it writes into build/store/appstore/<lang>/ (French serves fr-FR and fr-CA), every file a PNG without alpha
// (Apple refuses it):
//   - iphone/NN-<scene>.png and ipad/NN-<scene>.png, 1320 × 2868 and 2752 × 2064, nine scenes each (docs/mockups/app-store):
//                                  made by site/screenshots/appstore.mjs, which this script runs for each language (see it);
//   - header.png                   5244 × 2950, the product page's header image: the logo, « Benthic » and « DIVE LOG »
//                                  inside the centre of the picture (Apple crops it to the screen's shape), over the hero
//                                  blue (docs/mockups/app-store/entete-app-store); the same picture in every language.
//
// For the Microsoft Store (task 2027-01-01-700, docs/mockups/microsoft-store) it writes into build/store/microsoft/:
//   - <lang>/NN-<scene>.png        3840 × 2160 without alpha, six screens of Benthic Desktop's window on Windows with the App
//                                  Store's demo logbook, in their mock-up's board (no caption, logo or pill: Microsoft's
//                                  rules; the captions are in docs/store-listing.md): 01-logbook, 02-download, 03-trip,
//                                  04-species, 05-statistics, 06-service. Made by site/screenshots/appstore.mjs --microsoft,
//                                  which this script runs for each language (it empties the language's folder first);
//   - super-hero.png               1920 × 1080 without alpha, the Super hero art: the blue background, a light halo, the rays,
//                                  two dark swells at the bottom and the round logo in the top half; no text, UI or device;
//   - tile-300.png                 300 × 300, the 1:1 app tile icon: the round logo on a transparent background.
//                                  Both are the same in every language, rendered from their mock-ups.
//
// It runs the app as tests/e2e/navigation.mjs runs it (imported for its harness: the development server, the core host
// BENTHIC_HOST of the desktop build holding the sample logbook, Chrome, CHROME; see that file), without the development
// switches of app/.env.local (route badge, performance overlay, development accounts), like site/screenshots/capture.mjs.
// In a worktree, run tools/dev/worktree-setup.sh and `npm ci` in app/ first. ImageMagick 7 (`magick`) checks the sizes
// and flattens the pictures.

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
const apple = opt('store') === 'apple';
const microsoft = opt('store') === 'microsoft';
const only = opt('only');
const want = (part) => !only || only === part;
const outDir = path.join(root, 'build', 'store');
mkdirSync(outDir, { recursive: true });

/** The page's lang: Simplified Chinese as zh-CN, so that the browser picks mainland glyphs. @param {string} lang */
const htmlLang = (lang) => (lang === 'zh' ? 'zh-CN' : lang);

// A picture given to the store has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
// The harness draws the pictures made from HTML pages (blankTab); the app's screens are appstore.mjs's.
const { blankTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  if (apple) {
    for (const lang of want('header') ? langs : []) await header(lang);
  } else if (microsoft) {
    await microsoftArt();
  } else {
    if (want('icon')) await icon();
  }
} finally {
  cleanup();
}
// The App Store's iPhone and iPad sets: site/screenshots/appstore.mjs, one process per language (its demo logbook is in the
// language), after this harness has stopped (it uses the same development server's port).
// The Microsoft Store's six screenshots use the App Store's demo logbook: appstore.mjs --microsoft, the same way.
// A language is run a second time when it stops: right after another language the host may still hold that one's logbook
// (appstore.mjs then refuses to take pictures).
if (microsoft) {
  for (const lang of langs) {
    let run = spawnSync(process.execPath, [path.join(here, 'appstore.mjs'), '--lang', lang, '--microsoft'], { stdio: 'inherit' });
    if (run.status !== 0) {
      console.log(`${lang}: again`);
      run = spawnSync(process.execPath, [path.join(here, 'appstore.mjs'), '--lang', lang, '--microsoft'], { stdio: 'inherit' });
    }
    if (run.status !== 0) process.exit(run.status ?? 1);
  }
}
// Google Play's sets and feature graphic: appstore.mjs --play, the same way.
if (!apple && !microsoft && only !== 'icon') {
  for (const lang of langs) {
    const run = spawnSync(process.execPath, [path.join(here, 'appstore.mjs'), '--lang', lang, '--play', ...(only ? ['--only', only] : [])], { stdio: 'inherit' });
    if (run.status !== 0) process.exit(run.status ?? 1);
  }
}
if (apple && (want('iphone') || want('ipad'))) {
  for (const lang of langs) {
    const run = spawnSync(process.execPath, [path.join(here, 'appstore.mjs'), '--lang', lang, ...(only ? ['--only', only] : [])], { stdio: 'inherit' });
    if (run.status !== 0) process.exit(run.status ?? 1);
  }
}
process.exit(0);

// --- The pictures -------------------------------------------------------------------------------------------------

/**
 * icon-512.png: the app's icon full bleed (docs/brand/benthic-icon-dark-fullbleed.svg: the blue gradient to the edges, the
 * white wave at the brand file's size and place), drawn in headless Chrome at 512 × 512, without alpha. No rounded corners:
 * Google Play masks the icon itself.
 */
async function icon() {
  const svg = readFileSync(path.join(root, 'docs/brand/benthic-icon-dark-fullbleed.svg'), 'utf8').replace('width="108" height="108"', 'width="512" height="512"');
  const file = await render('icon-512', 512, 512, `<!DOCTYPE html><html><head><style>html, body { margin: 0; width: 512px; height: 512px; overflow: hidden; } svg { display: block; }</style></head><body>${svg}</body></html>`);
  flatten(file);
  report(file);
}

/** header.png of the App Store: 5244 × 2950 (2622 × 1475 CSS pixels at 2), flattened (no alpha). */
async function header(lang) {
  const file = await render(`appstore/${lang}/header`, 2622, 1475, headerHtml(lang), 2);
  flatten(file);
  report(file);
}

/** Draws an HTML page in headless Chrome at width × height CSS pixels (at `scale`) into build/store/<name>.png, its background see-through when `transparent`. */
async function render(name, width, height, html, scale = 1, transparent = false) {
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    if (transparent) await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const page = path.join(tmpdir(), `bc-store-${name.replaceAll('/', '-')}.html`);
    writeFileSync(page, html);
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
    rmSync(page);
    const file = path.join(outDir, `${name}.png`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  } finally {
    tab.ws.close();
  }
}

/**
 * The Microsoft Store's pictures that are not screenshots, the same in every language, rendered from their mock-ups
 * (docs/mockups/microsoft-store): super-hero.png (1920 × 1080, flattened) and tile-300.png (300 × 300, transparent).
 */
async function microsoftArt() {
  const board = (name) => readFileSync(path.join(root, 'docs/mockups/microsoft-store', `${name}.dc.html`), 'utf8')
    .replace(/<script src="\.\/support\.js"><\/script>/, '')
    .replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/, '')
    .replace('<head>', '<head><style>helmet { display: none; } html, body { background: transparent; }</style>');
  const hero = await render('microsoft/super-hero', 1920, 1080, board('super-hero-microsoft-store'));
  flatten(hero);
  report(hero);
  const tile = await render('microsoft/tile-300', 300, 300, board('icone-microsoft-store'), 1, true);
  magick([tile, '-strip', 'PNG32:' + tile]);
  report(tile);
}

/**
 * The App Store header's page, 2622 × 1475 CSS pixels (drawn at 2), after the mock-up docs/mockups/app-store/entete-app-store
 * (« Benthic — Captures des stores »): the ocean-night blue with a glow at the top right, soft light rays fading out at
 * 70 %, and in the middle the round logo beside « Benthic » over « DIVE LOG ». No text to translate: one picture for every
 * language (`lang` only sets the page's language).
 */
function headerHtml(lang) {
  const font = pathToFileURL(path.join(root, 'docs/brand/fonts')).href;
  const W = 2622, H = 1475;
  const rays = [[-450, 0, 0.035], [400, 700, 0.03], [950, 1450, 0.04], [1600, 1900, 0.035], [2150, 2622, 0.03]]
    .map(([x1, x2, o]) => `<polygon points="3100,-1800 ${x1},${H} ${x2},${H}" fill="#fff" fill-opacity="${o}"/>`).join('');
  return `<!DOCTYPE html><html lang="${htmlLang(lang)}"><head><meta charset="utf-8"><style>
${fontFaces(font)}
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
body { background: linear-gradient(180deg, #2A6FB0 0%, #1F5C99 24%, #0C3866 72%, #072A4D 100%); color: #FFFFFF; font-family: 'Source Sans 3', sans-serif; position: relative; }
.bc-store-header--glow { position: absolute; inset: 0; background: radial-gradient(ellipse 60% 50% at 82% 0%, rgba(255,255,255,0.14), rgba(255,255,255,0) 70%); }
.bc-store-header--rays { position: absolute; inset: 0; width: ${W}px; height: ${H}px; filter: blur(7px); mask-image: linear-gradient(180deg, #000 0, transparent 70%); }
/* top 569.5px: the mock-up's 1139 px of 2950, inside Apple's safe area (y 660 to 1622 px). */
.bc-store-header { position: absolute; left: 0; right: 0; top: 569.5px; display: flex; align-items: center; justify-content: center; gap: 80px; }
.bc-store-header--logo { width: 336px; height: 336px; filter: drop-shadow(0 15px 30px rgba(0,0,0,0.35)); }
.bc-store-header--text { display: flex; flex-direction: column; gap: 16px; }
.bc-store-header--name { font-family: 'Outfit', sans-serif; font-size: 208px; line-height: 216px; font-weight: 700; letter-spacing: 1.2px; }
.bc-store-header--tagline { font-size: 60px; line-height: 72px; font-weight: 600; letter-spacing: 16px; color: #D6EAFF; }
</style></head><body><div class="bc-store-header--glow"></div>
<svg class="bc-store-header--rays" viewBox="0 0 ${W} ${H}" aria-hidden="true">${rays}</svg>
<div class="bc-store-header"><svg class="bc-store-header--logo" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="hl1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F5C99"/><stop offset="1" stop-color="#0C3866"/></linearGradient><linearGradient id="hl2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.2"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><circle cx="12" cy="12" r="11" fill="url(#hl1)"/><circle cx="12" cy="12" r="10.7" fill="none" stroke="url(#hl2)" stroke-width="0.6"/><path d="M5 14.1q3.5-3 7 0t7 0" fill="none" stroke="#072A4D" stroke-opacity="0.35" stroke-width="2.2" stroke-linecap="round"/><path d="M5 13q3.5-3 7 0t7 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>
<span class="bc-store-header--text"><span class="bc-store-header--name">Benthic</span><span class="bc-store-header--tagline">DIVE LOG</span></span></div></body></html>`;
}
/** The brand's fonts (docs/brand/fonts): Outfit for the wordmark, Source Sans 3 for the text. @param {string} base */
function fontFaces(base) {
  return `@font-face { font-family: 'Outfit'; font-weight: 100 900; src: url('${base}/outfit-latin-variable.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400; src: url('${base}/source-sans-3-latin-400-normal.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 600; src: url('${base}/source-sans-3-latin-600-normal.woff2') format('woff2'); }`;
}

// --- Files --------------------------------------------------------------------------------------------------------

function flatten(file) {
  magick([file, '-background', '#FFFFFF', '-alpha', 'remove', '-alpha', 'off', '-strip', 'PNG24:' + file]);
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
