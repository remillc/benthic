// SPDX-License-Identifier: GPL-2.0
// The site's pictures of the app, made from the app itself, one per site language: the home page's tablet picture
// (task 492) and Benthic Bureau's desktop picture (task 505).
//
//   node site/screenshots/capture.mjs [--lang fr,en] [--only tablet|desktop] [--keep-png]
//
// The desktop picture: the app's desktop layout (the core's sample logbook, Windows), a 1440 × 900 window, the logbook
// list with a dive's details and profile on the right. It writes site/images/desktop-<language>-<width>.webp at 1200
// and 600 px wide, each under 150 KB.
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
import { mkdirSync, statSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

// A picture given to visitors has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
const { openTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  for (const lang of only === 'desktop' ? [] : langs) {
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
  for (const lang of only === 'tablet' ? [] : langs) {
    const tab = await openTab(DESKTOP.width, DESKTOP.height, false, false, true, { theme: 'md', scale: DESKTOP.scale, platform: 'win32' });
    try {
      await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
      await tab.run(hideFeedbackTab);
      await sleep(800);
      await selectDesktopDive(tab);
      await sleep(2000);
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: DESKTOP.width, height: DESKTOP.height, scale: 1 } });
      writePictures(`desktop-${lang}`, data, DESKTOP.widths);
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

/** The desktop logbook on screen, one dive selected: its details and profile on the right of the list. */
async function selectDesktopDive(tab) {
  const ok = await tab.run(async () => {
    for (let i = 0; i < 50; i++) {
      const rows = [...document.querySelectorAll('.bc-desktop-logbook--row')].filter((n) => n.getClientRects().length && !n.closest('.bc-pane-opening'));
      const row = rows.find((n) => /Lock 23/.test(n.textContent ?? '')) ?? rows[0];
      if (row) {
        /** @type {HTMLElement} */ (row).click();
        return true;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  });
  if (!ok) throw new Error('no dive row in the desktop logbook');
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
