// SPDX-License-Identifier: GPL-2.0
// The store listings' graphics of Benthic Dive Log (app.benthicdivelog), made from the real app, in English, French, German,
// Spanish, Japanese, Italian, Korean and Simplified Chinese: Google Play's (the default), the App Store's (`--store apple`)
// and the Microsoft Store's, for Benthic Desktop (`--store microsoft`).
//
//   node site/screenshots/store.mjs [--store play|apple] [--lang en,fr,de,es,ja,it,ko,zh] [--only icon|feature|phone|tablet]
//   node site/screenshots/store.mjs --store apple [--lang en,fr,de,es,ja,it,ko,zh] [--only iphone|ipad|header]
//   node site/screenshots/store.mjs --store microsoft [--lang en,fr,de,es,ja,it,ko,zh]
//
// For Google Play it writes into build/store/ (not in git):
//   - icon-512.png                 512 × 512, 32-bit PNG with transparent corners: the Benthic logo, the wave on its round
//                                  badge (docs/brand/benthic-logo-1024.png);
//   - feature-<lang>.png           1024 × 500, no transparency: the round logo, the name and the site's headline, rendered from a
//                                  small HTML page in headless Chrome (the theme's ink, white and ocean-night blue);
//   - phone-<lang>-<n>.png         1236 × 2472 (412 × 824 CSS pixels at 3, ratio 2:1), the Android phone look (Material):
//                                  1 the logbook, 2 the Kinghorn dive's details with its profile (temperature, tissues and
//                                  ceiling on), 3 its Équipement (the kit, the computer, the suit), 4 the service reminders
//                                  (« Entretien »: the cylinder's inspection due next month, its own page), 5 the statistics, 6 the planner's result (30 m for
//                                  30 min on air), 7 the gas tools (best mix);
//   - tablet10-<lang>-<n>.png      2560 × 1600 (1280 × 800 dp at 2), the Android tablet look with two panes. No 7-inch
//                                  set: a 7-inch tablet is under the two panes' 840 × 680 dp, and Google does not require it: 1 the logbook with the Kinghorn dive beside it, 2 its Équipement tab, 3 the
//                                  service reminders with the cylinder's inspection due next month opened beside them, 4 the statistics with the
//                                  « dives per year » chart in the pane, 5 the planner (30 m for 30 min on air) and its result.
//   - service-overdue-<device>-<lang>.png (device: phone, tablet10) and service-list-phone-<lang>.png, outside the
//                                  set, for reference: the overdue reminder opened (in red), and on the phone the list of
//                                  reminders (one overdue, one due soon).
// No enlarged profile: the app enlarges it only in the desktop layout (DiveDetail.svelte, `onenlarge`).
// The equipment is Benthic+: the app runs as a Benthic+ account (the harness's `plus`) and seedEquipment() writes the pieces,
// the kit and the reminders into its inventory before the pictures.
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
// For the Microsoft Store it writes into build/store/microsoft/<lang>/, every file a PNG without alpha:
//   - NN-<scene>.png               1920 × 1080 (CSS pixels at 1), Benthic Desktop's window in the desktop layout as the
//                                  Windows build shows it (its menu bar, no system title bar), the scenes of the Play
//                                  tablet set: 01-logbook the logbook's table with the Kinghorn dive beside it (temperature,
//                                  tissues and computed ceiling on), 02-equipment its Équipement tab, 03-service the
//                                  reminders (« Entretien », in the Profil section) with the cylinder's inspection due next
//                                  month opened, 04-statistics « dives per year » in the pane, 05-planner 30 m for 30 min on
//                                  air and its result, 06-best-mix the best mix tool. The tips are off (« Ctrl-clic … » over
//                                  the list), and the date
//                                  column is widened a little for the run (its longest dates are cut by a few pixels
//                                  otherwise). Several languages run at once in separate processes, each on its own port
//                                  (BC_E2E_PORT=5641 …). Microsoft's rules:
//                                  1366 × 768 or more, each file under 50 MB. 07-profile: the diver profile's
//                                  certifications and documents (three cards, a medical certificate) beside the Profil
//                                  list. 08-species (Baliste picasso beside « Espèces observées ») and 09-trip (Bonaire, its
//                                  map and photos) come from the App Store's demo logbook: site/screenshots/appstore.mjs
//                                  --microsoft, run per language after this script's own scenes.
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
const apple = opt('store') === 'apple';
const microsoft = opt('store') === 'microsoft';
const only = opt('only');
const want = (part) => !only || only === part;
const outDir = path.join(root, 'build', 'store');
mkdirSync(outDir, { recursive: true });

const PHONE = { width: 412, height: 824, scale: 3 };
const TABLETS = [
  { name: 'tablet10', width: 1280, height: 800, scale: 2 },
];
/** The App Store's devices: the screen in points, its scale, and the safe area its status bar and home indicator take. */
const IPHONE = { name: 'iphone', width: 440, height: 956, scale: 3, top: 62, bottom: 34 };
const IPAD = { name: 'ipad', width: 1376, height: 1032, scale: 2, top: 24, bottom: 20 };
/** The scenes' file names of the App Store sets, in the order of the Play sets. */
const PHONE_SCENES = ['logbook', 'dive', 'equipment', 'service', 'statistics', 'planner', 'best-mix'];
const TABLET_SCENES = ['logbook', 'equipment', 'service', 'statistics', 'planner'];
/** The Microsoft Store's set: Benthic Desktop's window (the desktop layout, Windows), in CSS pixels at `scale`. */
const DESKTOP = { width: 1920, height: 1080, scale: 1 };
const DESKTOP_SCENES = ['logbook', 'equipment', 'service', 'statistics', 'planner', 'best-mix', 'profile'];
/** The planner's level fields: Material's text fields, the iOS reading layout's inline ones, the desktop's boxes (depth and bottom time first). */
const LEVEL_FIELDS = '#view-tools .page-current .bc-planner--pair input, #view-tools .page-current .bc-planner-reading--levels input, #view-tools .bc-desktop-planner .bc-desktop-field--box input';
/** The site's headline, per language (site/build.mjs). */
const HEADLINE = {
  en: 'Your dive log, on all your devices.',
  fr: 'Votre carnet de plongée, sur tous vos appareils.',
  de: 'Dein Tauchlogbuch, auf all deinen Geräten.',
  es: 'Tu diario de buceo, en todos tus dispositivos.',
  ja: 'あなたのダイブログを、すべての端末で。',
  it: 'Il tuo logbook delle immersioni, su tutti i tuoi dispositivi.',
  ko: '모든 기기에서 만나는 다이빙 로그.',
  zh: '你的潜水日志，在你的所有设备上。',
};
/** The system's CJK fonts after the brand's (Windows, macOS, Linux), so a Japanese, Korean or Chinese headline is never tofu. */
const CJK_FONTS = {
  ja: "'Yu Gothic UI', 'Yu Gothic', Meiryo, 'Hiragino Sans', 'Noto Sans CJK JP', ",
  ko: "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans CJK KR', ",
  zh: "'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', ",
};
/** @param {string} lang */
const fontStack = (lang) => `'Source Sans 3', Roboto, ${CJK_FONTS[/** @type {keyof typeof CJK_FONTS} */ (lang)] ?? ''}system-ui, sans-serif`;
/** The page's lang: Simplified Chinese as zh-CN, so that the browser picks mainland glyphs. @param {string} lang */
const htmlLang = (lang) => (lang === 'zh' ? 'zh-CN' : lang);

