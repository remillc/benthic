// SPDX-License-Identifier: GPL-2.0
// The window of the desktop app: one window, one logbook (decided on 12 December 2026; desktop/logbooks.cjs). The window
// holds the logbook, or nothing after « Fermer le carnet » (the start screen). This module opens the window and answers
// the interface's 'bc:logbooks' messages: reopen, close, rename, the start-up choice, and the new logbook of the start
// screen, which replaces the logbook of this computer once the diver confirmed. Electron's objects are passed in, so
// that tests/desktop/windows.test.mjs runs it with a fake Electron.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const logbooks = require('./logbooks.cjs');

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
 */
function createWindowManager({ electron, bridge, store, ipcMain, texts, userData, platform, preload, icon, entryUrl, isAppUrl, windowState, onChange = () => {} }) {
  const { BrowserWindow, dialog, shell } = electron;
  /** @type {any} the one window */
  let window = null;

  const mainName = () => texts().desktopLogbooks.mainName;
  /** True from the moment the app quits: whether the logbook is open then is what the next start opens. */
  let quitting = false;

  const alive = () => (window && !window.isDestroyed() ? window : null);

  /** « Ouvrir au démarrage » > « Le dernier carnet »: whether the logbook is open is kept, unless the app is quitting. */
  function rememberOpen() {
    const win = alive();
    if (quitting || !win) return;
    try {
      store.setOpen(bridge.descriptorOf(win.webContents.id) !== null);
    } catch (e) {
      console.error('[desktop] Keeping whether the logbook is open', e.message);
    }
  }

  const notify = () => {
    rememberOpen();
    onChange();
  };

  function titleOf(/** @type {any} */ descriptor) {
    return logbooks.windowTitle(descriptor, mainName());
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
      title: titleOf(descriptor),
      icon,
      backgroundColor: '#F5F4F0',
      autoHideMenuBar: platform !== 'darwin',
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
    // Closing the window quits the app on Windows and Linux: whether the logbook is open now is what the next start opens.
    win.on('close', () => {
      if (platform !== 'darwin') beforeQuit();
    });
    win.on('closed', () => {
      if (window === win) window = null;
      bridge.detach(key);
      notify();
    });
    win.on('focus', () => notify());
    win.loadURL(entryUrl);
    notify();
    return win;
  }

  /** The window with the logbook (the first start, the Dock's icon, a failed start-up). */
  function openMain() {
    return create(true);
  }

  /**
   * The window of the start: the logbook, unless the diver closed it before quitting (after the logbook was opened
   * once) or chose « Choisir à chaque fois »: then the start screen.
   */
  function openStartup() {
    const closed = store.list().length > 0 && !store.wasOpen();
    return create(!(store.startup() === 'ask' || closed));
  }

  /** The app is quitting: whether the logbook is open now is what the next start opens. */
  function beforeQuit() {
    if (quitting) return;
    rememberOpen();
    quitting = true;
  }

  /** The window holds the logbook again (the start screen's « reopen »), or the logbook made anew. @param {any} win */
  async function openIn(win) {
    const key = win.webContents.id;
    const d = store.withSavedName();
    await bridge.setDescriptor(key, d);
    store.remember();
    win.setTitle(titleOf(d));
    win.webContents.reload();
    notify();
    return d;
  }

  /**
   * « Fermer le carnet »: the window shows the start screen (nothing is asked; changes are already saved). Answers false
   * when the window was already on the start screen. @param {any} win
   */
  async function closeLogbook(win) {
    const key = win.webContents.id;
    if (bridge.descriptorOf(key) === null) return false;
    await bridge.setDescriptor(key, null);
    win.setTitle(titleOf(null));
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
        if (win) await closeLogbook(win);
        return true;
      case 'rename': {
        const renamed = store.rename(options.name);
        if (win && bridge.descriptorOf(win.webContents.id)) {
          bridge.setDescriptorName(win.webContents.id, renamed.name);
          win.setTitle(titleOf(renamed));
        }
        notify();
        return renamed;
      }
      case 'startup':
        return { mode: store.startup() };
      case 'setStartup':
        return { mode: store.setStartup(String(options.mode)) };
      case 'create':
        return createLogbook(options, win);
      default:
        throw new Error(`Unknown logbook operation ${op}`);
    }
  }

  ipcMain.handle('bc:logbooks', answer((event, op, options) => handle(event, op, options)));

  return {
    openMain,
    openStartup,
    beforeQuit,
    closeLogbook,
    recent,
    handle,
    /** The window, for the menu bar's commands. */
    focused: () => BrowserWindow.getFocusedWindow(),
    all: () => (alive() ? [alive()] : []),
    /** The window, opened as at start when there is none (a .benthic file opened while no window is open, task 2026-12-11-572). */
    openWindow: () => alive() ?? openStartup(),
    focus,
    titleOf,
  };
}

module.exports = { createWindowManager };
