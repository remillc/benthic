// SPDX-License-Identifier: GPL-2.0
// The Mac App Store build's access to the diver's files (task 2026-12-12-584): the bookmarks kept for the logbooks,
// the file written in place (the sandbox gives the one file, not its folder), the helper that reads a copy, and the
// window manager that asks the diver to choose a file again when the sandbox no longer reaches it. A fake Electron
// stands for the sandbox. Run: node --test tests/desktop/mas-access.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { createMasAccess } = require('../../desktop/mas-access.cjs');
const { setupBridge } = require('../../desktop/bridge.cjs');
const logbooks = require('../../desktop/logbooks.cjs');
const { createWindowManager } = require('../../desktop/windows.cjs');
const here = path.dirname(fileURLToPath(import.meta.url));

let root;
let userData;
before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'bc-mas-'));
  userData = path.join(root, 'userData');
  mkdirSync(userData);
});
after(() => rmSync(root, { recursive: true, force: true }));

/** The sandbox: a bookmark gives access to one file (a list of paths it was made for). */
function fakeApp() {
  const started = [];
  const stopped = [];
  return {
    started,
    stopped,
    startAccessingSecurityScopedResource: (bookmark) => {
      started.push(bookmark);
      return () => stopped.push(bookmark);
    },
  };
}

test('outside the Mac App Store build nothing is written and nothing is started', () => {
  const app = fakeApp();
  const access = createMasAccess({ app, userData, enabled: false });
  assert.deepEqual(access.dialogOptions(), {});
  assert.equal(access.remember('f-1', 'BOOKMARK'), false);
  assert.equal(access.reachable(path.join(root, 'nowhere.ssrf')), false); // plain existence
  const there = path.join(root, 'there.ssrf');
  writeFileSync(there, 'x');
  assert.equal(access.begin('f-1', there), true);
  assert.deepEqual(app.started, []);
  assert.ok(!existsSync(path.join(userData, 'bookmarks.json')));
});

test('the dialogs ask for bookmarks; a bookmark is kept, used after a restart, and given back', () => {
  const app = fakeApp();
  const file = path.join(root, 'kept.ssrf');
  writeFileSync(file, 'x');
  const first = createMasAccess({ app, userData, enabled: true });
  assert.deepEqual(first.dialogOptions(), { securityScopedBookmarks: true });
  assert.equal(first.remember('f-aaaaaaaaaaaa', 'BM1'), true);
  assert.equal(first.remember('f-bbbbbbbbbbbb', undefined), false);
  // A restart: a new object reads the file.
  const second = createMasAccess({ app, userData, enabled: true });
  assert.equal(second.begin('f-aaaaaaaaaaaa', file), true);
  assert.deepEqual(app.started, ['BM1']);
  assert.deepEqual(second.openIds(), ['f-aaaaaaaaaaaa']);
  second.begin('f-aaaaaaaaaaaa', file); // already open: not started twice
  assert.equal(app.started.length, 1);
  second.end('f-aaaaaaaaaaaa');
  assert.deepEqual(app.stopped, ['BM1']);
  second.begin('f-aaaaaaaaaaaa', file);
  second.endAll();
  assert.equal(app.stopped.length, 2);
  second.forget('f-aaaaaaaaaaaa');
  assert.deepEqual(JSON.parse(readFileSync(path.join(userData, 'bookmarks.json'), 'utf8')), {});
});

test('a new bookmark replaces the access of the old one', () => {
  const app = fakeApp();
  const access = createMasAccess({ app, userData, enabled: true });
  const file = path.join(root, 'replaced.ssrf');
  writeFileSync(file, 'x');
  access.remember('f-cccccccccccc', 'OLD');
  access.begin('f-cccccccccccc', file);
  access.remember('f-cccccccccccc', 'NEW');
  assert.deepEqual(app.stopped, ['OLD']);
  access.begin('f-cccccccccccc', file);
  assert.deepEqual(app.started, ['OLD', 'NEW']);
});

test('a file the sandbox does not reach is reported as not reachable', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const access = createMasAccess({ app: fakeApp(), userData, enabled: true });
  const file = path.join(root, 'locked.ssrf');
  writeFileSync(file, 'x');
  chmodSync(file, 0o000);
  assert.equal(access.reachable(file), false);
  chmodSync(file, 0o600);
  assert.equal(access.reachable(file), true);
  assert.equal(access.reachable(path.join(root, 'absent.ssrf')), false);
});

