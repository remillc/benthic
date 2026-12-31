// SPDX-License-Identifier: GPL-2.0
// The App Store screenshots of Benthic Dive Log (task 2026-12-27-686), made from the app in one language:
//
//   node site/screenshots/appstore.mjs --lang fr [--only iphone|ipad] [--scene 1,2] [--keep-raw] [--frames-only]
//   (site/screenshots/store.mjs --store apple runs it once per language, after the header images)
//   node site/screenshots/appstore.mjs --lang fr --microsoft   (Benthic Desktop on Windows, 1920 × 1080: the Microsoft Store's
//   07-profile, 08-species and 09-trip, see windowsScreens; site/screenshots/store.mjs --store microsoft runs it once per language)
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
const TEXT = JSON.parse(readFileSync(path.join(here, 'appstore-text.json'), 'utf8'));
const { values: opt } = parseArgs({
  options: {
    lang: { type: 'string', default: 'fr' }, only: { type: 'string' }, scene: { type: 'string' },
    'keep-raw': { type: 'boolean', default: false }, 'frames-only': { type: 'boolean', default: false },
    microsoft: { type: 'boolean', default: false },
  },
});
const lang = opt.lang;
if (!TEXT.captions[lang]) throw new Error(`unknown language ${lang}`);
const scenes = opt.scene ? opt.scene.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9];
const want = (device) => !opt.only || opt.only === device;
const outDir = path.join(root, 'build/store/appstore', lang);
const rawDir = path.join(root, 'build/store/appstore-raw', lang);
mkdirSync(rawDir, { recursive: true });

const IPHONE_SCENES = ['download', 'dive', 'trip', 'species', 'sites', 'statistics', 'planner', 'service', 'sync'];
const IPAD_SCENES = ['logbook', 'dive', 'trip', 'species', 'sites', 'statistics', 'planner', 'service', 'sync'];
/** The screens, in points, and the scale they are captured at (at least the frame's, so nothing is enlarged). */
const IPHONE = { width: 390, height: 844, scale: 3, top: 54, bottom: 34, mobile: true };
const IPAD = { width: 1180, height: 820, scale: 2.5, top: 24, bottom: 20, mobile: false };
const MAC = { width: 1440, height: 900, scale: 1.5 };
/** The Microsoft Store's window (--microsoft): Benthic Desktop on Windows, as site/screenshots/store.mjs captures 01 to 07. */
const WINDOWS = { width: 1920, height: 1080, scale: 1 };
/** The app's language: French is the app's Canadian French (the mock-ups' « 10 h 40 »); its dates ISO, as in the mock-ups. */
const APP_LANG = opt.microsoft ? {} : { fr: 'fr-CA' };
const DATE_FORMAT = opt.microsoft ? {} : { fr: 'iso' };
/** The pictures' clock: Monday 2026-12-21, 18 h 22, local time (the last dive « today », the flight banner « 17 h 05 »). */
const CLOCK = "(()=>{const D=Date;const at=new D('2026-12-21T18:22:00').getTime();const t0=D.now();class FakeDate extends D{constructor(...a){if(a.length)super(...a);else super(D.now()-t0+at+(window.__bcShift||0));}static now(){return D.now()-t0+at+(window.__bcShift||0);}}window.Date=FakeDate;})()";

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
    for (const d of ['iphone', 'ipad']) if (want(d)) shots[d] = raw(d);
    shots.mac = raw('mac');
  } else {
    if (want('iphone')) shots.iphone = await phoneScreens();
    if (want('ipad')) shots.ipad = await tabletScreens();
    if (scenes.includes(9)) shots.mac = await macScreen();
  }
  for (const device of ['iphone', 'ipad']) {
    if (!shots[device]) continue;
    const dir = path.join(outDir, device);
    if (!opt.scene) rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const n of scenes) await compose(device, n, shots, dir);
  }
} finally {
  cleanup();
}
process.exit(0);

// --- The app's screens --------------------------------------------------------------------------------------------

/** Opens the app on a device, as Valérie's Benthic+ account in the language, its data written. */
async function appTab(device, extra = {}) {
  const tab = await openTab(device.width, device.height, device.mobile ?? false, false, !!extra.desktop, {
    theme: extra.desktop ? 'md' : 'ios', scale: device.scale, plus: true, initScript: CLOCK, platform: extra.platform, mouse: !!extra.desktop,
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
  const tab = await appTab(IPHONE);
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
      if (!(await ready(tab, n))) { console.log(`  iPhone scene ${n}: again`); await home(tab); if (n === 4) await openSpecies(tab, false); }
      if (n === 5) await openSites(tab);
      if (n === 6) await section(tab, 'statistics');
      if (n === 7) await openPlanner(tab);
      if (n === 8) await openService(tab, false);
      } catch (e) {
        console.log(`  iPhone scene ${n} failed: ${e.message}`);
      }
      out[n] = await shot(tab, `iphone-${n}`, IPHONE);
    }
  } finally {
    tab.ws.close();
  }
  return out;
}

