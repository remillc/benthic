// SPDX-License-Identifier: GPL-2.0
// The windows of the desktop app (task 2026-11-15-173): one window per logbook. This module opens,
// reuses and closes them, keeps the recent logbooks, and answers the interface's 'bc:logbooks'
// messages (new logbook, open, close, save a copy). Electron's objects are passed in, so that
// tests/desktop/windows.test.mjs runs it with a fake Electron.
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
 * @param {() => any} options.texts the app's translations (desktopLogbooks is read), in the system's language
 * @param {string} options.userData
 * @param {string} options.platform
 * @param {string} options.preload
 * @param {string} options.icon
 * @param {string} options.entryUrl the address of the interface
 * @param {(url: string) => boolean} options.isAppUrl
 * @param {{ load: Function, track: Function, clamp?: Function, workAreas?: Function }} [options.windowState]
 * @param {() => void} [options.onChange] the recent list or the open logbooks changed (the Mac menu is rebuilt)
 * @param {string} [options.home]
 * @param {ReturnType<import('./cloud.cjs').createCloudService>} [options.cloud] the personal clouds (sign-in, cloud logbooks)
 * @param {ReturnType<import('./mas-access.cjs').createMasAccess>} [options.masAccess] the Mac App Store build's bookmarks of the diver's files
 * @param {number} [options.cloudCheckMs] how often a cloud logbook looks for a change made elsewhere
 */