test('bridge: the helper reads a copy kept in the app folder and the file is written in place, with no file beside it', async () => {
  const handlers = new Map();
  const app = { getPath: (n) => (n === 'userData' ? userData : path.join(root, 'tmp')), getVersion: () => '1', isPackaged: false, on: () => {}, quit: () => {} };
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(`enc:${t}`), decryptString: (b) => b.toString().slice(4) };
  const ipcMain = { handle: (c, fn) => handlers.set(c, fn), on: (c, fn) => handlers.set(`on:${c}`, fn) };
  const resources = path.join(root, 'resources');
  mkdirSync(resources, { recursive: true });
  const sandbox = fakeApp();
  const masAccess = createMasAccess({ app: sandbox, userData, enabled: true });
  const bridge = setupBridge({ ipcMain, app, safeStorage, hostPath: process.execPath, hostArgs: [path.join(here, 'fake-logbook-host.cjs')], resourcesDir: resources, broadcast: () => {}, masAccess });
  try {
    const file = path.join(root, 'plongees.ssrf');
    writeFileSync(file, '<divelog>one</divelog>');
    const d = logbooks.fileDescriptor(file);
    masAccess.remember(d.id, 'BM');
    bridge.attach({ id: 41, send: () => {}, isDestroyed: () => false }, d);
    await handlers.get('bc:core')({ sender: { id: 41 } }, 'logExists', { repo: path.join(userData, 'logbooks', d.id, 'repo[main]') });
    // The bookmark was used before the file was read, and the helper's source is the copy.
    assert.deepEqual(sandbox.started, ['BM']);
    assert.ok(existsSync(path.join(userData, 'logbooks', d.id, 'source.ssrf')));
    await handlers.get('bc:core')({ sender: { id: 41 } }, 'saveLocal');
    assert.equal(readFileSync(file, 'utf8'), 'saved after <divelog>one</divelog>');
    assert.ok(!existsSync(`${file}.bc-tmp`));
  } finally {
    await bridge.stop();
  }
});

/** A fake Electron for the window manager. */
function fakeElectron() {
  const created = [];
  let nextId = 700;
  class FakeWindow {
    constructor(options) {
      this.options = options;
      this.webContents = { id: nextId++, send() {}, reload() {}, setWindowOpenHandler() {}, on() {}, isDestroyed: () => false };
      this.title = options.title;
      created.push(this);
    }
    once() {}
    on() {}
    loadURL() {}
    show() {}
    focus() {}
    isMinimized() { return false; }
    isDestroyed() { return false; }
    getBounds() { return { x: 10, y: 10, width: 800, height: 600 }; }
    setTitle(t) { this.title = t; }
    maximize() {}
  }
  FakeWindow.fromWebContents = (wc) => created.find((w) => w.webContents === wc) ?? null;
  const dialogs = { open: [], save: [], message: [], openOptions: [], saveOptions: [], answers: [] };
  const dialog = {
    showOpenDialog: async (_w, o) => (dialogs.openOptions.push(o), dialogs.open.shift() ?? { canceled: true }),
    showSaveDialog: async (_w, o) => (dialogs.saveOptions.push(o), dialogs.save.shift() ?? { canceled: true }),
    showMessageBox: async (_w, o) => (dialogs.message.push(o), { response: dialogs.answers.shift() ?? 1 }),
  };
  return { BrowserWindow: FakeWindow, dialog, shell: { openExternal() {} }, created, dialogs };
}

const texts = { desktopLogbooks: { mainName: 'Main', main: { missingTitle: '{name}', missingText: 'gone', accessLostTitle: 'lost {name}', accessLostText: 'again', chooseAgain: 'Choose', ok: 'OK', openTitle: 'o', fileFilter: 'f', newFileTitle: 'n', copyTitle: 'c', copySuffix: 'copy', folderTitle: 'p' } } };

function manager(fake, masAccess, bridgeStub) {
  return createWindowManager({
    electron: fake,
    bridge: bridgeStub,
    store: new logbooks.LogbookStore(userData),
    ipcMain: { handle: () => {} },
    texts: () => texts,
    userData,
    platform: 'darwin',
    preload: 'p',
    icon: 'i',
    entryUrl: 'app://x/',
    isAppUrl: () => true,
    home: root,
    masAccess,
  });
}