// A picture given to the store has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
// The sample logbook plus one dive made for the store: a decompression dive on the Kinghorn wreck, the newest of the
// logbook, so that its profile shows the temperature, the tissues and the ceiling. The shipped sample is unchanged.
process.env.BENTHIC_SAMPLE = storeLogbook();
const { openTab, blankTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  if (apple) {
    for (const lang of want('header') ? langs : []) await header(lang);
  } else if (microsoft) {
    for (const lang of langs) await desktop(lang);
  } else {
    if (want('icon')) await icon();
    for (const lang of want('feature') ? langs : []) await feature(lang);
    for (const lang of want('phone') ? langs : []) await phone(lang);
    for (const lang of want('tablet') ? langs : []) for (const t of TABLETS) await tablet(lang, t);
  }
} finally {
  cleanup();
}
// The App Store's iPhone and iPad sets: site/screenshots/appstore.mjs, one process per language (its demo logbook is in the
// language), after this harness has stopped (it uses the same development server's port).
// The Microsoft Store's species and trip scenes (08, 09) use the App Store's demo logbook: appstore.mjs --microsoft, the same way.
if (microsoft) {
  for (const lang of langs) {
    const run = spawnSync(process.execPath, [path.join(here, 'appstore.mjs'), '--lang', lang, '--microsoft'], { stdio: 'inherit' });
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
  flatten(file);
  report(file);
}

/** header.png of the App Store: 5244 × 2950 (2622 × 1475 CSS pixels at 2), flattened (no alpha). */
async function header(lang) {
  const file = await render(`appstore/${lang}/header`, 2622, 1475, headerHtml(lang), 2);
  flatten(file);
  report(file);
}

/** Draws an HTML page in headless Chrome at width × height CSS pixels (at `scale`) into build/store/<name>.png. */
async function render(name, width, height, html, scale = 1) {
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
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

/** The feature graphic's page: the blue band of the app's header with its light rays, the icon, the name and the headline. */
function featureHtml(lang) {
  const iconSvg = readFileSync(path.join(root, 'docs/brand/benthic-logo.svg'), 'utf8');
  const font = pathToFileURL(path.join(root, 'docs/brand/fonts')).href;
  return `<!DOCTYPE html><html lang="${htmlLang(lang)}"><head><meta charset="utf-8"><style>
${fontFaces(font)}
html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
/* The site's hero (site/site.css, --bc-hero): the brand's ocean-night blue. */
body { background: linear-gradient(180deg, #2A6FB0 0%, #1F5C99 30%, #0C3866 100%); color: #FFFFFF; font-family: ${fontStack(lang)}; display: flex; align-items: center; justify-content: center; position: relative; }
/* The site's light rays (site/build.mjs, HELP_RAYS; site/site.css, .bc-help-contact--rays): the app's drawing scaled by
   the width / 390 from the top left, the sun far beyond the top right corner, blurred 2 px, fading out at 65 %. */
.bc-store-feature--rays { position: absolute; inset: 0; width: 100%; height: 100%; filter: blur(2px); mask-image: linear-gradient(180deg, #000 0, transparent 65%); }
.bc-store-feature { display: flex; align-items: center; gap: 48px; padding: 0 96px; position: relative; }
.bc-store-feature--icon { width: 168px; height: 168px; flex: none; }
.bc-store-feature--icon svg { width: 100%; height: 100%; display: block; }
.bc-store-feature--name { font-family: 'Outfit', ${fontStack(lang)}; font-size: 72px; font-weight: 600; letter-spacing: -0.5px; margin: 0 0 14px; line-height: 1; }
.bc-store-feature--headline { font-size: 32px; font-weight: 400; line-height: 1.25; margin: 0; max-width: 560px; color: #E3ECF6; }
</style></head><body>${rays()}<div class="bc-store-feature">
<div class="bc-store-feature--icon">${iconSvg}</div>
<div><p class="bc-store-feature--name">Benthic</p><p class="bc-store-feature--headline">${HEADLINE[lang]}</p></div>
</div></body></html>`;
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
/** The rays, copied from site/build.mjs (HELP_RAYS). */
function rays() { return '<svg class="bc-store-feature--rays" aria-hidden="true" viewBox="0 0 390 1000" preserveAspectRatio="xMinYMin slice"><g fill="#fff"><polygon points="760,-900 -414,1000 -591.6,1000" fill-opacity="0.05"/><polygon points="760,-900 -190,1000 -290.4,1000" fill-opacity="0.045"/><polygon points="760,-900 72.6,1000 -112.8,1000" fill-opacity="0.06"/><polygon points="760,-900 188.5,1000 10.8,1000" fill-opacity="0.05"/></g></svg>'; }
/** The brand's fonts (docs/brand/fonts): Outfit for the wordmark, Source Sans 3 for the text. @param {string} base */
function fontFaces(base) {
  return `@font-face { font-family: 'Outfit'; font-weight: 100 900; src: url('${base}/outfit-latin-variable.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400; src: url('${base}/source-sans-3-latin-400-normal.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 600; src: url('${base}/source-sans-3-latin-600-normal.woff2') format('woff2'); }`;
}

/** phone-<lang>-<n>.png: seven screens of the Android phone look; with `device` (IPHONE), the iPhone's in the iOS look. */
async function phone(lang, device) {
  const { width, height, scale } = device ?? PHONE;
  const tab = await storeTab(width, height, true, scale, device);
  const save = (n) => capture(tab, device ? appleName(lang, device, n, PHONE_SCENES) : `phone-${lang}-${n}`, width, height);
  try {
    await setLanguage(tab, lang);
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row--link').length > 3);
    await seedEquipment(tab, lang);
    await sleep(800);
    await save(1);
    await openDive(tab);
    await save(2);
    await toEquipmentTab(tab, true);
    await save(3);
    await backToList(tab);
    await toMaintenance(tab);
    // For reference (not in the numbered set, nor in the App Store's): the list of reminders and the overdue reminder's page.
    if (!device) {
      await capture(tab, `service-list-phone-${lang}`, width, height);
      await openReminder(tab, 0);
      await capture(tab, `service-overdue-phone-${lang}`, width, height);
      await backToReminders(tab);
    }
    // 4: the cylinder's inspection due next month, its own page (Christian's choice over the overdue one).
    await openReminder(tab, 1);
    await save(4);
    await backToReminders(tab);
    await toTab(tab, 'statistics');
    await save(5);
    await toPlanner(tab, true);
    await save(6);
    await toGasTool(tab);
    await save(7);
  } finally {
    tab.ws.close();
  }
}

/** tablet<size>-<lang>-<n>.png: five screens of the Android tablet look; for IPAD, the iPad's in the iOS look. */
async function tablet(lang, device) {
  const { name, width, height, scale } = device;
  const ios = device === IPAD;
  const tab = await storeTab(width, height, false, scale, ios ? device : undefined);
  const save = (n) => capture(tab, ios ? appleName(lang, device, n, TABLET_SCENES) : `${name}-${lang}-${n}`, width, height);
  try {
    await setLanguage(tab, lang);
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row--link').length > 3);
    await seedEquipment(tab, lang);
    await openDive(tab);
    await save(1);
    await toEquipmentTab(tab, false);
    await save(2);
    await toMaintenance(tab);
    // The reminders with one opened beside them: the overdue one (an extra picture, for reference), then the one due soon
    // (the cylinder's inspection next month), the set's.
    if (!ios) {
      await openReminder(tab, 0);
      await capture(tab, `service-overdue-${name}-${lang}`, width, height);
    }
    await openReminder(tab, 1);
    await save(3);
    await toTab(tab, 'statistics');
    await openChart(tab);
    await save(4);
    // The iPad shows the planner in one column (the reading layout): scrolled to the result, as on the phone.
    await toPlanner(tab, ios);
    await save(5);
  } finally {
    tab.ws.close();
  }
}

/**
 * build/store/microsoft/<lang>/NN-<scene>.png: six screens of Benthic Desktop's window, the desktop layout as the Windows
 * build shows it (its menu bar), as a Benthic+ account.
 */
async function desktop(lang) {
  const { width, height, scale } = DESKTOP;
  const tab = await storeTab(width, height, false, scale, undefined, true);
  const save = (n) => capture(tab, `microsoft/${lang}/${String(n).padStart(2, '0')}-${DESKTOP_SCENES[n - 1]}`, width, height);
  try {
    await setLanguage(tab, lang);
    await waitFor(tab, () => document.querySelectorAll('.bc-desktop-logbook--row').length > 3, undefined, 'the desktop logbook');
    await seedEquipment(tab, lang);
    // The account's name, as in the scenes 08 and 09 (appstore.mjs). No first-run tip over the list (« Ctrl-clic … »).
    await tab.run(async () => {
      const N = await import('/src/lib/diver-name.svelte.js');
      N.accountIdentity.email = 'diver@benthic.test';
      N.accountIdentity.name = 'Valérie Tremblay';
      return 1;
    });
    await tab.run(async () => {
      (await import('/src/lib/tips.svelte.js')).setTipsEnabled(false);
      return 1;
    });
    // The date column a little wider than the stylesheet's, as a diver drags it: its longest dates (« Mon Jan 12, 2026 ·
    // 10:30 AM ») are otherwise cut by a few pixels. For this run only (not remembered).
    await tab.run(async () => {
      const { desk, setColumnWidths } = await import('/src/lib/desktop-logbook.svelte.js');
      const th = document.querySelector('.bc-desktop-logbook th[data-col="date"]');
      if (th) setColumnWidths({ ...desk.columnWidths, date: Math.round(th.getBoundingClientRect().width) + 24 }, false);
      return 1;
    });
    await openDive(tab, '.bc-desktop-logbook--row');
    await save(1);
    await toEquipmentTab(tab, false, true);
    await save(2);
    await toMaintenance(tab);
    await openReminder(tab, 1);
    await save(3);
    await toTab(tab, 'statistics');
    await openDesktopStatistic(tab, 'byYear');
    await save(4);
    await openDesktopTool(tab, 'planner');
    await toPlanner(tab, false, true);
    await save(5);
    await openDesktopTool(tab, 'bestMix');
    await save(6);
    // The diver profile (Benthic+): its certifications and documents beside the Profil list.
    await seedProfile(tab, lang);
    await toProfileCerts(tab);
    await save(7);
  } finally {
    tab.ws.close();
  }
}

/**
 * Opens the app for the pictures, as a Benthic+ account, without the « Feedback » tab (no store picture shows it). With an
 * App Store `device`, in the iOS look, its safe area set as an iPhone's or an iPad's and an iOS status bar drawn over it.
 */
async function storeTab(width, height, mobile, scale, device, desk = false) {
  const tab = await openTab(width, height, mobile, false, desk, { theme: device ? 'ios' : 'md', scale, plus: true, ...(desk ? { platform: 'win32', mouse: true } : {}) });
  await tab.run(([top, bottom, statusBar]) => {
    const style = document.createElement('style');
    style.textContent = '.bc-feedback-tab { display: none !important; }';
    document.head.append(style);
    if (!statusBar) return 1;
    // The safe area as the system gives it (lib/safe-area.js sets the same variables inline on Android).
    document.documentElement.style.setProperty('--bc-safe-top', `${top}px`);
    document.documentElement.style.setProperty('--bc-safe-bottom', `${bottom}px`);
    const bar = document.createElement('div');
    bar.className = 'bc-store-status-bar';
    bar.innerHTML = statusBar;
    document.body.append(bar);
    return 1;
  }, [device?.top, device?.bottom, device ? statusBarHtml(device) : '']);
  await sleep(500);
  return tab;
}

/**
 * The iOS status bar over the top safe area, at 9:41 with full signal, Wi-Fi and battery, as Apple's own pictures show it:
 * on the iPhone the time and the icons either side of the Dynamic Island (not drawn: a device's screenshot has none), on
 * the iPad at the corners. Its colour follows what is under it (white over the blue header band, ink over a light page),
 * set before each picture (statusBarColour).
 */
function statusBarHtml({ name, top }) {
  const phone = name === 'iphone';
  const signal = '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="7.5" width="3.2" height="4.5" rx="1"/><rect x="4.8" y="5" width="3.2" height="7" rx="1"/><rect x="9.6" y="2.5" width="3.2" height="9.5" rx="1"/><rect x="14.4" y="0" width="3.2" height="12" rx="1"/></svg>';
  const wifi = '<svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.3c2.4 0 4.6.9 6.3 2.5L15.5 3.6A10.3 10.3 0 0 0 8 .5 10.3 10.3 0 0 0 .5 3.6l1.2 1.2A8.9 8.9 0 0 1 8 2.3Zm0 3.5c1.5 0 2.8.5 3.8 1.4L13 6A7 7 0 0 0 3 6l1.2 1.2C5.2 6.3 6.5 5.8 8 5.8Zm-2 2.9L8 11l2-2.3a2.9 2.9 0 0 0-4 0Z"/></svg>';
  const battery = '<svg width="28" height="13" viewBox="0 0 28 13"><rect x="0.5" y="0.5" width="24" height="12" rx="3.8" fill="none" stroke="currentColor" stroke-opacity="0.4"/><rect x="2" y="2" width="21" height="9" rx="2.5"/><path d="M26 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill-opacity="0.4"/></svg>';
  const css = `.bc-store-status-bar { position: fixed; z-index: 20000; inset: 0 0 auto; height: ${top}px; display: flex; align-items: center;
    justify-content: space-between; pointer-events: none; color: #000; font-family: -apple-system, 'Segoe UI', system-ui, sans-serif;
    font-weight: 600; font-size: ${phone ? 17 : 13}px; letter-spacing: -0.2px; padding: ${phone ? '2px 0 0' : '0 20px'}; box-sizing: border-box; }
  .bc-store-status-bar--time { ${phone ? 'width: 156px; text-align: center;' : ''} }
  .bc-store-status-bar--icons { display: flex; gap: ${phone ? 7 : 6}px; align-items: center; ${phone ? 'width: 156px; justify-content: center;' : ''} }
  .bc-store-status-bar svg { fill: currentColor; display: block; }`;
  return `<style>${css}</style><span class="bc-store-status-bar--time">9:41</span><span class="bc-store-status-bar--icons">${signal}${wifi}${battery}</span>`;
}

/**
 * Before an App Store picture: the status bar's colours, the time and the icons each white over a dark background under
 * them (the blue header band, the iPad's sidebar band), else black, as the app's status bar style would set them for that
 * pane, read from the pixels under them.
 */
async function statusBarColour(tab) {
  const parts = await tab.run(() => {
    const bar = document.querySelector('.bc-store-status-bar');
    if (!bar) return null;
    bar.style.visibility = 'hidden';
    return [...bar.querySelectorAll('.bc-store-status-bar--time, .bc-store-status-bar--icons')].map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left, y: r.top, width: Math.max(1, r.width), height: Math.max(1, r.height) };
    });
  });
  if (!parts) return;
  const colours = [];
  for (const clip of parts) {
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
    const file = path.join(tmpdir(), 'bc-store-status.png');
    writeFileSync(file, Buffer.from(data, 'base64'));
    const mean = Number(spawnSync('magick', [file, '-colorspace', 'Gray', '-format', '%[fx:mean]', 'info:'], { encoding: 'utf8' }).stdout);
    colours.push(mean < 0.55 ? '#FFFFFF' : '#000000');
  }
  await tab.run((list) => {
    const bar = document.querySelector('.bc-store-status-bar');
    [...bar.querySelectorAll('.bc-store-status-bar--time, .bc-store-status-bar--icons')].forEach((n, i) => (/** @type {HTMLElement} */ (n).style.color = list[i]));
    bar.style.visibility = '';
    return 1;
  }, colours);
}

