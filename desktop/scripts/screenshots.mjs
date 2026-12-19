// SPDX-License-Identifier: GPL-2.0
// Starts the desktop app (as staged by prepare.cjs) with a data folder of its own and takes pictures of it. Used by the
// `desktop` workflow on a macOS runner, where nobody can look at the app: the window without a title bar, the menus of the
// menu bar open one after the other, full screen, the smallest window, the separate Réglages window (task 2026-12-14-594).
//   node scripts/screenshots.mjs <output folder>
//   BC_STAGE         the staged app (build/desktop/stage by default): the start screen, then the sample logbook with its band
//   BC_STAGE_FREE    the same staged with VITE_DESKTOP_ACCESS=off (optional): a logbook, its sections, the rest
// On macOS the pictures are the whole screen (screencapture); elsewhere the page alone. What the script measures (the window's
// buttons, the drag and the double click on the strip, the menus' items) goes to report.json. A step that fails is written
// there and does not stop the others.
import { spawn, execFileSync, execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.join(here, '..');
const out = path.resolve(process.argv[2] ?? 'screenshots');
fs.mkdirSync(out, { recursive: true });
const mac = process.platform === 'darwin';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const electron = createRequire(import.meta.url)('electron');
/** @type {Record<string, any>} */
const report = {};

async function step(name, work) {
  try {
    const value = await work();
    if (value !== undefined) report[name] = value;
    console.log('step', name, value === undefined ? '' : JSON.stringify(value));
  } catch (e) {
    report[name] = `FAILED: ${e.message}`;
    console.log('step', name, 'FAILED', e.message);
  }
}

/** AppleScript, or JavaScript for Automation; ends after `timeout` (a menu that stays open can hold the answer). */
const osa = (script, { js = false, timeout = 8000 } = {}) =>
  new Promise((resolve, reject) => {
    execFile('osascript', [...(js ? ['-l', 'JavaScript'] : []), '-e', script], { timeout }, (e, stdout, stderr) => (e ? reject(new Error((stderr || e.message).trim())) : resolve(stdout.trim())));
  });

/** The app, started on a staged folder, with the connection to its main page. */
async function start(stage, name, port, extra = []) {
  const env = { ...process.env, BC_DUMP_MENU: path.join(out, 'menu.json'), BC_USER_DATA: path.join(out, `user-data-${name}`), ...(stage ? { BC_STAGE: path.resolve(stage) } : {}) };
  // Never as plain Node: VS Code's terminals set ELECTRON_RUN_AS_NODE, and even empty it counts.
  delete env.ELECTRON_RUN_AS_NODE;
  // In French, as the mock-ups: the Mac takes the language from its own preference, given here as an argument.
  const args = ['.', `--remote-debugging-port=${port}`, '--lang=fr', ...extra, ...(mac ? ['-AppleLanguages', '(fr)'] : [])];
  const app = spawn(electron, args, { cwd: desktop, env, stdio: ['ignore', 'inherit', 'inherit'] });
  let ws;
  let id = 0;
  const pending = new Map();
  const connect = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        const page = list.find((t) => t.type === 'page' && !/-window=1/.test(t.url));
        if (page) {
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
          ws.onmessage = (m) => {
            const d = JSON.parse(m.data);
            pending.get(d.id)?.(d);
          };
          return;
        }
      } catch {
        // Not up yet.
      }
      await wait(1000);
    }
    throw new Error('the window did not open');
  };
  await connect();
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expression, seconds = 30) => {
    for (let i = 0; i < seconds * 2; i++) {
      if (await run(expression)) return true;
      await wait(500);
    }
    throw new Error(`nothing after ${seconds} s: ${expression}`);
  };
  const shot = async (file) => {
    if (mac) execFileSync('screencapture', ['-x', path.join(out, `${file}.png`)]);
    else fs.writeFileSync(path.join(out, `${file}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    console.log('screenshot', file);
  };
  /** Clicks the first visible element of `selector` whose text matches. */
  const click = (selector, text = '') =>
    run(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getClientRects().length && e.textContent.includes(${JSON.stringify(text)})); e?.click(); return !!e; })()`);
  const bounds = () => run('({ x: screenX, y: screenY, width: outerWidth, height: outerHeight, inner: innerHeight })');
  const reload = async () => {
    await send('Page.reload');
    await wait(5000);
  };
  const stop = async () => {
    ws.close();
    // On Windows Electron has children: end the whole tree.
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
    else app.kill();
    await wait(2000);
  };
  /** The app's process, for System Events. */
  const proc = `(first process whose unix id is ${app.pid})`;
  const events = (line, options) => osa(`tell application "System Events" to tell ${proc} to ${line}`, options);
  return { run, until, shot, click, bounds, reload, stop, events };
}

/** The mouse, at the screen's points: a drag from one place to another, or a double click. */
const mouse = (body) =>
  osa(
    `ObjC.import('CoreGraphics');
const post = (type, x, y, clicks) => { const e = $.CGEventCreateMouseEvent($(), type, { x, y }, 0); if (clicks) $.CGEventSetIntegerValueField(e, 1, clicks); $.CGEventPost(0, e); delay(0.05); };
${body}`,
    { js: true },
  );
const drag = (x, y, dx, dy) => mouse(`post(5, ${x}, ${y}); delay(0.2); post(1, ${x}, ${y}, 1); for (let i = 1; i <= 10; i++) post(6, ${x} + ${dx} * i / 10, ${y} + ${dy} * i / 10, 1); post(2, ${x + dx}, ${y + dy}, 1);`);
/** A click of the left button, the mouse moved there first. */
const nativeClick = (x, y) => mouse(`post(5, ${x}, ${y}); delay(0.3); post(1, ${x}, ${y}, 1); delay(0.08); post(2, ${x}, ${y}, 1);`);
/** Wheel notches (a mouse's wheel, in lines; negative: down) at a point, the mouse moved there first. */
const nativeWheel = (x, y, lines, notches = 5) =>
  mouse(`post(5, ${x}, ${y}); delay(0.3); for (let i = 0; i < ${notches}; i++) { const w = $.CGEventCreateScrollWheelEvent2($(), 1, 1, ${lines}, 0, 0); $.CGEventSetLocation(w, { x: ${x}, y: ${y} }); $.CGEventPost(0, w); delay(0.1); }`);
const doubleClick = (x, y) => mouse(`post(5, ${x}, ${y}); delay(0.2); post(1, ${x}, ${y}, 1); post(2, ${x}, ${y}, 1); post(1, ${x}, ${y}, 2); post(2, ${x}, ${y}, 2);`);

/** The menu bar: each menu's items as the system holds them, and a picture of it open. */
async function menus(app) {
  const titles = (await app.events('get name of menu bar items of menu bar 1')).split(', ');
  report.menuBar = titles;
  for (let i = 1; i < titles.length; i++) {
    const at = i + 1;
    await step(`menu ${titles[i]}`, async () => {
      const opening = app.events(`click menu bar item ${at} of menu bar 1`, { timeout: 6000 }).catch((e) => e.message);
      await wait(2000);
      await app.shot(`menu-${i}-${titles[i].normalize('NFD').replace(/[^A-Za-z]/g, '')}`);
      const items = await app.events(`get {role, name} of UI elements of menu 1 of menu bar item ${at} of menu bar 1`).catch((e) => e.message);
      // A search field would be inside one of the items.
      const inside = await app.events(`get role of UI elements of UI elements of menu 1 of menu bar item ${at} of menu bar 1`).catch((e) => e.message);
      await osa('tell application "System Events" to key code 53');
      await opening;
      await wait(500);
      return { items, inside };
    });
  }
}

/**
 * The mouse of the system on the page (Christian, 19 December 2026: on the Mac, the wheel did not scroll the lists, and the « × » of
 * « À propos » took two clicks). Real events, posted to the system: a wheel over the list, a click in a row then the wheel again,
 * « À propos » from the menu bar and one click on its « × ». What reaches the page is counted. Then the same without the
 * page's window regions (`-webkit-app-region`), to tell them apart from the rest.
 */
async function nativeInput(app) {
  await app.events('set frontmost to true');
  // The runner's screen is 1024 px wide: the page is zoomed out to get the wide layout (1200 px) and its dialogs.
  const zoom = 0.75;
  await app.events('set position of window 1 to {0, 25}');
  await app.events('set size of window 1 to {1024, 700}');
  await app.run(`(window.benthicDesktop.setZoom(${zoom}), 1)`);
  await wait(2500);
  await app.run(`(window.dispatchEvent(new Event('resize')), 1)`);
  await wait(1500);
  await app.run(`(() => { window.__bcSeen = {}; for (const t of ['pointerdown', 'pointerup', 'click', 'wheel']) addEventListener(t, () => (window.__bcSeen[t] = (window.__bcSeen[t] ?? 0) + 1), true); return 1; })()`);
  const seen = () => app.run(`(() => { const s = window.__bcSeen; window.__bcSeen = {}; return s; })()`);
  /** The screen point of an element's centre (or of a point inside it). */
  const at = async (selector, dy = 0.5) => {
    const [px, py] = (await app.events('get position of window 1')).split(', ').map(Number);
    const r = await app.run(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * ${dy} }; })()`);
    if (!r) throw new Error(`nothing for ${selector}`);
    return { x: Math.round(px + r.x * zoom), y: Math.round(py + r.y * zoom) };
  };
  const scrollTop = () => app.run(`(() => { const e = document.querySelector('.bc-desktop-logbook--scroll'); return e ? [Math.round(e.scrollTop), e.scrollHeight - e.clientHeight] : null; })()`);
  const resetScroll = () => app.run(`(() => { const e = document.querySelector('.bc-desktop-logbook--scroll'); if (e) e.scrollTop = 0; return 1; })()`);
  const aboutOpen = () => app.run(`!!document.querySelector('.bc-about-dialog.modal-in')`);

  async function round() {
    const result = {};
    await resetScroll();
    await wait(500);
    const list = await at('.bc-desktop-logbook--scroll', 0.6);
    await seen();
    await nativeWheel(list.x, list.y, -3);
    await wait(1200);
    result.wheelFirst = { scroll: await scrollTop(), seen: await seen() };
    await nativeClick(list.x, list.y);
    await wait(800);
    result.click = await seen();
    await resetScroll();
    await wait(500);
    await nativeWheel(list.x, list.y, -3);
    await wait(1200);
    result.wheelAfterClick = { scroll: await scrollTop(), seen: await seen() };
    // « À propos de Benthic », the first item of the app's menu.
    await app.events('click menu item 1 of menu 1 of menu bar item 2 of menu bar 1');
    await wait(2500);
    result.aboutOpened = await aboutOpen();
    if (result.aboutOpened) {
      const x = await at('.bc-about-dialog.modal-in .bc-about-card--x');
      await seen();
      await nativeClick(x.x, x.y);
      await wait(1500);
      result.aboutAfterOneClick = { open: await aboutOpen(), seen: await seen() };
      if (result.aboutAfterOneClick.open) {
        await nativeClick(x.x, x.y);
        await wait(1500);
        result.aboutAfterTwoClicks = { open: await aboutOpen(), seen: await seen() };
        if (await aboutOpen()) await osa('tell application "System Events" to key code 53');
      }
    }
    await wait(1000);
    return result;
  }

  const regions = () => app.run(`document.querySelectorAll('*').length + ' elements, ' + [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).webkitAppRegion === 'no-drag').length + ' no-drag'`);
  const out = { width: await app.run('innerWidth'), regions: await regions(), asIs: await round() };
  await app.shot('12-native-input');
  // Without the « no-drag » of every clickable element: the strip alone.
  await app.run(`(document.head.insertAdjacentHTML('beforeend', '<style id="bc-probe">html.bc-mac-window *:not(.bc-window-drag) { -webkit-app-region: initial !important; }</style>'), 1)`);
  await wait(1000);
  out.stripOnly = { regions: await regions(), ...(await round()) };
  // Without any region.
  await app.run(`(document.querySelector('.bc-window-drag')?.remove(), 1)`);
  await wait(1000);
  out.noRegion = { regions: await regions(), ...(await round()) };
  // As before for the next steps: the strip, no zoom.
  await app.run('(window.benthicDesktop.setZoom(1), 1)');
  await app.reload();
  await app.until(`document.querySelectorAll('.bc-desktop-logbook--row, .bc-list-row').length`);
  return out;
}

async function firstStart() {
  const app = await start(process.env.BC_STAGE, 'access', 9334);
  try {
    await step('start screen', async () => {
      await app.until(`document.querySelector('.bc-desktop-activation--rows')`);
      await wait(3000);
      await app.shot('01-start');
      // The first drawing is slow on a runner: the same again later.
      await wait(12000);
      await app.shot('01-start-later');
      return { ...(await app.bounds()), visibility: await app.run('document.visibilityState'), title: await app.run(`document.querySelector('.bc-first-launch--title')?.textContent`) };
    });
    await step('sample logbook', async () => {
      if (!(await app.click('.bc-release-row', 'exemple'))) throw new Error('no « carnet d’exemple »');
      await wait(5000);
      await app.until(`document.querySelectorAll('.bc-desktop-logbook--row, .bc-list-row').length`);
      await wait(2000);
      await app.shot('02-sample');
    });
  } finally {
    await app.stop();
  }
}

/** A new logbook with the sample's dives, in the free version's window. */
async function sampleLogbook(app) {
  await app.until(`document.querySelector('.bc-release-row')`);
  await wait(1500);
  if (!(await app.click('.bc-release-row', 'Commencer un carnet'))) throw new Error('no « Commencer un carnet »');
  await wait(1500);
  if (!(await app.click('.bc-first-launch--action', 'Créer le carnet'))) throw new Error('no « Créer le carnet »');
  await wait(5000);
  await app.run(`window.Capacitor.Plugins.BenthicCore.importSample().then(() => 1)`);
  await app.reload();
  await app.until(`document.querySelectorAll('.bc-desktop-logbook--row, .bc-list-row').length`);
  await wait(2500);
}

async function softwareInput() {
  const app = await start(process.env.BC_STAGE_FREE, 'software', 9336, ['--disable-gpu', '--disable-gpu-compositing']);
  try {
    await sampleLogbook(app);
    return { gpu: await app.run('(() => { const c = document.createElement("canvas").getContext("webgl"); return c ? c.getParameter(c.RENDERER) : "no webgl"; })()'), ...(await nativeInput(app)) };
  } finally {
    await app.stop();
  }
}

async function logbook() {
  const app = await start(process.env.BC_STAGE_FREE, 'free', 9335);
  try {
    await step('logbook', async () => {
      await app.until(`document.querySelector('.bc-release-row')`);
      await wait(1500);
      if (!(await app.click('.bc-release-row', 'Commencer un carnet'))) throw new Error('no « Commencer un carnet »');
      await wait(1500);
      if (!(await app.click('.bc-first-launch--action', 'Créer le carnet'))) throw new Error('no « Créer le carnet »');
      await wait(5000);
      await app.run(`window.Capacitor.Plugins.BenthicCore.importSample().then(() => 1)`);
      await app.reload();
      await app.until(`document.querySelectorAll('.bc-desktop-logbook--row, .bc-list-row').length`);
      await wait(2500);
      await app.shot('03-logbook');
      return app.bounds();
    });
    for (const [n, section] of [['04', 'sites'], ['05', 'statistics'], ['06', 'tools'], ['07', 'logbook']]) {
      await step(section, async () => {
        if (!(await app.click(`.bc-nav-rail--item[href="#${section}"]`))) throw new Error('no such item in the rail');
        await wait(section === 'sites' ? 5000 : 2500);
        if (section !== 'logbook') await app.shot(`${n}-${section}`);
      });
    }
    if (!mac) return;
    await step('native input', () => nativeInput(app));
    await step('window buttons', () => app.events('get {subrole, position, size} of buttons of window 1'));
    await step('window', () => app.events('get {position, size} of window 1'));
    await step('drag the strip', async () => {
      const a = await app.bounds();
      // The smallest window first, so that it has room to move.
      await app.events('set size of window 1 to {900, 600}');
      await wait(800);
      const before = await app.bounds();
      await drag(before.x + 250, before.y + 4, 80, 40);
      await wait(800);
      const after = await app.bounds();
      return { start: a, before, after, moved: [after.x - before.x, after.y - before.y] };
    });
    await step('double click on the strip', async () => {
      const before = await app.bounds();
      await doubleClick(before.x + 250, before.y + 4);
      await wait(1500);
      const after = await app.bounds();
      await app.shot('08-double-click');
      await doubleClick(after.x + 250, after.y + 4);
      await wait(1500);
      return { before, after, again: await app.bounds() };
    });
    await step('smallest window', async () => {
      await app.events('set size of window 1 to {500, 400}');
      await wait(1500);
      await app.shot('09-smallest');
      return app.bounds();
    });
    await step('full screen', async () => {
      const room = `getComputedStyle(document.documentElement).getPropertyValue('--bc-window-buttons-width').trim()`;
      const toggle = () => osa('tell application "System Events" to keystroke "f" using {control down, command down}');
      await app.events('set frontmost to true');
      const before = await app.run(room);
      await toggle();
      await wait(4000);
      await app.shot('10-full-screen');
      const during = await app.run(room);
      const inner = await app.bounds();
      await toggle();
      await wait(4000);
      return { before, during, inner, after: await app.run(room) };
    });
    await step('settings window', async () => {
      await osa('tell application "System Events" to keystroke "," using {command down}');
      await wait(5000);
      await app.shot('11-settings-window');
      await osa('tell application "System Events" to keystroke "w" using {command down}');
      await wait(1000);
      return app.events('get {name, position, size} of windows');
    });
    await step('menus', () => menus(app));
  } finally {
    await app.stop();
  }
}

await step('first start', firstStart);
if (process.env.BC_STAGE_FREE) await step('logbook without the access check', logbook);
// The macOS VM draws without a graphics processor: the same mouse there, the drawing in software (Christian, 19 December 2026).
if (process.env.BC_STAGE_FREE && mac) await step('native input, software drawing', softwareInput);
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
process.exit(0);
