// SPDX-License-Identifier: GPL-2.0
// The App Store screenshots of Benthic Dive Log (task 2026-12-27-686), made from the app in one language:
//
//   node site/screenshots/appstore.mjs --lang fr [--only iphone|ipad] [--scene 1,2] [--keep-raw] [--frames-only]
//   (site/screenshots/store.mjs --store apple runs it once per language, after the header images)
//   node site/screenshots/appstore.mjs --lang fr --play [--only phone|tablet] [--scene 1,2] [--frames-only]
//   (Google Play, task 2027-01-01-699: the same nine scenes in the Android look, see « Google Play » below;
//   site/screenshots/store.mjs, the Play store, runs it once per language)
//   node site/screenshots/appstore.mjs --lang fr --microsoft [--scene 1,2] [--frames-only]   (Benthic Desktop on Windows: the
//   Microsoft Store's six 3840 × 2160 screenshots, see windowsScreens; site/screenshots/store.mjs --store microsoft runs it
//   once per language)
//
// Nine scenes on each device, in the order of the mock-ups (docs/mockups/app-store, capture-iphone-N and capture-ipad-N):
//   1 download (iPhone: a download in progress; iPad: the logbook with dive N° 64 and the « Avion dans … » banner),
//   2 dive (iPhone: N° 64's page; iPad: its profile full screen, Température and Déco on, the cursor in the deco),
//   3 trip (Bonaire), 4 species (Baliste picasso), 5 sites (the map of Québec), 6 statistics, 7 planner (from dive N° 57),
//   8 service, 9 sync (a Mac, an iPad and an iPhone showing the logbook).
// The app runs as tests/e2e/navigation.mjs runs it (its harness: the development server, the core host, headless Chrome with
// WebGL for the maps), as a Benthic+ account named Valérie Tremblay, with the demo logbook of appstore-logbook.mjs, the clock
// set to Monday 2026-12-21, 18 h 22, and the Benthic+ data (gear and reminders, the trip's details and photos, the species
// observed with their catalogue photos and description) written into the app's own stores before the pictures. Each screen is
// captured at the mock-up's size (iPhone 390 × 844, iPad 1180 × 820, Mac 1440 × 900 points), then put into its mock-up's
// frame: the capture-*.dc.html page with the screen in place of its drawing and the caption in the language
// (appstore-text.json), rendered at 1320 × 2868 (iPhone) or 2752 × 2064 (iPad), without alpha, into
// build/store/appstore/<lang>/{iphone,ipad}/NN-<scene>.png. French uses the app's Canadian French with ISO dates, as the
// mock-ups do; the other languages the app's own texts and the language's date format.
//
// Google Play (--play, docs/mockups/google-play, capture-android-N and capture-tablette-android-N): the same scenes, captions
// and demo data in the Android look (Material), the phone at 390 × 844 dp with its 32 dp status band (the board draws the
// punch-hole camera), the tablet at 1280 × 800 dp under a 24 dp status bar (the time, Wi-Fi and battery). What differs from
// the iPad: tablet scene 2 is the dive's page with its tab row (Informations), scene 6 the statistics as they open (the pane
// beside them empty), and scene 9 shows a Windows computer (Benthic Desktop's window, 1440 × 900) instead of the Mac. The
// pictures go to build/store/phone-<lang>-N.png (1236 × 2472) and tablet10-<lang>-N.png (2560 × 1600), without alpha, and the
// feature graphic to build/store/feature-<lang>.png (1024 × 500, image-presentation-google-play: the logo, « Benthic », the
// site's headline, the tablet's logbook and the phone's Baliste picasso).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { appstoreLogbook, WORDS } from './appstore-logbook.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const MOCKUPS = path.join(root, 'docs/mockups/app-store');
const PLAY_MOCKUPS = path.join(root, 'docs/mockups/google-play');
const TEXT = JSON.parse(readFileSync(path.join(here, 'appstore-text.json'), 'utf8'));
const { values: opt } = parseArgs({
  options: {
    lang: { type: 'string', default: 'fr' }, only: { type: 'string' }, scene: { type: 'string' },
    'keep-raw': { type: 'boolean', default: false }, 'frames-only': { type: 'boolean', default: false },
    microsoft: { type: 'boolean', default: false }, play: { type: 'boolean', default: false },
  },
});
const lang = opt.lang;
if (!TEXT.captions[lang]) throw new Error(`unknown language ${lang}`);
const scenes = opt.scene ? opt.scene.split(',').map(Number) : opt.microsoft ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
const PLAY = opt.play;
const want = (device) => !opt.only || opt.only === device;
const outDir = PLAY ? path.join(root, 'build/store') : path.join(root, 'build/store/appstore', lang);
const rawDir = path.join(root, PLAY ? 'build/store/play-raw' : 'build/store/appstore-raw', lang);
mkdirSync(rawDir, { recursive: true });

const IPHONE_SCENES = ['download', 'dive', 'trip', 'species', 'sites', 'statistics', 'planner', 'service', 'sync'];
const IPAD_SCENES = ['logbook', 'dive', 'trip', 'species', 'sites', 'statistics', 'planner', 'service', 'sync'];
/** The screens, in points, and the scale they are captured at (at least the frame's, so nothing is enlarged). */
const IPHONE = { width: 390, height: 844, scale: 3, top: 54, bottom: 34, mobile: true };
const IPAD = { width: 1180, height: 820, scale: 2.5, top: 24, bottom: 20, mobile: false };
const MAC = { width: 1440, height: 900, scale: 1.5 };
/** Google Play's devices (--play): an Android phone and a 10-inch tablet in the Material look, the status bar's height as
 * the top safe area (the tablet's drawn: androidStatusBar); Benthic Desktop's window on Windows for scene 9. */
const ANDROID_PHONE = { width: 390, height: 844, scale: 3, top: 32, bottom: 0, mobile: true, theme: 'md' };
const ANDROID_TABLET = { width: 1280, height: 800, scale: 2, top: 24, bottom: 0, mobile: false, theme: 'md', statusBar: true };
const PHONE = PLAY ? ANDROID_PHONE : IPHONE;
const TABLET = PLAY ? ANDROID_TABLET : IPAD;
/** The devices' names: in the options (--only), the shots and the frames. */
const [PHONE_NAME, TABLET_NAME] = PLAY ? ['phone', 'tablet'] : ['iphone', 'ipad'];
/** The Microsoft Store's window (--microsoft): Benthic Desktop on Windows, 1440 × 900 at 2.3 (the boards' scale), and its scenes. */
const WINDOWS = { width: 1440, height: 900, scale: 2.3 };
const WINDOWS_SCENES = ['logbook', 'download', 'trip', 'species', 'statistics', 'service'];
/** The app's language: French is the app's Canadian French (the mock-ups' « 10 h 40 »); its dates ISO, as in the mock-ups. */
const APP_LANG = { fr: 'fr-CA' };
const DATE_FORMAT = { fr: 'iso' };
/**
 * The pictures' clock: Monday 2026-12-21, 18 h 22, local time (the last dive « today », the flight banner « 17 h 05 »). The
 * Microsoft Store's set two days later: no flight banner over its logbook, the two dives read in its download new ones.
 */
const CLOCK = "(()=>{const D=Date;const at=new D('" + (opt.microsoft ? '2026-12-23T18:22:00' : '2026-12-21T18:22:00') + "').getTime();const t0=D.now();class FakeDate extends D{constructor(...a){if(a.length)super(...a);else super(D.now()-t0+at+(window.__bcShift||0));}static now(){return D.now()-t0+at+(window.__bcShift||0);}}window.Date=FakeDate;})()";

// A picture given to the store has no debug overlay and no development account button.
process.env.VITE_SHOW_ROUTE = '';
process.env.VITE_SHOW_PERF = '';
process.env.VITE_DEV_ACCOUNTS = '';
process.env.BENTHIC_SAMPLE = appstoreLogbook(lang);
process.env.BC_CHROME_GL = '1';
const { openTab, blankTab, sleep, cleanup } = await import('../../tests/e2e/navigation.mjs');

