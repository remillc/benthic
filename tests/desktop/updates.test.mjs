// SPDX-License-Identifier: GPL-2.0
// Desktop updates (task 2026-12-08-558, desktop/updates.cjs): which builds check, and the state machine over a fake
// electron-updater (check, download, ready, failure, retry, the notice answered once, the installation at quit that did
// not happen). Run: node --test tests/desktop/updates.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { updatesAllowed, createUpdateService, setupUpdates, fileStore, isPerMachine, HOUR } = require('../../desktop/updates.cjs');

/** A fake autoUpdater: `checkForUpdates` runs the scenario given to `next`. */
function fakeUpdater() {
  const u = new EventEmitter();
  u.checks = 0;
  u.installs = [];
  /** @type {(u: any) => void|Promise<void>} */
  u.next = () => u.emit('update-not-available', {});
  u.checkForUpdates = async () => {
    u.checks++;
    u.emit('checking-for-update');
    await u.next(u);
  };
  u.quitAndInstall = (silent, runAfter) => u.installs.push({ silent, runAfter });
  return u;
}

function memoryStore(initial = {}) {
  let data = { ...initial };
  return { read: () => data, write: (d) => (data = d), get data() { return data; } };
}

function service(o = {}) {
  const updater = o.updater ?? fakeUpdater();
  const store = o.store ?? memoryStore();
  const timers = [];
  let clock = o.now ?? 1_000_000;
  const s = createUpdateService({
    updater,
    currentVersion: o.currentVersion ?? '0.6.1',
    perMachine: o.perMachine ?? false,
    store,
    now: () => clock,
    every: (fn, ms) => (timers.push({ fn, ms }), timers.length),
    stop: (h) => (timers[h - 1] = null),
  });
  const states = [];
  s.onChange((st) => states.push(st));
  return { s, updater, store, timers, states, tick: (ms) => (clock += ms) };
}

const flush = () => new Promise((r) => setImmediate(r));

test('only the downloaded packages check: never a store package nor a development build', () => {
  const env = {};
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'win32', env }), true);
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'darwin', env }), true);
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'linux', env: { APPIMAGE: '/x/Benthic.AppImage' } }), true);
  assert.equal(updatesAllowed({ isPackaged: false, platform: 'win32', env }), false, 'development');
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'win32', env, windowsStore: true }), false, 'Microsoft Store (appx)');
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'darwin', env, mas: true }), false, 'Mac App Store');
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'linux', env: { FLATPAK_ID: 'app.benthicdivelog', APPIMAGE: '' } }), false, 'Flatpak');
  assert.equal(updatesAllowed({ isPackaged: true, platform: 'linux', env }), false, 'Linux, not an AppImage');
});

test('a store package or a development build answers « off » and never loads electron-updater', async () => {
  const handlers = new Map();
  let loaded = false;
  const app = { isPackaged: false, getVersion: () => '0.6.1', getPath: () => tmpdir(), on() {} };
  const { start } = setupUpdates({
    ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
    app,
    BrowserWindow: { getAllWindows: () => [] },
    loadUpdater: () => ((loaded = true), fakeUpdater()),
  });
  start();
  assert.equal(loaded, false);
  for (const op of ['state', 'check', 'retry', 'restart', 'answerNotice']) {
    assert.deepEqual(await handlers.get('bc:updates')({}, op), { ok: true, value: { status: 'off' } });
  }
});

test('up to date: a check at start-up, then every hour', async () => {
  const { s, updater, timers, states } = service();
  s.start();
  await flush();
  assert.equal(updater.checks, 1);
  assert.deepEqual(s.state(), { status: 'current', checkedAt: 1_000_000 });
  assert.equal(states[0].status, 'checking');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, HOUR);
  timers[0].fn();
  await flush();
  assert.equal(updater.checks, 2);
});

