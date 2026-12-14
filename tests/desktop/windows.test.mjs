// SPDX-License-Identifier: GPL-2.0
// One logbook, one window (decided on 12 December 2026): the bridge's helper per window, what the preload is given, the
// logbook's credentials, what logbooks.json keeps, and the window manager with a fake Electron (open, close, reopen,
// rename, the transition screen's former logbook, the first launch's new logbook that replaces the logbook of this
// computer; task 2026-12-12-589). The move from several logbooks is tests/desktop/logbooks.test.mjs. Run: node --test tests/desktop/windows.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { setupBridge } = require('../../desktop/bridge.cjs');
const logbooks = require('../../desktop/logbooks.cjs');
const { createWindowManager } = require('../../desktop/windows.cjs');
const here = path.dirname(fileURLToPath(import.meta.url));

let root;
let userData;
let bridge;
const handlers = new Map();
const safeStorage = { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(`enc:${t}`), decryptString: (b) => b.toString().slice(4) };

const invoke = async (sender, channel, ...args) => {
  const answer = await handlers.get(channel)({ sender }, ...args);
  if (!answer.ok) throw Object.assign(new Error(answer.error), { code: answer.code });
  return answer.value;
};
const fakeContents = (id) => ({ id, send: () => {}, isDestroyed: () => false });

/** A bridge on its own data folder, with the fake helper. */
function newBridge(data, map, options = {}) {
  const resources = path.join(root, 'resources');
  mkdirSync(resources, { recursive: true });
  const app = { getPath: (n) => (n === 'userData' ? data : path.join(root, 'tmp')), getVersion: () => '1', isPackaged: false, on: () => {}, quit: () => {} };
  const ipcMain = { handle: (c, fn) => map.set(c, fn), on: (c, fn) => map.set(`on:${c}`, fn) };
  return setupBridge({ ipcMain, app, safeStorage, hostPath: process.execPath, hostArgs: [path.join(here, 'fake-logbook-host.cjs')], resourcesDir: resources, broadcast: () => {}, ...options });
}

before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'bc-windows-'));
  userData = path.join(root, 'userData');
  bridge = newBridge(userData, handlers);
});

after(async () => {
  await bridge.stop();
  rmSync(root, { recursive: true, force: true });
});

test('two windows, two helpers: each window has its own process', async () => {
  const a = fakeContents(11);
  const b = fakeContents(12);
  bridge.attach(a, logbooks.MAIN);
  bridge.attach(b, logbooks.MAIN);
  const pidA = await bridge.callFor(11, 'ping');
  const pidB = await bridge.callFor(12, 'ping');
  assert.notEqual(pidA, pidB);
  assert.equal(await invoke(a, 'bc:core', 'ping'), pidA);
  await bridge.detach(11);
  await bridge.detach(12);
});

test('the preload gets the logbook of its window, or null on the start screen; no other kind of logbook exists', () => {
  bridge.attach(fakeContents(21), null);
  bridge.attach(fakeContents(22), logbooks.MAIN);
  const none = { sender: { id: 21 } };
  handlers.get('on:bc:paths')(none);
  assert.equal(none.returnValue.logbook, null);
  assert.equal(none.returnValue.adoptedFrom, null);
  const main = { sender: { id: 22 } };
  handlers.get('on:bc:paths')(main);
  assert.deepEqual(main.returnValue.logbook, { id: 'main', kind: 'main', name: '', location: '' });
  for (const gone of ['fileDescriptor', 'gitDescriptor', 'cloudDescriptor', 'isLogbookFile']) assert.equal(logbooks[gone], undefined, gone);
  assert.equal(logbooks.cleanDescriptor({ id: 'f-0123456789ab', kind: 'file', name: 'a', location: '/a.ssrf' }), null);
  assert.deepEqual(logbooks.cleanDescriptor({ id: 'main', kind: 'main', name: 'Club', location: '/x' }), { id: 'main', kind: 'main', name: 'Club', location: '' });
});

test('the logbook keeps its git token; the start screen has no logbook credentials, the server session stays the app\'s', async () => {
  bridge.attach(fakeContents(61), logbooks.MAIN);
  bridge.storeGitAccess(logbooks.MAIN, { url: 'https://example.org/me/book.git[main]', username: 'me', branch: 'main', token: 'secret' });
  assert.ok(existsSync(path.join(userData, 'git-remote.bin')));
  assert.equal((await invoke({ id: 61 }, 'bc:credentials', 'get', 'git')).token, 'secret');
  bridge.attach(fakeContents(62), null);
  assert.equal(await invoke({ id: 62 }, 'bc:credentials', 'get', 'git'), null);
  await assert.rejects(invoke({ id: 62 }, 'bc:credentials', 'set', 'git', { url: 'https://x/y[main]', username: 'a', branch: 'main', token: 't' }), /BAD_ARGUMENT/);
  await invoke({ id: 61 }, 'bc:credentials', 'clear', 'git');
  await bridge.detach(61);
  await bridge.detach(62);
});

