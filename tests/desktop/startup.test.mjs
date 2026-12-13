// SPDX-License-Identifier: GPL-2.0
// The start of the desktop app: one logbook in one window since 12 December 2026. « Ouvrir au démarrage » left with the
// logbook files (task 2026-12-12-589): the app always opens its logbook, even one closed before quitting. Fake Electron.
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

test('no start-up choice any more: the operations are gone', async () => {
  const r = run(mkdtempSync(path.join(root, 'a-')));
  await assert.rejects(r.wm.handle({}, 'startup'), /Unknown logbook operation/);
  await assert.rejects(r.wm.handle({}, 'setStartup', { mode: 'ask' }), /Unknown logbook operation/);
  assert.equal(r.wm.beforeQuit, undefined);
  await r.bridge.stop();
});

test('the first start opens the logbook of this computer, in a window titled « Benthic »', async () => {
  const r = run(mkdtempSync(path.join(root, 'b-')));
  const win = r.wm.openStartup();
  assert.equal(r.fake.created.length, 1);
  assert.equal(logbookOf(r, win).kind, 'main');
  assert.equal(win.title, 'Benthic');
  await r.bridge.stop();
});

test('the app always opens its logbook, even when the diver closed it before quitting', async () => {
  const base = mkdtempSync(path.join(root, 'd-'));
  const first = run(base);
  const win = first.wm.openStartup();
  await first.wm.closeLogbook(win, { dives: 3, sites: 2 }); // « Fermer le carnet »
  assert.equal(logbookOf(first, win), null);
  win.close();
  await first.bridge.stop();

  const second = run(base);
  const again = second.wm.openStartup();
  assert.equal(logbookOf(second, again).kind, 'main');
  assert.equal(again.title, 'Benthic');
  const recent = await second.wm.handle({}, 'recent');
  assert.deepEqual(recent.map((e) => [e.kind, e.open, e.dives, e.sites]), [['main', true, 3, 2]]);
  await second.bridge.stop();
});