/** An App Store picture's name: appstore/<lang>/<device>/NN-<scene>. */
function appleName(lang, device, n, scenes) {
  return `appstore/${lang}/${device.name}/${String(n).padStart(2, '0')}-${scenes[n - 1]}`;
}

// --- The store's logbook -----------------------------------------------------------------------------------------

/** Writes the sample logbook with the Kinghorn dive added, in the temporary folder, and returns its path. */
function storeLogbook() {
  const sample = readFileSync(path.join(root, 'core/sample/SampleLogbook.ssrf'), 'utf8');
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} min`;
  // The depth (m) at each turn of the dive: descent to the bow, along the deck, the stern, then the stops.
  const END = 2280; // 38 min: the profile's time axis ends at the exit.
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
  <extradata key='Serial' value='41A07F' />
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

// --- The store's equipment (Benthic+) ----------------------------------------------------------------------------

/** The pieces, the kit and the reminders, per language (the diver's own names, never translated by the app). */
function gearNames(lang) {
  return {
    en: { kit: 'Lake / fresh water', regulator: 'Cold-water regulator', bcd: 'Backplate and wing', suit: 'Trilaminate drysuit', undersuit: 'Fleece undersuit', computer: 'Wrist computer', light: 'Primary light', cylinder: 'AL80 cylinder' },
    de: { kit: 'See / Süßwasser', regulator: 'Kaltwasser-Atemregler', bcd: 'Backplate und Wing', suit: 'Trilaminat-Trockenanzug', undersuit: 'Fleece-Unterzieher', computer: 'Handgelenk-Computer', light: 'Hauptlampe', cylinder: 'AL80-Flasche' },
    es: { kit: 'Lago / agua dulce', regulator: 'Regulador de agua fría', bcd: 'Placa y wing', suit: 'Traje seco trilaminado', undersuit: 'Ropa interior polar', computer: 'Ordenador de muñeca', light: 'Foco principal', cylinder: 'Botella AL80' },
    ja: { kit: '湖 / 淡水', regulator: '寒冷地用レギュレーター', bcd: 'バックプレートとウイング', suit: 'トリラミネートのドライスーツ', undersuit: 'フリースのアンダースーツ', computer: '腕時計型ダイブコンピューター', light: 'メインライト', cylinder: 'AL80 タンク' },
    it: { kit: 'Lago / acqua dolce', regulator: 'Erogatore per acque fredde', bcd: 'Piastra e wing', suit: 'Muta stagna trilaminata', undersuit: 'Sottomuta in pile', computer: 'Computer da polso', light: 'Torcia principale', cylinder: 'Bombola AL80' },
    ko: { kit: '호수 / 담수', regulator: '냉수용 레귤레이터', bcd: '백플레이트와 윙', suit: '트라이라미네이트 드라이슈트', undersuit: '플리스 언더슈트', computer: '손목형 다이브 컴퓨터', light: '메인 라이트', cylinder: 'AL80 탱크' },
    zh: { kit: '湖泊 / 淡水', regulator: '冷水调节器', bcd: '背板和翼', suit: '三层压干式潜水服', undersuit: '抓绒内层潜水服', computer: '腕式潜水电脑表', light: '主灯', cylinder: 'AL80气瓶' },
    fr: { kit: 'Lac / eau douce', regulator: 'Détendeur eau froide', bcd: 'Plaque et wing', suit: 'Étanche trilaminé', undersuit: 'Sous-vêtement polaire', computer: 'Ordinateur poignet', light: 'Lampe principale', cylinder: 'Bouteille AL80' },
  }[lang];
}

/**
 * Writes, in the app's own inventory (lib/inventory.svelte.js over IndexedDB, as « Mon profil › Équipement » does), the
 * diver's pieces, the kit worn on the Kinghorn dive and four service reminders: the regulator's yearly service three weeks
 * overdue (« En retard »), the cylinder's visual inspection due next month (« Bientôt »), the others up to date. What an earlier run left (the other language) is removed first.
 */
async function seedEquipment(tab, lang) {
  await tab.run(async ([names, today]) => {
    const { change, inventoryApi, loadInventory } = await import('/src/lib/inventory.svelte.js');
    const { diveKeyOf } = await import('/src/lib/inventory.js');
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    const { saveDiveChanges } = await import('/src/lib/logbook.svelte.js');
    const { computerChange } = await import('/src/lib/dive-computers.js');
    const inv = inventoryApi();
    const old = [];
    for (const folder of ['gear/', 'kits/', 'maintenance/', 'dive-equipment/']) old.push(...(await inv.store.list(folder)));
    if (old.length) await inv.store.trackedBatch({ removes: old });
    const shift = (months, days = 0) => {
      const d = new Date(today);
      d.setMonth(d.getMonth() + months);
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };
    await change(async (inv) => {
      const piece = (type, name, purchasedOn, details) => inv.saveGear({ type, name, purchasedOn, ...(details ? { details } : {}) });
      const regulator = await piece('regulator', names.regulator, '2023-04-15');
      const bcd = await piece('bcd', names.bcd, '2023-04-15');
      const suit = await piece('suit', names.suit, '2024-05-02', { suitType: 'dry' });
      const undersuit = await piece('undersuit', names.undersuit, '2024-05-02');
      // The computer is the Kinghorn dive's own (its serial number in the store's logbook), named as the diver named it.
      const computer = await inv.saveGear({ type: 'computer', name: names.computer, purchasedOn: '2022-06-10', computerModel: 'Sample', computerSerial: '41A07F' });
      const light = await piece('light', names.light, '2025-03-20');
      const cylinder = await piece('cylinder', names.cylinder, '2021-07-01');
      const kit = await inv.saveKit({ name: names.kit, gearIds: [regulator.id, bcd.id, suit.id, undersuit.id, computer.id, light.id] });
      const dive = logbook.dives.find((d) => /Kinghorn/.test(d.site ?? ''));
      await inv.saveDiveEquipment(diveKeyOf(dive), { suitGearId: suit.id, undersuitGearIds: [undersuit.id], gearIds: [regulator.id, bcd.id, light.id], adhoc: [], kitId: kit.id });
      // The regulator: serviced a year and three weeks ago, every 12 months: overdue by three weeks (« En retard », in red).
      const reg = await inv.noteMaintenance({ gearId: regulator.id, task: 'service' }, { kind: 'service', doneOn: shift(-12, -21) });
      await inv.saveMaintenance({ id: reg.id, gearId: regulator.id, task: 'service', intervalMonths: 12, intervalDives: null });
      const seals = await inv.noteMaintenance({ gearId: suit.id, task: 'seals' }, { kind: 'service', doneOn: shift(-5) });
      await inv.saveMaintenance({ id: seals.id, gearId: suit.id, task: 'seals', intervalMonths: 24, intervalDives: null });
      const bcdCheck = await inv.noteMaintenance({ gearId: bcd.id, task: 'inspection' }, { kind: 'inspection', doneOn: shift(-4) });
      await inv.saveMaintenance({ id: bcdCheck.id, gearId: bcd.id, task: 'inspection', intervalMonths: 12, intervalDives: null });
      // The cylinder: inspected every year, last 11 months ago: due next month (« Bientôt »).
      const visual = await inv.noteMaintenance({ gearId: cylinder.id, task: 'inspection' }, { kind: 'inspection', doneOn: shift(-11) });
      await inv.saveMaintenance({ id: visual.id, gearId: cylinder.id, task: 'inspection', intervalMonths: 12, intervalDives: null });
    });
    // The dive's suit is the logbook's own text (what Subsurface reads), the piece's name; its computer gets the diver's name.
    await computerChange({ action: 'rename', model: 'Sample', serial: '41A07F', value: names.computer });
    const dive = logbook.dives.find((d) => /Kinghorn/.test(d.site ?? ''));
    if (dive.suit !== names.suit) await saveDiveChanges(dive.id, { suit: names.suit });
    // The dives read before keep the old name: in the core's cache (lib/core-cache.js) and among the preloaded details.
    (await import('/src/lib/core-cache.js')).invalidateCoreCache();
    (await import('/src/lib/dive-preload.js')).forgetAllDives();
    await loadInventory();
    return 1;
  }, [gearNames(lang), new Date().toISOString().slice(0, 10)]);
  await sleep(1000);
}

/** The diver's certifications, medical certificate and informations, per language (the diver's own words). */
function profileTexts(lang) {
  return {
    en: { relation: 'Partner', doctor: 'Dr. Martin', notes: 'Fit to dive' },
    fr: { relation: 'Conjointe', doctor: 'Dre Martin', notes: 'Apte à la plongée' },
    de: { relation: 'Partnerin', doctor: 'Dr. Martin', notes: 'Tauchtauglich' },
    es: { relation: 'Pareja', doctor: 'Dra. Martin', notes: 'Apto para bucear' },
    ja: { relation: '配偶者', doctor: 'マーティン医師', notes: 'ダイビング可' },
    it: { relation: 'Compagna', doctor: 'Dott.ssa Martin', notes: 'Idoneo all’immersione' },
    ko: { relation: '배우자', doctor: '마틴 의사', notes: '다이빙 가능' },
    zh: { relation: '配偶', doctor: '马丁医生', notes: '适合潜水' },
  }[lang];
}

/**
 * Writes the diver profile through the app's own profile store (lib/profile.svelte.js, as « Mon profil » saves it): three
 * certification cards, a medical certificate valid for another year and the informations (date of birth, emergency contact,
 * blood group). What an earlier run left is removed first.
 */
async function seedProfile(tab, lang) {
  await tab.run(async ([words, today]) => {
    const { changeProfile, diver, loadProfile } = await import('/src/lib/profile.svelte.js');
    await loadProfile();
    for (const c of [...diver.certs]) await changeProfile((p) => p.deleteCertification(c.id));
    const shift = (months) => {
      const d = new Date(today);
      d.setMonth(d.getMonth() + months);
      return d.toISOString().slice(0, 10);
    };
    await changeProfile(async (p) => {
      await p.saveCertification({ agency: 'PADI', level: 'Open Water Diver', number: '1803K22874', issuedOn: '2019-07-14', instructor: 'Alex' });
      await p.saveCertification({ agency: 'PADI', level: 'Advanced Open Water Diver', number: '2006L41592', issuedOn: '2020-06-21' });
      await p.saveCertification({ agency: 'TDI', level: 'Advanced Nitrox Diver', number: 'TDI-58213', issuedOn: '2024-05-18' });
      await p.saveDocument({ kind: 'medical', startsOn: shift(-2), expiresOn: shift(10), doctor: words.doctor, notes: words.notes });
      await p.saveInfo({ fullName: '', dateOfBirth: '1984-03-09', emergency: { name: 'Sam Tremblay', relation: words.relation, phone: { country: 'CA', number: '4185550142' } }, bloodGroup: 'O+' });
    });
    return 1;
  }, [profileTexts(lang), new Date().toISOString().slice(0, 10)]);
  await sleep(1000);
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
async function openDive(tab, rowSelector = '.bc-dive-row--link') {
  await tab.run((sel) => {
    const rows = [...document.querySelectorAll(sel)].filter((n) => n.getClientRects().length && !n.closest('.bc-pane-opening'));
    const row = rows.find((n) => /Kinghorn/.test(n.textContent ?? '')) ?? rows[0];
    /** @type {HTMLElement} */ (row).click();
    return 1;
  }, rowSelector);
  await waitFor(tab, () => !!document.querySelector('.page-current svg path, .page-current canvas') && [...document.querySelectorAll('.bc-dive-profile--filter')].some((n) => n.getClientRects().length), undefined, 'the dive profile');
  await sleep(1000);
  // The layers are remembered for the session and shared by every profile on the page (the tablet also draws the dives a
  // swipe leads to): each layer is tapped once, in one profile, then read again until all are on.
  // The layers are found by the app's own labels in the language on screen (« Computed ceiling » in English), else by
  // the start of their words.
  const layers = async (click) => {
    const { t } = await import('/src/lib/i18n.js');
    const names = ['profile.temperature', 'profile.tissues', 'profile.ceilingCalc'].map((k) => t(k));
    let off = 0;
    const tapped = new Set();
    for (const button of document.querySelectorAll('.bc-dive-profile--filter')) {
      if (!button.getClientRects().length) continue;
      const label = button.textContent?.trim() ?? '';
      const want = names.some((n) => label.startsWith(n)) || /^(Temp|Tissu|Tissue|Plafond|Ceiling|Gewebe|Deckelung|Tejidos|Techo|Tessuti|水温|温度|減圧天井|組織|수온|감압 한계|조직|减压上限|组织)/.test(label);
      if (want && button.getAttribute('aria-pressed') !== 'true') {
        off++;
        if (click && !tapped.has(label)) {
          tapped.add(label);
          /** @type {HTMLElement} */ (button).click();
        }
      }
    }
    return off;
  };
  for (let i = 0; i < 6 && (await tab.run(layers, true)); i++) await sleep(1000);
  await sleep(1500);
  if (await tab.run(layers, false)) throw new Error('the profile layers did not stay on');
}

/** The dive's Équipement: on the phone its group scrolled under the tab row, on the tablet and the desktop its tab. */
async function toEquipmentTab(tab, phone, desk = false) {
  await tab.run(() => {
    const b = [...document.querySelectorAll('.page-current [role="tab"][data-tab="equipment"], .bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0);
    /** @type {HTMLElement} */ (b).click();
    return 1;
  });
  await sleep(phone ? 1500 : 1200);
  // The desktop's pane: the tab row brought to the top of the pane (it does not stick there), the cards under it.
  if (desk) {
    await tab.run(() => {
      const row = [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0);
      const content = row.closest('.page-content');
      content.scrollTop += row.getBoundingClientRect().top - content.getBoundingClientRect().top - 12;
      // The pane ends below the cards: it may not scroll that far, and leaves a line of text cut at its top edge. Then
      // brought down until that line shows whole.
      const edge = content.getBoundingClientRect().top;
      const cut = [...content.querySelectorAll('*')]
        .filter((el) => !el.children.length && el.textContent?.trim() && el.getClientRects().length)
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.top < edge && r.bottom > edge);
      if (cut.length) content.scrollTop -= edge - Math.min(...cut.map((r) => r.top)) + 8;
      return 1;
    });
    await sleep(1000);
  } else if (!phone) {
  // The tablet's pane: the Kit card brought up just under the tab row, which stays at the top of the pane.
    await tab.run(() => {
      const row = [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0);
      const kit = [...document.querySelectorAll('.bc-dive-detail [data-card="kit"]')].find((x) => x.getBoundingClientRect().width > 0);
      const content = row.closest('.page-content');
      content.scrollTop += kit.getBoundingClientRect().top - content.getBoundingClientRect().top - row.parentElement.getBoundingClientRect().height - 12;
      // Once scrolled the page's bar and the tab row stick at the top: measured again, the card placed under them.
      content.scrollTop += kit.getBoundingClientRect().top - row.parentElement.getBoundingClientRect().bottom - 12;
      return 1;
    });
    await sleep(1000);
  }
}

/** The certifications and documents of the diver profile (Benthic+), in the Profil section's pane. */
async function toProfileCerts(tab) {
  await tab.run(async () => {
    (await import('/src/lib/navigation.svelte.js')).openProfilePath('/profile/certs/');
    return 1;
  });
  await waitFor(tab, () => /PADI/.test(/** @type {HTMLElement} */ (document.querySelector('#view-profile'))?.innerText ?? ''), undefined, 'the certifications');
  await sleep(2500);
}

/** The service reminders: the Profile view (Benthic+), then its « Entretien » row, tapped again until the list shows. */
async function toMaintenance(tab) {
  await toTab(tab, 'profile');
  const shown = () => [...document.querySelectorAll('.bc-maintenance-list--figures, .bc-maintenance-page--figures')].some((n) => n.getClientRects().length);
  for (let attempt = 0; attempt < 6 && !(await tab.run(shown)); attempt++) {
    await tab.run((n) => {
      // The phone's row (a link), the tablet's (a button with the amber tile), else the tablet's « Entretien » card at the top
      // of the equipment beside it, turn about.
      const rows = [...document.querySelectorAll('a.bc-profile--row[href="/profile/maintenance/"], .bc-profile-nav--row')].filter((r) => r.getClientRects().length && (r.matches('a') || r.querySelector('.bc-profile-nav--tile-amber')));
      const card = [...document.querySelectorAll('.bc-gear-list--upkeep')].find((r) => r.getClientRects().length);
      const target = n % 2 && card ? card : rows[0] ?? card;
      // From the third attempt, the profile view's own router (on the iPad the row's tap may reach another view's).
      if (n >= 2) document.querySelector('#view-profile').f7View.router.navigate('/profile/maintenance/', { reloadCurrent: true, animate: false });
      else /** @type {HTMLElement|undefined} */ (target)?.click();
      return 1;
    }, attempt);
    await sleep(2500);
  }
  if (!(await tab.run(shown))) {
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, 'maintenance-failed.png'), Buffer.from(data, 'base64'));
    throw new Error('the reminders did not open');
  }
  await sleep(2000);
}

/**
 * Opens one reminder of the list: `index` 0 is the overdue one (the list's first), 1 the one due soon. On the tablet it opens
 * in the pane beside the list; on the phone as its own page.
 */
async function openReminder(tab, index) {
  await tab.run((i) => {
    const rows = [...document.querySelectorAll('.bc-maintenance-list--row, .page-current .bc-maintenance-page--row')].filter((n) => n.getClientRects().length);
    /** @type {HTMLElement} */ (rows[i]).click();
    return 1;
  }, index);
  await sleep(2000);
}

/** Back from a reminder's page to the list, on the phone. */
async function backToReminders(tab) {
  await tab.run(() => {
    document.querySelector('#view-profile').f7View.router.back();
    return 1;
  });
  await waitFor(tab, () => [...document.querySelectorAll('.page-current .bc-maintenance-page--row')].some((n) => n.getClientRects().length), undefined, 'the reminders');
  await sleep(1000);
}

/** Shows one of the main views (logbook, statistics, tools), as a tap on the navigation bar or the rail does. */
async function toTab(tab, which) {
  await tab.run(async (w) => (await import('/src/lib/navigation.svelte.js')).showSection(w), which);
  await sleep(2000);
}

/** The tablet's statistics: the first chart card (dives per year) opened larger in the pane beside the list. */
async function openChart(tab) {
  await waitFor(tab, () => !!document.querySelector('.page-master a.bc-statistics--chart-link'), undefined, 'the chart cards');
  // Tapped again while the pane stays empty (a page change still running drops it, lib/router-guard.js).
  const shown = () => !!document.querySelector('.bc-statistics-chart .bc-bar-chart--value');
  for (let attempt = 0; attempt < 4 && !(await tab.run(shown)); attempt++) {
    await tab.run(() => {
      /** @type {HTMLElement} */ (document.querySelector('.page-master a.bc-statistics--chart-link')).click();
      return 1;
    });
    await sleep(2500);
  }
  await waitFor(tab, shown, undefined, 'the chart in the pane');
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
async function toPlanner(tab, scroll = false, desk = false) {
  if (!desk) await toTab(tab, 'tools');
  // Asked again while the router drops it (a page change still running, lib/router-guard.js).
  // The desktop's planner is in the Outils pane already (openDesktopTool), once its code is loaded (slow on a cold server).
  if (desk) await waitFor(tab, (sel) => document.querySelectorAll(sel).length >= 2, LEVEL_FIELDS, 'the planner').catch(() => {});
  for (let attempt = 0; !desk && attempt < 4 && (await tab.run((sel) => document.querySelectorAll(sel).length, LEVEL_FIELDS)) < 2; attempt++) {
    await tab.run(() => {
      document.querySelector('#view-tools').f7View.router.navigate('/plan/new');
      return 1;
    });
    await waitFor(tab, (sel) => document.querySelectorAll(sel).length >= 2, LEVEL_FIELDS, 'the planner').catch(() => {});
  }
  await sleep(1500);
  const levels = await tab.run((sel) => document.querySelectorAll(sel).length, LEVEL_FIELDS);
  if (levels < 2) {
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, 'planner-failed.png'), Buffer.from(data, 'base64'));
    throw new Error(`no level fields in the planner (${await tab.run(() => [...document.querySelectorAll('.page-current input')].map((n) => n.parentElement.className).join(' | '))})`);
  }
  for (const [i, text] of [[0, '30'], [1, '30']]) {
    await tab.run(([n, sel]) => {
      const el = /** @type {HTMLInputElement} */ ([...document.querySelectorAll(sel)][n]);
      el.focus();
      el.select();
      return 1;
    }, [i, LEVEL_FIELDS]);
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
      // Material: the result's title, 70 px down; iOS (the reading layout): its section's heading, under the bar.
      const md = document.querySelector('#view-tools .page-current .bc-planner--result-title');
      const title = md ?? document.querySelector('#view-tools .page-current .bc-planner-reading--result').previousElementSibling;
      // The page's scroller: its .page-content, or on the iPad the pane that holds the planner.
      let content = title.parentElement;
      while (content && !(content.scrollHeight > content.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(content).overflowY))) content = content.parentElement;
      content ??= title.closest('.page-content');
      const bar = document.querySelector('#view-tools .page-current .navbar, #view-tools .navbar');
      content.scrollTop += title.getBoundingClientRect().top - (md || !bar ? 70 : bar.getBoundingClientRect().bottom + 12);
      return 1;
    });
    await sleep(800);
  }
}

/** The desktop's statistics: one statistic of the list (`key`, its data-stat) shown in the pane beside it. */
async function openDesktopStatistic(tab, key) {
  await waitFor(tab, (k) => !!document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`), key, 'the statistics list');
  await tab.run((k) => {
    /** @type {HTMLElement} */ (document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`)).click();
    return 1;
  }, key);
  await waitFor(tab, (k) => document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`)?.getAttribute('aria-current') === 'true', key, 'the statistic');
  await sleep(2000);
}