test('logbooks.json: the name, when the logbook was opened, its counts at the last close; kept by a new store (a restart)', () => {
  const dir = path.join(root, 'store');
  const s = new logbooks.LogbookStore(dir, () => 5);
  assert.deepEqual(s.list(), [], 'never opened: the first launch shows');
  s.remember();
  assert.deepEqual(new logbooks.LogbookStore(dir).list(), [{ id: 'main', kind: 'main', name: '', location: '', openedAt: 5, dives: null, sites: null }]);
  assert.throws(() => s.rename('  '), /BAD_ARGUMENT/);
  assert.throws(() => s.rename('x'.repeat(101)), /BAD_ARGUMENT/);
  assert.deepEqual(s.rename('  My dives  '), { id: 'main', kind: 'main', name: 'My dives', location: '' });
  s.setCounts({ dives: 12, sites: 4 });
  const again = new logbooks.LogbookStore(dir);
  assert.equal(again.withSavedName().name, 'My dives');
  assert.deepEqual(again.list()[0], { id: 'main', kind: 'main', name: 'My dives', location: '', openedAt: 5, dives: 12, sites: 4 });
  for (const gone of ['startup', 'setStartup', 'wasOpen', 'setOpen']) assert.equal(again[gone], undefined, gone);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'logbooks.json'), 'utf8')).version, 2);
});

/** A fake Electron: windows are objects that remember what was done to them. */
let nextId = 100;
function fakeElectron() {
  const created = [];
  class FakeWindow {
    constructor(options) {
      this.options = options;
      this.sent = [];
      this.page = {};
      this.webContents = { id: nextId++, send: (...args) => this.sent.push(args), reload: () => (this.reloads = (this.reloads || 0) + 1), setWindowOpenHandler() {}, on: (event, f) => (this.page[event] = f), isDestroyed: () => false };
      this.title = options.title;
      created.push(this);
    }
    once() {}
    on(event, f) { (this.handlers ??= {})[event] = f; }
    loadURL(u) { this.url = u; }
    show() {}
    focus() { this.focused = true; }
    restore() {}
    isMinimized() { return false; }
    isDestroyed() { return !!this.destroyed; }
    setDocumentEdited(on) { this.edited = on; }
    isFullScreen() { return !!this.full; }
    setFullScreen(on) { this.full = on; }
    /** The close button: the window goes unless something holds it back. */
    close() {
      let held = false;
      this.handlers.close?.({ preventDefault: () => (held = true) });
      if (held) return;
      this.destroyed = true;
      this.handlers.closed?.();
    }
    getBounds() { return { x: 10, y: 10, width: 800, height: 600 }; }
    setTitle(t) { this.title = t; }
    maximize() {}
  }
  FakeWindow.fromWebContents = (wc) => created.find((w) => w.webContents === wc) ?? null;
  FakeWindow.getFocusedWindow = () => created.at(-1) ?? null;
  const dialogs = { message: [], answers: [] };
  const dialog = {
    showOpenDialog: async () => assert.fail('no logbook is opened from a file'),
    showSaveDialog: async () => assert.fail('no logbook file is created'),
    showMessageBox: async (_win, options) => (dialogs.message.push(options), { response: dialogs.answers.shift() ?? 0 }),
  };
  return { BrowserWindow: FakeWindow, dialog, shell: { openExternal() {}, showItemInFolder() {} }, created, dialogs };
}

const texts = {
  desktopLogbooks: { mainName: 'Main' },
  dialog: { cancel: 'Annuler' },
  welcomeSteps: {
    menuReplace: {
      title: 'Remplacer le carnet ?',
      action: 'Remplacer',
      deviceDesktop: { one: '« {name} » et sa plongée…', other: '« {name} » et ses {n} plongées…' },
      deviceHintDesktop: 'Pour les garder…',
    },
  },
};

function manager(fake, data = userData, b = bridge, platform = 'win32', more = {}) {
  return createWindowManager({
    electron: fake,
    bridge: b,
    store: new logbooks.LogbookStore(data),
    ipcMain: { handle: (c, f) => handlers.set(`wm:${c}`, f) },
    texts: () => texts,
    userData: data,
    platform,
    preload: 'p',
    icon: 'i',
    entryUrl: 'app://x/',
    isAppUrl: () => true,
    ...more,
  });
}