async function tabletScreens() {
  const tab = await appTab(IPAD);
  const out = {};
  try {
    for (const n of [...scenes.filter((x) => x !== 2), ...scenes.filter((x) => x === 2)]) {
      await home(tab);
      try {
      if (n === 1 || n === 9) await openDive64(tab, false);
      if (n === 2) await fullProfile(tab);
      if (n === 3) await openTrip(tab);
      if (n === 4) await openSpecies(tab, true);
      if (!(await ready(tab, n))) { console.log(`  iPad scene ${n}: again`); await home(tab); if (n === 4) await openSpecies(tab, true); }
      if (n === 5) await openSites(tab);
      if (n === 6) await openSuitStatistic(tab);
      if (n === 7) await openPlanner(tab);
      if (n === 8) await openService(tab, true);
      } catch (e) {
        console.log(`  iPad scene ${n} failed: ${e.message}`);
      }
      out[n] = await shot(tab, `ipad-${n}`, IPAD);
    }
  } finally {
    tab.ws.close();
  }
  return out;
}

/** The Mac: the desktop app on macOS (menu bar, ⌘ shortcuts), the logbook with dive N° 64 selected. */
async function macScreen() {
  const tab = await appTab(MAC, { desktop: true, platform: 'darwin' });
  try {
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
 * --microsoft: Benthic Desktop's window on Windows (its menu bar), 1920 × 1080, the tips off, two scenes of this demo logbook
 * added to the Microsoft Store's set of site/screenshots/store.mjs: build/store/microsoft/<lang>/07-profile.png (three
 * certification cards and a medical certificate seeded into the profile), 08-species.png (Baliste
 * picasso's page beside « Espèces observées ») and 09-trip.png (the Bonaire trip, its map and photos), without alpha.
 */
async function windowsScreens() {
  const tab = await appTab(WINDOWS, { desktop: true, platform: 'win32' });
  const dir = path.join(root, 'build/store/microsoft', lang);
  mkdirSync(dir, { recursive: true });
  try {
    await tab.run(async () => {
      (await import('/src/lib/tips.svelte.js')).setTipsEnabled(false);
      return 1;
    });
    // 07: the diver profile's certifications and medical certificate, seeded into Valérie's profile.
    await home(tab);
    await seedProfile(tab, lang);
    await toProfileCerts(tab);
    // The demo logbook, not another one still loaded: its 64 dives and Bonaire trip in the Profil list, else no picture.
    await waitFor(tab, () => /\b64\b/.test(document.querySelector('.bc-profile-nav')?.innerText ?? '') && /Bonaire/.test(document.querySelector('.bc-profile-nav')?.innerText ?? ''), 'the demo logbook in the profile', 30000);
    await windowsShot(tab, 7, '07-profile', dir);
    for (const [n, name] of [[4, '08-species'], [3, '09-trip']]) {
      await home(tab);
      if (n === 4) await openSpecies(tab, true);
      if (n === 4 && !(await ready(tab, n))) { await home(tab); await openSpecies(tab, true); }
      if (n === 3) await openTrip(tab);
      // The trip's map (WebGL) drawn before the picture.
      if (n === 3) await waitFor(tab, () => [...document.querySelectorAll('canvas')].some((c) => c.getClientRects().length && c.width > 0), 'the map').catch(() => console.log('  no map canvas'));
      await windowsShot(tab, n, name, dir);
    }
  } finally {
    tab.ws.close();
  }
}

/** One picture of the Windows set: the images loaded, captured raw, flattened into build/store/microsoft/<lang>/<name>.png. */
async function windowsShot(tab, n, name, dir) {
  // The menu bar's logo loaded (one the development server failed to serve under load is asked again).
  await tab.run(() => {
    for (const i of document.images) if (i.getClientRects().length && i.complete && !i.naturalWidth && i.getAttribute('src')) i.src = i.src;
    return 1;
  });
  await waitFor(tab, () => [...document.images].every((i) => !i.getClientRects().length || (i.complete && i.naturalWidth > 0)), 'the images', 15000).catch(() => console.log('  an image did not load'));
  await sleep(2500);
  const raw = await shot(tab, `windows-${n}`, WINDOWS);
  const file = path.join(dir, `${name}.png`);
  magick([raw, '-background', '#FFFFFF', '-alpha', 'remove', '-alpha', 'off', '-strip', 'PNG24:' + file]);
  console.log(`${path.relative(root, file)}`);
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

/** The certifications and documents of the diver profile (Benthic+), in the Profil section's pane. */
async function toProfileCerts(tab) {
  await tab.run(async () => {
    (await import('/src/lib/navigation.svelte.js')).openProfilePath('/profile/certs/');
    return 1;
  });
  await waitFor(tab, () => /PADI/.test(/** @type {HTMLElement} */ (document.querySelector('#view-profile'))?.innerText ?? ''), 'the certifications', 40000).catch(async (e) => {
    await shot(tab, 'windows-certs-failed', WINDOWS);
    throw e;
  });
  await sleep(2500);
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
  // The dive's profile brought to a few levels, then one level of 28 m for 30 min, typed as a diver would.
  await tab.run(() => {
    document.querySelector('#view-tools .page-current .bc-planner-reading--action, #view-tools .page-current .bc-planner--simplify')?.click();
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
  await tab.run(() => {
    const dive = (date, depth, minutes) => ({ date, maxDepthMm: depth, durationSeconds: minutes * 60, profile: [0, 0, 180, depth * 0.95, 900, depth * 0.85, 1500, depth * 0.7, 2100, 6000, minutes * 60, 0] });
    // 50 s after the start, two dives in (the newest first on the computer: N° 64, then N° 63), 42 % read.
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.05, dives: 0, newDives: [] });
    window.__bcShift = 50000;
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.3, dives: 1, newDives: [dive('2026-12-13T11:15:00', 22100, 41)] });
    window.__dl.emit('downloadProgress', { state: 'connected', fraction: 0.42, dives: 2, newDives: [dive('2026-12-21T10:40:00', 30200, 47)] });
    return 1;
  });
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
  const board = readFileSync(path.join(MOCKUPS, `capture-${device}-${n}.dc.html`), 'utf8');
  const caption = TEXT.captions[lang][n - 1];
  const W = device === 'iphone' ? 1290 : 2752;
  const H = device === 'iphone' ? 2796 : 2064;
  const outW = device === 'iphone' ? 1320 : 2752;
  const outH = device === 'iphone' ? 2868 : 2064;
  const k = outW / W;
  const screens = { 'ecran-bureau-carnet-macos': shots.mac?.[9], 'ecran-ipad-carnet': n === 9 ? shots.ipad?.[9] ?? shots.ipad?.[1] : shots.ipad?.[n], 'ecran-ios-carnet': shots.iphone?.[9] };
  const ownScreen = device === 'iphone' ? shots.iphone[n] : shots.ipad[n];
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
h1 { text-wrap: balance; word-break: keep-all; }
helmet { display: none; }
</style>`).replace('<html lang="fr">', `<html lang="${lang === 'zh' ? 'zh-CN' : lang}">`);
  const page = path.join(tmpdir(), `bc-appstore-${lang}-${device}-${n}.html`);
  writeFileSync(page, html);
  const tab = await blankTab();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: W, height: Math.ceil(outH / k), deviceScaleFactor: k, mobile: false });
    await tab.send('Page.navigate', { url: pathToFileURL(page).href });
    await sleep(1500);
    // The caption: at most two lines on the iPhone, one on the iPad; smaller type until it fits.
    const lines = await tab.run((max) => {
      const h1 = document.querySelector('h1');
      let size = 100;
      const count = () => Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight));
      while ((count() > max || h1.scrollWidth > h1.clientWidth + 1) && size > 60) {
        size -= 4;
        h1.style.fontSize = `${size}px`;
        h1.style.lineHeight = `${Math.round(size * 1.12)}px`;
      }
      return `${count()} line(s) at ${size}px`;
    }, device === 'iphone' ? 2 : 1);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: outH / k, scale: 1 } });
    const file = path.join(dir, `${String(n).padStart(2, '0')}-${(device === 'iphone' ? IPHONE_SCENES : IPAD_SCENES)[n - 1]}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    magick([file, '-background', '#072A4D', '-alpha', 'remove', '-alpha', 'off', '-resize', `${outW}x${outH}!`, '-strip', 'PNG24:' + file]);
    const size = spawnSync('magick', ['identify', '-format', '%w × %h %[channels]', file], { encoding: 'utf8' }).stdout.trim();
    console.log(`${path.relative(root, file)}: ${size}, ${Math.round(statSync(file).size / 1024)} KB, caption ${lines}`);
  } finally {
    tab.ws.close();
    rmSync(page, { force: true });
  }
}

function magick(args) {
  const r = spawnSync('magick', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`magick: ${r.stderr}`);
}
void existsSync; void readdirSync;
