// SPDX-License-Identifier: GPL-2.0
// Benthic desktop (task 2026-11-15-169, Electron per task 170): one window and one logbook (decided on
// 12 December 2026, windows.cjs and logbooks.cjs) running the app's web interface (app/dist, or the Vite
// server in development), the Subsurface core in a helper process (bridge.cjs), a native menu bar on
// macOS only (menu.cjs).
//
// Development: run the Vite server (`npx vite --port 5180` in app/), then `npm run dev`
// here. BC_HOST points at the helper (build/desktop/<target>/bin/benthic-host).
'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, safeStorage, shell, protocol, net, Menu, dialog, Notification, powerSaveBlocker, nativeTheme } = require('electron');
const { pathToFileURL } = require('node:url');
const { setupBridge } = require('./bridge.cjs');
const { setupBluetooth } = require('./bluetooth.cjs');
const { setupUsbPorts } = require('./usb-ports.cjs');
const { createMasStore, setupMasStore, helperAt } = require('./mas-store.cjs');
const { setupPower } = require('./power.cjs');
const { buildMenu } = require('./menu.cjs');
const windowState = require('./window-state.cjs');
const { LogbookStore, isBenthicFile, adoptLegacyLogbook } = require('./logbooks.cjs');
const { createWindowManager } = require('./windows.cjs');
const { createDocuments, setupDocumentIpc } = require('./document.cjs');
const { createMasAccess } = require('./mas-access.cjs');
const { createProviderSignIn, setupProviderSignIn, loadSignInClient } = require('./provider-sign-in.cjs');
const { createNetworkMonitor } = require('./network.cjs');
const { createNotifier } = require('./notifications.cjs');
const { createCrashStore, deviceInfo, isCrashWorthReport } = require('./crash-reports.cjs');
const { isBrokenPipe, guardProcessPipes, safeWrite } = require('./process-errors.cjs');
const { createAppUrlCheck, lockNavigation, guardIpc } = require('./web-security.cjs');
const { setupUpdates } = require('./updates.cjs');

guardProcessPipes(process);

/**
 * A development switch of the environment (BC_DEV_URL, BC_HOST, BC_USER_DATA, …): read only when running from the sources;
 * a packaged app ignores them all (security assessment, F9). BENTHIC_DEV_CA is limited the same way in bridge.cjs.
 * @param {string} name
 */
const devEnv = (name) => (app.isPackaged ? '' : process.env[name] || '');

const devUrl = devEnv('BC_DEV_URL');
// The app's own addresses (web-security.cjs): every window stays on them, and only their frames reach the IPC
// handlers. The previous origin (app://opendives) only serves the one-time hand-over page (legacy-migration.cjs).
const isAppUrl = createAppUrlCheck({ devUrl, legacyHosts: ['opendives'] });
guardIpc(ipcMain, isAppUrl, (text) => console.error('[desktop]', text));
app.on('web-contents-created', (_event, contents) => lockNavigation(contents, { isAppUrl, openExternal: (url) => shell.openExternal(url) }));
const resources = app.isPackaged
  ? process.resourcesPath
  : process.env.BC_STAGE || path.join(__dirname, '..', 'build', 'desktop', 'stage');
const webRoot = path.join(resources, 'web');

// The Windows uninstaller signs this device out through this switch, with no window (uninstall-sign-out.cjs, to-do #369).
const uninstallSignOut = require('./uninstall-sign-out.cjs');
if (uninstallSignOut.requested(process.argv)) {
  if (devEnv('BC_USER_DATA')) app.setPath('userData', devEnv('BC_USER_DATA'));
  uninstallSignOut.runAndExit({
    app,
    safeStorage,
    net,
    resources,
    devServer: devEnv('BC_SERVER_URL'),
  });
  return;
}

/** The helper: BC_HOST in development, else the one shipped with the app. */
function hostPath() {
  if (devEnv('BC_HOST')) return devEnv('BC_HOST');
  return path.join(resources, 'bin', process.platform === 'win32' ? 'benthic-host.exe' : 'benthic-host');
}

// The interface is served from app://benthic/, a stable origin (its storage stays
// between versions), never from file://.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Checks and tests: a data folder of their own, beside the diver's (BC_USER_DATA).
if (devEnv('BC_USER_DATA')) app.setPath('userData', devEnv('BC_USER_DATA'));

