// SPDX-License-Identifier: GPL-2.0
// The window of the desktop app: one window, one logbook (decided on 12 December 2026; desktop/logbooks.cjs). The window
// holds the logbook, or nothing after « Fermer le carnet » (« Carnet fermé »). This module opens the window and answers
// the interface's 'bc:logbooks' messages: reopen, close (with the counts « Carnet fermé » shows), rename, the transition
// screen's former logbook (task 2026-12-12-589), and the first launch's new logbook, which replaces the logbook of this
// computer once the diver confirmed. Electron's objects are passed in, so
// that tests/desktop/windows.test.mjs runs it with a fake Electron.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const logbooks = require('./logbooks.cjs');

/**
 * The Mac's main window has no title bar (task 2026-12-14-594, docs/mockups/bureau-*-macos.dc.html): the system's menu bar
 * cannot hold the window's buttons, so they lie over the top left of the app, 14 px from the left as in the mock-ups, in the
 * 24 px the rail keeps free. The app gives the strip that moves the window (app/src/theme.css, html.bc-mac-window).
 */
const MAC_WINDOW = { titleBarStyle: 'hidden', trafficLightPosition: { x: 14, y: 5 } };

/**
 * @param {object} options
 * @param {{ BrowserWindow: any, dialog: any, shell: any }} options.electron
 * @param {ReturnType<import('./bridge.cjs').setupBridge>} options.bridge
 * @param {import('./logbooks.cjs').LogbookStore} options.store
 * @param {any} options.ipcMain
 * @param {() => any} options.texts the app's translations, in the system's language
 * @param {string} options.userData
 * @param {string} options.platform
 * @param {string} options.preload
 * @param {string} options.icon
 * @param {string} options.entryUrl the address of the interface
 * @param {(url: string) => boolean} options.isAppUrl
 * @param {{ load: Function, track: Function }} [options.windowState]
 * @param {() => void} [options.onChange] the logbook was opened, closed or renamed (the Mac menu is rebuilt)
 * @param {() => boolean} [options.startsClosed] the start shows the start screen: the document was closed (document.cjs)
 * @param {string} [options.stageDir] where files are copied for the core to import (the plugin's import area)
 */
