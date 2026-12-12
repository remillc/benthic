// SPDX-License-Identifier: GPL-2.0
// One logbook, one window (decided on 12 December 2026): the bridge's helper per window, what the preload is given, the
// logbook's credentials, what logbooks.json keeps, and the window manager with a fake Electron (open, close, reopen,
// rename, the start screen's new logbook that replaces the logbook of this computer). The move from several logbooks is
// tests/desktop/logbooks.test.mjs. Run: node --test tests/desktop/windows.test.mjs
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

test('logbooks.json: the name, when the logbook was opened, whether it was open, the start-up choice; kept by a new store (a restart)', () => {
  const dir = path.join(root, 'store');
  const s = new logbooks.LogbookStore(dir, () => 5);
  assert.deepEqual(s.list(), [], 'never opened: the start screen shows the first launch');
  s.remember();
  assert.deepEqual(new logbooks.LogbookStore(dir).list(), [{ id: 'main', kind: 'main', name: '', location: '', openedAt: 5 }]);
  assert.throws(() => s.rename('  '), /BAD_ARGUMENT/);
  assert.throws(() => s.rename('x'.repeat(101)), /BAD_ARGUMENT/);
  assert.deepEqual(s.rename('  My dives  '), { id: 'main', kind: 'main', name: 'My dives', location: '' });
  const again = new logbooks.LogbookStore(dir);
  assert.equal(again.withSavedName().name, 'My dives');
  assert.equal(again.list()[0].name, 'My dives');
  assert.equal(again.startup(), 'last');
  assert.throws(() => again.setStartup('sometimes'), /BAD_ARGUMENT/);
  again.setStartup('ask');
  again.setOpen(true);
  const third = new logbooks.LogbookStore(dir);
  assert.equal(third.startup(), 'ask');
  assert.equal(third.wasOpen(), true);
  third.setOpen(false);
  assert.equal(new logbooks.LogbookStore(dir).wasOpen(), false);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'logbooks.json'), 'utf8')).version, 2);
});

/** A fake Electron: windows are objects that remember what was done to them. */
let nextId = 100;
function fakeElectron() {
  const created = [];
  class FakeWindow {
    constructor(options) {
      this.options = options;
      this.webContents = { id: nextId++, send() {}, reload: () => (this.reloads = (this.reloads || 0) + 1), setWindowOpenHandler() {}, on() {}, isDestroyed: () => false };
      this.title = options.title;
      created.push(this);
    }
    once() {}
    on() {}
    loadURL(u) { this.url = u; }
    show() {}
    focus() { this.focused = true; }
    restore() {}
    isMinimized() { return false; }
    isDestroyed() { return false; }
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

function manager(fake, data = userData, b = bridge) {
  return createWindowManager({
    electron: fake,
    bridge: b,
    store: new logbooks.LogbookStore(data),
    ipcMain: { handle: (c, f) => handlers.set(`wm:${c}`, f) },
    texts: () => texts,
    userData: data,
    platform: 'win32',
    preload: 'p',
    icon: 'i',
    entryUrl: 'app://x/',
    isAppUrl: () => true,
  });
}

test('one window: opening again only brings it to the front', () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  assert.equal(win.title, 'Benthic Log · Main');
  assert.equal(win.options.minWidth, 768);
  assert.equal(wm.openMain(), win);
  assert.equal(wm.openWindow(), win);
  assert.equal(fake.created.length, 1);
  assert.equal(win.focused, true);
  assert.deepEqual(wm.all(), [win]);
});

test('renaming updates the title without restarting the helper or reloading, and survives a close and a reopen', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  const id = win.webContents.id;
  const pid = await bridge.callFor(id, 'ping');
  const renamed = await wm.handle({ sender: win.webContents }, 'rename', { name: 'New name' });
  assert.deepEqual(renamed, { id: 'main', kind: 'main', name: 'New name', location: '' });
  assert.equal(win.title, 'Benthic Log · New name');
  assert.equal(win.reloads, undefined);
  assert.equal(await bridge.callFor(id, 'ping'), pid);
  await assert.rejects(wm.handle({ sender: win.webContents }, 'rename', { name: '' }), /BAD_ARGUMENT/);
  assert.equal(bridge.descriptorOf(id).name, 'New name');
  await wm.closeLogbook(win);
  await wm.handle({ sender: win.webContents }, 'open');
  assert.equal(bridge.descriptorOf(id).name, 'New name');
  assert.equal(win.title, 'Benthic Log · New name');
  new logbooks.LogbookStore(userData).save({ names: {} });
});

