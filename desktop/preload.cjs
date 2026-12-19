// SPDX-License-Identifier: GPL-2.0
'use strict';
// Preload of the desktop app: window.benthicDesktop, the only door between the
// renderer and the main process (the contract is documented at the top of
// desktop/bridge.cjs). Sandbox-compatible: it uses only electron's modules.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

/** Calls a handler of the bridge; its { ok, value } answer becomes a resolved value or an Error. */
async function invoke(channel, ...args) {
  const answer = await ipcRenderer.invoke(channel, ...args);
  if (answer && answer.ok) return answer.value;
  const error = new Error(answer && answer.error ? answer.error : 'The desktop bridge did not answer');
  if (answer && answer.code) error.code = answer.code;
  throw error;
}

const listeners = new Map(); // event name -> Set of callbacks
ipcRenderer.on('bc:core-event', (_event, name, data) => {
  for (const callback of listeners.get(name) || []) {
    try {
      callback(data);
    } catch (e) {
      console.error('Core event listener', e);
    }
  }
});

// The .benthic files the system opened (onOpenBenthic): kept until the page listens.
/** @type {{ path: string, size: number, name: string }[]} */
const openBenthicQueue = [];
/** @type {((file: { path: string, size: number, name: string }) => void) | null} */
let openBenthicListener = null;
ipcRenderer.on('bc:open-benthic', (_event, file) => {
  if (openBenthicListener) openBenthicListener(file);
  else openBenthicQueue.push(file);
});

// The Mac's main window enters or leaves full screen (windows.cjs): kept until the page listens.
let fullScreen = false;
/** @type {((on: boolean) => void) | null} */
let fullScreenListener = null;
ipcRenderer.on('bc:full-screen', (_event, on) => {
  fullScreen = on === true;
  fullScreenListener?.(fullScreen);
});

// `logbook`: what this window holds (bridge.cjs, logbooks.cjs); null: the start screen.
// A page that is not the app's (a window led away from it) gets no answer from the main process (web-security.cjs):
// it gets no bridge either.
const fromApp = ipcRenderer.sendSync('bc:paths');
const documentActive = !!fromApp && ipcRenderer.sendSync('bc:document-active') === true;
const { platform, mas, logbook, adoptedFrom, transitionPending, ...paths } = fromApp || {};