const image = (name) => {
  const file = path.join(MOCKUPS, 'images', name);
  const mime = name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`;
};

try {
  const shots = {};
  if (opt.microsoft) {
    await windowsScreens();
  } else if (opt['frames-only']) {
    // --frames-only: the screens of an earlier run (kept with --keep-raw) put into their frames again.
    const raw = (name) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, path.join(rawDir, `${name}-${n}.png`)]));
    for (const d of [PHONE_NAME, TABLET_NAME]) shots[d] = raw(d);
    shots.mac = raw('mac');
  } else {
    if (want(PHONE_NAME)) shots[PHONE_NAME] = await phoneScreens();
    if (want(TABLET_NAME)) shots[TABLET_NAME] = await tabletScreens();
    if (scenes.includes(9)) shots.mac = await macScreen();
  }
  for (const device of [PHONE_NAME, TABLET_NAME]) {
    if (!shots[device] || !want(device)) continue;
    const dir = PLAY ? outDir : path.join(outDir, device);
    if (!opt.scene) {
      if (PLAY) for (const f of readdirSync(dir).filter((f) => new RegExp(`^${device === 'phone' ? 'phone' : 'tablet10'}-${lang}-\\d+\\.png$`).test(f))) rmSync(path.join(dir, f));
      else rmSync(dir, { recursive: true, force: true });
    }
    mkdirSync(dir, { recursive: true });
    for (const n of scenes) await compose(device, n, shots, dir);
  }
  // The feature graphic: the tablet's logbook (scene 1) and the phone's Baliste picasso (scene 4).
  if (PLAY && !opt.only && existsSync(String(shots.phone?.[4])) && existsSync(String(shots.tablet?.[1]))) await feature(shots);
} finally {
  cleanup();
}
process.exit(0);

// --- The app's screens --------------------------------------------------------------------------------------------

/** Opens the app on a device, as Valérie's Benthic+ account in the language, its data written. */
async function appTab(device, extra = {}) {
  const tab = await openTab(device.width, device.height, device.mobile ?? false, false, !!extra.desktop, {
    theme: extra.desktop ? 'md' : device.theme ?? 'ios', scale: device.scale, plus: true, initScript: CLOCK, platform: extra.platform, mouse: !!extra.desktop,
  });
  // A change of language reloads the page: the language first, then the logbook again, then the other settings.
  const changed = await tab.run(async (l) => {
    const S = await import('/src/lib/settings.svelte.js');
    if (S.settings.language === l) return false;
    window.__bcOldPage = true;
    S.setAppSetting('language', l);
    return true;
  }, APP_LANG[lang] ?? lang).catch(() => true);
  if (changed) await waitFor(tab, () => !window.__bcOldPage, 'the page in its language', 30000).catch(() => {});
  await sleep(2000);
  await waitFor(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-desktop-logbook--row'), 'the logbook', 60000);
  // The demo logbook, not another one (a logbook an earlier run left loaded): its 64 dives, else no picture.
  await waitFor(tab, async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives.length === 64, 'the demo logbook (64 dives)', 30000);
  await tab.run(async (dateFormat) => {
    const S = await import('/src/lib/settings.svelte.js');
    await S.setAppSetting('dateFormat', dateFormat);
    await S.setAppSetting('flightWait', '24');
    return S.settings.language;
  }, DATE_FORMAT[lang] ?? 'system');
  await sleep(1000);
  tab.device = device;
  await prepare(tab);
  await seed(tab);
  return tab;
}

/**
 * What a page needs before each picture, again after the development server reloaded it (it does when it meets a dependency
 * for the first time): no « Feedback » tab, the device's safe area, the account's name.
 */
async function prepare(tab) {
  const device = tab.device;
  await waitFor(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-desktop-logbook--row'), 'the logbook', 60000);
  await tab.run(async ([top, bottom]) => {
    const style = document.createElement('style');
    style.textContent = '.bc-feedback-tab { display: none !important; }';
    document.head.append(style);
    if (top != null) {
      document.documentElement.style.setProperty('--bc-safe-top', `${top}px`);
      document.documentElement.style.setProperty('--bc-safe-bottom', `${bottom}px`);
    }
    const N = await import('/src/lib/diver-name.svelte.js');
    N.accountIdentity.email = 'diver@benthic.test';
    N.accountIdentity.name = 'Valérie Tremblay';
    window.__bcPrepared = true;
    return 1;
  }, [device.top ?? null, device.bottom ?? null]);
  if (device.statusBar) await androidStatusBar(tab);
}

/**
 * The Android tablet's status bar over its 24 dp top band, as the mock-ups draw it: the time on the left (the pictures'
 * clock, in the app's language: « 18 h 22 » in French), Wi-Fi and a full battery on the right, in ink (the band shows the
 * page's background under it).
 */
async function androidStatusBar(tab) {
  await tab.run((locale) => {
    document.querySelector('.bc-store-status-bar')?.remove();
    const bar = document.createElement('div');
    bar.className = 'bc-store-status-bar';
    bar.style.cssText = 'position: fixed; z-index: 20000; inset: 0 0 auto; height: 24px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; box-sizing: border-box; pointer-events: none; color: #1F2124; font: 500 14px/1 Roboto, system-ui, sans-serif;';
    const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date());
    bar.innerHTML = `<span>${time}</span><span style="display: flex; gap: 6px; align-items: center">`
      + '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21 0.6 7.6A17.5 17.5 0 0 1 12 3.5c4.3 0 8.3 1.5 11.4 4.1Z"/></svg>'
      + '<svg width="9" height="16" viewBox="0 0 9 16" fill="currentColor"><rect x="2.5" y="0" width="4" height="2" rx="0.5"/><rect x="0" y="1.5" width="9" height="14.5" rx="1.5"/></svg></span>';
    document.body.append(bar);
    return 1;
  }, APP_LANG[lang] ?? lang);
}

/** Polls the page until `check` is true. */
async function waitFor(tab, check, label, ms = 20000, arg) {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (await tab.run(check, arg).catch(() => false)) return;
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${label}`);
}

