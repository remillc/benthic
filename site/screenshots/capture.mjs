// SPDX-License-Identifier: GPL-2.0
// The site's pictures of the app, made from the app itself, one per site language: the home page's tablet picture
// (task 492), Benthic Desktop's desktop picture (task 505) and the profile picture of its « Chaque plongée, en grand » slide.
//
//   node site/screenshots/capture.mjs [--lang fr,en] [--only tablet|desktop|dive|sync] [--keep-png]
//
// The desktop picture: the app's desktop layout (the core's sample logbook, Windows), a 1440 × 900 window, the logbook
// list with a dive's details and profile on the right. It writes site/images/desktop-<language>-<width>.webp at 1200
// and 600 px wide, each under 150 KB.
//
// The profile picture, Benthic Desktop's « Chaque plongée, en grand » slide (site/features.mjs, PROFILE_SHOT, task
// 2026-12-28-688): the desktop layout, the real rebreather dive « Rockport Wall » of the MacDive export
// tests/data/real-logs/macdive-imperial-gear.xml (anonymised), written as a Subsurface log with its setpoints by
// site/screenshots/ccr-dive.mjs, imported into the sample logbook as the diver imports a file (lib/logbook.svelte.js
// importFile), selected in the list, and its profile's Température, Gaz (the « Recycleur » band), ppO₂, Plafond calculé
// and Tissus layers turned on by their buttons (Consigne stays off). The picture keeps the profile's card (the profile, the
// tissues and the layer buttons, without the full-screen button) in a 1600 × 1000 window. Units are the app's defaults for the language.
// It writes site/images/profile-<language>-<width>.webp at PROFILE_SHOT.widths, each under 150 KB.
//
// The « Synchro » slide's phone picture (task 2026-12-22-652): the logbook list on an Android phone (SYNC.phone:
// 390 × 802 CSS pixels below the status bar), shown small in its frame beside Benthic Desktop's and the tablet's
// pictures. It writes site/images/phone-<language>-<width>.webp at its widths.
//
// The MacDive import needs a core (BENTHIC_HOST) and its XSLT files (BENTHIC_STAGE/xslt) as recent as the repository's.
//
// The tablet picture:
// It runs the app as tests/e2e/navigation.mjs runs it (imported for its harness: the development server, the core host
// BENTHIC_HOST of the desktop build holding the sample logbook, Chrome, CHROME), at the size of an Android tablet of
// 2000 × 1200 device pixels (1500 × 900 CSS pixels at 4/3), in the Material look, without the development switches of
// app/.env.local (route badge, performance overlay, development accounts). For each language it sets the app's
// language, opens the logbook, selects a dive (the list beside the dive's details), and keeps the box the task
// crops from a real screenshot: below Android's status bar (32 device pixels) and above its buttons, 2000 × 968.
// It writes site/images/tablet-<language>-<width>.webp at 1400 and 700 px wide (build.mjs uses them as srcset) and
// prints their sizes; each must stay under 150 KB. ImageMagick 7 (`magick`) converts the PNG.
//
// A new site language: add it to `languages` in site/build.mjs and run this script with it (the app needs the same
// language in app/src/i18n/).

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROFILE_SHOT, SYNC_SHOTS } from '../features.mjs';
import { rebreatherDive } from './ccr-dive.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const langs = (opt('lang') ?? 'fr,en').split(',');
const keepPng = argv.includes('--keep-png');
const only = opt('only');
const outDir = path.join(root, 'site', 'images');
mkdirSync(outDir, { recursive: true });

// The tablet: 2000 × 1200 device pixels at 4/3. The app gets the screen less Android's bars (status 24 CSS px at the
// top, buttons 48 at the bottom); the picture keeps its first 968 device pixels (726 CSS px), as the task's crop.
const SCALE = 4 / 3;
const WIDTH = 1500;
const HEIGHT = 900 - 24 - 48;
const CROP = 968 / SCALE;
const WIDTHS = [1400, 700];
// The desktop window: 1440 × 900 CSS pixels (the desktop layout starts at 1200), captured at twice that.
const DESKTOP = { width: 1440, height: 900, scale: 2, widths: [1200, 600] };
/** The profile picture's window: wide enough for the profile's layer buttons on one line beside the 856 px list. */
const DIVE_WINDOW = { width: 1600, height: 1000, scale: 2 };
/** The « Synchro » slide's phone: the app's window (CSS pixels) and the widths written. */
const SYNC = { phone: { width: 390, height: 802, scale: 3, widths: SYNC_SHOTS.phone } };
/** The profile picture's logbook file: the real MacDive export, anonymised (tests/data/real-logs/README.md). */
const MACDIVE = path.join(root, 'tests', 'data', 'real-logs', 'macdive-imperial-gear.xml');

