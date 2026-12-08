// SPDX-License-Identifier: GPL-2.0
// Updates of the packages downloaded after a purchase (task 2026-12-08-558, to-dos #336 and #337; docs/architecture.md,
// section 10, « Updates »): electron-updater on the `generic` feed of desktop/package.json (`publish`), checked at
// start-up, then every hour; a found update downloads in the background (electron-updater checks its sha512) and
// installs when Benthic quits, or at once with « Redémarrer maintenant ».
//
// The store packages never check (their store updates them: `process.windowsStore`, `process.mas`, `FLATPAK_ID`), nor
// does a development build or a Linux build that is not an AppImage: there `state()` is `{ status: 'off' }` and the
// interface shows no update line.
//
// The state the interface shows (lib/desktop-updates.js), one at a time:
//   { status: 'off' }                                        no updates here
//   { status: 'current', checkedAt }                          « Benthic est à jour »
//   { status: 'checking', checkedAt }                         « Recherche d'une mise à jour… » (checkedAt: the last check, or null)
//   { status: 'downloading', version, percent, transferred, total }
//   { status: 'ready', version, perMachine, notice }          notice: « Mise à jour prête » still waits for an answer
//   { status: 'failed', phase: 'check'|'download'|'install', version, checkedAt }
// `perMachine`: installed for all users on Windows, so Windows asks an administrator for the installation.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const HOUR = 60 * 60 * 1000;

/** setInterval that does not keep the process alive by itself. */
function hourly(/** @type {() => void} */ fn, /** @type {number} */ ms) {
  const handle = setInterval(fn, ms);
  handle.unref?.();
  return handle;
}

/**
 * Whether this build updates itself.
 * @param {{ isPackaged: boolean, platform: string, env: Record<string, string|undefined>, windowsStore?: boolean, mas?: boolean }} o
 * @returns {boolean}
 */
function updatesAllowed({ isPackaged, platform, env, windowsStore, mas }) {
  if (!isPackaged) return false; // a development build
  if (windowsStore || mas || env.FLATPAK_ID) return false; // the store updates its package
  if (platform === 'linux' && !env.APPIMAGE) return false; // only the AppImage updates itself
  return platform === 'win32' || platform === 'darwin' || platform === 'linux';
}

/**
 * Windows: installed for all users (NSIS per-machine) when the program's folder cannot be written by the diver (Program
 * Files). A per-user installation lives in the diver's own folder.
 * @param {string} dir the folder of the executable
 * @param {typeof fs} [fsm]
 */
function isPerMachine(dir, fsm = fs) {
  const probe = path.join(dir, `.bc-update-probe-${process.pid}`);
  try {
    fsm.writeFileSync(probe, '');
    fsm.rmSync(probe, { force: true });
    return false;
  } catch (e) {
    return e && (e.code === 'EPERM' || e.code === 'EACCES');
  }
}

/**
 * The state machine over an electron-updater `autoUpdater` (or a fake with the same events and methods).
 * @param {object} o
 * @param {import('node:events').EventEmitter & { checkForUpdates: () => Promise<any>, quitAndInstall: (silent?: boolean, runAfter?: boolean) => void }} o.updater
 * @param {string} o.currentVersion the running version
 * @param {boolean} [o.perMachine]
 * @param {{ read: () => any, write: (data: any) => void }} o.store what survives a restart: the notice answered, the installation asked
 * @param {() => number} [o.now]
 * @param {(fn: () => void, ms: number) => any} [o.every] setInterval
 * @param {(handle: any) => void} [o.stop] clearInterval
 * @param {(text: string) => void} [o.log]
 */