test('one window: opening again only brings it to the front', () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  assert.equal(win.title, 'Benthic', 'the window title is « Benthic » (task 2026-12-12-589)');
  assert.equal(win.options.minWidth, 768);
  assert.equal(wm.openMain(), win);
  assert.equal(wm.openWindow(), win);
  assert.equal(fake.created.length, 1);
  assert.equal(win.focused, true);
  assert.deepEqual(wm.all(), [win]);
});

test('macOS: no title bar, the buttons 14 px from the left, full screen told to the page; Windows and Linux draw theirs in the page (tasks 2026-12-14-594 and 601)', () => {
  for (const platform of ['win32', 'linux']) {
    const win = manager(fakeElectron(), userData, bridge, platform).openMain();
    assert.equal(win.options.titleBarStyle, 'hidden', platform);
    assert.deepEqual(win.options.titleBarOverlay, { color: '#ECEAE4', symbolColor: '#1F2124', height: 36 }, platform);
    assert.equal(win.options.trafficLightPosition, undefined, platform);
    assert.equal(win.handlers['enter-full-screen'], undefined, platform);
  }
  const win = manager(fakeElectron(), userData, bridge, 'darwin').openMain();
  assert.equal(win.options.titleBarStyle, 'hidden');
  assert.equal(win.options.trafficLightPosition.x, 14);
  const sent = [];
  win.webContents.send = (channel, value) => sent.push([channel, value]);
  win.handlers['enter-full-screen']();
  win.handlers['leave-full-screen']();
  assert.deepEqual(sent, [['bc:full-screen', true], ['bc:full-screen', false]]);
});

test('a logbook that is a document: its name and « • » in the title, the dot of the Mac’s red button; everyone else keeps « Benthic »', async () => {
  for (const platform of ['win32', 'darwin']) {
    const win = manager(fakeElectron(), userData, bridge, platform).openMain();
    assert.equal(win.title, 'Benthic');
    const say = (o) => invoke(win.webContents, 'wm:bc:documentWindow', o);
    await say({ on: true, name: 'Mon carnet', modified: false, recents: [] });
    assert.equal(win.title, 'Mon carnet — Benthic');
    await say({ on: true, name: 'Mon carnet', modified: true, recents: [] });
    assert.equal(win.title, platform === 'darwin' ? 'Mon carnet — Benthic' : '• Mon carnet — Benthic');
    assert.equal(win.edited, platform === 'darwin' ? true : undefined);
    await say({ on: false });
    assert.equal(win.title, 'Benthic');
    assert.equal(await invoke({ id: 1 }, 'wm:bc:documentWindow', { on: true, name: 'x' }), false, 'only the window of the logbook is heard');
  }
});

test('a document closes after its question: cancelled, let go, and after the change in progress', async () => {
  const open = async () => {
    const quit = { on: false, kept: 0, quits: 0 };
    const win = manager(fakeElectron(), userData, bridge, 'win32', { quitting: { isQuitting: () => quit.on, keepOpen: () => { quit.on = false; quit.kept++; }, quit: () => quit.quits++ } }).openMain();
    const say = (o) => invoke(win.webContents, 'wm:bc:documentWindow', o);
    await say({ on: true, name: 'x', modified: true, recents: [] });
    return { win, quit, say };
  };
  const a = await open();
  a.quit.on = true;
  a.win.close();
  assert.ok(!a.win.destroyed);
  assert.deepEqual(a.win.sent.at(-1), ['bc:closing']);
  await a.say({ closing: 'heard' });
  await a.say({ closing: 'cancel' });
  assert.ok(!a.win.destroyed);
  assert.equal(a.quit.kept, 1, 'the quit is given up too');
  a.quit.on = true;
  a.win.close();
  await a.say({ closing: 'now' });
  assert.ok(a.win.destroyed);
  assert.equal(a.quit.quits, 1, 'and goes on once the window is gone');

  // The close discards the changes: the window goes where the page would start again.
  const b = await open();
  b.win.close();
  await b.say({ closing: 'afterChange' });
  assert.ok(!b.win.destroyed);

  // A page that crashed or starts again cannot hold the window.
  const c = await open();
  c.win.page['render-process-gone']();
  c.win.close();
  assert.ok(c.win.destroyed);

  // Windows shuts down: only a logbook with something to save asks.
  const d = await open();
  let held = 0;
  d.win.handlers['query-session-end']({ preventDefault: () => held++ });
  assert.equal(held, 1);
  await d.say({ closing: 'cancel' });
  await d.say({ on: true, name: 'x', modified: false, recents: [] });
  d.win.handlers['query-session-end']({ preventDefault: () => held++ });
  assert.equal(held, 1);
});

