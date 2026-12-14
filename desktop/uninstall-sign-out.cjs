// SPDX-License-Identifier: GPL-2.0
// Signing this device out when the diver uninstalls the app (to-do #369). The Windows uninstaller (nsis/uninstall.nsh)
// runs the installed program once, before its files are removed, with the private switch below. The program has no
// window: it ends the Benthic server's session of this device (the same call as « Se déconnecter »,
// POST /v1/auth/sign-out, which also drops the push tokens of that session), deletes the stored credentials, and exits.
//
// It does one thing only: it never opens a window, never reads or deletes the logbook, and never takes the single-instance
// lock (a running instance is not told). Offline, a refusing server or a session already ended change nothing for the
// diver: the local credentials are removed all the same, and the whole run is bounded (`LIMIT_MS`).
//
// What is removed is what the app's own sign-out removes: the server session (server-session.bin), the logbook's git
// access (git-remote.bin) and its Subsurface cloud account (cloud-account.bin). The device's data key (data-key.bin)
// stays, as after « Se déconnecter »; it is deleted with the data when the diver chooses to delete them.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** The switch the uninstaller passes. Nothing else is read from the command line. */
const SWITCH = '--benthic-uninstall-sign-out';
/** The credentials files signed out (bridge.cjs, CREDENTIAL_FILES). */
const FILES = ['server-session.bin', 'git-remote.bin', 'cloud-account.bin'];
/** The longest the call to the server may take. */
const CALL_LIMIT_MS = 4000;
/** The longest the whole run may take, whatever happens (safeStorage, the network): then the process exits. */
const LIMIT_MS = 8000;

/** @param {string[]} argv the process's arguments @returns {boolean} */
function requested(argv) {
  return argv.slice(1).includes(SWITCH);
}

/**
 * An address the app may call: https, or http to this machine for a development run only.
 * @param {string} text @param {boolean} packaged @returns {string} the address without a trailing slash, or ''
 */
function allowedServer(text, packaged) {
  try {
    const url = new URL(String(text ?? '').trim());
    if (url.username || url.password) return '';
    const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !packaged;
    if (url.protocol !== 'https:' && !local) return '';
    return url.origin;
  } catch {
    return '';
  }
}

/**
 * The server's address as the build recorded it (desktop/scripts/prepare.cjs writes server-url.json in the resources).
 * @param {string} resources @param {boolean} packaged @param {string} [override] a development run's own address
 */
function readServerUrl(resources, packaged, override = '') {
  if (override) return allowedServer(override, packaged);
  try {
    return allowedServer(JSON.parse(fs.readFileSync(path.join(resources, 'server-url.json'), 'utf8')).url, packaged);
  } catch {
    return '';
  }
}

/**
 * Ends this device's server session, then removes the stored credentials. Never throws, never logs a token.
 * @param {{
 *   userData: string,
 *   serverUrl: string,
 *   decrypt: (bytes: Buffer) => string,
 *   fetch: typeof fetch,
 *   callLimitMs?: number,
 * }} deps
 * @returns {Promise<{ token: boolean, ended: boolean }>} whether a session was found, and whether the server confirmed
 */
async function signOutThisDevice({ userData, serverUrl, decrypt, fetch: doFetch, callLimitMs = CALL_LIMIT_MS }) {
  let token = '';
  try {
    const file = path.join(userData, 'server-session.bin');
    if (fs.existsSync(file)) {
      const value = JSON.parse(decrypt(fs.readFileSync(file)));
      if (typeof value?.sessionToken === 'string') token = value.sessionToken;
    }
  } catch {
    // A key that cannot decrypt (another user, a restore): no token to end, the files are still removed.
  }
  let ended = false;
  if (token && serverUrl) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), callLimitMs);
    try {
      const answer = await doFetch(`${serverUrl}/v1/auth/sign-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'Benthic' },
        signal: abort.signal,
      });
      ended = answer.ok;
    } catch {
      // Offline or no answer: the session expires on the server; it is listed until then.
    } finally {
      clearTimeout(timer);
    }
  }
  for (const name of FILES) {
    for (const suffix of ['', '.tmp']) {
      try {
        fs.rmSync(path.join(userData, name + suffix), { force: true });
      } catch {
        // Nothing more can be done for a file that cannot be removed.
      }
    }
  }
  return { token: token !== '', ended };
}

/**
 * Runs the sign-out in Electron's main process and exits: no window, exit code 0 whatever happens (the uninstaller goes on).
 * @param {{ app: import('electron').App, safeStorage: import('electron').SafeStorage, net: import('electron').Net, resources: string, devServer?: string }} options
 */
function runAndExit({ app, safeStorage, net, resources, devServer = '' }) {
  const hard = setTimeout(() => app.exit(0), LIMIT_MS);
  hard.unref?.();
  app
    .whenReady()
    .then(() =>
      signOutThisDevice({
        userData: app.getPath('userData'),
        serverUrl: readServerUrl(resources, app.isPackaged, devServer),
        decrypt: (bytes) => safeStorage.decryptString(bytes),
        fetch: (url, init) => net.fetch(url, init),
      }),
    )
    .catch(() => {})
    .finally(() => app.exit(0));
}

module.exports = { SWITCH, FILES, requested, allowedServer, readServerUrl, signOutThisDevice, runAndExit };
