// SPDX-License-Identifier: GPL-2.0
// « Ouvrir au démarrage » (task 2026-11-15-202, Réglages > Carnet): « Le dernier carnet » opens the logbook unless the
// diver closed it before quitting; « Choisir à chaque fois » opens the start screen. One logbook in one window since
// 12 December 2026. The choice lives in the main process (<userData>/logbooks.json). Fake Electron.
// Run: node --test tests/desktop/startup.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { setupBridge } = require('../../desktop/bridge.cjs');
const logbooks = require('../../desktop/logbooks.cjs');
const { createWindowManager } = require('../../desktop/windows.cjs');
const here = path.dirname(fileURLToPath(import.meta.url));

let root;
let nextId = 900;
const texts = { desktopLogbooks: { mainName: 'Main' } };

before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'bc-startup-'));
});
after(() => rmSync(root, { recursive: true, force: true }));

/** A fake Electron whose windows keep their handlers, so that a test can close them as the system does. */
function fakeElectron() {
  const created = [];
  class FakeWindow {
    constructor(options) {
      this.options = options;
      this.handlers = {};
      this.destroyed = false;
      this.webContents = { id: nextId++, send() {}, reload() {}, setWindowOpenHandler() {}, on() {}, isDestroyed: () => this.destroyed };
      this.title = options.title;
      created.push(this);
    }
    once() {}
    on(name, fn) { (this.handlers[name] ||= []).push(fn); }
    emit(name) { for (const fn of this.handlers[name] || []) fn({ preventDefault() {} }); }
    /** What closing a window does: 'close', then 'closed'. */
    close() {
      this.emit('close');
      this.destroyed = true;
      this.emit('closed');
    }
    loadURL() {}
    show() {}
    focus() {}
    isMinimized() { return false; }
    isDestroyed() { return this.destroyed; }
    getBounds() { return { x: 0, y: 0, width: 800, height: 600 }; }
    setTitle(t) { this.title = t; }
    maximize() {}
  }
  FakeWindow.fromWebContents = (wc) => created.find((w) => w.webContents === wc) ?? null;
  const dialog = { showMessageBox: async () => ({ response: 0 }), showOpenDialog: async () => ({ canceled: true }), showSaveDialog: async () => ({ canceled: true }) };
  return { BrowserWindow: FakeWindow, dialog, shell: { openExternal() {}, showItemInFolder() {} }, created };
}

/** One run of the app on a data folder: the same folder is reused to simulate the next start. */
function run(base, platform = 'win32') {
  const data = path.join(base, 'userData');
  mkdirSync(path.join(base, 'resources'), { recursive: true });
  const app = { getPath: (n) => (n === 'userData' ? data : path.join(base, 'tmp')), getVersion: () => '1', isPackaged: false, on: () => {}, quit: () => {} };
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t), decryptString: (b) => b.toString() };
  const handlers = new Map();
  const bridge = setupBridge({
    ipcMain: { handle: (c, fn) => handlers.set(c, fn), on: () => {} },
    app,
    safeStorage,
    hostPath: process.execPath,
    hostArgs: [path.join(here, 'fake-logbook-host.cjs')],
    resourcesDir: path.join(base, 'resources'),
    broadcast: () => {},
  });
  const fake = fakeElectron();
  const store = new logbooks.LogbookStore(data);
  const wm = createWindowManager({
    electron: fake,
    bridge,
    store,
    ipcMain: { handle: (c, f) => handlers.set(`wm:${c}`, f) },
    texts: () => texts,
    userData: data,
    platform,
    preload: 'p',
    icon: 'i',
    entryUrl: 'app://x/',
    isAppUrl: () => true,
  });
  return { data, bridge, fake, store, wm, handlers };
}

const logbookOf = (r, win) => r.bridge.descriptorOf(win.webContents.id);

test('the choice defaults to « Le dernier carnet », is kept in the main process, and refuses another value', async () => {
  const base = mkdtempSync(path.join(root, 'a-'));
  const r = run(base);
  assert.deepEqual(await r.wm.handle({}, 'startup'), { mode: 'last' });
  assert.deepEqual(await r.wm.handle({}, 'setStartup', { mode: 'ask' }), { mode: 'ask' });
  // Another run of the app on the same data folder.
  assert.deepEqual(await run(base).wm.handle({}, 'startup'), { mode: 'ask' });
  await assert.rejects(r.wm.handle({}, 'setStartup', { mode: 'always' }), /BAD_ARGUMENT/);
  assert.deepEqual(await run(base).wm.handle({}, 'startup'), { mode: 'ask' });
  // The logbook's row is untouched by the choice.
  r.store.remember();
  await r.wm.handle({}, 'setStartup', { mode: 'last' });
  assert.equal(r.store.list().length, 1);
  await r.bridge.stop();
});

test('the first start opens the logbook of this computer', async () => {
  const r = run(mkdtempSync(path.join(root, 'b-')));
  const win = r.wm.openStartup();
  assert.equal(r.fake.created.length, 1);
  assert.equal(logbookOf(r, win).kind, 'main');
  await r.bridge.stop();
});

test('« Le dernier carnet »: the logbook open at the quit comes back; the last window closing counts as the quit on Windows and Linux', async () => {
  const base = mkdtempSync(path.join(root, 'c-'));
  const first = run(base);
  first.wm.openStartup().close();
  assert.equal(first.store.wasOpen(), true);
  await first.bridge.stop();

  const second = run(base);
  const win = second.wm.openStartup();
  assert.equal(logbookOf(second, win).kind, 'main');
  // On a Mac, before-quit comes first, then the window closes.
  second.wm.beforeQuit();
  win.close();
  assert.equal(second.store.wasOpen(), true);
  await second.bridge.stop();
});

test('a logbook closed before the quit is not reopened: the start screen', async () => {
  const base = mkdtempSync(path.join(root, 'd-'));
  const first = run(base);
  const win = first.wm.openStartup();
  await first.wm.closeLogbook(win); // the diver closes it on purpose
  win.close();
  assert.equal(first.store.wasOpen(), false);
  await first.bridge.stop();

  const second = run(base);
  const again = second.wm.openStartup();
  assert.equal(logbookOf(second, again), null);
  assert.equal(again.title, 'Benthic Log');
  // Reopened from the start screen, it is what the next start opens.
  await second.wm.handle({ sender: again.webContents }, 'open');
  again.close();
  await second.bridge.stop();
  const third = run(base);
  assert.equal(logbookOf(third, third.wm.openStartup()).kind, 'main');
  await third.bridge.stop();
});

test('« Choisir à chaque fois »: one window on the start screen, nothing opened, the logbook\'s row kept', async () => {
  const base = mkdtempSync(path.join(root, 'e-'));
  const first = run(base);
  const win = first.wm.openStartup();
  first.wm.beforeQuit();
  win.close();
  await first.wm.handle({}, 'setStartup', { mode: 'ask' });
  await first.bridge.stop();

  const second = run(base);
  const start = second.wm.openStartup();
  assert.equal(second.fake.created.length, 1);
  assert.equal(logbookOf(second, start), null);
  assert.equal(start.title, 'Benthic Log');
  const recent = await second.wm.handle({}, 'recent');
  assert.deepEqual(recent.map((e) => [e.kind, e.open]), [['main', false]]);
  await second.bridge.stop();
});