function createUpdateService({ updater, currentVersion, perMachine = false, store, now = Date.now, every = hourly, stop = clearInterval, log = () => {} }) {
  /** @type {any} */
  let state = { status: 'checking', checkedAt: null };
  let checkedAt = /** @type {number|null} */ (null);
  /** The version found by the check running or done; null while none. */
  let found = /** @type {string|null} */ (null);
  let timer = /** @type {any} */ (null);
  let busy = false;
  const listeners = new Set();
  const saved = () => {
    try {
      return store.read() || {};
    } catch {
      return {};
    }
  };
  const save = (/** @type {any} */ patch) => {
    try {
      store.write({ ...saved(), ...patch });
    } catch (e) {
      log(`Saving the update state: ${e && e.message}`);
    }
  };

  function set(/** @type {any} */ next) {
    state = next;
    for (const fn of listeners) {
      try {
        fn(state);
      } catch (e) {
        log(`Update listener: ${e && e.message}`);
      }
    }
  }

  // An installation asked at the last quit that did not happen (the administrator's authorisation refused, the
  // installer stopped): the failure stays on screen until « Réessayer », with no automatic check in this session, so that
  // Benthic does not ask again at every quit.
  const pending = saved().installing;
  let held = false;
  if (pending && pending.version) {
    save({ installing: null });
    if (pending.from === currentVersion && pending.version !== currentVersion) {
      held = true;
      state = { status: 'failed', phase: 'install', version: pending.version, checkedAt: null };
    }
  }

  updater.on('checking-for-update', () => {
    if (state.status === 'downloading' || state.status === 'ready') return;
    set({ status: 'checking', checkedAt });
  });
  updater.on('update-not-available', () => {
    checkedAt = now();
    found = null;
    set({ status: 'current', checkedAt });
  });
  updater.on('update-available', (/** @type {any} */ info) => {
    checkedAt = now();
    found = String(info && info.version);
    set({ status: 'downloading', version: found, percent: 0, transferred: 0, total: totalOf(info) });
  });
  updater.on('download-progress', (/** @type {any} */ p) => {
    if (!found) return;
    set({
      status: 'downloading',
      version: found,
      percent: Math.max(0, Math.min(100, Math.floor(Number(p && p.percent) || 0))),
      transferred: Number(p && p.transferred) || 0,
      total: Number(p && p.total) || state.total || 0,
    });
  });
  updater.on('update-downloaded', (/** @type {any} */ info) => {
    const version = String((info && info.version) || found);
    found = version;
    if (timer) stop(timer); // nothing more to look for until the restart
    timer = null;
    set({ status: 'ready', version, perMachine, notice: saved().noticeAnswered !== version });
  });
  updater.on('error', (/** @type {any} */ error) => {
    log(`Update: ${error && error.message ? error.message : error}`);
    if (state.status === 'ready') return; // e.g. the installer could not start: the restart shows it (pending installation)
    const phase = found ? 'download' : 'check';
    set({ status: 'failed', phase, version: found, checkedAt });
  });

  /** One check; errors arrive through the 'error' event. */
  async function check() {
    if (busy || state.status === 'downloading' || state.status === 'ready') return state;
    busy = true;
    found = null;
    set({ status: 'checking', checkedAt });
    try {
      await updater.checkForUpdates();
    } catch (e) {
      // electron-updater also emits 'error'; the state is already set then.
      if (state.status === 'checking') {
        log(`Update check: ${e && /** @type {any} */ (e).message}`);
        set({ status: 'failed', phase: 'check', version: null, checkedAt });
      }
    } finally {
      busy = false;
    }
    return state;
  }

  return {
    state: () => state,
    /** @param {(state: any) => void} fn */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** The check at start-up, then every hour; nothing automatic after an installation that failed. */
    start() {
      if (held) return;
      check();
      timer = every(() => check(), HOUR);
    },
    /** « Rechercher maintenant ». */
    check,
    /** « Réessayer »: a failed check or download, or an installation that did not happen (its download is kept: ready again). */
    retry() {
      held = false;
      if (state.status === 'failed') set({ status: 'checking', checkedAt });
      if (!timer) timer = every(() => check(), HOUR);
      return check();
    },
    /** « Plus tard »: the notice of this version is not shown again; the update still installs when Benthic quits. */
    answerNotice() {
      if (state.status !== 'ready') return state;
      save({ noticeAnswered: state.version });
      set({ ...state, notice: false });
      return state;
    },
    /** Benthic quits with an update ready: electron-updater installs it (autoInstallOnAppQuit); remembered, to see it happened. */
    beforeQuit() {
      if (state.status === 'ready') save({ installing: { version: state.version, from: currentVersion } });
    },
    /** « Redémarrer maintenant »: installs and starts the new version. */
    restart() {
      if (state.status !== 'ready') return false;
      save({ installing: { version: state.version, from: currentVersion }, noticeAnswered: state.version });
      updater.quitAndInstall(true, true);
      return true;
    },
    dispose() {
      if (timer) stop(timer);
      timer = null;
    },
  };
}

/** The size of the update's file, from the update file (latest.yml). */
function totalOf(/** @type {any} */ info) {
  const files = (info && info.files) || [];
  return Number(files[0] && files[0].size) || 0;
}

/** A small JSON file in the data folder: what survives a restart. */
function fileStore(/** @type {string} */ file) {
  return {
    read: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}),
    write: (/** @type {any} */ data) => fs.writeFileSync(file, JSON.stringify(data)),
  };
}

/**
 * Wires the updates in the main process: the `bc:updates` handler (state, check, retry, answerNotice, restart) and the
 * `bc:updates` message to every window when the state changes.
 * @param {object} o
 * @param {import('electron').IpcMain} o.ipcMain
 * @param {import('electron').App} o.app
 * @param {typeof import('electron').BrowserWindow} o.BrowserWindow
 * @param {(text: string) => void} [o.log]
 * @param {() => any} [o.loadUpdater] electron-updater's autoUpdater (required only when the build updates itself)
 */
function setupUpdates({ ipcMain, app, BrowserWindow, log = () => {}, loadUpdater = () => require('electron-updater').autoUpdater }) {
  const allowed = updatesAllowed({
    isPackaged: app.isPackaged,
    platform: process.platform,
    env: process.env,
    windowsStore: /** @type {any} */ (process).windowsStore,
    mas: /** @type {any} */ (process).mas,
  });
  /** @type {ReturnType<typeof createUpdateService>|null} */
  let service = null;
  if (allowed) {
    try {
      const updater = loadUpdater();
      updater.autoDownload = true;
      updater.autoInstallOnAppQuit = true;
      updater.logger = { info: () => {}, warn: (t) => log(`updater: ${t}`), error: (t) => log(`updater: ${t}`), debug: () => {} };
      service = createUpdateService({
        updater,
        currentVersion: app.getVersion(),
        perMachine: process.platform === 'win32' && isPerMachine(path.dirname(process.execPath)),
        store: fileStore(path.join(app.getPath('userData'), 'updates.json')),
        log,
      });
      service.onChange((state) => {
        for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('bc:updates', state);
      });
      app.on('before-quit', () => service?.beforeQuit());
    } catch (e) {
      log(`Updates unavailable: ${e && /** @type {any} */ (e).message}`);
      service = null;
    }
  }
  ipcMain.handle('bc:updates', async (_event, op) => {
    if (!service) return { ok: true, value: { status: 'off' } };
    if (op === 'check') return { ok: true, value: await service.check() };
    if (op === 'retry') return { ok: true, value: await service.retry() };
    if (op === 'answerNotice') return { ok: true, value: service.answerNotice() };
    if (op === 'restart') return { ok: true, value: service.restart() };
    return { ok: true, value: service.state() };
  });
  return { start: () => service?.start(), service };
}

module.exports = { updatesAllowed, isPerMachine, createUpdateService, setupUpdates, fileStore, HOUR };