function createWindowManager({ electron, bridge, store, ipcMain, texts, userData, platform, preload, icon, entryUrl, isAppUrl, windowState, onChange = () => {}, startsClosed = () => false, stageDir = path.join(require('node:os').tmpdir(), 'benthic', 'import') }) {
  const { BrowserWindow, dialog, shell } = electron;
  /** @type {any} the one window */
  let window = null;

  const alive = () => (window && !window.isDestroyed() ? window : null);

  const mainName = () => texts().desktopLogbooks.mainName;
  const notify = () => onChange();

  function titleOf() {
    return logbooks.windowTitle();
  }

  function focus(/** @type {any} */ win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  /** The window, with the logbook (`open`) or the start screen. A window that exists comes to the front. */
  function create(/** @type {boolean} */ open) {
    const existing = alive();
    if (existing) {
      focus(existing);
      return existing;
    }
    const descriptor = open ? store.withSavedName() : null;
    const state = windowState ? windowState.load(userData) : { width: 1440, height: 900, maximized: false };
    const win = new BrowserWindow({
      width: state.width,
      height: state.height,
      minWidth: 768,
      minHeight: 560,
      show: false,
      title: titleOf(),
      icon,
      backgroundColor: '#F5F4F0',
      autoHideMenuBar: platform !== 'darwin',
      ...(platform === 'darwin' ? MAC_WINDOW : {}),
      ...(state.x !== undefined ? { x: state.x, y: state.y } : {}),
      webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
    });
    window = win;
    const key = win.webContents.id;
    bridge.attach(win.webContents, descriptor);
    if (descriptor) store.remember();
    if (state.maximized) win.maximize();
    if (windowState) windowState.track(win, userData);
    // The title bar names the logbook, whatever the page's own title says.
    win.on('page-title-updated', (e) => e.preventDefault());
    win.once('ready-to-show', () => win.show());
    // Links to the web open in the browser; the window never navigates away from the app.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!isAppUrl(url)) {
        e.preventDefault();
        if (/^https?:/.test(url)) shell.openExternal(url);
      }
    });
    win.on('closed', () => {
      if (window === win) window = null;
      bridge.detach(key);
      notify();
    });
    win.on('focus', () => notify());
    if (platform === 'darwin') {
      // In full screen the system hides the buttons: the app takes their room back. Said again after each load of the page.
      let full = false;
      const tell = (on = full) => {
        full = on;
        if (!win.isDestroyed()) win.webContents.send('bc:full-screen', full);
      };
      win.on('enter-full-screen', () => tell(true));
      win.on('leave-full-screen', () => tell(false));
      win.webContents.on('did-finish-load', () => tell());
    }
    win.loadURL(entryUrl);
    notify();
    return win;
  }

  /** The window with the logbook (the first start, the Dock's icon, a failed start-up). */
  function openMain() {
    return create(true);
  }

  /** The window holds the logbook again (the start screen's « reopen »), or the logbook made anew. @param {any} win */
  async function openIn(win) {
    const key = win.webContents.id;
    const d = store.withSavedName();
    await bridge.setDescriptor(key, d);
    store.remember();
    win.webContents.reload();
    notify();
    return d;
  }

  /**
   * « Fermer le carnet »: the window shows the start screen (nothing is asked; changes are already saved). Answers false
   * when the window was already on the start screen. @param {any} win
   */
  async function closeLogbook(win, /** @type {any} */ counts) {
    const key = win.webContents.id;
    if (bridge.descriptorOf(key) === null) return false;
    if (counts) store.setCounts(counts);
    await bridge.setDescriptor(key, null);
    win.webContents.reload();
    notify();
    return true;
  }

  function fromEvent(/** @type {any} */ event) {
    return event && event.sender ? BrowserWindow.fromWebContents(event.sender) : null;
  }

  /** A git username when the diver gave none: the owner in the address, else a fixed word (a token needs any). */
  function gitUserName(/** @type {string} */ url) {
    const parts = url.replace(/^[a-z]+:\/\//i, '').split('/');
    return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(parts[1] || '') ? parts[1] : 'benthic';
  }

  /** The dives of the logbook of this computer, read by the window's helper; -1 when it cannot tell. @param {any} win */
  async function divesOfMain(win) {
    const repo = `${logbooks.mainRepo(userData)}[main]`;
    try {
      if (!(await bridge.callFor(win.webContents.id, 'logExists', { repo }))) return 0;
      return Number(await bridge.callFor(win.webContents.id, 'countDives', { log: repo }));
    } catch {
      return -1;
    }
  }

  /**
   * « Remplacer le carnet ? » before the start screen's new logbook takes the place of the one on this computer. Asked
   * only when that logbook has dives. @param {any} win @returns {Promise<boolean>} go on
   */
  async function confirmReplace(win) {
    const n = await divesOfMain(win);
    if (n === 0) return true;
    const all = texts();
    const r = all.welcomeSteps.menuReplace;
    const name = store.withSavedName().name || mainName();
    const forms = r.deviceDesktop;
    const text = (n === 1 ? forms.one : forms.other).replaceAll('{name}', name).replaceAll('{n}', String(Math.max(n, 0)));
    const answer = await dialog.showMessageBox(win ?? undefined, {
      type: 'warning',
      message: r.title,
      detail: `${text}\n\n${r.deviceHintDesktop}`,
      buttons: [all.dialog.cancel, r.action],
      defaultId: 0,
      cancelId: 0,
    });
    return answer.response === 1;
  }

  /**
   * The start screen's new logbook (the first launch's choices: on this computer, or the Benthic server's repository):
   * once the diver confirmed, the logbook of this computer and its account files go to <userData>/replaced/ (the last
   * one replaced is kept there, nothing more), the new logbook takes its place and the window opens it.
   * @param {any} spec @param {any} win
   */
  async function createLogbook(spec, win) {
    if (!win) throw new Error('NO_WINDOW');
    const name = String(spec?.name ?? '').trim();
    if (!name) throw new Error('BAD_ARGUMENT: no name');
    const where = spec.where;
    if (where !== 'computer' && where !== 'git') throw Object.assign(new Error('NOT_AVAILABLE'), { code: 'NOT_AVAILABLE' });
    let access = null;
    if (where === 'git') {
      const url = String(spec.url ?? '').trim().replace(/\/+$/, '');
      const branch = String(spec.branch || '').trim();
      const token = String(spec.token || '').trim();
      if (!url || !branch || !token) throw new Error('BAD_ARGUMENT: incomplete repository');
      const typed = String(spec.username || '').trim();
      if (typed && !/^[A-Za-z0-9][A-Za-z0-9._@+-]{0,99}$/.test(typed)) throw new Error('BAD_ARGUMENT: user name');
      access = { url, branch, token, username: typed || gitUserName(url) };
    }
    if (!(await confirmReplace(win))) return { canceled: true };
    let created = true;
    if (access) created = (await bridge.probeGit({ ...access, create: true })).created;
    // The window's helper lets the folder go before it moves.
    await bridge.setDescriptor(win.webContents.id, null);
    logbooks.setMainAside(userData, path.join(userData, 'replaced'));
    fs.mkdirSync(userData, { recursive: true });
    if (access) bridge.storeGitAccess(logbooks.MAIN, { url: `${access.url}[${access.branch}]`, username: access.username, branch: access.branch, token: access.token });
    store.rename(name);
    const descriptor = await openIn(win);
    return { canceled: false, created, descriptor, opened: true };
  }

  /** The window has no logbook for a moment, or for good, then has one again: the document's changes (document.cjs). */
  async function setWindow(/** @type {number} */ key, /** @type {boolean} */ open) {
    await bridge.setDescriptor(key, open ? store.withSavedName() : null);
    if (open) store.remember();
  }

  /** The page starts again, on what the window holds now. */
  function reload(/** @type {number} */ key) {
    const win = alive();
    if (win && win.webContents.id === key) win.webContents.reload();
    notify();
  }

  const answer = (work) => async (event, ...args) => {
    try {
      return { ok: true, value: await work(event, ...args) };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e), code: e && e.code };
    }
  };

  /** The logbook as the start screen lists it, with whether the window holds it. */
  function recent() {
    const win = alive();
    const open = !!win && bridge.descriptorOf(win.webContents.id) !== null;
    return store.list().map((e) => ({ ...e, open }));
  }

  /**
   * The former file or cloud logbook of the transition screen (task 2026-12-12-589), with its dives when Benthic's copy of
   * it is current, or null. @param {any} win
   */
  async function transition(win) {
    const t = store.transition();
    if (!t) return null;
    let dives = null;
    if (t.repo && win) {
      try {
        dives = Number(await bridge.callFor(win.webContents.id, 'countDives', { log: t.repo }));
      } catch {
        dives = null;
      }
    }
    return { kind: t.kind, file: t.file, fileName: t.fileName, folder: t.folder, provider: t.provider, dives: Number.isFinite(dives) ? dives : null };
  }

  /** @param {any} event @param {string} op @param {any} [options] */
  async function handle(event, op, options = {}) {
    const win = fromEvent(event) ?? alive();
    switch (op) {
      case 'recent':
        return recent();
      case 'open':
        if (!win) throw new Error('NO_WINDOW');
        await openIn(win);
        return { opened: true };
      case 'close':
        if (win) await closeLogbook(win, options);
        return true;
      case 'rename': {
        const renamed = store.rename(options.name);
        if (win && bridge.descriptorOf(win.webContents.id)) {
          bridge.setDescriptorName(win.webContents.id, renamed.name);
        }
        notify();
        return renamed;
      }
      case 'transition':
        return transition(win);
      case 'transitionStage': {
        // « Importer {fichier} »: a copy of the former logbook's file where the plugin imports from; the file itself is
        // never written to nor deleted.
        const t = store.transition();
        if (!t) throw new Error('NOT_FOUND');
        await fs.promises.mkdir(stageDir, { recursive: true, mode: 0o700 });
        const name = path.basename(t.fileName || t.file);
        const staged = path.join(stageDir, `import-${Date.now()}-${name.replace(/[^A-Za-z0-9._-]/g, '_')}`);
        await fs.promises.copyFile(t.file, staged);
        return { path: staged, name };
      }
      case 'transitionDone':
        store.transitionDone();
        return true;
      case 'create':
        return createLogbook(options, win);
      default:
        throw new Error(`Unknown logbook operation ${op}`);
    }
  }

  ipcMain.handle('bc:logbooks', answer((event, op, options) => handle(event, op, options)));

  return {
    openMain,
    /** The start opens the logbook (task 2026-12-12-589: no start-up choice); the start screen when the document was closed (task 2026-12-14-596). */
    openStartup: () => create(!startsClosed()),
    setWindow,
    reload,
    /** Whether a message comes from the window of the logbook, not from one of the Mac's side windows. @param {any} event */
    isMain: (event) => !!alive() && alive().webContents.id === event?.sender?.id,
    closeLogbook,
    recent,
    handle,
    /** The window, for the menu bar's commands. */
    focused: () => BrowserWindow.getFocusedWindow(),
    all: () => (alive() ? [alive()] : []),
    /** The window, opened as at start when there is none (a .benthic file opened while no window is open, task 2026-12-11-572). */
    openWindow: () => alive() ?? openMain(),
    focus,
    titleOf,
  };
}

module.exports = { createWindowManager, MAC_WINDOW };