// A picture given to visitors has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
const { openTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  for (const lang of only && only !== 'tablet' ? [] : langs) {
    const tab = await openTab(WIDTH, HEIGHT, false, false, false, { theme: 'md', scale: SCALE });
    try {
      await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
      await tab.run(hideFeedbackTab);
      await sleep(800);
      await selectDive(tab);
      await sleep(1500);
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: WIDTH, height: CROP, scale: 1 } });
      writePictures(`tablet-${lang}`, data, WIDTHS);
    } finally {
      tab.ws.close();
    }
  }
  for (const lang of only && only !== 'desktop' ? [] : langs) {
    const tab = await openTab(DESKTOP.width, DESKTOP.height, false, false, true, { theme: 'md', scale: DESKTOP.scale, platform: 'win32' });
    try {
      await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
      await tab.run(hideFeedbackTab);
      await sleep(800);
      await selectDesktopDive(tab, /Lock 23/);
      await sleep(2000);
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: DESKTOP.width, height: DESKTOP.height, scale: 1 } });
      writePictures(`desktop-${lang}`, data, DESKTOP.widths);
    } finally {
      tab.ws.close();
    }
  }
  for (const lang of only && only !== 'sync' ? [] : langs) {
    for (const [name, w] of /** @type {const} */ ([['phone', SYNC.phone]])) {
      const tab = await openTab(w.width, w.height, true, false, false, { theme: 'md', scale: w.scale });
      try {
        await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
        await tab.run(hideFeedbackTab);
        await sleep(800);
        await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-row--link')].some((n) => n.getClientRects().length), 'the logbook list');
        await sleep(1500);
        const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w.width, height: w.height, scale: 1 } });
        writePictures(`${name}-${lang}`, data, w.widths);
      } finally {
        tab.ws.close();
      }
    }
  }
  for (const lang of only && only !== 'dive' ? [] : langs) {
    const tab = await openTab(DIVE_WINDOW.width, DIVE_WINDOW.height, false, false, true, { theme: 'md', scale: DIVE_WINDOW.scale, platform: 'win32' });
    try {
      await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
      await tab.run(hideFeedbackTab);
      await sleep(800);
      await importRebreatherDive(tab);
      await selectDesktopDive(tab, /Rockport Wall/, true);
      await profileLayers(tab);
      await tab.run(hideExpandButton);
      await sleep(1500);
      const card = await tab.run(() => {
        const profile = [...document.querySelectorAll('.bc-dive-detail .bc-dive-profile--profile')].find((n) => n.getClientRects().length);
        const r = profile?.getBoundingClientRect();
        return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
      });
      if (!card) throw new Error('no profile card');
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...card, scale: 1 } });
      writePictures(`profile-${lang}`, data, PROFILE_SHOT.widths);
    } finally {
      tab.ws.close();
    }
  }
} finally {
  cleanup();
}
process.exit(0);

/** No picture on the site shows the « Feedback » tab (as the store pictures, site/screenshots/store.mjs). */
function hideFeedbackTab() {
  const style = document.createElement('style');
  style.textContent = '.bc-feedback-tab { display: none !important; }';
  document.head.append(style);
  return 1;
}

/**
 * Writes site/images/<name>-<width>.webp for each width from a PNG screenshot (base64) and prints their sizes.
 * @param {string} name @param {string} data @param {number[]} widths
 */
function writePictures(name, data, widths) {
  const png = path.join(outDir, `${name}.png`);
  writeFileSync(png, Buffer.from(data, 'base64'));
  for (const w of widths) {
    const file = path.join(outDir, `${name}-${w}.webp`);
    const r = spawnSync('magick', [png, '-resize', `${w}x`, '-strip', '-quality', '82', '-define', 'webp:method=6', file], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`magick: ${r.stderr}`);
    const kb = Math.round(statSync(file).size / 1024);
    console.log(`${path.relative(root, file)}: ${kb} KB${kb >= 150 ? '  (over 150 KB)' : ''}`);
  }
  if (!keepPng) rmSync(png);
}