test('a page that never answers does not hold the window; one that answered keeps it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const win = manager(fakeElectron()).openMain();
  const say = (o) => invoke(win.webContents, 'wm:bc:documentWindow', o);
  await say({ on: true, name: 'x', modified: true, recents: [] });
  win.close();
  await say({ closing: 'heard' });
  t.mock.timers.tick(60_000);
  assert.ok(!win.destroyed, 'the question is on screen');
  await say({ closing: 'cancel' });
  win.close();
  t.mock.timers.tick(60_000);
  assert.ok(win.destroyed);
});

test('a document never opens, closes or is made through the messages of the single logbook', async () => {
  const win = manager(fakeElectron()).openMain();
  await invoke(win.webContents, 'wm:bc:documentWindow', { on: true, name: 'x', modified: true, recents: [] });
  for (const op of ['open', 'close', 'create']) await assert.rejects(invoke(win.webContents, 'wm:bc:logbooks', op, {}), { code: 'NOT_AVAILABLE' });
  assert.equal(win.reloads, undefined);
});

test('renaming updates the logbook without restarting the helper or reloading, and survives a close and a reopen', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  const id = win.webContents.id;
  const pid = await bridge.callFor(id, 'ping');
  const renamed = await wm.handle({ sender: win.webContents }, 'rename', { name: 'New name' });
  assert.deepEqual(renamed, { id: 'main', kind: 'main', name: 'New name', location: '' });
  assert.equal(win.title, 'Benthic');
  assert.equal(win.reloads, undefined);
  assert.equal(await bridge.callFor(id, 'ping'), pid);
  await assert.rejects(wm.handle({ sender: win.webContents }, 'rename', { name: '' }), /BAD_ARGUMENT/);
  assert.equal(bridge.descriptorOf(id).name, 'New name');
  await wm.closeLogbook(win);
  await wm.handle({ sender: win.webContents }, 'open');
  assert.equal(bridge.descriptorOf(id).name, 'New name');
  assert.equal(win.title, 'Benthic');
  new logbooks.LogbookStore(userData).save({ names: {} });
});

test('« Fermer le carnet » shows « Carnet fermé » in the same window, with the counts the page gave; « Ouvrir » reopens the logbook there', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  assert.equal(await wm.handle({ sender: win.webContents }, 'close', { dives: 312, sites: 48 }), true);
  assert.equal(bridge.descriptorOf(win.webContents.id), null);
  assert.equal(win.title, 'Benthic');
  assert.equal(win.reloads, 1);
  assert.equal(await wm.closeLogbook(win), false, 'already closed');
  const recent = await wm.handle({ sender: win.webContents }, 'recent');
  assert.deepEqual(recent.map((e) => [e.id, e.kind, e.open, e.dives, e.sites]), [['main', 'main', false, 312, 48]]);
  assert.deepEqual(await wm.handle({ sender: win.webContents }, 'open'), { opened: true });
  assert.equal(fake.created.length, 1);
  assert.equal(bridge.descriptorOf(win.webContents.id).kind, 'main');
  assert.deepEqual((await wm.handle({ sender: win.webContents }, 'recent')).map((e) => e.open), [true]);
});

test('the messages of several logbooks are gone', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  for (const op of ['startup', 'setStartup', 'openDialog', 'openPath', 'exists', 'relocate', 'forget', 'clearRecent', 'saveCopy', 'cloudStatus', 'cloudSignIn']) {
    await assert.rejects(wm.handle({ sender: win.webContents }, op, {}), /Unknown logbook operation/, op);
  }
  for (const where of ['cloud', 'file', '']) {
    await assert.rejects(wm.handle({ sender: win.webContents }, 'create', { where, name: 'X' }), /NOT_AVAILABLE/, where);
  }
});