/** Captures the screen as it is into build/store/appstore-raw/<lang>/<name>.png. */
async function shot(tab, name, device) {
  await sleep(600);
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: device.width, height: device.height, scale: 1 } });
  const file = path.join(rawDir, `${name}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`  ${path.relative(root, file)}`);
  return file;
}

async function phoneScreens() {
  const tab = await appTab(PHONE);
  const out = {};
  try {
    // The download last: its page stays over the views.
    for (const n of [...scenes.filter((x) => x !== 1), ...scenes.filter((x) => x === 1)]) {
      await home(tab);
      try {
      if (n === 1) await download(tab);
      if (n === 2) await openDive64(tab, false);
      if (n === 3) await openTrip(tab);
      if (n === 4) await openSpecies(tab, false);
      if (!(await ready(tab, n))) { console.log(`  ${PHONE_NAME} scene ${n}: again`); await home(tab); if (n === 4) await openSpecies(tab, false); }
      if (n === 5) await openSites(tab);
      if (n === 6) await section(tab, 'statistics');
      if (n === 7) await openPlanner(tab);
      if (n === 8) await openService(tab, false);
      } catch (e) {
        console.log(`  ${PHONE_NAME} scene ${n} failed: ${e.message}`);
      }
      out[n] = await shot(tab, `${PHONE_NAME}-${n}`, PHONE);
    }
  } finally {
    tab.ws.close();
  }
  return out;
}

async function tabletScreens() {
  const tab = await appTab(TABLET);
  const out = {};
  try {
    for (const n of [...scenes.filter((x) => x !== 2), ...scenes.filter((x) => x === 2)]) {
      await home(tab);
      try {
      if (n === 1 || n === 9) await openDive64(tab, false);
      if (n === 2) await (PLAY ? diveTabs(tab) : fullProfile(tab));
      if (n === 3) await openTrip(tab);
      if (n === 4) await openSpecies(tab, true);
      if (!(await ready(tab, n))) { console.log(`  ${TABLET_NAME} scene ${n}: again`); await home(tab); if (n === 4) await openSpecies(tab, true); }
      if (n === 5) await openSites(tab);
      if (n === 6) await (PLAY ? section(tab, 'statistics') : openSuitStatistic(tab));
      if (n === 7) await openPlanner(tab);
      if (n === 8) await openService(tab, true);
      } catch (e) {
        console.log(`  ${TABLET_NAME} scene ${n} failed: ${e.message}`);
      }
      out[n] = await shot(tab, `${TABLET_NAME}-${n}`, TABLET);
    }
  } finally {
    tab.ws.close();
  }
  return out;
}

/** The Mac: the desktop app on macOS (menu bar, ⌘ shortcuts), the logbook with dive N° 64 selected; for Google Play, the
 * same window on Windows (its menu bar in the window). */
async function macScreen() {
  const tab = await appTab(MAC, { desktop: true, platform: PLAY ? 'win32' : 'darwin' });
  try {
    // No first-run tip over the profile (« Survolez … ») on Google Play's computer.
    if (PLAY) await tab.run(async () => { (await import('/src/lib/tips.svelte.js')).setTipsEnabled(false); return 1; });
    await tab.run(() => {
      const row = [...document.querySelectorAll('.bc-desktop-logbook--row')].find((r) => /Escoumins/.test(r.textContent));
      row?.click();
      return 1;
    });
    await sleep(3000);
    return { 9: await shot(tab, 'mac-9', MAC) };
  } finally {
    tab.ws.close();
  }
}

/**
 * --microsoft: the Microsoft Store's six screenshots of Benthic Desktop (task 2027-01-01-700, docs/mockups/microsoft-store):
 * the window on Windows (its menu bar), 1440 × 900 captured at 2.3, the tips off, put into its mock-up's board
 * (capture-microsoft-N.dc.html: the App Store's background, halo and rays, the window at 240, 200 cut by the bottom edge),
 * 3840 × 2160 without alpha, into build/store/microsoft/<lang>/NN-<scene>.png. No caption, logo or pill on the pictures
 * (Microsoft's rules): the captions go into the Store's field (docs/store-listing.md).
 */
async function windowsScreens() {
  const dir = path.join(root, 'build/store/microsoft', lang);
  // The folder holds only this set (the nine 1920 × 1080 windows of earlier runs removed).
  if (!opt.scene) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const raw = {};
  if (opt['frames-only']) {
    for (const n of scenes) raw[n] = path.join(rawDir, `windows-${n}.png`);
  } else {
    const tab = await appTab(WINDOWS, { desktop: true, platform: 'win32' });
    try {
      await tab.run(async () => {
        (await import('/src/lib/tips.svelte.js')).setTipsEnabled(false);
        return 1;
      });
      // The demo logbook, not another one still loaded: its 64 dives and Bonaire trip in the Profil list, else no picture.
      await home(tab);
      await section(tab, 'profile');
      await waitFor(tab, () => /\b64\b/.test(document.querySelector('.bc-profile-nav')?.innerText ?? '') && /Bonaire/.test(document.querySelector('.bc-profile-nav')?.innerText ?? ''), 'the demo logbook in the profile', 30000).catch(async (e) => {
        console.log('  profile:', await tab.run(() => document.querySelector('.bc-profile-nav')?.innerText ?? '(no profile list)'));
        throw e;
      });
      // MapLibre loaded once before the pictures. The development server optimises it on first sight and the page's import of
      // it then fails (« Failed to fetch dynamically imported module »): the page is loaded again, the data stays.
      await home(tab);
      await openTrip(tab);
      if (!(await mapDrawn(tab, 30000))) {
        console.log('  no map yet: the page loaded again');
        await tab.send('Page.reload', { ignoreCache: false });
        await sleep(3000);
        await prepare(tab);
        await tab.run(async () => {
          (await import('/src/lib/tips.svelte.js')).setTipsEnabled(false);
          return 1;
        });
        await home(tab);
        await openTrip(tab);
        if (!(await mapDrawn(tab, 60000))) console.log('  no map after the reload');
      }
      // The download last: its dialog stays over the window.
      for (const n of [...scenes.filter((x) => x !== 2), ...scenes.filter((x) => x === 2)]) {
        await home(tab);
        try {
          if (n === 1 || n === 2) await selectDive64(tab);
          if (n === 2) await download(tab);
          if (n === 2) await dialogOverLogbook(tab);
          if (n === 3) await openTrip(tab);
          if (n === 4) await openSpecies(tab, true);
          if (n === 4 && !(await ready(tab, n))) { console.log('  Windows scene 4: again'); await home(tab); await openSpecies(tab, true); }
          // The trip's map (WebGL) drawn before the picture; on a cold development server MapLibre's first load can leave it
          // empty: the trip opened again.
          if (n === 3 && !(await mapDrawn(tab))) { console.log('  Windows scene 3: again'); await home(tab); await openTrip(tab); if (!(await mapDrawn(tab))) console.log('  no map canvas'); }
          if (n === 5) await diveYears(tab);
          if (n === 6) await openService(tab, true);
        } catch (e) {
          console.log(`  Windows scene ${n} failed: ${e.message}`);
        }
        raw[n] = await windowsShot(tab, n);
      }
    } finally {
      tab.ws.close();
    }
  }
  for (const n of scenes) await composeWindows(n, raw[n], dir);
}

/** Whether a map (WebGL) is drawn on screen, waited for `ms`. */
async function mapDrawn(tab, ms = 20000) {
  return waitFor(tab, () => [...document.querySelectorAll('.maplibregl-map canvas')].some((c) => c.getClientRects().length && c.width > 0), 'the map', ms).then(() => true, () => false);
}

/**
 * The download dialog over the logbook, as the Microsoft Store mock-up draws it (capture-microsoft-2): the app's desktop
 * dialog page shows a scrim over a plain background; for this picture its page is see-through and the logbook under it
 * stays on screen.
 */
async function dialogOverLogbook(tab) {
  await tab.run(() => {
    const style = document.createElement('style');
    style.textContent = '.page.bc-download--desktop, .bc-download--desktop .page-content { background: transparent !important; } '
      + '.page-previous { display: block !important; transform: none !important; opacity: 1 !important; visibility: visible !important; }';
    document.head.append(style);
    return 1;
  });
  await sleep(800);
}

/** The logbook's table with dive N° 64 (Les Escoumins, the newest) selected, its detail beside it, Température on. */
async function selectDive64(tab) {
  await tab.run(() => {
    const row = [...document.querySelectorAll('.bc-desktop-logbook--row')].find((r) => /Escoumins/.test(r.textContent));
    row?.click();
    return 1;
  });
  await waitFor(tab, () => !!document.querySelector('.bc-dive-detail .bc-dive-profile--filter'), 'the dive beside the table', 20000).catch(() => console.log('  no dive detail'));
  await sleep(1500);
  await layers(tab, ['temperature']);
}

/** Statistiques: « Plongées par année » in the pane, the pointer's label over the newest year (as the mock-up draws it). */
async function diveYears(tab) {
  await section(tab, 'statistics');
  const key = 'byYear';
  await waitFor(tab, (k) => !!document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`), 'the statistics list', 20000, key);
  await tab.run((k) => {
    /** @type {HTMLElement} */ (document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`)).click();
    return 1;
  }, key);
  await waitFor(tab, (k) => document.querySelector(`.bc-desktop-statistics--item[data-stat="${k}"]`)?.getAttribute('aria-current') === 'true', 'the statistic', 20000, key);
  await sleep(2500);
}

/** One screen of the Windows set: the images loaded, captured raw into build/store/appstore-raw/<lang>/windows-N.png. */
async function windowsShot(tab, n) {
  // The menu bar's logo loaded (one the development server failed to serve under load is asked again).
  await tab.run(() => {
    for (const i of document.images) if (i.getClientRects().length && i.complete && !i.naturalWidth && i.getAttribute('src')) i.src = i.src;
    return 1;
  });
  await waitFor(tab, () => [...document.images].every((i) => !i.getClientRects().length || (i.complete && i.naturalWidth > 0)), 'the images', 15000).catch(() => console.log('  an image did not load'));
  // Réduire, Agrandir and Fermer, as Windows draws them over the app's title bar (titleBarOverlay, desktop/windows.cjs;
  // tests/visual/compare.mjs draws them the same way): 46 × 36 px each.
  await tab.run(() => {
    if (document.querySelector('.bc-store-caption-buttons')) return 1;
    const el = document.createElement('div');
    el.className = 'bc-store-caption-buttons';
    el.style.cssText = `position:fixed;right:0;top:0;height:36px;z-index:2147483647;display:flex;pointer-events:none;color:${getComputedStyle(document.body).color}`;
    for (const d of ['M0 5.5h10', 'M.5 .5h9v9h-9z', 'M0 0l10 10M10 0L0 10'])
      el.insertAdjacentHTML('beforeend', `<svg width="46" height="36" viewBox="-18 -13 46 36" fill="none" stroke="currentColor"><path d="${d}"/></svg>`);
    document.documentElement.append(el);
    return 1;
  });
  await sleep(2500);
  return shot(tab, `windows-${n}`, WINDOWS);
}

/**
 * One Microsoft Store picture: the mock-up's board (docs/mockups/microsoft-store/capture-microsoft-N.dc.html) with the drawn
 * window replaced by the app's capture, rendered at 3840 × 2160 and flattened. No text is added.
 */
async function composeWindows(n, screen, dir) {
  const board = readFileSync(path.join(root, 'docs/mockups/microsoft-store', `capture-microsoft-${n}.dc.html`), 'utf8');
  const W = 3840, H = 2160;
  const html = board
    .replace(/<script src="\.\/support\.js"><\/script>/, '')
    .replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/, '')
    .replace(/<dc-import name="[^"]+" hint-size="(\d+)px,(\d+)px"><\/dc-import>/, (m, w, h) => `<img src="${pathToFileURL(screen).href}" style="display: block; width: ${w}px; height: ${h}px">`)
    .replace('<head>', '<head><style>helmet { display: none; }</style>');
  const page = path.join(tmpdir(), `bc-microsoft-${lang}-${n}.html`);
  writeFileSync(page, html);
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
    const file = path.join(dir, `${String(n).padStart(2, '0')}-${WINDOWS_SCENES[n - 1]}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    magick([file, '-background', '#072A4D', '-alpha', 'remove', '-alpha', 'off', '-strip', 'PNG24:' + file]);
    const size = spawnSync('magick', ['identify', '-format', '%w × %h %[channels]', file], { encoding: 'utf8' }).stdout.trim();
    console.log(`${path.relative(root, file)}: ${size}, ${Math.round(statSync(file).size / 1024)} KB`);
  } finally {
    tab.ws.close();
    rmSync(page, { force: true });
  }
}

/** Back to the logbook, nothing open over it. */
async function home(tab) {
  try {
    await homeOnce(tab);
  } catch (e) {
    if (!/reloaded/.test(e.message)) throw e;
    console.log('  (the page was reloaded: prepared again)');
    await sleep(3000);
    await prepare(tab);
    await homeOnce(tab);
  }
  if (!(await tab.run(() => !!window.__bcPrepared).catch(() => false))) {
    await prepare(tab);
    await homeOnce(tab);
  }
}

async function homeOnce(tab) {
  await tab.run(async () => {
    const nav = await import('/src/lib/navigation.svelte.js');
    document.querySelector('.bc-profile-fullscreen--close')?.click();
    nav.showSection('logbook');
    return 1;
  });
  for (let i = 0; i < 12; i++) {
    const left = await tab.run(() => {
      let left = 0;
      for (const v of document.querySelectorAll('.views > .view')) {
        const r = v.f7View?.router;
        if (r && r.history.length > 1) { left++; r.back(r.history[0], { force: true, animate: false }); }
      }
      return left;
    });
    if (!left) break;
    await sleep(700);
  }
  await sleep(1200);
}

async function section(tab, which) {
  await tab.run(async (w) => (await import('/src/lib/navigation.svelte.js')).showSection(w), which);
  await sleep(2500);
}

/** Whether scene `n` shows what it should: the species page its scientific name (the router has once left the Profil page on screen). */
async function ready(tab, n) {
  if (n !== 4) return true;
  return tab.run(() => [...document.querySelectorAll('.page-current')].some((p) => p.getClientRects().length && p.innerText.includes('Rhinecanthus aculeatus')));
}

/**
 * Opens `url` in the view on screen, asked again while the router drops it (a page change still running,
 * lib/router-guard.js), until the view's current route is that address.
 */
async function navigate(tab, url, wait = 2500, options = {}) {
  for (let i = 0; i < 10; i++) {
    const done = await tab.run(([u, o]) => {
      const view = document.querySelector('.views > .view.tab-active') ?? document.querySelector('.view-main');
      const r = view.f7View.router;
      const at = (r.currentRoute?.url ?? '').split('?')[0];
      if (at === u) return true;
      r.navigate(u, { animate: false, ...o });
      return false;
    }, [url, options]);
    if (done) break;
    await sleep(900);
  }
  await sleep(wait);
}

/** Dive N° 64 opened from the logbook, its temperature on (iPhone) or beside the list (iPad). */
async function openDive64(tab) {
  await tab.run(() => {
    // N° 64 is the newest dive: the list's first row.
    const row = [...document.querySelectorAll('.bc-dive-row--link')].find((n) => n.getClientRects().length && /Escoumins/.test(n.textContent));
    row.click();
    return 1;
  });
  await waitFor(tab, () => !!document.querySelector('.page-current .bc-dive-profile--filter, .bc-dive-detail .bc-dive-profile--filter'), 'the profile');
  await sleep(1500);
  await layers(tab, ['temperature']);
  await tab.run(() => {
    for (const el of document.querySelectorAll('.page-content')) if (el.getClientRects().length && el.closest('.page-current')) el.scrollTop = 0;
    return 1;
  });
}

/** Turns the profile's layers on: `which` among temperature, deco. */
async function layers(tab, which, scope = '') {
  const RX = {
    temperature: '^(Temp|水温|温度|수온)',
    deco: '^(Déco|Deco|Deko|減圧|감압|减压)( |$)',
  };
  for (let i = 0; i < 4; i++) {
    const off = await tab.run(([rx, scope]) => {
      let off = 0;
      for (const [k, r] of Object.entries(rx)) {
        const b = [...document.querySelectorAll(`${scope} .bc-dive-profile--filter`)].find((e) => e.getClientRects().length && new RegExp(r).test(e.textContent.trim()));
        if (b && b.getAttribute('aria-pressed') !== 'true') { off++; b.click(); }
        void k;
      }
      return off;
    }, [Object.fromEntries(which.map((w) => [w, RX[w]])), scope]);
    if (!off) break;
    await sleep(800);
  }
}

/** The iPad's scene 2: N° 64's profile full screen, Température and Déco on, the cursor at 22 min (in the deco, 6 m stop). */
async function fullProfile(tab) {
  await openDive64(tab);
  await tab.run(() => {
    [...document.querySelectorAll('.page-current .bc-dive-profile--expand')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible').pop().click();
    return 1;
  });
  await waitFor(tab, () => !!document.querySelector('.bc-profile-fullscreen'), 'the full-screen profile');
  await sleep(1200);
  await layers(tab, ['temperature', 'deco'], '.bc-profile-fullscreen');
  // The cursor: a touch on the plot at 22 min (of the 47 min axis).
  const at = await tab.run(() => {
    const svg = [...document.querySelectorAll('.bc-profile-fullscreen svg')].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    const r = svg.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const x = at.x + at.w * (22 / 47.5);
  const y = at.y + at.h * 0.6;
  await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await sleep(200);
  await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(1200);
}

/**
 * Google Play's tablet scene 2: dive N° 64 beside the list, its page scrolled until its tab row (Informations, Équipement,
 * Gaz, Notes, Carte) is at the top of the pane, Informations chosen, its cards under it.
 */
async function diveTabs(tab) {
  await openDive64(tab);
  await tab.run(() => {
    const row = [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="info"]')].find((x) => x.getBoundingClientRect().width > 0);
    row?.click();
    return 1;
  });
  await sleep(1200);
  for (let i = 0; i < 2; i++) {
    await tab.run(() => {
      const button = [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="info"]')].find((x) => x.getBoundingClientRect().width > 0);
      const bar = button.parentElement;
      const content = button.closest('.page-content');
      // Once scrolled the page's bar may stick at the top: measured again, the row placed right under what covers it.
      const top = Math.max(content.getBoundingClientRect().top, ...[...content.closest('.page').querySelectorAll('.navbar')].filter((n) => n.getClientRects().length).map((n) => n.getBoundingClientRect().bottom));
      content.scrollTop += bar.getBoundingClientRect().top - top;
      return 1;
    });
    await sleep(800);
  }
}

/** The Bonaire trip's page. */
async function openTrip(tab) {
  const key = await tab.run(async () => (await import('/src/lib/trips.svelte.js')).logTrips().find((t) => t.start.startsWith('2026-10-10'))?.key);
  await section(tab, 'profile');
  await navigate(tab, '/profile/trips/', 1500);
  await navigate(tab, `/trips/${key}`, 3500);
}

/** Baliste picasso's page (iPhone), or « Espèces observées » with its page beside the list (iPad). */
async function openSpecies(tab, ipad) {
  await section(tab, 'profile');
  await navigate(tab, '/profile/species/', 2500);
  await navigate(tab, `/profile/species/${'worms-219904'}`, 3000);
  void ipad;
}

/** The sites, the map framed on Québec's sites. */
async function openSites(tab) {
  await section(tab, 'sites');
  await sleep(2000);
  await tab.run(async () => {
    const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /maplibre-gl\.js/.test(n));
    const P = ((await import(url)).default ?? (await import(url))).Map.prototype;
    window.__bcMaps = new Set();
    for (const k of ['getCenter', 'getZoom', 'getBounds', 'resize', 'triggerRepaint']) {
      const o = P[k];
      if (o.__bc) continue;
      P[k] = function (...a) { window.__bcMaps.add(this); return o.apply(this, a); };
      P[k].__bc = true;
    }
    for (const c of document.querySelectorAll('.maplibregl-map')) {
      c.style.width = `${c.offsetWidth - 1}px`;
      await new Promise((r) => setTimeout(r, 300));
      c.style.width = '';
    }
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 800));
    const map = [...window.__bcMaps].find((m) => m.getContainer().getClientRects().length);
    const wide = map.getContainer().offsetWidth > 600;
    map.fitBounds([[-73.4, 44.8], [-68.4, 48.7]], { padding: wide ? 80 : { top: 55, bottom: 45, left: 20, right: 20 }, animate: false });
    return 1;
  });
  await sleep(6000);
}

/** The iPad's statistics, with « Combinaison : étanche » (the drysuit) opened beside the list. */
async function openSuitStatistic(tab) {
  await section(tab, 'statistics');
  await tab.run(() => {
    const rows = [...document.querySelectorAll('.page-master a, .page-master button')].filter((e) => e.getClientRects().length);
    // The saved statistic of « Mes statistiques » (seed()), brought into view so that its selection shows.
    const row = rows.filter((e) => /tanche|Drysuit|Trocken|seco|stagna|ドライ|드라이|干式/.test(e.textContent)).sort((x, y) => Number(y.hasAttribute('data-reload-detail')) - Number(x.hasAttribute('data-reload-detail')))[0];
    row?.scrollIntoView({ block: 'center' });
    row?.click();
    return 1;
  });
  await sleep(3000);
}

/** The planner started from dive N° 57 (2026-10-12, 9 h 05): its gas, cylinder and consumption, the plan's result. */
async function openPlanner(tab) {
  const [id, param] = await tab.run(async () => {
    const L = await import('/src/lib/logbook.svelte.js');
    const I = await import('/src/lib/dive-id.js');
    const dive = L.logbook.dives.find((d) => d.date.startsWith('2026-10-12'));
    return [dive.id, I.diveParamOf(dive.id)];
  });
  if (tab.device === IPAD) {
    // The iPad shows the planner in the Outils pane, started from the dive as the Carnet's « Planifier » does.
    await tab.run(async (n) => (await import('/src/lib/desktop-tools.svelte.js')).planFromDive(n), id);
    await section(tab, 'tools');
    await sleep(3000);
  } else {
    await section(tab, 'tools');
    await navigate(tab, `/plan/${param}`, 5000);
  }
  // Google Play's phone (capture-android-7): the plan as it opens from the dive, its top (the dive, its profile, the gases).
  if (PLAY && tab.device.mobile) {
    await tab.run(() => {
      const content = document.querySelector('#view-tools .page-current .page-content');
      if (content) content.scrollTop = 0;
      return 1;
    });
    await sleep(800);
    return;
  }
  // The dive's profile brought to a few levels, then one level of 28 m for 30 min, typed as a diver would.
  await tab.run(() => {
    document.querySelector('#view-tools .page-current .bc-planner-reading--action, #view-tools .page-current .bc-planner--simplify, #view-tools .page-current .bc-planner--edit-profile')?.click();
    return 1;
  });
  await sleep(2500);
  for (let i = 0; i < 4; i++) {
    const removed = await tab.run(() => {
      const b = [...document.querySelectorAll('#view-tools .page-current .bc-planner-reading--levels button, #view-tools .page-current .bc-planner--pair button')].filter((e) => e.getClientRects().length && /remove|delete|supprim|minus/i.test(e.className + (e.getAttribute('aria-label') ?? '')));
      b.pop()?.click();
      return b.length;
    });
    await sleep(800);
    if (!removed) break;
  }
  const FIELDS = '#view-tools .page-current .bc-planner-reading--levels input, #view-tools .page-current .bc-planner--pair input';
  for (const [i, text] of [[0, '28'], [1, '30']]) {
    await tab.run(([n, sel]) => {
      const el = [...document.querySelectorAll(sel)][n];
      el.focus();
      el.select();
      return 1;
    }, [i, FIELDS]);
    await tab.send('Input.insertText', { text });
    await sleep(300);
  }
  await tab.run(() => { document.activeElement?.blur(); return 1; });
  await sleep(6000);
  // Google Play's tablet (capture-tablette-android-7): the page from its top, the plan's levels beside its profile and result.
  if (PLAY) {
    await tab.run(() => {
      for (const c of document.querySelectorAll('#view-tools .page-current .page-content')) c.scrollTop = 0;
      return 1;
    });
    await sleep(800);
    return;
  }
  await tab.run(() => {
    const head = [...document.querySelectorAll('#view-tools .page-current h2, #view-tools .page-current .bc-planner-reading--heading')].find((h) => h.getClientRects().length && h.nextElementSibling?.querySelector?.('input'));
    const content = document.querySelector('#view-tools .page-current .page-content');
    if (head && content) content.scrollTop += head.getBoundingClientRect().top - 120;
    return 1;
  });
  await sleep(800);
}

/** The service reminders; on the iPad with the regulator's page beside them. */
async function openService(tab, ipad) {
  await section(tab, 'profile');
  await navigate(tab, '/profile/maintenance/', 2500);
  if (ipad) {
    const id = await tab.run(async () => (await import('/src/lib/inventory.svelte.js')).gear.pieces.find((p) => p.name === 'Apeks XTX50')?.id);
    await navigate(tab, `/profile/gear/${id}/maintenance`, 2500, { reloadCurrent: true });
  }
}

/** iPhone scene 1: « Télécharger des plongées » from the Perdix 2, 42 %, two dives received (N° 64 and 63). */
async function download(tab) {
  const perdix = JSON.parse(readFileSync(path.join(root, 'tests/visual/download-progress.json'), 'utf8'))[0].setup[0].eval.match(/'(data:image\/webp;base64,[^']+)'/)[1];
  await tab.run(async (img) => {
    const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('core-api.js') || n.includes('benthic-core'));
    const { BenthicCore: core } = await import(url);
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    const listeners = {};
    core.bluetoothStatus = async () => ({ bluetooth: 'on', permission: 'granted' });
    core.bluetoothModels = async () => [{ vendor: 'Shearwater', products: [{ name: 'Perdix 2', ble: true, classic: false }] }];
    core.startBluetoothScan = async () => undefined;
    core.stopBluetoothScan = async () => undefined;
    core.addListener = async (name, fn) => ((listeners[name] ||= []).push(fn), { remove: async () => undefined });
    core.cancelDownload = async () => undefined;
    core.answerBluetoothPairing = async () => undefined;
    core.downloadPartial = async () => ({ dives: 0 });
    core.downloadDives = () => new Promise(() => {});
    logbook.prefs = { ...logbook.prefs, diveComputers: [{ slot: 1, vendor: 'Shearwater', product: 'Perdix 2', device: 'LE:AA:BB:CC:DD:EE:01', name: 'Perdix 2' }] };
    window.__dl = { emit: (name, payload) => (listeners[name] ?? []).forEach((fn) => fn(payload)) };
    const images = await import('/src/lib/dc-images.js');
    images.useStorage({
      getText: async () => JSON.stringify([{ vendor: 'Shearwater', product: 'Perdix 2', slug: 'perdix-2', hasImage: true }]),
      putText: async () => {}, imageUrl: async () => img, putImage: async () => {},
    });
    await images.getCatalog();
    return 1;
  }, perdix);
  await navigate(tab, '/download', 1500);
  await tab.run(() => {
    window.__dl.emit('bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
    return 1;
  });
  await sleep(800);
  await tab.run(() => {
    const b = [...document.querySelectorAll('.bc-download--get, .bc-download--primary')].find((e) => e.getClientRects().length);
    b?.click();
    return b ? 1 : 0;
  });
  await sleep(600);
  await tab.run((later) => {
    const dive = (date, depth, minutes) => ({ date, maxDepthMm: depth, durationSeconds: minutes * 60, profile: [0, 0, 180, depth * 0.95, 900, depth * 0.85, 1500, depth * 0.7, 2100, 6000, minutes * 60, 0] });
    // 50 s after the start, two dives in (the newest first on the computer: N° 64, then N° 63), 42 % read.
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.05, dives: 0, newDives: [] });
    window.__bcShift = 50000;
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.3, dives: 1, newDives: [later ? dive('2026-12-22T14:05:00', 27700, 44) : dive('2026-12-13T11:15:00', 22100, 41)] });
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.42, dives: 2, newDives: [later ? dive('2026-12-23T10:42:00', 18000, 51) : dive('2026-12-21T10:40:00', 30200, 47)] });
    return 1;
  }, opt.microsoft);
  await sleep(1500);
}

