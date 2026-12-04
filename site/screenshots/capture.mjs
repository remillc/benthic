// SPDX-License-Identifier: GPL-2.0
// The home page's tablet picture (task 492), made from the app itself, one per site language.
//
//   node site/screenshots/capture.mjs [--lang fr,en] [--keep-png]
//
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
const outDir = path.join(root, 'site', 'images');
mkdirSync(outDir, { recursive: true });

// The tablet: 2000 × 1200 device pixels at 4/3. The app gets the screen less Android's bars (status 24 CSS px at the
// top, buttons 48 at the bottom); the picture keeps its first 968 device pixels (726 CSS px), as the task's crop.
const SCALE = 4 / 3;
const WIDTH = 1500;
const HEIGHT = 900 - 24 - 48;
const CROP = 968 / SCALE;
const WIDTHS = [1400, 700];

// A picture given to visitors has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
const { openTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

try {
  for (const lang of langs) {
    const tab = await openTab(WIDTH, HEIGHT, false, false, false, { theme: 'md', scale: SCALE });
    try {
      await tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), lang);
      await sleep(800);
      await selectDive(tab);
      await sleep(1500);
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: WIDTH, height: CROP, scale: 1 } });
      const png = path.join(outDir, `tablet-${lang}.png`);
      writeFileSync(png, Buffer.from(data, 'base64'));
      for (const w of WIDTHS) {
        const file = path.join(outDir, `tablet-${lang}-${w}.webp`);
        const r = spawnSync('magick', [png, '-resize', `${w}x`, '-strip', '-quality', '82', '-define', 'webp:method=6', file], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`magick: ${r.stderr}`);
        const kb = Math.round(statSync(file).size / 1024);
        console.log(`${path.relative(root, file)}: ${kb} KB${kb >= 150 ? '  (over 150 KB)' : ''}`);
      }
      if (!keepPng) rmSync(png);
    } finally {
      tab.ws.close();
    }
  }
} finally {
  cleanup();
}
process.exit(0);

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