test('the first launch\'s new logbook: asked first when the logbook has dives; once confirmed, the old one is set aside in replaced/', async () => {
  const data = path.join(root, 'replace');
  const map = new Map();
  const b = newBridge(data, map);
  try {
    const carnet = path.join(data, 'carnet');
    mkdirSync(carnet, { recursive: true });
    for (const f of ['dive-1', 'dive-2']) writeFileSync(path.join(carnet, f), 'x');
    writeFileSync(path.join(data, 'cloud-account.bin'), 'old account');
    new logbooks.LogbookStore(data).rename('Old');
    const fake = fakeElectron();
    const wm = manager(fake, data, b);
    const win = wm.openMain();
    await wm.closeLogbook(win);
    // Cancelled: nothing moves.
    fake.dialogs.answers.push(0);
    assert.deepEqual(await wm.handle({ sender: win.webContents }, 'create', { where: 'computer', name: 'Neuf' }), { canceled: true });
    assert.equal(fake.dialogs.message.length, 1);
    assert.equal(fake.dialogs.message[0].message, 'Remplacer le carnet ?');
    assert.match(fake.dialogs.message[0].detail, /« Old » et ses 2 plongées…\n\nPour les garder…/);
    assert.deepEqual(fake.dialogs.message[0].buttons, ['Annuler', 'Remplacer']);
    assert.ok(existsSync(path.join(carnet, 'dive-1')));
    assert.equal(bridge.descriptorOf(win.webContents.id), null);
    // Confirmed: the logbook and its account go to replaced/, the new one is opened in the window under its name.
    fake.dialogs.answers.push(1);
    const result = await wm.handle({ sender: win.webContents }, 'create', { where: 'computer', name: 'Neuf' });
    assert.equal(result.opened, true);
    assert.ok(!existsSync(carnet));
    assert.ok(existsSync(path.join(data, 'replaced', 'carnet', 'dive-2')));
    assert.equal(readFileSync(path.join(data, 'replaced', 'cloud-account.bin'), 'utf8'), 'old account');
    assert.ok(!existsSync(path.join(data, 'cloud-account.bin')));
    assert.deepEqual(b.descriptorOf(win.webContents.id), { id: 'main', kind: 'main', name: 'Neuf', location: '' });
    assert.equal(win.title, 'Benthic');
    // An empty logbook is replaced without a question; only the last one replaced is kept.
    const asked = fake.dialogs.message.length;
    await wm.closeLogbook(win);
    await wm.handle({ sender: win.webContents }, 'create', { where: 'computer', name: 'Troisième' });
    assert.equal(fake.dialogs.message.length, asked);
    assert.ok(existsSync(path.join(data, 'replaced', 'carnet', 'dive-2')), 'nothing to set aside: replaced/ keeps the last one');
  } finally {
    await b.stop();
  }
});

test('the transition screen: the former file with its dives, a staged copy to import, shown once; the file is never touched', async () => {
  const data = path.join(root, 'transition');
  const map = new Map();
  const b = newBridge(data, map);
  try {
    const file = path.join(root, 'Documents', 'plongees.ssrf');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, '<divelog>old</divelog>');
    const repo = path.join(data, 'logbooks', 'f-0123456789ab', 'repo');
    mkdirSync(repo, { recursive: true });
    for (const name of ['dive-1', 'dive-2', 'dive-3']) writeFileSync(path.join(repo, name), 'x');
    const store = new logbooks.LogbookStore(data);
    store.save({ transition: { kind: 'file', file, fileName: 'plongees.ssrf', folder: 'Documents', provider: '', repo: `${repo}[main]` } });
    const fake = fakeElectron();
    const stageDir = path.join(root, 'stage');
    const wm = createWindowManager({ electron: fake, bridge: b, store, ipcMain: { handle() {} }, texts: () => texts, userData: data, platform: 'win32', preload: 'p', icon: 'i', entryUrl: 'app://x/', isAppUrl: () => true, stageDir });
    const win = wm.openMain();
    const sender = { sender: win.webContents };
    assert.deepEqual(await wm.handle(sender, 'transition'), { kind: 'file', file, fileName: 'plongees.ssrf', folder: 'Documents', provider: '', dives: 3 });
    const staged = await wm.handle(sender, 'transitionStage');
    assert.equal(staged.name, 'plongees.ssrf');
    assert.equal(path.dirname(staged.path), stageDir);
    assert.match(path.basename(staged.path), /^import-\d+-plongees\.ssrf$/);
    assert.equal(readFileSync(staged.path, 'utf8'), '<divelog>old</divelog>');
    assert.equal(await wm.handle(sender, 'transitionDone'), true);
    assert.equal(await wm.handle(sender, 'transition'), null, 'shown once');
    await assert.rejects(wm.handle(sender, 'transitionStage'), /NOT_FOUND/);
    assert.equal(readFileSync(file, 'utf8'), '<divelog>old</divelog>', 'the file is left as it was');
    assert.deepEqual(readdirSync(path.dirname(file)), ['plongees.ssrf']);
  } finally {
    await b.stop();
  }
});