/**
 * The desktop logbook on screen, one dive selected: its details and profile on the right of the list.
 * @param {any} tab @param {RegExp} site the dive's row, else the first row (unless `strict`) @param {boolean} [strict]
 */
async function selectDesktopDive(tab, site, strict = false) {
  const ok = await tab.run(async (source, strict) => {
    const site = new RegExp(source);
    for (let i = 0; i < 50; i++) {
      const rows = [...document.querySelectorAll('.bc-desktop-logbook--row')].filter((n) => n.getClientRects().length && !n.closest('.bc-pane-opening'));
      const row = rows.find((n) => site.test(n.textContent ?? '')) ?? (strict ? undefined : rows[0]);
      if (row) {
        /** @type {HTMLElement} */ (row).click();
        return true;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  }, site.source, strict);
  if (!ok) throw new Error(`no ${site} row in the desktop logbook`);
  await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-profile--filter')].some((n) => n.getClientRects().length), 'the dive profile');
  await sleep(1000);
}

/** The profile's full-screen button is not in the picture (the mock-up has none). */
function hideExpandButton() {
  const style = document.createElement('style');
  style.textContent = '.bc-dive-profile--expand { display: none !important; }';
  document.head.append(style);
  return 1;
}

/**
 * The rebreather dive « Rockport Wall » (site/screenshots/ccr-dive.mjs, from the MacDive export) imported into the open
 * logbook through the app, as a file the diver chose (the core's import, saved). The harness reopens the same logbook for
 * each language: the second time the core finds no new dive (NO_NEW_DIVES), and the dive is already there.
 */
async function importRebreatherDive(tab) {
  const text = rebreatherDive(readFileSync(MACDIVE, 'utf8'));
  const result = await tab.run(async (data) => {
    const { importFile } = await import('/src/lib/logbook.svelte.js');
    try {
      return String(await importFile(new File([data], 'rockport-wall.ssrf', { type: 'text/xml' })));
    } catch (e) {
      return String(/** @type {Error} */ (e)?.message ?? e);
    }
  }, text);
  if (!/^1$|NO_NEW_DIVES/.test(result)) throw new Error(`rebreather dive import: ${result}`);
  // The import's progress line or screen, closed before the picture.
  await sleep(1500);
}

/**
 * The profile's Température, ppO₂, Plafond calculé and Tissus layers turned on by their buttons, found by the app's own labels
 * in the language on screen, read again until all are on.
 */
async function profileLayers(tab) {
  const layers = async (click) => {
    const { t } = await import('/src/lib/i18n.js');
    const wanted = new Set([t('profile.temperature'), t('profile.gas'), t('profile.ppo2'), t('profile.ceilingCalc'), t('profile.tissues')]);
    const seen = new Set();
    // One tap per layer: the layers are shared by every profile on the page.
    const tapped = new Set();
    let off = 0;
    for (const button of document.querySelectorAll('.bc-dive-profile--filter')) {
      if (!button.getClientRects().length) continue;
      const label = button.querySelector('.bc-dive-profile--face-shown')?.textContent?.trim() ?? '';
      if (!wanted.has(label)) continue;
      seen.add(label);
      if (button.getAttribute('aria-pressed') !== 'true') {
        off++;
        if (click && !tapped.has(label)) {
          tapped.add(label);
          /** @type {HTMLElement} */ (button).click();
        }
      }
    }
    return off + wanted.size - seen.size;
  };
  for (let i = 0; i < 6 && (await tab.run(layers, true)); i++) await sleep(1000);
  if (await tab.run(layers, false)) throw new Error('the profile layers are not all on');
}

/** Waits until `check` holds in the page. */
async function waitFor(tab, check, label) {
  for (let i = 0; i < 60; i++) {
    if (await tab.run(check)) return;
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${label}`);
}

/** The logbook on screen, one dive selected: its details beside the list. */
async function selectDive(tab) {
  const ok = await tab.run(async () => {
    for (let i = 0; i < 50; i++) {
      // The sample logbook's latest dive with a site (Lock 23, as in the task's screenshot), else the first one.
      const rows = [...document.querySelectorAll('.bc-dive-row--link')].filter((n) => n.getClientRects().length);
      const row = rows.find((n) => /Lock 23/.test(n.textContent ?? '')) ?? rows[0];
      if (row) {
        /** @type {HTMLElement} */ (row).click();
        return true;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  });
  if (!ok) throw new Error('no dive row in the logbook');
}