/** The desktop's Outils section with one tool (`id`, its data-tool) in the pane beside the list. */
async function openDesktopTool(tab, id) {
  await toTab(tab, 'tools');
  await waitFor(tab, (i) => !!document.querySelector(`.bc-desktop-tools--row[data-tool="${i}"]`), id, 'the tools list');
  await tab.run((i) => {
    /** @type {HTMLElement} */ (document.querySelector(`.bc-desktop-tools--row[data-tool="${i}"]`)).click();
    return 1;
  }, id);
  await sleep(2500);
}

/** The gas tools: best mix. */
async function toGasTool(tab) {
  await toTab(tab, 'tools');
  // Back to the Tools home first (the planner left on top refuses the change at times), then the tool; asked again while the
  // router drops it (a page change still running, lib/router-guard.js).
  await tab.run(() => {
    const router = document.querySelector('#view-tools').f7View.router;
    if (router.history.length > 1) router.back();
    return 1;
  });
  await waitFor(tab, () => document.querySelector('#view-tools').f7View.router.history.length <= 1, undefined, 'the Tools home');
  await sleep(1000);
  const shown = () => !!document.querySelector('#view-tools .page-current.bc-gas-best-mix');
  for (let attempt = 0; attempt < 6 && !(await tab.run(shown)); attempt++) {
    // The router's call, then in turn a tap on the tool's row of the Tools home.
    await tab.run((n) => {
      const row = [...document.querySelectorAll('#view-tools .page-current a[href="/tools/best-mix"]')].find((r) => r.getClientRects().length);
      if (n % 2 && row) /** @type {HTMLElement} */ (row).click();
      else document.querySelector('#view-tools').f7View.router.navigate('/tools/best-mix');
      return 1;
    }, attempt);
    await sleep(2500);
  }
  if (!(await tab.run(shown))) {
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, 'best-mix-failed.png'), Buffer.from(data, 'base64'));
    throw new Error('the best mix tool did not open: ' + (await tab.run(() => document.querySelector('#view-tools').f7View.router.history.join(' > '))));
  }
}

// --- Files --------------------------------------------------------------------------------------------------------

/** A screenshot, flattened (no alpha: the App Store refuses it, Google Play takes either). */
async function capture(tab, name, width, height) {
  await statusBarColour(tab);
  // The pictures the page shows (the Windows menu bar's logo) loaded: one still loading is drawn as a broken image. One the
  // development server failed to serve at the first start is asked again.
  await tab.run(() => {
    for (const i of document.images) if (i.getClientRects().length && i.complete && !i.naturalWidth && i.getAttribute('src')) i.src = i.src;
    return 1;
  });
  await waitFor(tab, () => [...document.images].every((i) => !i.getClientRects().length || (i.complete && i.naturalWidth > 0)), undefined, 'the images').catch(() => console.warn(`${name}: an image did not load`));
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
  const file = path.join(outDir, `${name}.png`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(data, 'base64'));
  flatten(file);
  report(file);
}

/** Flattens a picture onto white and drops its alpha channel (24-bit PNG). */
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