// The rename to Benthic (22 November 2026): the data folder was `opendives-desktop` and the working copies of the
// server's logbooks were in `odgit`; both move once, before anything opens them (legacy-migration.cjs).
// BC_LEGACY_USER_DATA names the old folder in checks (with BC_USER_DATA, the old sibling is never touched).
const legacy = require('./legacy-migration.cjs');
if (!devEnv('BC_USER_DATA') || devEnv('BC_LEGACY_USER_DATA')) {
  const moved = legacy.migrateUserDataFolder({ userData: app.getPath('userData'), legacyUserData: devEnv('BC_LEGACY_USER_DATA') || undefined });
  if (moved === 'failed') console.error('[desktop] The data folder of the previous name could not be moved');
}
legacy.migrateGitFolder(app.getPath('userData'));

if (!app.requestSingleInstanceLock()) app.quit();
// The sample logbook keeps nothing (task 2026-12-03-483): what the windows explored last time is removed before any window opens
// (plugins/benthic-core/desktop.js, SAMPLE_LOGBOOK).
else fs.rmSync(path.join(app.getPath('userData'), 'sample'), { recursive: true, force: true });

// Error reports (task #102): exceptions of this process and renderer or helper processes that died are saved to a file;
// the interface sends the report at the next launch with the diver's consent, else forgets it (crash-reports.cjs). Nothing
// is sent from here.
const crashes = createCrashStore({
  dir: app.getPath('userData'),
  osVersion: `${process.platform} ${process.getSystemVersion?.() ?? ''}`.trim(),
  device: `Electron ${process.versions.electron} ${process.arch}`,
});
const oldCrash = crashes.pending();
if (oldCrash && isBrokenPipe(oldCrash)) crashes.clear();
process.on('uncaughtException', (error) => {
  if (isBrokenPipe(error)) return;
  crashes.write('Main process', error);
  try { safeWrite(process.stderr, `[desktop] Uncaught exception ${error?.stack || error}\n`); } catch {}
});
process.on('unhandledRejection', (reason) => {
  if (isBrokenPipe(reason)) return;
  crashes.write('Main process rejection', reason);
  try { safeWrite(process.stderr, `[desktop] Unhandled rejection ${reason?.stack || reason}\n`); } catch {}
});
// While the app quits, Electron ends its child processes: what they report then is no crash (to-do #334).
let quitting = false;
app.on('before-quit', () => { quitting = true; });
/** The diver kept the window open when its document asked about its changes. */
const quitControl = { isQuitting: () => quitting, keepOpen: () => { quitting = false; }, quit: () => app.quit() };
app.on('will-quit', () => { quitting = true; });
app.on('render-process-gone', (_event, _contents, details) => {
  if (isCrashWorthReport(details, quitting)) crashes.write('Window process gone', `${details.reason} (${details.exitCode})`);
});
app.on('child-process-gone', (_event, details) => {
  if (isCrashWorthReport(details, quitting)) crashes.write(`${details.type} process gone`, `${details.reason} (${details.exitCode})`);
});

/** @type {ReturnType<typeof createWindowManager>|null} */
/** The media folder of the bridge (dive photos and videos), set once the bridge exists. @type {{ fileFor: (hash: string) => string }|null} */
let bridgeMedia = null;
let windows = null;
/** @type {ReturnType<typeof createDocuments>|null} */
let documents = null;

/** @type {import('electron').BrowserWindow|null} */
let settingsWin = null;
/** @type {import('electron').BrowserWindow|null} */
let profileWin = null;
/** « Mon profil de plongeur » is a Benthic+ feature: the menu item is on while the interface says the diver has it. */
let profileAvailable = false;
/** The window is wide enough for the logbook's table (1200 px): « Colonnes » is in the menu only then (task 2026-12-18-621). */
let wideLayout = true;

/**
 * The Mac's Réglages window (task 2026-11-15-202, bureau-reglages-macos): the same app loaded at
 * `?settings-window=1` (the interface shows Réglages only and does not load the logbook), 980 x 680,
 * one at a time. ⌘W closes it (the Window menu's Close). Changes made there reach the main window
 * through the shared storage (see lib/desktop-shell.js). Not tested on a Mac.
 */