/** A bridge that remembers the logbook of each window and starts nothing. */
function bridgeStub() {
  const descriptors = new Map();
  return {
    attach: (wc, d) => descriptors.set(wc.id, d),
    detach: (key) => descriptors.delete(key),
    descriptorOf: (key) => descriptors.get(key) ?? null,
    setDescriptor: async (key, d) => void descriptors.set(key, d),
  };
}

test('windows: the dialogs ask for bookmarks, and the picked file keeps its bookmark', async () => {
  const sandbox = fakeApp();
  const masAccess = createMasAccess({ app: sandbox, userData, enabled: true });
  const fake = fakeElectron();
  const wm = manager(fake, masAccess, bridgeStub());
  const file = path.join(root, 'picked.ssrf');
  writeFileSync(file, 'x');
  fake.dialogs.open.push({ canceled: false, filePaths: [file], bookmarks: ['PICKED'] });
  const win = wm.openEmpty();
  const result = await wm.pickAndOpen(win);
  assert.equal(result.opened, true);
  assert.equal(fake.dialogs.openOptions[0].securityScopedBookmarks, true);
  const id = logbooks.fileDescriptor(file, { platform: 'darwin' }).id;
  assert.equal(JSON.parse(readFileSync(path.join(userData, 'bookmarks.json'), 'utf8'))[id], 'PICKED');
});

test('windows: a new logbook keeps the bookmark of the save dialog', async () => {
  const masAccess = createMasAccess({ app: fakeApp(), userData, enabled: true });
  const fake = fakeElectron();
  const wm = manager(fake, masAccess, bridgeStub());
  const target = path.join(root, 'created.ssrf');
  fake.dialogs.save.push({ canceled: false, filePath: target, bookmark: 'CREATED' });
  const win = wm.openEmpty();
  const result = await wm.handle({ sender: win.webContents }, 'create', { where: 'file', name: 'created' });
  assert.equal(result.created, true);
  assert.equal(fake.dialogs.saveOptions[0].securityScopedBookmarks, true);
  assert.equal(JSON.parse(readFileSync(path.join(userData, 'bookmarks.json'), 'utf8'))[result.descriptor.id], 'CREATED');
  assert.ok(existsSync(target));
});

test('windows: a file the sandbox no longer reaches asks the diver to choose it again, and keeps the entry', async () => {
  const masAccess = createMasAccess({ app: fakeApp(), userData, enabled: true });
  const fake = fakeElectron();
  const wm = manager(fake, masAccess, bridgeStub());
  const store = new logbooks.LogbookStore(userData);
  store.clear();
  const lost = logbooks.fileDescriptor(path.join(root, 'moved-away.ssrf'), { platform: 'darwin' });
  store.remember(lost);
  const win = wm.openEmpty();
  // « OK »: nothing opens, the entry stays.
  fake.dialogs.answers.push(1);
  await wm.handle({ sender: win.webContents }, 'open', { id: lost.id });
  assert.equal(fake.dialogs.message.length, 1);
  assert.match(fake.dialogs.message[0].message, /^lost moved-away/);
  assert.deepEqual(fake.dialogs.message[0].buttons, ['Choose', 'OK']);
  assert.ok(store.find(lost.id));
  // « Choisir le fichier… »: the file picker opens, and the picked file takes the entry's place.
  const found = path.join(root, 'found-again.ssrf');
  writeFileSync(found, 'x');
  fake.dialogs.answers.push(0);
  fake.dialogs.open.push({ canceled: false, filePaths: [found], bookmarks: ['AGAIN'] });
  await wm.handle({ sender: win.webContents }, 'open', { id: lost.id });
  assert.equal(fake.dialogs.openOptions.at(-1).securityScopedBookmarks, true);
  assert.ok(!store.find(lost.id));
  assert.equal(store.list()[0].location, path.resolve(found));
});

test('windows: at the start, a logbook the sandbox does not reach is not dropped quietly', async () => {
  const masAccess = createMasAccess({ app: fakeApp(), userData, enabled: true });
  const fake = fakeElectron();
  const wm = manager(fake, masAccess, bridgeStub());
  const store = new logbooks.LogbookStore(userData);
  store.clear();
  store.setStartup('last');
  const lost = logbooks.fileDescriptor(path.join(root, 'lost-at-start.ssrf'), { platform: 'darwin' });
  store.setLastOpen([lost]);
  fake.dialogs.answers.push(1);
  await wm.openStartup();
  assert.equal(fake.dialogs.message.length, 1);
});