test('a found update downloads, shows its progress, then is ready with its notice', async () => {
  const { s, updater, timers } = service();
  updater.next = (u) => {
    u.emit('update-available', { version: '0.7.0', files: [{ size: 112_000_000 }] });
  };
  s.start();
  await flush();
  assert.deepEqual(s.state(), { status: 'downloading', version: '0.7.0', percent: 0, transferred: 0, total: 112_000_000 });
  updater.emit('download-progress', { percent: 46.4, transferred: 52_000_000, total: 112_000_000 });
  assert.deepEqual(s.state(), { status: 'downloading', version: '0.7.0', percent: 46, transferred: 52_000_000, total: 112_000_000 });
  updater.emit('update-downloaded', { version: '0.7.0' });
  assert.deepEqual(s.state(), { status: 'ready', version: '0.7.0', perMachine: false, notice: true });
  assert.equal(timers[0], null, 'no more hourly checks once an update is ready');
  // A check asked now does nothing.
  await s.check();
  assert.equal(updater.checks, 1);
});

test('installed for all users: the ready state says so (the shield)', async () => {
  const { s, updater } = service({ perMachine: true });
  updater.next = (u) => {
    u.emit('update-available', { version: '0.7.0' });
    u.emit('update-downloaded', { version: '0.7.0' });
  };
  await s.check();
  assert.equal(s.state().perMachine, true);
});

test('« Plus tard » answers the notice of this version once; it is not shown again after a restart', async () => {
  const store = memoryStore();
  const first = service({ store });
  first.updater.next = (u) => u.emit('update-downloaded', { version: '0.7.0' });
  await first.s.check();
  assert.equal(first.s.state().notice, true);
  first.s.answerNotice();
  assert.equal(first.s.state().notice, false);
  assert.equal(first.s.state().status, 'ready');
  assert.equal(store.data.noticeAnswered, '0.7.0');
  // The update was found again at the next start (the quit did not install it, say): no notice.
  const again = service({ store });
  again.updater.next = (u) => u.emit('update-downloaded', { version: '0.7.0' });
  await again.s.check();
  assert.equal(again.s.state().notice, false);
  // A newer version has its own notice.
  const newer = service({ store });
  newer.updater.next = (u) => u.emit('update-downloaded', { version: '0.8.0' });
  await newer.s.check();
  assert.equal(newer.s.state().notice, true);
});

test('« Redémarrer maintenant » installs silently and starts Benthic again; only when ready', async () => {
  const { s, updater, store } = service();
  assert.equal(s.restart(), false);
  assert.equal(updater.installs.length, 0);
  updater.next = (u) => u.emit('update-downloaded', { version: '0.7.0' });
  await s.check();
  assert.equal(s.restart(), true);
  assert.deepEqual(updater.installs, [{ silent: true, runAfter: true }]);
  assert.deepEqual(store.data.installing, { version: '0.7.0', from: '0.6.1' });
});

test('a failed check (no network): the failure, then « Réessayer » checks again', async () => {
  const { s, updater, timers } = service();
  updater.next = (u) => {
    u.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
    throw new Error('net::ERR_INTERNET_DISCONNECTED');
  };
  s.start();
  await flush();
  assert.deepEqual(s.state(), { status: 'failed', phase: 'check', version: null, checkedAt: null });
  updater.next = (u) => u.emit('update-not-available', {});
  await s.retry();
  assert.equal(s.state().status, 'current');
  assert.equal(updater.checks, 2);
  assert.equal(timers.filter(Boolean).length, 1, 'one hourly timer, not two');
});

test('a failed download keeps its version; « Réessayer » downloads again', async () => {
  const { s, updater, tick } = service();
  await s.check(); // up to date first
  tick(12 * 60000);
  updater.next = (u) => {
    u.emit('update-available', { version: '0.7.0' });
    u.emit('download-progress', { percent: 10, transferred: 1, total: 10 });
    u.emit('error', new Error('sha512 checksum mismatch'));
  };
  await s.check();
  assert.equal(s.state().status, 'failed');
  assert.equal(s.state().phase, 'download');
  assert.equal(s.state().version, '0.7.0');
  updater.next = (u) => {
    u.emit('update-available', { version: '0.7.0' });
    u.emit('update-downloaded', { version: '0.7.0' });
  };
  await s.retry();
  assert.equal(s.state().status, 'ready');
});