// --- The Benthic+ data -----------------------------------------------------------------------------------------------

/** Writes the gear and reminders, the Bonaire trip's details and photos, and the species observed, once per run. */
async function seed(tab) {
  const species = TEXT.species.list.map(([id, scientificName, family, drawing, photo, names]) => ({
    id, scientificName, family, drawing, name: names[lang] ?? names.en,
    photo: photo ? { url: image(photo), thumbUrl: image(photo), author: photo === 'baliste-picasso.webp' ? TEXT.species.credit : 'Wikimedia Commons', license: photo === 'baliste-picasso.webp' ? '' : '', source: 'Wikimedia Commons' } : null,
  }));
  const photos = ['bonaire-iguanes.webp', 'bonaire-hilma-hooker.webp', 'bonaire-tarpon.webp', 'bonaire-calmar.webp', 'bonaire-crevette.webp', 'bonaire-eponge.webp',
    'tortue-verte.jpg', 'raie-leopard.jpg', 'requin-nourrice.jpg', 'poulpe-commun.jpg'].map(image);
  const result = await tab.run(async (a) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const L = await import('/src/lib/logbook.svelte.js');
    for (let i = 0; i < 60 && !L.logbook.dives.length; i++) await wait(250);
    const N = await import('/src/lib/diver-name.svelte.js');
    N.accountIdentity.email = 'diver@benthic.test';
    N.accountIdentity.name = 'Valérie Tremblay';
    const I = await import('/src/lib/inventory.js');
    const byNumber = (n) => L.logbook.dives.find((d) => d.number === n);
    const key = (n) => I.diveKeyOf(byNumber(n));
    const blobOf = async (uri) => (await fetch(uri)).blob();
    const fileOf = async (uri, name, t) => new File([await blobOf(uri)], name, { type: uri.slice(5, uri.indexOf(';')), lastModified: t });

    // Gear and reminders (Profil › Équipement, Entretien): 14 pieces, 2 kits, 11 reminders.
    const inv = await import('/src/lib/inventory.svelte.js');
    await inv.loadInventory();
    if (!inv.gear.pieces.some((p) => p.name === a.gear.reg)) {
      const api = inv.inventoryApi();
      const old = [];
      for (const folder of ['gear/', 'kits/', 'maintenance/', 'dive-equipment/']) old.push(...(await api.store.list(folder)));
      if (old.length) await api.store.trackedBatch({ removes: old });
      const g = a.gear;
      await inv.change(async (s) => {
        const piece = (type, name, purchasedOn, more = {}) => s.saveGear({ type, name, purchasedOn, ...more });
        const al80 = await piece('cylinder', g.al80, '2020-05-14');
        const reg = await piece('regulator', g.reg, '2023-01-15', { note: '' });
        const d7 = await piece('computer', g.computer, '2023-05-25');
        const perdix = await piece('computer', g.perdix, '2021-04-10', { computerModel: 'Shearwater Perdix 2', computerSerial: '3A2F1C07' });
        const suit = await piece('suit', g.suit, '2022-03-01', { details: { suitType: 'dry' } });
        const wet = await piece('suit', g.wetsuit, '2021-11-20', { details: { suitType: 'wet' } });
        const bcd = await piece('bcd', g.bcd, '2021-04-10');
        const light = await piece('light', g.light, '2022-09-01');
        const steel = await piece('cylinder', g.steel, '2019-06-12');
        const stage = await piece('cylinder', g.stage, '2023-07-01');
        const under = await piece('undersuit', g.undersuit, '2022-03-01');
        const gloves = await piece('other', g.gloves, '2022-03-01');
        const hood = await piece('other', g.hood, '2022-03-01');
        const fins = await piece('fins', g.fins, '2019-06-12');
        await s.saveKit({ name: g.kitCold, gearIds: [reg.id, perdix.id, suit.id, under.id, bcd.id, light.id, steel.id, gloves.id, hood.id, fins.id] });
        await s.saveKit({ name: g.kitWarm, gearIds: [reg.id, d7.id, wet.id, bcd.id, al80.id, fins.id] });
        const remind = async (gearId, task, intervalMonths, startOn, intervalDives = null) => s.saveMaintenance({ gearId, task, intervalMonths, intervalDives, startOn });
        await remind(al80.id, 'inspection', 12, '2025-11-05');
        await remind(al80.id, 'hydrostatic', 60, '2022-04-20');
        await remind(reg.id, 'service', 24, '2023-01-15', 50);
        await s.noteMaintenance({ gearId: reg.id, task: 'service' }, { kind: 'service', doneOn: '2023-01-15', doneBy: g.repairer });
        await s.noteMaintenance({ gearId: reg.id, task: 'service' }, { kind: 'inspection', doneOn: '2024-02-03' });
        await s.noteMaintenance({ gearId: reg.id, task: 'service' }, { kind: 'service', doneOn: '2025-01-15', doneBy: g.repairer, cost: 185 });
        await remind(suit.id, 'seals', 24, '2025-08-10');
        await remind(steel.id, 'inspection', 12, '2026-06-12');
        await remind(steel.id, 'hydrostatic', 60, '2024-06-12');
        await remind(stage.id, 'inspection', 12, '2026-07-01');
        await remind(stage.id, 'hydrostatic', 60, '2023-07-01');
        await remind(bcd.id, 'inspection', 12, '2026-09-30');
        // Only regulators, cylinders, buoyancy compensators and dry suits take reminders (lib/maintenance.js, hasReminders).
        await remind(bcd.id, 'service', 24, '2025-10-01');
        await remind(suit.id, 'inspection', 12, '2026-08-20');
        // The regulator was worn on every dive since its service: its dive count.
        for (const d of L.logbook.dives.filter((d) => d.date >= '2025-01-15')) {
          const warm = d.date.startsWith('2026-10');
          await s.saveDiveEquipment(I.diveKeyOf(d), { suitGearId: warm ? wet.id : suit.id, undersuitGearIds: warm ? [] : [under.id], gearIds: warm ? [reg.id, d7.id, bcd.id, al80.id] : [reg.id, perdix.id, bcd.id, light.id, steel.id], adhoc: [] });
        }
      });
      await inv.loadInventory();
    }

    // The species observed (Faune et flore), with their catalogue photos, and the triggerfish's description.
    const S = await import('/src/lib/species.svelte.js');
    await S.loadSpecies();
    if (!S.speciesState.observations.length) {
      const sp = Object.fromEntries(a.species.map((s) => [s.scientificName, { ...s, habitats: ['marine'] }]));
      const seen = {
        'Chelonia mydas': [54, 55, 56, 57, 58, 59, 60, 12, 14], 'Megalops atlanticus': [54, 56, 58, 59, 61], 'Aetobatus narinari': [55, 57, 60, 11, 13, 15],
        'Antennarius multiocellatus': [58, 61], 'Ginglymostoma cirratum': [55, 56, 59, 62], 'Octopus vulgaris': [57, 62], 'Sepioteuthis sepioidea': [58],
        'Ancylomenes pedersoni': [54, 58], 'Scarus vetula': [55, 57, 61], 'Sphyraena barracuda': [56, 60], 'Gymnothorax funebris': [59, 62],
        'Holacanthus ciliaris': [54, 61], 'Hippocampus reidi': [62], 'Callyspongia plicifera': [60], 'Rhinecanthus aculeatus': [11, 12, 13, 14, 15],
        'Anguilla dieffenbachii': [13], 'Halichoerus grypus': [51, 63, 64],
      };
      for (const [name, numbers] of Object.entries(seen)) for (const n of numbers) if (byNumber(n)) await S.addObservation({ diveId: key(n), species: sp[name] });
      await S.addOwnSpecies({ diveId: key(53), name: a.ownSpecies, drawing: 'plant' }).catch(() => S.addOwnSpecies({ diveId: key(53), name: a.ownSpecies }));
      for (const s of a.species) if (s.photo) await S.keepPhoto(s.id, s.photo);
    }
    await S.keepDescription('worms:219904', a.descriptionLang, { lang: a.descriptionLang, title: a.wikiTitle, text: a.description, url: `https://${a.descriptionLang}.wikipedia.org/wiki/${encodeURIComponent(a.wikiTitle)}`, license: 'CC BY-SA 4.0' });

    // The Bonaire trip: its details, documents, cover and photos.
    const T = await import('/src/lib/trips.svelte.js');
    const M = await import('/src/lib/dive-media.svelte.js');
    await T.loadTrips();
    const trip = () => T.logTrips().find((t) => t.start.startsWith('2026-10-10'));
    if (trip() && !T.tripWithFile(trip().key).file) {
      const enc = new TextEncoder();
      const t = a.trip;
      await T.saveTrip({ trip: trip(), fields: {
        region: 'Bonaire', country: 'BQ', kind: 'centre', centre: t.centre, accommodation: t.accommodation, arrivesOn: '2026-10-09', leavesOn: '2026-10-18',
        timeZone: 'America/Kralendijk', timeZoneChecked: true, favoriteDiveId: byNumber(56).benthicId, rating: 5, wouldReturn: true,
        companions: ['Michael', 'Julie Gagnon', 'Éric Roy'], rentedGear: t.rentedGear, emergencyNumber: '911', chamber: t.chamber, insuranceLine: '+1 919 684-9111',
      }, files: [
        { bytes: enc.encode('%PDF-1.4 a'), mime: 'application/pdf', name: t.files[0] },
        { bytes: enc.encode('%PDF-1.4 b'), mime: 'application/pdf', name: t.files[1] },
        { bytes: enc.encode('jpg'), mime: 'image/jpeg', name: t.files[2] },
      ] });
      const file = T.tripWithFile(trip().key).file;
      const [cover, ...rest] = a.photos;
      await T.addTripPhotos(file.id, [await fileOf(cover, 'bonaire-1.webp', Date.UTC(2026, 9, 11, 16, 0))]);
      const media = await M.loadDiveMedia(`trip:${file.id}`);
      await T.saveTrip({ id: file.id, trip: trip(), fields: { ...T.tripWithFile(trip().key).file, coverHash: media[0].hash } });
      const dives = [54, 55, 56, 57, 58, 59, 60, 61, 62];
      let i = 0;
      for (const uri of [...rest, ...rest.slice(0, 5)]) {
        const n = dives[i % dives.length];
        await M.addDiveMedia(byNumber(n).benthicId, [await fileOf(uri, `IMG_${4100 + i}.${uri.includes('webp') ? 'webp' : 'jpg'}`, Date.UTC(2026, 9, 10 + (i % 8), 10, i))]);
        i++;
      }
    }
    // « Mes statistiques »: the dry suit and the photography tag (Statistiques; the iPad opens the first).
    const St = await import('/src/lib/statistics.svelte.js');
    if (!St.myStatistics.list.length) {
      for (const c of [{ field: 'suit', values: [a.words.dry] }, { field: 'tag', values: [a.words.photo] }]) St.saveStatistic(St.criteriaName([c], L.logbook.dives), [c]);
    }
    await wait(1500);
    return { trip: !!trip(), observations: S.speciesState.observations.length, pieces: inv.gear.pieces.length };
  }, {
    gear: TEXT.gear[lang], species, ownSpecies: TEXT.species.own[lang], photos, trip: TEXT.trip[lang],
    description: TEXT.species.description[lang], wikiTitle: TEXT.species.wikipedia[lang], descriptionLang: lang, words: WORDS[lang] ?? WORDS.en,
  });
  console.log(`  seeded: ${JSON.stringify(result)}`);
}