function createWindowManager({ electron, bridge, store, ipcMain, texts, userData, platform, preload, icon, entryUrl, isAppUrl, windowState, onChange = () => {}, home = '', cloud, masAccess, cloudCheckMs = 5 * 60 * 1000 }) {
  const { BrowserWindow, dialog, shell } = electron;
  /** @type {Map<number, any>} webContents id -> window */
  const windows = new Map();
  let firstWindow = true;

  const t = () => texts().desktopLogbooks.main;
  const mainName = () => texts().desktopLogbooks.mainName;
  /** True from the moment the app quits: the logbooks open then are what the next start reopens. */
  let quitting = false;

  /** The logbooks the windows hold now, in window order. */
  function openDescriptors() {
    const out = [];
    for (const [key, win] of windows) {
      const d = bridge.descriptorOf(key);
      if (d && !win.isDestroyed()) out.push(d);
    }
    return out;
  }

  /** « Ouvrir au démarrage » > « Le dernier carnet »: what is open is kept, unless the app is quitting (its windows close one by one). */
  function rememberOpen() {
    if (quitting) return;
    try {
      store.setLastOpen(openDescriptors());
    } catch (e) {
      console.error('[desktop] Keeping the open logbooks', e.message);
    }
  }

  const notify = () => {
    rememberOpen();
    onChange();
  };

  function titleOf(/** @type {any} */ descriptor) {
    return logbooks.windowTitle(descriptor, mainName());
  }

  /** The window that holds the logbook `id`, if any. */
  function windowOf(/** @type {string} */ id) {
    for (const [key, win] of windows) if (!win.isDestroyed() && bridge.descriptorOf(key)?.id === id) return win;
    return null;
  }

  /** The logbooks open now, by id. */
  function openIds() {
    const ids = new Set();
    for (const key of windows.keys()) {
      const d = bridge.descriptorOf(key);
      if (d) ids.add(d.id);
    }
    return ids;
  }

  /** @type {Map<number, number>} webContents id -> time of its last check */
  const checkedAt = new Map();
  const checking = new Set();

  /**
   * A cloud logbook looks at its remote file (cloud.cjs): changed elsewhere and nothing unsent here, the
   * window reads the new version; both changed, the diver is asked which to keep.
   * @param {any} win @param {number} [minGapMs] skips the check when the last one is more recent
   */
  async function checkCloud(win, minGapMs = 0) {
    if (!cloud || !win || win.isDestroyed()) return null;
    const key = win.webContents.id;
    if (bridge.descriptorOf(key)?.kind !== 'cloud' || checking.has(key)) return null;
    if (Date.now() - (checkedAt.get(key) ?? 0) < minGapMs) return null;
    checking.add(key);
    try {
      const result = await bridge.cloudCheck(key);
      checkedAt.set(key, Date.now());
      if (result.reload && !win.isDestroyed()) win.webContents.reload();
      return result;
    } catch (e) {
      console.error('[desktop] Looking at the cloud logbook', e.message);
      return null;
    } finally {
      checking.delete(key);
    }
  }

  /** @type {ReturnType<typeof setInterval>|null} */
  let timer = null;
  function startCloudTimer() {
    if (timer || !cloud || !(cloudCheckMs > 0)) return;
    timer = setInterval(() => {
      for (const win of windows.values()) checkCloud(win);
    }, cloudCheckMs);
    timer.unref?.();
  }

  function focus(/** @type {any} */ win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  function create(/** @type {any} */ descriptor, /** @type {any} */ from) {
    if (descriptor) descriptor = store.withSavedName(descriptor);
    const state = windowState ? windowState.load(userData) : { width: 1440, height: 900, maximized: false };
    const primary = firstWindow;
    firstWindow = false;
    // Later windows open a little lower and to the right of the one that asked for them.
    let place = {};
    if (!primary && from && !from.isDestroyed()) {
      const b = from.getBounds();
      place = { x: b.x + 28, y: b.y + 28, width: b.width, height: b.height };
      // Kept inside the screen's work area: a window as tall as the screen, moved down by the offset,
      // would have its bottom cut off, and the account button with it.
      if (windowState?.clamp) place = windowState.clamp(place, windowState.workAreas());
    } else if (state.x !== undefined) {
      place = { x: state.x, y: state.y };
    }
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
      ...place,
      webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
    });
    const key = win.webContents.id;
    windows.set(key, win);
    bridge.attach(win.webContents, descriptor);
    if (descriptor) store.remember(descriptor);
    if (primary) {
      if (state.maximized) win.maximize();
      if (windowState) windowState.track(win, userData);
    }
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
    // Closing the last window quits the app on Windows and Linux: what is open now is what the next start reopens.
    win.on('close', () => {
      if (platform !== 'darwin' && windows.size <= 1) beforeQuit();
    });
    win.on('closed', () => {
      const closing = bridge.descriptorOf(key);
      if (closing) masAccess?.end(closing.id);
      windows.delete(key);
      checkedAt.delete(key);
      bridge.detach(key);
      notify();
    });
    win.on('focus', () => {
      notify();
      checkCloud(win, 30 * 1000);
    });
    startCloudTimer();
    win.loadURL(entryUrl);
    notify();
    return win;
  }

  /**
   * The file of a recent or dropped logbook is there to open; else the diver is told. In the Mac App Store build the
   * sandbox may refuse the file although it exists (moved, permission lost): the diver is asked to choose it again.
   */
  async function checkFile(/** @type {any} */ descriptor, /** @type {any} */ parent) {
    if (descriptor.kind !== 'file') return true;
    if (masAccess?.enabled) {
      if (masAccess.begin(descriptor.id, descriptor.location)) return true;
      const answer = await dialog.showMessageBox(parent ?? undefined, {
        type: 'warning',
        message: t().accessLostTitle.replace('{name}', descriptor.name),
        detail: `${descriptor.location}\n${t().accessLostText}`,
        buttons: [t().chooseAgain, t().ok],
        defaultId: 0,
        cancelId: 1,
      });
      // The entry stays in the recent list: nothing is lost by not choosing now.
      if (answer.response === 0) await relocate(descriptor.id, parent, descriptor);
      return false;
    }
    if (fs.existsSync(descriptor.location)) return true;
    await dialog.showMessageBox(parent ?? undefined, { type: 'warning', message: t().missingTitle.replace('{name}', descriptor.name), detail: `${descriptor.location}\n${t().missingText}`, buttons: [t().ok] });
    store.forget(descriptor.id);
    notify();
    return false;
  }

  /**
   * Opens a logbook. Always in a window of its own, unless it is already open (that window comes to
   * the front: two windows on one file would overwrite each other) or the asking window is a start
   * screen (it takes the logbook).
   * @param {any} descriptor @param {any} [from] the window that asked
   */
  async function open(descriptor, from) {
    const d = store.withSavedName(descriptor);
    if (!d) throw new Error('BAD_ARGUMENT: not a logbook');
    const already = windowOf(d.id);
    if (already) {
      focus(already);
      return { window: already, reused: true };
    }
    if (!(await checkFile(d, from))) return { window: null, reused: false };
    const fromKey = from && !from.isDestroyed() ? from.webContents.id : null;
    if (fromKey !== null && windows.has(fromKey) && bridge.descriptorOf(fromKey) === null) {
      await bridge.setDescriptor(fromKey, d);
      store.remember(d);
      from.setTitle(titleOf(d));
      from.webContents.reload();
      notify();
      return { window: from, reused: false };
    }
    return { window: create(d, from), reused: false };
  }

  /** The first window of the app: the logbook of this computer, as before there were several. */
  function openMain() {
    return create(logbooks.MAIN);
  }

  /**
   * The windows of the start: « Le dernier carnet » reopens the logbooks that were open at the last quit,
   * each in its window (a file that is gone is skipped, quietly; none open, or the first start: the logbook
   * of this computer); « Choisir à chaque fois » shows the start screen with the recent logbooks.
   * @returns {Promise<any[]>} the windows
   */
  async function openStartup() {
    if (store.startup() === 'ask') return [create(null)];
    // Mac App Store build: a file the sandbox no longer reaches is kept, so that open() asks the diver to choose it again.
    const wanted = store.lastOpen().filter((d) => d.kind !== 'file' || masAccess?.enabled || fs.existsSync(d.location));
    if (!wanted.length) return [store.lastOpen().length ? create(null) : openMain()];
    const opened = [];
    for (const d of wanted) {
      const result = await open(d, opened[opened.length - 1]);
      if (result.window) opened.push(result.window);
    }
    return opened.length ? opened : [create(null)];
  }

  /** The app is quitting: what is open now is what the next start reopens. */
  function beforeQuit() {
    if (quitting) return;
    rememberOpen();
    quitting = true;
  }

  /** The window shows the start screen: its logbook is closed (nothing is asked; changes are already saved). */
  async function closeLogbook(/** @type {any} */ win) {
    const key = win.webContents.id;
    const closing = bridge.descriptorOf(key);
    if (closing === null) return;
    await bridge.setDescriptor(key, null);
    masAccess?.end(closing.id);
    win.setTitle(titleOf(null));
    win.webContents.reload();
    notify();
  }

  function fromEvent(/** @type {any} */ event) {
    return event && event.sender ? BrowserWindow.fromWebContents(event.sender) : null;
  }

  /** The folder dialogs start where the diver last was: the documents. */
  const startFolder = () => (home ? path.join(home, 'Documents') : undefined);

  async function pickAndOpen(/** @type {any} */ win) {
    const answer = await dialog.showOpenDialog(win ?? undefined, {
      title: t().openTitle,
      defaultPath: startFolder(),
      properties: ['openFile'],
      filters: [{ name: t().fileFilter, extensions: ['ssrf', 'xml'] }],
      ...(masAccess?.dialogOptions() ?? {}),
    });
    if (answer.canceled || !answer.filePaths.length) return { canceled: true };
    return openPath(answer.filePaths[0], win, answer.bookmarks?.[0]);
  }

  async function openPath(/** @type {string} */ file, /** @type {any} */ win, /** @type {string} [bookmark] */ bookmark) {
    if (typeof file !== 'string' || !path.isAbsolute(file) || !logbooks.isLogbookFile(file)) throw new Error('BAD_ARGUMENT: not a logbook file');
    const descriptor = logbooks.fileDescriptor(file, { platform });
    masAccess?.remember(descriptor.id, bookmark);
    const result = await open(descriptor, win);
    return { canceled: false, opened: !!result.window };
  }

  /** The recent logbooks, each with whether a window holds it. */
  function recent() {
    const ids = openIds();
    return store.list().map((e) => ({ ...e, open: ids.has(e.id) }));
  }

  /**
   * Which recent logbooks are still there (task 2026-11-16-241): the file of a `file` logbook is looked at, and
   * only the files of the recent list, never a path the page gives. The other kinds are not checked: the logbook of
   * this computer lives in the app's own folder, and a git repository or a cloud file is only reached when it is
   * opened (a check would need the network and the diver's credentials), so they count as there.
   * @returns {Record<string, boolean>} logbook id -> the logbook can be found
   */
  function existence() {
    /** @type {Record<string, boolean>} */
    const out = {};
    for (const entry of store.list()) out[entry.id] = entry.kind !== 'file' || fs.existsSync(entry.location);
    return out;
  }

  /**
   * « Chercher le fichier… » of a recent file logbook that cannot be found: the system's file picker, then the
   * picked file replaces the entry (the old entry is forgotten, the picked file is opened in this window and so
   * comes first in the list). A name the diver chose is kept; a name that was the old file's name becomes the new one's.
   * @param {string} id a `file` logbook of the recent list
   * @param {any} win
   */
  async function relocate(id, win, known) {
    const old = store.find(id) ?? (known?.id === id ? known : null);
    if (!old || old.kind !== 'file') throw new Error('NOT_FOUND');
    const answer = await dialog.showOpenDialog(win ?? undefined, {
      title: t().openTitle,
      defaultPath: fs.existsSync(path.dirname(old.location)) ? path.dirname(old.location) : startFolder(),
      properties: ['openFile'],
      filters: [{ name: t().fileFilter, extensions: ['ssrf', 'xml'] }],
      ...(masAccess?.dialogOptions() ?? {}),
    });
    if (answer.canceled || !answer.filePaths.length) return { canceled: true };
    const picked = answer.filePaths[0];
    if (!path.isAbsolute(picked) || !logbooks.isLogbookFile(picked)) throw new Error('BAD_ARGUMENT: not a logbook file');
    const label = old.name !== path.basename(old.location) ? old.name : '';
    const descriptor = logbooks.fileDescriptor(picked, { platform, name: label, provider: old.provider });
    if (descriptor.id !== old.id) {
      store.forget(old.id);
      masAccess?.forget(old.id);
    }
    masAccess?.remember(descriptor.id, answer.bookmarks?.[0]);
    const result = await open(descriptor, win);
    notify();
    return { canceled: false, opened: !!result.window };
  }

  /** A git username when the diver gave none: the owner in the address, else a fixed word (a token needs any). */
  function gitUserName(/** @type {string} */ url) {
    const parts = url.replace(/^[a-z]+:\/\//i, '').split('/');
    return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(parts[1] || '') ? parts[1] : 'benthic';
  }

  /** A new logbook, from the dialog. @param {any} spec @param {any} win */
  async function createLogbook(spec, win) {
    const name = String(spec?.name ?? '').trim();
    if (!name) throw new Error('BAD_ARGUMENT: no name');
    if (spec.where === 'git') {
      const url = logbooks.normalGitUrl(spec.url);
      const branch = String(spec.branch || '').trim();
      const token = String(spec.token || '').trim();
      if (!url || !branch || !token) throw new Error('BAD_ARGUMENT: incomplete repository');
      // The user name typed in the dialog, else the owner in the address.
      const typed = String(spec.username || '').trim();
      if (typed && !/^[A-Za-z0-9][A-Za-z0-9._@+-]{0,99}$/.test(typed)) throw new Error('BAD_ARGUMENT: user name');
      const username = typed || gitUserName(url);
      const result = await bridge.probeGit({ url, branch, username, token, create: true });
      const descriptor = logbooks.gitDescriptor({ url, branch, name });
      bridge.storeGitAccess(descriptor, { url: `${url}[${branch}]`, username, branch, token });
      const opened = await open(descriptor, win);
      return { canceled: false, created: result.created, descriptor, opened: !!opened.window };
    }
    if (spec.where === 'cloud') return createCloudLogbook(spec, name, win);
    // A file on this computer: the system's save dialog.
    const answer = await dialog.showSaveDialog(win ?? undefined, {
      title: t().newFileTitle,
      defaultPath: path.join(startFolder() ?? '', logbooks.logbookFileName(name)),
      filters: [{ name: t().fileFilter, extensions: ['ssrf'] }],
      ...(masAccess?.dialogOptions() ?? {}),
    });
    if (answer.canceled || !answer.filePath) return { canceled: true };
    const target = /\.ssrf$/i.test(answer.filePath) ? answer.filePath : `${answer.filePath}.ssrf`;
    fs.writeFileSync(target, logbooks.EMPTY_LOGBOOK);
    const descriptor = logbooks.fileDescriptor(target, { name, platform });
    masAccess?.remember(descriptor.id, answer.bookmark);
    const opened = await open(descriptor, win);
    return { canceled: false, created: true, descriptor, opened: !!opened.window };
  }

  /**
   * A new logbook in a personal cloud: an empty .ssrf in the service's OpenDives folder (the app's folder
   * root for OneDrive and Dropbox, a folder Benthic creates for Google Drive and WebDAV), and a working copy here. EXISTS when the
   * service already has a file by that name.
   */
  async function createCloudLogbook(/** @type {any} */ spec, /** @type {string} */ name, /** @type {any} */ win) {
    if (!cloud) throw new Error('NOT_AVAILABLE');
    const provider = String(spec.provider || '');
    const state = cloud.status().find((p) => p.provider === provider);
    if (!state || !state.available) throw Object.assign(new Error('NOT_AVAILABLE'), { code: 'NOT_AVAILABLE' });
    // WebDAV has no sign-in step: the server, user name and password come with the creation and are checked then.
    const webdav = provider === 'webdav';
    if (!webdav && !state.connected) throw Object.assign(new Error('NOT_SIGNED_IN'), { code: 'NOT_SIGNED_IN' });
    // The file always goes into the OpenDives folder of the service (the app's folder root for OneDrive and Dropbox).
    const descriptor = logbooks.cloudDescriptor({ provider, folder: cloud.defaultFolder(provider), name });
    const local = /** @type {string} */ (logbooks.localFileOf(userData, descriptor));
    // The working copy exists only once the service has the file: a refused name leaves nothing behind.
    const staged = path.join(path.dirname(local), 'new.ssrf');
    fs.mkdirSync(path.dirname(local), { recursive: true });
    fs.writeFileSync(staged, logbooks.EMPTY_LOGBOOK);
    try {
      const remote = webdav
        ? await cloud.createWebdavRemote({ server: String(spec.server ?? ''), username: String(spec.username ?? ''), password: String(spec.password ?? '') }, descriptor, staged)
        : await cloud.createRemote(descriptor, staged);
      fs.renameSync(staged, local);
      fs.rmSync(path.join(path.dirname(local), 'repo'), { recursive: true, force: true });
      logbooks.writeMeta(userData, descriptor.id, { rev: remote.rev, modified: remote.modified, remote: remote.ref, pending: false, hash: '' });
    } catch (e) {
      fs.rmSync(staged, { force: true });
      throw e;
    }
    const opened = await open(descriptor, win);
    return { canceled: false, created: true, descriptor, opened: !!opened.window };
  }

  const answer = (work) => async (event, ...args) => {
    try {
      return { ok: true, value: await work(event, ...args) };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e), code: e && e.code };
    }
  };

  /** @param {any} event @param {string} op @param {any} [options] */
  async function handle(event, op, options = {}) {
    const win = fromEvent(event);
    switch (op) {
      case 'recent':
        return recent();
      case 'open': {
        const entry = store.find(String(options.id));
        if (!entry) throw new Error('NOT_FOUND');
        const result = await open(entry, win);
        return { opened: !!result.window };
      }
      case 'exists':
        return existence();
      case 'relocate':
        return relocate(String(options.id), win);
      case 'pickAndOpen':
        return pickAndOpen(win);
      case 'openPath':
        return openPath(options.path, win);
      case 'close':
        if (win) await closeLogbook(win);
        return true;
      case 'rename': {
        if (!win) throw new Error('NO_WINDOW');
        const key = win.webContents.id;
        const current = bridge.descriptorOf(key);
        if (!current) throw new Error('NO_LOGBOOK');
        const renamed = store.rename(current, options.name);
        bridge.setDescriptorName(key, renamed.name);
        win.setTitle(titleOf(renamed));
        notify();
        return renamed;
      }
      case 'clearRecent':
        store.clear();
        notify();
        return [];
      case 'forget':
        store.forget(String(options.id));
        masAccess?.forget(String(options.id));
        notify();
        return recent();
      case 'cloudStatus':
        return cloud ? cloud.status() : [];
      case 'cloudSignIn':
        if (!cloud) throw new Error('NOT_AVAILABLE');
        return cloud.signIn(String(options.provider), { switchAccount: options.switchAccount === true });
      case 'cloudCancelSignIn':
        cloud?.cancelSignIn(String(options.provider));
        return true;
      case 'cloudReopenSignIn':
        return cloud ? cloud.reopenSignIn(String(options.provider)) : false;
      case 'cloudSignOut':
        if (!cloud) throw new Error('NOT_AVAILABLE');
        return cloud.signOut(String(options.provider));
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
    checkCloud,
    open,
    openPath,
    pickAndOpen,
    closeLogbook,
    recent,
    existence,
    relocate,
    handle,
    /** The focused logbook window, for the menu bar's commands. */
    focused: () => BrowserWindow.getFocusedWindow(),
    all: () => [...windows.values()],
    /** A window without a logbook: the start screen (a .benthic file opened while no window is open, task 2026-12-11-572). */
    openEmpty: () => create(null),
    focus,
    titleOf,
  };
}

module.exports = { createWindowManager };