test('checking keeps the time of the last check (« Dernière vérification il y a … »)', async () => {
  const { s, updater, states, tick } = service();
  await s.check();
  tick(12 * 60000);
  updater.next = async () => {};
  await s.check();
  assert.deepEqual(states.at(-1), { status: 'checking', checkedAt: 1_000_000 });
});

test('an installation asked at quit that did not happen (administrator refused): the failure, no automatic check, then « Réessayer »', async () => {
  const store = memoryStore({ installing: { version: '0.7.0', from: '0.6.1' }, noticeAnswered: '0.7.0' });
  const { s, updater, timers } = service({ store, currentVersion: '0.6.1' });
  assert.deepEqual(s.state(), { status: 'failed', phase: 'install', version: '0.7.0', checkedAt: null });
  assert.equal(store.data.installing, null, 'reported once');
  s.start();
  await flush();
  assert.equal(updater.checks, 0, 'no check (and no new prompt at the next quit) until the diver asks');
  assert.equal(timers.length, 0);
  updater.next = (u) => u.emit('update-downloaded', { version: '0.7.0' }); // the download is still there
  await s.retry();
  assert.equal(s.state().status, 'ready');
  assert.equal(s.state().notice, false, 'the notice was answered already');
});

test('the installation happened: nothing to report', () => {
  const store = memoryStore({ installing: { version: '0.7.0', from: '0.6.1' } });
  const { s } = service({ store, currentVersion: '0.7.0' });
  assert.equal(s.state().status, 'checking');
  assert.equal(store.data.installing, null);
});

test('quitting with an update ready remembers the installation (autoInstallOnAppQuit)', async () => {
  const { s, updater, store } = service();
  s.beforeQuit();
  assert.equal(store.data.installing, undefined, 'nothing ready, nothing remembered');
  updater.next = (u) => u.emit('update-downloaded', { version: '0.7.0' });
  await s.check();
  s.beforeQuit();
  assert.deepEqual(store.data.installing, { version: '0.7.0', from: '0.6.1' });
});

test('the IPC handler and the message to the windows', async () => {
  const handlers = new Map();
  const sent = [];
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-updates-'));
  const updater = fakeUpdater();
  const quitHandlers = [];
  try {
    const { start } = setupUpdates({
      ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
      app: { isPackaged: true, getVersion: () => '0.6.1', getPath: () => dir, on: (name, fn) => name === 'before-quit' && quitHandlers.push(fn) },
      BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: (ch, st) => sent.push([ch, st.status]) } }] },
      loadUpdater: () => updater,
    });
    if (process.platform === 'linux' && !process.env.APPIMAGE) return; // not an AppImage: off, tested above
    assert.equal(updater.autoDownload, true);
    assert.equal(updater.autoInstallOnAppQuit, true);
    updater.next = (u) => {
      u.emit('update-available', { version: '0.7.0' });
      u.emit('update-downloaded', { version: '0.7.0' });
    };
    start();
    await flush();
    const state = (await handlers.get('bc:updates')({}, 'state')).value;
    assert.equal(state.status, 'ready');
    assert.deepEqual(sent.at(-1), ['bc:updates', 'ready']);
    await handlers.get('bc:updates')({}, 'answerNotice');
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'updates.json'), 'utf8')).noticeAnswered, '0.7.0');
    quitHandlers.forEach((fn) => fn());
    assert.deepEqual(fileStore(path.join(dir, 'updates.json')).read().installing, { version: '0.7.0', from: '0.6.1' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('installed for all users: the program folder cannot be written', () => {
  const denied = { writeFileSync: () => { const e = new Error('denied'); e.code = 'EPERM'; throw e; }, rmSync() {} };
  const allowed = { writeFileSync() {}, rmSync() {} };
  assert.equal(isPerMachine('C:/Program Files/Benthic Log', denied), true);
  assert.equal(isPerMachine('C:/Users/x/AppData/Local/Programs/Benthic Log', allowed), false);
});