test('« Fermer le carnet » leaves the start screen in the same window; its row reopens the logbook there', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  assert.equal(await wm.closeLogbook(win), true);
  assert.equal(bridge.descriptorOf(win.webContents.id), null);
  assert.equal(win.title, 'Benthic Log');
  assert.equal(win.reloads, 1);
  assert.equal(await wm.closeLogbook(win), false, 'already on the start screen');
  const recent = await wm.handle({ sender: win.webContents }, 'recent');
  assert.deepEqual(recent.map((e) => [e.id, e.kind, e.open]), [['main', 'main', false]]);
  assert.deepEqual(await wm.handle({ sender: win.webContents }, 'open'), { opened: true });
  assert.equal(fake.created.length, 1);
  assert.equal(bridge.descriptorOf(win.webContents.id).kind, 'main');
  assert.deepEqual((await wm.handle({ sender: win.webContents }, 'recent')).map((e) => e.open), [true]);
});

test('the messages of several logbooks are gone', async () => {
  const fake = fakeElectron();
  const wm = manager(fake);
  const win = wm.openMain();
  for (const op of ['openDialog', 'openPath', 'exists', 'relocate', 'forget', 'clearRecent', 'saveCopy', 'cloudStatus', 'cloudSignIn']) {
    await assert.rejects(wm.handle({ sender: win.webContents }, op, {}), /Unknown logbook operation/, op);
  }
  for (const where of ['cloud', 'file', '']) {
    await assert.rejects(wm.handle({ sender: win.webContents }, 'create', { where, name: 'X' }), /NOT_AVAILABLE/, where);
  }
});

test('the start screen\'s new logbook: asked first when the logbook has dives; once confirmed, the old one is set aside in replaced/', async () => {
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
    assert.equal(win.title, 'Benthic Log · Neuf');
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

test('a .ssrf file left to import by the move to one logbook is imported at the helper\'s first start, once', async () => {
  const data = path.join(root, 'adopt');
  mkdirSync(data, { recursive: true });
  const file = path.join(root, 'old-logbook.ssrf');
  writeFileSync(file, '<divelog>old</divelog>');
  let pending = file;
  const adoption = { adoptedFrom: 'f-0123456789ab', adoptFile: () => pending, adoptFileDone: () => (pending = null) };
  const map = new Map();
  const b = newBridge(data, map, { adoption });
  try {
    // The start screen does not import: there is no logbook in the window.
    const carnet = path.join(data, 'carnet');
    b.attach(fakeContents(71), null);
    await b.callFor(71, 'ping');
    assert.ok(!existsSync(carnet));
    assert.equal(pending, file);
    // The logbook's helper imports the file into <userData>/carnet, then the file is no longer pending.
    b.attach(fakeContents(72), logbooks.MAIN);
    await b.callFor(72, 'ping');
    assert.ok(existsSync(carnet));
    assert.equal(pending, null);
    const paths = { sender: { id: 72 } };
    map.get('on:bc:paths')(paths);
    assert.equal(paths.returnValue.adoptedFrom, 'f-0123456789ab');
    // Not again: nothing is pending, and a logbook already there is never imported over.
    pending = file;
    await b.detach(72);
    b.attach(fakeContents(73), logbooks.MAIN);
    await b.callFor(73, 'ping');
    assert.equal(pending, null);
    assert.deepEqual(readdirSync(carnet), []);
  } finally {
    await b.stop();
  }
});