if (fromApp) contextBridge.exposeInMainWorld('benthicDesktop', {
  platform,
  /** The Mac App Store build (`process.mas`): Benthic Bureau is bought there, with `store` (tasks 2026-12-12-586 and 587). */
  mas: mas === true,
  /** Who draws the title bar: 'page' (Windows and Linux, components/MenuBar.svelte), or 'system' (the Mac, and a Linux desktop that keeps its own). */
  titleBar: process.platform === 'darwin' || process.argv.includes('--bc-system-title-bar') ? 'system' : 'page',
  paths,
  logbook,
  /** The id of the logbook of an older version that became the single logbook (logbooks.cjs adoptLegacyLogbook), or null. */
  adoptedFrom,
  /** The transition screen of a former file or cloud logbook is still to be answered (task 2026-12-12-589). */
  transitionPending: transitionPending === true,
  /** The logbook of this computer is a document (document.cjs), even for an account that has Benthic+ since (task 2026-12-14-598). */
  documentActive,
  core: (method, args) => invoke('bc:core', method, args),
  onCoreEvent(name, callback) {
    if (typeof callback !== 'function') return () => {};
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(callback);
    return () => listeners.get(name)?.delete(callback);
  },
  credentials: {
    get: (kind) => invoke('bc:credentials', 'get', kind),
    set: (kind, value) => invoke('bc:credentials', 'set', kind, value),
    clear: (kind) => invoke('bc:credentials', 'clear', kind),
  },
  /**
   * Bluetooth Low Energy for the download (desktop/bluetooth.cjs, plugins/benthic-core/web-bluetooth.js): the choice
   * of the device for the window's Web Bluetooth request, and the packets to and from the core's helper (bc:bt, sent
   * without an answer: btReply, btNotify).
   */
  /** Keeps the display on for this window (desktop/power.cjs): reason 'download' or 'screen'. */
  power: { keepAwake: (options) => invoke('bc:power', options) },
  bluetooth: {
    scan: (options) => invoke('bc:bluetooth', 'scan', options),
    stop: () => invoke('bc:bluetooth', 'stop'),
    select: (options) => invoke('bc:bluetooth', 'select', options),
    ended: (gen) => invoke('bc:bluetooth', 'ended', { gen }),
    /** The answer to the pairing request `id` (a 'pairing' event): confirmed, with the code typed for 'providePin'. */
    pair: (options) => invoke('bc:bluetooth', 'pair', options),
    send: (message) => ipcRenderer.send('bc:bt', message),
    onEvent(callback) {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, kind, data) => callback(kind, data);
      ipcRenderer.on('bc:bluetooth', listener);
      return () => ipcRenderer.removeListener('bc:bluetooth', listener);
    },
  },
  /**
   * The Mac App Store's purchase of Benthic Bureau (desktop/mas-store.cjs), only in that build: the answers of the plugin's
   * store methods (plugins/benthic-core/core-api.js). `current`: the transactions the Apple account holds now.
   */
  store: mas === true ? {
    products: (options) => invoke('bc:store', 'products', options),
    purchase: (options) => invoke('bc:store', 'purchase', options),
    sync: () => invoke('bc:store', 'sync'),
    current: () => invoke('bc:store', 'current'),
    finish: (options) => invoke('bc:store', 'finish', options),
  } : null,
  /** The USB serial ports for the download (desktop/usb-ports.cjs): [{address, vid, pid, manufacturer, name, driver}]. */
  usb: { serialPorts: () => invoke('bc:usb', 'serialPorts') },
  /** « Continuer avec Google » and « Continuer avec Apple » (desktop/provider-sign-in.cjs): the system browser, the answer of the plugin's googleSignIn / appleSignIn. */
  signIn: { google: (options) => invoke('bc:signin', 'google', options), apple: (options) => invoke('bc:signin', 'apple', options) },
  /** Release edition: a call to the Benthic server (main process, no CORS): resolves { status, text }. */
  server: { request: (options) => invoke('bc:server', options) },
  /** Dive photos and videos by hash (bridge.cjs, `media`): one call, the operation named. */
  media: { call: (op, options) => invoke('bc:media', op, options) },
  /** The push channel (bridge.cjs): the server's event stream; its lines come back as the core event `pushStream`. */
  push: { open: (options) => invoke('bc:push', 'open', options), close: (options) => invoke('bc:push', 'close', options) },
  fs: {
    writeFile: (options) => invoke('bc:fs', 'writeFile', options),
    appendFile: (options) => invoke('bc:fs', 'appendFile', options),
    readFile: (options) => invoke('bc:fs', 'readFile', options),
    readChunk: (options) => invoke('bc:fs', 'readChunk', options),
    assemble: (options) => invoke('bc:fs', 'assemble', options),
    remove: (options) => invoke('bc:fs', 'remove', options),
    exists: (options) => invoke('bc:fs', 'exists', options),
    removeTree: (options) => invoke('bc:fs', 'removeTree', options),
    rename: (options) => invoke('bc:fs', 'rename', options),
    readDevEnv: (options) => invoke('bc:fs', 'readDevEnv', options),
    deleteDevEnv: (options) => invoke('bc:fs', 'deleteDevEnv', options),
  },
  htmlToPdf: (options) => invoke('bc:htmlToPdf', options),
  /** A picture of this window for a beta tester's feedback (task 2026-12-11-579): `{ image, width, height }`, `image` a base64 JPEG. */
  capturePage: (options) => invoke('bc:capturePage', options),
  /** « Taille du texte » (task 2026-11-15-202): the window's zoom factor, 1 = normal. */
  setZoom: (factor) => webFrame.setZoomFactor(Number(factor) || 1),
  /** « Afficher dans le dossier »: the logbook's folder in the system's file manager. */
  showInFolder: (options) => invoke('bc:showInFolder', options),
  /** The Mac's Réglages window (desktop/main.cjs): opens it, or brings it forward. */
  openSettingsWindow: () => invoke('bc:settingsWindow'),
  /** The Mac's « Mon profil de plongeur » window, and the menu item's availability (the diver has Benthic+). */
  openProfileWindow: () => invoke('bc:profileWindow'),
  setProfileAvailable: (on) => invoke('bc:profileAvailable', !!on),
  setWideLayout: (on) => invoke('bc:wideLayout', !!on),
  saveAs: (options) => invoke('bc:saveAs', options),
  saveVisible: (options) => invoke('bc:saveVisible', options),
  /** Copy and paste of dives (task 2026-11-15-178): text plus the private type application/x-benthic-dives. */
  clipboard: {
    write: (options) => invoke('bc:clipboard', 'write', options),
    read: () => invoke('bc:clipboard', 'read'),
  },
  /** The Mac's menu bar (menu.cjs): each item's command, e.g. 'undo', 'find'. Returns an unsubscribe. */
  onMenu(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, command) => callback(command);
    ipcRenderer.on('bc:menu', listener);
    return () => ipcRenderer.removeListener('bc:menu', listener);
  },
  /** The Mac's main window in full screen or not: called now, then at each change. */
  onFullScreen(callback) {
    if (typeof callback !== 'function') return;
    fullScreenListener = callback;
    callback(fullScreen);
  },
  /** A .benthic file the system opened (main.cjs `openBenthic`, task 2026-12-11-572): `{ path, size, name, choice }` of its staged copy in
   *  the import folder (`choice`: the file itself, for a window whose logbook is a document). One that comes before the page listens is kept and given to the first listener. Returns an unsubscribe. */
  onOpenBenthic(callback) {
    if (typeof callback !== 'function') return () => {};
    openBenthicListener = callback;
    for (const file of openBenthicQueue.splice(0)) callback(file);
    return () => {
      if (openBenthicListener === callback) openBenthicListener = null;
    };
  },
  /** The connection type (network.cjs): 'metered', 'unmetered' or 'unknown' (cached; asked again when the network changes). */
  network: {
    status: () => invoke('bc:network', 'status'),
    refresh: () => invoke('bc:network', 'refresh'),
    watch: () => invoke('bc:network', 'watch'),
    onChange(callback) {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, cost) => callback(cost);
      ipcRenderer.on('bc:network', listener);
      return () => ipcRenderer.removeListener('bc:network', listener);
    },
  },
  /** The maintenance notifications (notifications.cjs): `schedule({ notifications })` replaces this window's list
   *  ({ id, title, body, at (ms), extra }); `onClick(cb)` gives a clicked notification's `extra` back. */
  notifications: {
    schedule: (options) => invoke('bc:notifications', options),
    onClick(callback) {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, extra) => callback(extra);
      ipcRenderer.on('bc:notification-click', listener);
      return () => ipcRenderer.removeListener('bc:notification-click', listener);
    },
  },
  /** Error reports (crash-reports.cjs): the crash saved before the app died, as JSON text ('' when none); nothing is sent from here. */
  crash: {
    pending: () => invoke('bc:crash', 'pending'),
    clear: () => invoke('bc:crash', 'clear'),
    deviceInfo: () => invoke('bc:crash', 'deviceInfo'),
  },
  /** Updates (updates.cjs): the state ({ status: 'off' } in a store package or in development), « Rechercher maintenant »,
   *  « Réessayer », « Plus tard » on the notice, « Redémarrer maintenant »; `onChange(cb)` gives each new state. */
  updates: {
    state: () => invoke('bc:updates', 'state'),
    check: () => invoke('bc:updates', 'check'),
    retry: () => invoke('bc:updates', 'retry'),
    answerNotice: () => invoke('bc:updates', 'answerNotice'),
    restart: () => invoke('bc:updates', 'restart'),
    onChange(callback) {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, state) => callback(state);
      ipcRenderer.on('bc:updates', listener);
      return () => ipcRenderer.removeListener('bc:updates', listener);
    },
  },
  placesSearch: (options) => invoke('bc:placesSearch', options),
  /** The logbook document of Benthic Bureau (document.cjs `ops`, task 2026-12-14-596). Answers `{ ok, value }` or `{ ok: false, code, error,
   *  reason, modified }` as they are: an Error would lose its fields on the way to the page (app/src/lib/desktop-document.svelte.js). */
  document: (op, options) => ipcRenderer.invoke('bc:document', op, options),
  /** What a transfer with a WebDAV server sent or received: `{ phase, done, total }`, in bytes. Returns an unsubscribe. */
  onDocumentProgress(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('bc:document-progress', listener);
    return () => ipcRenderer.removeListener('bc:document-progress', listener);
  },
  /** What the window says of its document (windows.cjs `windowState`): `{ on, name, modified, recents }`, the title and the question before closing. */
  setDocumentWindow: (options) => invoke('bc:documentWindow', options),
  /** The window is asked to close (its button, « Quitter », the system): the page asks its question, then answers with `setDocumentWindow`. Returns an unsubscribe. */
  onClosing(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = () => callback();
    ipcRenderer.on('bc:closing', listener);
    return () => ipcRenderer.removeListener('bc:closing', listener);
  },
  /** What the in-app menu bar of Windows and Linux asks of the window: 'cut', 'copy', 'paste', 'fullScreen', 'quit'; and 'titleBar' with `{ dark, dimmed }`,
   *  the colours of the system's buttons over the page's bar. */
  windowAction: (action, look) => invoke('bc:windowAction', action, look),
  /** The logbook (one logbook, one window since 12 December 2026); windows.cjs answers. */
  logbooks: {
    /** The logbook as the start screen lists it: [] before it was ever opened. */
    recent: () => invoke('bc:logbooks', 'recent'),
    /** The start screen opens the logbook again in this window. */
    open: () => invoke('bc:logbooks', 'open'),
    /** « Fermer le carnet »: the counts are what the « Carnet fermé » screen shows. @param {{ dives?: number, sites?: number }} [counts] */
    close: (counts) => invoke('bc:logbooks', 'close', counts),
    rename: (options) => invoke('bc:logbooks', 'rename', options),
    /** The former file or cloud logbook the transition screen offers to import, or null (task 2026-12-12-589). */
    transition: () => invoke('bc:logbooks', 'transition'),
    transitionStage: () => invoke('bc:logbooks', 'transitionStage'),
    transitionDone: () => invoke('bc:logbooks', 'transitionDone'),
    /** The start screen's new logbook, which replaces the one of this computer once the diver confirmed. */
    create: (options) => invoke('bc:logbooks', 'create', options),
  },
});