function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 768,
    minHeight: 520,
    show: false,
    title: 'Benthic',
    backgroundColor: '#F5F4F0',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  settingsWin.once('ready-to-show', () => settingsWin?.show());
  settingsWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  const url = new URL(devUrl || 'app://benthic/index.html');
  url.searchParams.set('settings-window', '1');
  settingsWin.loadURL(url.toString());
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

/**
 * The Mac's « Mon profil de plongeur » window (task 2026-11-18-277, bureau-profil-macos): the same app loaded at
 * `?profile-window=1` (the profile's panes only, the logbook stays with the main window), one at a time.
 */
function openProfileWindow() {
  if (profileWin && !profileWin.isDestroyed()) {
    if (profileWin.isMinimized()) profileWin.restore();
    profileWin.focus();
    return;
  }
  profileWin = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 900,
    minHeight: 560,
    show: false,
    title: 'Benthic',
    backgroundColor: '#F5F4F0',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  profileWin.once('ready-to-show', () => profileWin?.show());
  profileWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  const url = new URL(devUrl || 'app://benthic/index.html');
  url.searchParams.set('profile-window', '1');
  profileWin.loadURL(url.toString());
  profileWin.on('closed', () => {
    profileWin = null;
  });
}

/** The menu bar's commands reach the interface of the focused window as "bc:menu" messages. */
function sendMenu(/** @type {string} */ command) {
  BrowserWindow.getFocusedWindow()?.webContents.send('bc:menu', command);
}

/** Translations of the menu bar: the app's own files, in the system's language. */
function menuTexts() {
  const dir = app.isPackaged ? path.join(resources, 'i18n') : path.join(__dirname, '..', 'app', 'src', 'i18n');
  const code = app.getLocale().toLowerCase().split('-')[0];
  const lang = ['fr', 'de', 'es', 'ja', 'it', 'ko', 'zh'].includes(code) ? code : 'en';
  return JSON.parse(fs.readFileSync(path.join(dir, `${lang}.json`), 'utf8'));
}

/** The files the system asked to open (a double click on a .benthic, "open with"), before and after the window exists. */
const pendingFiles = [];

/**
 * A file the system may hand to the app: a Benthic export, which the window offers to import. A logbook file (.ssrf) is
 * not opened as a logbook (12 December 2026): files enter only through « Importer ». @param {string} file
 */
const isOpenableFile = (file) => isBenthicFile(file);

function openRequestedFile(/** @type {string} */ file) {
  if (!isOpenableFile(file)) return;
  if (!windows) return void pendingFiles.push(path.resolve(file));
  openBenthic(path.resolve(file)).catch((e) => console.error('[desktop] Opening a .benthic file', e.message));
}

/**
 * A .benthic file the system opened (a double click, « Open with », task 2026-12-11-572): copied into the import folder of the
 * temp area (the plugin reads and deletes only files there, plugins/benthic-core/desktop.js `isImportFile`), then handed to the
 * window (opened as at start when there is none), whose page shows « Importer un fichier Benthic », or « Nouveau carnet » when
 * the logbook is closed. A window still loading gets it once loaded; the preload keeps it until the page
 * listens (`onOpenBenthic`).
 * @param {string} file
 */
async function openBenthic(file) {
  const dir = path.join(app.getPath('temp'), 'benthic', 'import');
  await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
  const name = path.basename(file);
  const staged = path.join(dir, `import-${Date.now()}-${name.replace(/[^A-Za-z0-9._-]/g, '_')}`);
  await fs.promises.copyFile(file, staged);
  const { size } = await fs.promises.stat(staged);
  const choice = documents?.offer(file);
  const win = windows.openWindow();
  windows.focus(win);
  const send = () => {
    if (!win.isDestroyed()) win.webContents.send('bc:open-benthic', { path: staged, size, name, choice });
  };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
}

app.on('second-instance', (_event, argv) => {
  const wins = windows?.all() ?? [];
  if (wins.length) windows.focus(wins[0]);
  for (const arg of argv.slice(1)) if (isOpenableFile(arg)) openRequestedFile(arg);
});
app.on('open-file', (event, file) => {
  event.preventDefault();
  openRequestedFile(file);
});

