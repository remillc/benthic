// SPDX-License-Identifier: GPL-2.0
'use strict';
const path = require('node:path');
const { fileURLToPath } = require('node:url');
// The desktop app's locks between web content and the main process (security assessment of 6 December 2026,
// findings M2 and M3):
//   - every window stays on the app: a navigation or a redirect away from it is refused (a web link opens in the
//     system browser), and no window opens another;
//   - every IPC message is refused unless it comes from a frame of the app (app://benthic/, the development server,
//     and the one-time hand-over page of the previous origin): a page that got into a window cannot use the bridge;
//   - the PDF window (bridge.cjs, htmlToPdf) loads nothing but its own file and data: URLs.

/**
 * Whether an address belongs to the app.
 * @param {{ devUrl?: string, legacyHosts?: string[] }} [options]
 * @returns {(url: string) => boolean}
 */
function createAppUrlCheck({ devUrl = '', legacyHosts = [] } = {}) {
  const prefixes = ['app://benthic/', ...legacyHosts.map((h) => `app://${h}/`)];
  if (devUrl) prefixes.push(new URL(devUrl).origin + '/');
  return (url) => typeof url === 'string' && prefixes.some((p) => url.startsWith(p));
}

/**
 * Keeps a window on the app. `openExternal` receives the http(s) addresses the page tried to reach.
 * @param {any} webContents
 * @param {{ isAppUrl: (url: string) => boolean, openExternal?: (url: string) => void }} options
 */
function lockNavigation(webContents, { isAppUrl, openExternal }) {
  const away = (/** @type {any} */ e, /** @type {string} */ url) => {
    if (isAppUrl(url)) return;
    e.preventDefault();
    if (openExternal && /^https?:/.test(url)) openExternal(url);
  };
  webContents.on('will-navigate', away);
  webContents.on('will-redirect', (/** @type {any} */ e, /** @type {string} */ url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  webContents.setWindowOpenHandler(({ url }) => {
    if (openExternal && /^https?:/.test(url)) openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * Whether an IPC event comes from a frame of the app.
 * @param {any} event
 * @param {(url: string) => boolean} isAppUrl
 */
function fromApp(event, isAppUrl) {
  let url = '';
  try {
    url = event?.senderFrame?.url ?? '';
  } catch {
    url = ''; // a frame already gone
  }
  return isAppUrl(url);
}

/**
 * Wraps ipcMain once, before any handler is registered: a message from a frame that is not the app's is refused
 * (handle: the call rejects; on: no answer, sendSync gets null).
 * @param {any} ipcMain
 * @param {(url: string) => boolean} isAppUrl
 * @param {(text: string) => void} [log]
 */
function guardIpc(ipcMain, isAppUrl, log = () => {}) {
  if (ipcMain.bcGuarded) return;
  ipcMain.bcGuarded = true;
  const refuse = (/** @type {string} */ channel, /** @type {any} */ event) => {
    let url = '';
    try {
      url = String(event?.senderFrame?.url ?? '');
    } catch {}
    log(`IPC ${channel} refused from ${url.slice(0, 80) || 'an unknown frame'}`);
  };
  for (const name of ['handle', 'handleOnce']) {
    const original = ipcMain[name].bind(ipcMain);
    ipcMain[name] = (/** @type {string} */ channel, /** @type {Function} */ listener) =>
      original(channel, (/** @type {any} */ event, /** @type {any[]} */ ...args) => {
        if (!fromApp(event, isAppUrl)) {
          refuse(channel, event);
          throw new Error('FORBIDDEN: not the app');
        }
        return listener(event, ...args);
      });
  }
  for (const name of ['on', 'once']) {
    const original = ipcMain[name].bind(ipcMain);
    ipcMain[name] = (/** @type {string} */ channel, /** @type {Function} */ listener) =>
      original(channel, (/** @type {any} */ event, /** @type {any[]} */ ...args) => {
        if (!fromApp(event, isAppUrl)) {
          refuse(channel, event);
          if (event) event.returnValue = null;
          return;
        }
        return listener(event, ...args);
      });
  }
}

/** A file path as compared here: resolved, and without case on Windows. @param {string} file */
const pathKey = (file) => (process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file));

/**
 * Whether a request of the PDF window may load: data: URLs, and the files allowed (compared as paths, whatever the
 * URL's encoding).
 * @param {string} url
 * @param {Set<string>} allowed path keys
 */
function pdfRequestAllowed(url, allowed) {
  if (url.startsWith('data:')) return true;
  if (!url.startsWith('file:')) return false;
  try {
    return allowed.has(pathKey(fileURLToPath(url)));
  } catch {
    return false;
  }
}

/**
 * The PDF window's session: only the page's own file and data: URLs load (no file: iframe, no network).
 * @param {any} session an Electron session of its own (session.fromPartition)
 * @returns {{ allow: (file: string) => () => void }} allow(file) until the returned function is called
 */
function lockPdfSession(session) {
  /** @type {Set<string>} */
  const allowed = new Set();
  session.webRequest.onBeforeRequest((/** @type {any} */ details, /** @type {Function} */ callback) => {
    callback({ cancel: !pdfRequestAllowed(String(details.url), allowed) });
  });
  return {
    allow(file) {
      const key = pathKey(file);
      allowed.add(key);
      return () => allowed.delete(key);
    },
  };
}

module.exports = { createAppUrlCheck, lockNavigation, guardIpc, fromApp, lockPdfSession, pdfRequestAllowed };