// --- The frames ---------------------------------------------------------------------------------------------------

/**
 * One App Store picture: the mock-up's board (capture-<device>-N.dc.html) with each drawn screen replaced by the app's capture
 * and the caption in the language, rendered at the store's size and flattened.
 */
async function compose(device, n, shots, dir) {
  const phone = device === PHONE_NAME;
  const board = readFileSync(PLAY ? path.join(PLAY_MOCKUPS, `capture-${phone ? 'android' : 'tablette-android'}-${n}.dc.html`) : path.join(MOCKUPS, `capture-${device}-${n}.dc.html`), 'utf8');
  const caption = TEXT.captions[lang][n - 1];
  // The board's size, and the picture's (Google Play's boards are drawn at the picture's size).
  const [W, H, outW, outH] = PLAY ? (phone ? [1236, 2472, 1236, 2472] : [2560, 1600, 2560, 1600]) : phone ? [1290, 2796, 1320, 2868] : [2752, 2064, 2752, 2064];
  const k = outW / W;
  const screens = PLAY
    ? { 'ecran-bureau-carnet': shots.mac?.[9], 'ecran-android-tablette-carnet': shots.tablet?.[9] ?? shots.tablet?.[1], 'ecran-android-carnet': shots.phone?.[9] }
    : { 'ecran-bureau-carnet-macos': shots.mac?.[9], 'ecran-ipad-carnet': n === 9 ? shots.ipad?.[9] ?? shots.ipad?.[1] : shots.ipad?.[n], 'ecran-ios-carnet': shots.iphone?.[9] };
  const ownScreen = shots[device][n];
  let html = board
    .replace(/<script src="\.\/support\.js"><\/script>/, '')
    .replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/, '')
    .replace(/<link[^>]*fonts\.googleapis[^>]*>/g, '')
    .replace(/<dc-import name="([^"]+)" hint-size="(\d+)px,(\d+)px"><\/dc-import>/g, (m, name, w, h) => {
      const file = n === 9 ? screens[name] : ownScreen;
      if (!file) throw new Error(`capture-${device}-${n}: no screen for ${name}`);
      return `<img src="${pathToFileURL(file).href}" style="display: block; width: ${w}px; height: ${h}px">`;
    })
    .replace(/(<h1[^>]*>)[^<]*(<\/h1>)/, `$1${caption.replace(/&/g, '&amp;')}$2`)
    // The page is taller on the iPhone (1320 × 2868 is 2803 points at the board's width): the background goes on.
    .replace(`width: ${W}px; height: ${H}px; position: relative`, `width: ${W}px; height: ${Math.ceil(outH / k)}px; position: relative`);
  const fonts = pathToFileURL(path.join(root, 'docs/brand/fonts')).href;
  const cjk = { ja: "'Yu Gothic', Meiryo, 'Hiragino Sans', ", ko: "'Malgun Gothic', 'Apple SD Gothic Neo', ", zh: "'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', " }[lang] ?? '';
  html = html.replace('<head>', `<head><style>
@font-face { font-family: 'Outfit'; font-weight: 100 900; src: url('${fonts}/outfit-latin-variable.woff2') format('woff2'); }
h1, h1 + div span, div > span { font-family: Outfit, ${cjk}system-ui, sans-serif !important; }
h1 { ${PLAY && !cjk ? '' : 'text-wrap: balance; '}word-break: keep-all; }
helmet { display: none; }
</style>`).replace('<html lang="fr">', `<html lang="${lang === 'zh' ? 'zh-CN' : lang}">`);
  const page = path.join(tmpdir(), `bc-${PLAY ? 'play' : 'appstore'}-${lang}-${device}-${n}.html`);
  writeFileSync(page, html);
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: W, height: Math.ceil(outH / k), deviceScaleFactor: k, mobile: false });
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    // The caption: at most two lines on the phone, one on the tablet; smaller type until it fits.
    const lines = await tab.run((max) => {
      const h1 = document.querySelector('h1');
      let size = parseFloat(getComputedStyle(h1).fontSize);
      const count = () => Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight));
      while ((count() > max || h1.scrollWidth > h1.clientWidth + 1) && size > 60) {
        size -= 4;
        h1.style.fontSize = `${size}px`;
        h1.style.lineHeight = `${Math.round(size * 1.12)}px`;
      }
      return `${count()} line(s) at ${size}px`;
    }, phone ? 2 : 1);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: outH / k, scale: 1 } });
    const file = PLAY
      ? path.join(dir, `${phone ? 'phone' : 'tablet10'}-${lang}-${n}.png`)
      : path.join(dir, `${String(n).padStart(2, '0')}-${(phone ? IPHONE_SCENES : IPAD_SCENES)[n - 1]}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    magick([file, '-background', '#072A4D', '-alpha', 'remove', '-alpha', 'off', '-resize', `${outW}x${outH}!`, '-strip', 'PNG24:' + file]);
    const size = spawnSync('magick', ['identify', '-format', '%w × %h %[channels]', file], { encoding: 'utf8' }).stdout.trim();
    const kb = Math.round(statSync(file).size / 1024);
    console.log(`${path.relative(root, file)}: ${size}, ${kb} KB${kb >= 8 * 1024 ? ' (over 8 MB)' : ''}, caption ${lines}`);
  } finally {
    tab.ws.close();
    rmSync(page, { force: true });
  }
}

/**
 * Google Play's feature graphic, build/store/feature-<lang>.png, 1024 × 500 without alpha (image-presentation-google-play):
 * the round logo, « Benthic » and the site's headline in the language on the left, the tablet's logbook (scene 1) and the
 * phone's Baliste picasso (scene 4) on the right. Drawn at 2 and brought down to 1024 × 500.
 */
async function feature(shots) {
  const screens = { 'ecran-android-tablette-carnet': shots.tablet[1], 'ecran-android-espece-picasso': shots.phone[4] };
  let html = readFileSync(path.join(PLAY_MOCKUPS, 'image-presentation-google-play.dc.html'), 'utf8')
    .replace(/<script src="\.\/support\.js"><\/script>/, '')
    .replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/, '')
    .replace(/<link[^>]*fonts\.googleapis[^>]*>/g, '')
    .replace(/<dc-import name="([^"]+)" hint-size="(\d+)px,(\d+)px"><\/dc-import>/g, (m, name, w, h) => {
      if (!screens[name]) throw new Error(`feature graphic: no screen for ${name}`);
      return `<img src="${pathToFileURL(screens[name]).href}" style="display: block; width: ${w}px; height: ${h}px">`;
    })
    .replace('>Votre carnet de plongée, sur tous vos appareils.<', `>${TEXT.headline[lang].replace(/&/g, '&amp;')}<`);
  if (!html.includes(TEXT.headline[lang])) throw new Error('feature graphic: no headline');
  const fonts = pathToFileURL(path.join(root, 'docs/brand/fonts')).href;
  const cjk = { ja: "'Yu Gothic UI', 'Yu Gothic', Meiryo, ", ko: "'Malgun Gothic', ", zh: "'Microsoft YaHei UI', 'Microsoft YaHei', " }[lang] ?? '';
  html = html.replace('<head>', `<head><style>
@font-face { font-family: 'Outfit'; font-weight: 100 900; src: url('${fonts}/outfit-latin-variable.woff2') format('woff2'); }
@font-face { font-family: 'Source Sans 3'; font-weight: 400; src: url('${fonts}/source-sans-3-latin-400-normal.woff2') format('woff2'); }
[style*="Source Sans 3"] { font-family: 'Source Sans 3', Roboto, ${cjk}system-ui, sans-serif !important; ${cjk ? 'text-wrap: balance; ' : ''}word-break: keep-all; }
helmet { display: none; }
</style>`).replace('<html lang="fr">', `<html lang="${lang === 'zh' ? 'zh-CN' : lang}">`);
  const page = path.join(tmpdir(), `bc-play-feature-${lang}.html`);
  writeFileSync(page, html);
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 500, deviceScaleFactor: 2, mobile: false });
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1024, height: 500, scale: 1 } });
    const file = path.join(outDir, `feature-${lang}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    magick([file, '-background', '#072A4D', '-alpha', 'remove', '-alpha', 'off', '-filter', 'Lanczos', '-resize', '1024x500!', '-strip', 'PNG24:' + file]);
    const size = spawnSync('magick', ['identify', '-format', '%w × %h %[channels]', file], { encoding: 'utf8' }).stdout.trim();
    console.log(`${path.relative(root, file)}: ${size}, ${Math.round(statSync(file).size / 1024)} KB`);
  } finally {
    tab.ws.close();
    rmSync(page, { force: true });
  }
}

function magick(args) {
  const r = spawnSync('magick', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`magick: ${r.stderr}`);
}