function rebuildMenu() {
  if (process.platform !== 'darwin' || !windows) return;
  Menu.setApplicationMenu(
    buildMenu(menuTexts(), sendMenu, {
      profileAvailable,
      wide: wideLayout,
      documents: windows.documentMenu(),
      actions: {
        openProfile: () => openProfileWindow(),
        // « Fermer le carnet »: the window shows the start screen; on the start screen, or in a side window (Réglages, Profil),
        // ⌘W closes the window, as anywhere.
        closeLogbook: () => {
          const win = BrowserWindow.getFocusedWindow();
          if (!win) return;
          // The page closes it, with the counts « Carnet fermé » shows (lib/desktop-logbooks.svelte.js closeLogbook).
          if (windows.all().includes(win) && (windows.documentMenu().on || windows.recent().some((e) => e.open))) win.webContents.send('bc:menu', 'closeLogbook');
          else win.close();
        },
      },
    }),
  );
}

app.whenReady().then(async () => {
  protocol.handle('app', (request) => {
    const { host, pathname } = new URL(request.url);
    // The page of the one-time hand-over of the web storage, from the old origin (app://opendives) to this one.
    if (pathname === legacy.HANDOVER_PAGE && (host === legacy.NEW_HOST || host === legacy.OLD_HOST)) {
      return new Response(legacy.HANDOVER_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    // A dive photo or video, from the media folder by its hash: app://media/<sha-256>?type=<mime> (range requests for the video).
    if (host === 'media') {
      const file = bridgeMedia ? bridgeMedia.fileFor(pathname.slice(1)) : '';
      if (!file) return new Response('', { status: 404 });
      const type = new URL(request.url).searchParams.get('type') || '';
      return net.fetch(pathToFileURL(file).toString(), { headers: request.headers.has('range') ? { range: request.headers.get('range') } : {} }).then((r) => {
        const headers = new Headers(r.headers);
        if (/^(image|video)\/[a-z0-9.+-]+$/i.test(type)) headers.set('content-type', type);
        return new Response(r.body, { status: r.status, headers });
      });
    }
    if (host !== legacy.NEW_HOST) return new Response('', { status: 404 });
    const file = path.normalize(path.join(webRoot, decodeURIComponent(pathname)));
    if (!file.startsWith(webRoot)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // The web storage of the previous origin (settings, equipment, profile) moves to this origin, once, before the
  // first window reads it.
  if (!devUrl && legacy.hasLegacyOriginData(app.getPath('userData'))) {
    handingOver = true;
    const handOver = await legacy.handOverLegacyOrigin({
      BrowserWindow,
      ipcMain,
      preload: path.join(__dirname, 'legacy-origin-preload.cjs'),
      userData: app.getPath('userData'),
    });
    if (handOver.status === 'failed') console.error('[desktop] Handing over the previous web storage', handOver.error);
  }
  // The OAuth clients' keys (the Google sign-in, key googleSignIn): read when asked, so a file put there while the app runs
  // is found at the next sign-in. Never logged.
  const clientsFiles = [path.join(__dirname, 'oauth-clients.local.json'), path.join(resources, 'oauth-clients.local.json'), path.join(app.getPath('userData'), 'oauth-clients.local.json')];
  // « Continuer avec Google » / « Continuer avec Apple »: the system browser and a loopback address (provider-sign-in.cjs).
  setupProviderSignIn({
    ipcMain,
    signIn: createProviderSignIn({
      openExternal: (url) => shell.openExternal(url),
      googleClient: () => loadSignInClient(clientsFiles.find((file) => fs.existsSync(file)) || clientsFiles[0]),
      log: (text) => console.error('[desktop]', text),
    }),
  });
  // One logbook (12 December 2026): the logbook an older version showed becomes the single one, once (logbooks.cjs).
  const store = new LogbookStore(app.getPath('userData'));
  let adopted = { adoptedFrom: null, transition: null };
  try {
    adopted = adoptLegacyLogbook(app.getPath('userData'), store);
  } catch (e) {
    console.error('[desktop] Moving to one logbook', e.message);
  }
  const bridge = setupBridge({
    ipcMain,
    app,
    safeStorage,
    hostPath: hostPath(),
    resourcesDir: resources,
    mas: !!process.mas,
    adoptedFrom: adopted.adoptedFrom,
    transitionPending: () => store.transition() !== null,
    onHostCrash: (reason) => crashes.write('Core helper', reason),
  });
  bridgeMedia = bridge.media;
  // The dive computer download over Bluetooth Low Energy: the device choice of Web Bluetooth (bluetooth.cjs).
  setupBluetooth({ ipcMain, log: (text) => console.error('[bluetooth]', text) });
  // The download over a USB serial cable: the system's USB serial ports (usb-ports.cjs).
  setupUsbPorts({ ipcMain, log: (text) => console.error('[usb]', text) });
  // Benthic Bureau bought in the Mac App Store (mas-store.cjs): its StoreKit 2 helper lies next to the app's executable.
  if (process.mas) {
    const { inAppPurchase } = require('electron');
    const helper = path.join(path.dirname(process.execPath), 'benthic-storekit');
    const store = createMasStore({ iap: inAppPurchase, helper: fs.existsSync(helper) ? helperAt(helper) : null, log: (text) => console.error('[store]', text) });
    setupMasStore({ ipcMain, store });
  }
  // The display stays on during a download and while the page asks for it (power.cjs).
  setupPower({ ipcMain, powerSaveBlocker, log: (text) => console.error('[power]', text) });
  // « Seulement sur Wi-Fi ou câble » (task 2026-11-15-202): the connection type, asked of the system here (network.cjs).
  const network = createNetworkMonitor({
    onChange: (cost) => {
      for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('bc:network', cost);
    },
  });
  ipcMain.handle('bc:network', async (_event, op) => {
    try {
      if (op === 'watch') network.watch();
      return { ok: true, value: op === 'refresh' ? await network.refresh() : await network.status() };
    } catch (e) {
      return { ok: true, value: 'unknown' };
    }
  });
  // The maintenance notifications (task 2026-11-19-308): shown at their time while the app runs (notifications.cjs).
  const notifier = createNotifier({
    Notification,
    onClick: (windowId, extra) => {
      const win = BrowserWindow.fromId(windowId);
      if (!win || win.isDestroyed()) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      win.webContents.send('bc:notification-click', extra);
    },
  });
  ipcMain.handle('bc:notifications', (event, notifications) => {
    try {
      const id = event.sender.id;
      notifier.schedule(id, notifications?.notifications);
      if (!event.sender.__bcNotifyWatch) {
        event.sender.__bcNotifyWatch = true;
        event.sender.once('destroyed', () => notifier.forget(id));
      }
      return { ok: true, value: true };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  // Updates of the packages downloaded after a purchase (updates.cjs, task 2026-12-08-558): never in a store package nor in development.
  const updates = setupUpdates({ ipcMain, app, BrowserWindow, log: (text) => console.error('[updates]', text) });
  ipcMain.handle('bc:crash', (_event, op) => {
    if (op === 'clear') crashes.clear();
    if (op === 'deviceInfo') return { ok: true, value: deviceInfo({ dir: app.getPath('userData') }) };
    return { ok: true, value: op === 'pending' ? crashes.pending() : true };
  });
  ipcMain.handle('bc:profileAvailable', (_event, on) => {
    const next = !!on;
    if (next !== profileAvailable) {
      profileAvailable = next;
      rebuildMenu();
    }
    return { ok: true, value: true };
  });
  ipcMain.handle('bc:wideLayout', (_event, on) => {
    const next = !!on;
    if (next !== wideLayout) {
      wideLayout = next;
      rebuildMenu();
    }
    return { ok: true, value: true };
  });
  ipcMain.handle('bc:profileWindow', () => {
    openProfileWindow();
    return { ok: true, value: true };
  });
  // A beta tester's feedback (task 2026-12-11-579): the window as the tester sees it (the page hid its « Signaler » tab
  // first), a JPEG whose long side is at most maxSide pixels.
  ipcMain.handle('bc:capturePage', async (event, options) => {
    try {
      let image = await event.sender.capturePage();
      const { width, height } = image.getSize();
      const maxSide = Math.max(200, Math.min(4000, Number(options?.maxSide) || 1600));
      const scale = Math.min(1, maxSide / Math.max(width, height, 1));
      if (scale < 1) image = image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'good' });
      const size = image.getSize();
      return { ok: true, value: { image: image.toJPEG(85).toString('base64'), width: size.width, height: size.height } };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('bc:settingsWindow', () => {
    openSettingsWindow();
    return { ok: true, value: true };
  });
  // The logbook document of Benthic Bureau (document.cjs, task 2026-12-14-596): nothing of it runs before the interface adopts the
  // logbook, which it does for a Benthic Bureau buyer only (app/src/lib/desktop-access.js `documentMode`).
  const masAccess = createMasAccess({ app, userData: path.join(app.getPath('userData'), 'document'), enabled: !!process.mas });
  documents = createDocuments({
    userData: app.getPath('userData'),
    tempDir: path.join(app.getPath('temp'), 'benthic'),
    newHelper: bridge.newHelper,
    vault: bridge.vault,
    accountLogbook: bridge.hasLogbookAccess,
    forgetAccount: () => bridge.forgetGitAccess({ id: 'main', kind: 'main' }),
    setWindow: (key, open) => windows.setWindow(key, open),
    reload: (key) => windows.reload(key),
    electron: () => ({ dialog, BrowserWindow }),
    documentsFolder: () => app.getPath('documents'),
    mas: masAccess,
    allowHttp: () => !app.isPackaged,
    onProgress: (key, progress) => {
      const win = windows?.all()[0];
      if (win && win.webContents.id === key) win.webContents.send('bc:document-progress', progress);
    },
    log: (text) => console.error('[document]', text),
  });
  documents.boot();
  setupDocumentIpc({ ipcMain, documents, isMain: (event) => windows.isMain(event) });
  app.on('will-quit', () => {
    void documents.stop();
    masAccess.endAll();
  });
  windows = createWindowManager({
    quitting: quitControl,
    startsClosed: () => documents.startsClosed(),
    stageDir: path.join(app.getPath('temp'), 'benthic', 'import'),
    electron: { BrowserWindow, dialog, shell },
    bridge,
    store,
    ipcMain,
    texts: menuTexts,
    userData: app.getPath('userData'),
    platform: process.platform,
    preload: path.join(__dirname, 'preload.cjs'),
    icon: path.join(__dirname, 'resources', 'icon-round.png'),
    entryUrl: devUrl || 'app://benthic/index.html',
    isAppUrl,
    windowState,
    // `--system-title-bar`: a Linux desktop where the window's buttons are missing or misplaced over the page (task 2026-12-14-601).
    systemTitleBar: process.platform === 'linux' && app.commandLine.hasSwitch('system-title-bar'),
    startsDark: () => nativeTheme.shouldUseDarkColors,
    onChange: rebuildMenu,
  });
  // Whether the logbook is open now is what the next start opens.
  // macOS has a menu bar; on Windows and Linux the page draws the menus (task 2026-12-14-601).
  if (process.platform === 'darwin') rebuildMenu();
  else Menu.setApplicationMenu(null);
  // Checks without a screen (desktop/scripts/screenshots.mjs): the menu bar's items, as a file.
  if (devEnv('BC_DUMP_MENU')) {
    const items = (menu) => menu?.items.map((i) => ({ label: i.label, accelerator: i.accelerator ?? '', role: i.role ?? '', type: i.type, submenu: items(i.submenu) }));
    fs.writeFileSync(devEnv('BC_DUMP_MENU'), JSON.stringify(items(Menu.getApplicationMenu()) ?? null, null, 2));
  }
  // « Ouvrir au démarrage » (Réglages): the logbook, or the start screen; a .benthic file given on the command line (or by
  // the system) is offered to the window once it is open.
  for (const arg of process.argv.slice(1)) if (isOpenableFile(arg)) pendingFiles.push(path.resolve(arg));
  try {
    windows.openStartup();
  } catch (e) {
    console.error('[desktop] Opening the window', e.message);
    windows.openMain();
  }
  handingOver = false;
  for (const file of pendingFiles.splice(0)) openRequestedFile(file);
  updates.start();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) windows.openMain();
  });
});

// The two hidden windows of the one-time web-storage hand-over (legacy-migration.cjs) are the only windows for a moment:
// closing them must not quit the app.
let handingOver = false;
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !handingOver) app.quit();
});
