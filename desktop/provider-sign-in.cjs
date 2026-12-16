// SPDX-License-Identifier: GPL-2.0
// « Continuer avec Google » and « Continuer avec Apple » on the desktop app. Node only, no Electron: the browser and the
// network are passed in, so tests/desktop/provider-sign-in.test.mjs runs it against fakes.
//
//   Google  the installed-app flow: the system browser opens Google's page, Google redirects to a loopback address this
//           module listens on (http://127.0.0.1:<free port>), the code is exchanged with the PKCE verifier for an ID token.
//           The client (id, and the "secret" Google gives a desktop client, which is not confidential) is read from
//           desktop/oauth-clients.local.json, key `googleSignIn`: { "googleSignIn": { "clientId": "...", "clientSecret": "..." } }.
//   Apple   the web flow: the system browser opens Apple's page with the Services ID; Apple posts its answer to the Benthic
//           server (callbackUrl, the Services ID's return URL), whose page sends the browser on to this module's loopback
//           address; the `state` it carries names that port (`lb<port>.<random>`, benthic-server docs/sign-in-with-apple.md).
// Both answer what the plugin's contract says (plugins/benthic-core/core-api.js, googleSignIn and appleSignIn): {action:
// 'cancelled'|'unavailable'}, {action: 'failed', message} or {action: 'done', ...}. Nothing is kept here, and no id token,
// code or key is logged. The Benthic server checks the tokens; the raw nonce never leaves the app.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');

const GOOGLE = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' };
const APPLE_AUTH = 'https://appleid.apple.com/auth/authorize';
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 30 * 1000;
/** How long the loopback listener stays once the browser's answer came: the time for the browser to read its page. */
const CLOSE_GRACE_MS = 2000;

const base64url = (/** @type {Buffer} */ buffer) => buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (/** @type {number} */ bytes) => base64url(crypto.randomBytes(bytes));

/** PKCE (RFC 7636): a random verifier and its S256 challenge. */
function pkcePair() {
  const verifier = random(64);
  return { verifier, challenge: base64url(crypto.createHash('sha256').update(verifier).digest()) };
}

/**
 * The Google sign-in client of the file; null when it has none. The values are never logged.
 * @param {string} file
 * @returns {{ clientId: string, clientSecret: string } | null}
 */
function loadSignInClient(file) {
  try {
    const entry = JSON.parse(fs.readFileSync(file, 'utf8'))?.googleSignIn;
    const clientId = typeof entry?.clientId === 'string' ? entry.clientId.trim() : '';
    return clientId ? { clientId, clientSecret: typeof entry.clientSecret === 'string' ? entry.clientSecret : '' } : null;
  } catch {
    return null;
  }
}

/** The claims of a JWT's payload, for display only (the server is the one that checks the token). @param {string} jwt */
function claimsOf(jwt) {
  try {
    return JSON.parse(Buffer.from(String(jwt).split('.')[1] ?? '', 'base64url').toString('utf8')) || {};
  } catch {
    return {};
  }
}

/** The page the browser shows once the answer reached the app. @param {boolean} ok */
function donePage(ok) {
  const title = ok ? 'Signed in' : 'Sign-in failed';
  const text = ok ? 'You can close this tab and go back to Benthic.' : 'Go back to Benthic and try again.';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:sans-serif;max-width:32em;margin:4em auto;padding:0 1em"><h1>${title}</h1><p>${text}</p></body></html>`;
}

/**
 * @param {object} options
 * @param {(url: string) => any} options.openExternal opens a page in the system browser
 * @param {() => { clientId: string, clientSecret: string } | null} options.googleClient the Google client of oauth-clients.local.json
 * @param {typeof fetch} [options.fetchImpl]
 * @param {{ googleAuth?: string, googleToken?: string, appleAuth?: string }} [options.endpoints] replaces the providers' addresses (tests)
 * @param {number} [options.timeoutMs]
 * @param {(text: string) => void} [options.log]
 */
function createProviderSignIn({ openExternal, googleClient, fetchImpl = fetch, endpoints = {}, timeoutMs = SIGN_IN_TIMEOUT_MS, log = () => {} }) {
  /** The sign-in waiting for the browser; a new one ends it. @type {{ cancel: () => void } | null} */
  let waiting = null;

  /**
   * Listens on the loopback address for the browser's return, once. Resolves as soon as it listens. A request is taken only
   * when its `state` is the one given to `expect`; anything else (another page of the machine reaching this port) is
   * answered « failed » and ignored. `result` rejects with 'cancelled' when cancelled or timed out.
   * @param {{ path: string }} options
   */
  function listen({ path }) {
    return new Promise((resolveListening, rejectListening) => {
      /** @type {(q: URLSearchParams) => void} */
      let resolveQuery = () => {};
      /** @type {(e: Error) => void} */
      let rejectQuery = () => {};
      /** @type {Promise<URLSearchParams>} */
      const result = new Promise((resolve, reject) => {
        resolveQuery = resolve;
        rejectQuery = reject;
      });
      result.catch(() => {});
      let wanted = '';
      const server = http.createServer((request, response) => {
        const url = new URL(request.url || '/', 'http://127.0.0.1');
        if (request.method !== 'GET' || url.pathname !== path) {
          response.writeHead(404).end();
          return;
        }
        const ok = !!wanted && url.searchParams.get('state') === wanted;
        response.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).end(donePage(ok));
        if (ok) {
          wanted = '';
          resolveQuery(url.searchParams);
        }
      });
      const timer = setTimeout(() => rejectQuery(new Error('cancelled')), timeoutMs);
      // `close(true)` once the answer came: the listener stays a moment, so that the browser reads its « Signed in » page
      // (closing at once reset the connection under it, and the browser showed an error instead). Nothing more is taken: the
      // state was used. A cancelled or timed-out wait closes at once.
      const close = (/** @type {boolean} */ answered = false) => {
        clearTimeout(timer);
        const end = () => {
          server.close();
          server.closeAllConnections?.();
        };
        if (answered) setTimeout(end, CLOSE_GRACE_MS).unref();
        else end();
      };
      server.once('error', rejectListening);
      server.listen(0, '127.0.0.1', () => {
        const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
        const cancel = () => {
          close();
          rejectQuery(new Error('cancelled'));
        };
        resolveListening({ port, result, close, cancel, expect: (/** @type {string} */ state) => { wanted = state; } });
      });
    });
  }

  /**
   * Opens `page`, waits for the browser's return and gives its query; null when the wait was cancelled or timed out.
   * @param {{ cancel: () => void, close: (answered?: boolean) => void, result: Promise<URLSearchParams> }} listener @param {string} page
   */
  async function browserReturn(listener, page) {
    waiting?.cancel();
    waiting = { cancel: listener.cancel };
    let answered = false;
    try {
      await openExternal(page);
      const query = await listener.result;
      answered = true;
      return query;
    } catch (e) {
      if (/** @type {any} */ (e)?.message === 'cancelled') return null;
      throw e;
    } finally {
      listener.close(answered);
      waiting = null;
    }
  }

  /** @param {string} url @param {Record<string, string>} form */
  async function postForm(url, form) {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return /** @type {any} */ (await response.json());
  }

  /** @param {{ nonce?: string }} options */
  async function google(options) {
    const nonce = typeof options?.nonce === 'string' ? options.nonce : '';
    if (nonce.length < 16) throw Object.assign(new Error('BAD_ARGUMENT: nonce is required'), { code: 'BAD_ARGUMENT' });
    const client = googleClient();
    if (!client) return { action: 'unavailable' };
    try {
      const { verifier, challenge } = pkcePair();
      const state = random(24);
      const listener = await listen({ path: '/' });
      listener.expect(state);
      const redirectUri = `http://127.0.0.1:${listener.port}`;
      const query = new URLSearchParams({
        client_id: client.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      log('Opening the Google sign-in page');
      const back = await browserReturn(listener, `${endpoints.googleAuth || GOOGLE.auth}?${query}`);
      if (!back) return { action: 'cancelled' };
      const code = back.get('code');
      if (back.get('error') === 'access_denied') return { action: 'cancelled' };
      if (!code) return { action: 'failed', message: back.get('error') || 'SIGN_IN_DENIED' };
      const json = await postForm(endpoints.googleToken || GOOGLE.token, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: client.clientId,
        ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
        code_verifier: verifier,
      });
      if (typeof json.id_token !== 'string' || !json.id_token) return { action: 'failed', message: 'No ID token' };
      const claims = claimsOf(json.id_token);
      return { action: 'done', idToken: json.id_token, email: String(claims.email ?? ''), name: String(claims.name ?? '') };
    } catch (e) {
      log(`The Google sign-in failed: ${/** @type {any} */ (e)?.message ?? e}`);
      return { action: 'failed', message: String(/** @type {any} */ (e)?.message ?? e) };
    }
  }

  /** @param {{ nonceHash?: string, servicesId?: string, callbackUrl?: string }} options */
  async function apple(options) {
    const nonceHash = typeof options?.nonceHash === 'string' ? options.nonceHash : '';
    if (!nonceHash) throw Object.assign(new Error('BAD_ARGUMENT: nonceHash is required'), { code: 'BAD_ARGUMENT' });
    const servicesId = typeof options.servicesId === 'string' ? options.servicesId.trim() : '';
    const callbackUrl = typeof options.callbackUrl === 'string' ? options.callbackUrl.trim() : '';
    if (!servicesId || !/^https:\/\//.test(callbackUrl)) return { action: 'unavailable' };
    try {
      const listener = await listen({ path: '/apple' });
      const state = `lb${listener.port}.${random(24)}`;
      listener.expect(state);
      const query = new URLSearchParams({
        response_type: 'code id_token',
        response_mode: 'form_post',
        client_id: servicesId,
        redirect_uri: callbackUrl,
        scope: 'name email',
        state,
        nonce: nonceHash,
      });
      log('Opening the Apple sign-in page');
      const back = await browserReturn(listener, `${endpoints.appleAuth || APPLE_AUTH}?${query}`);
      if (!back) return { action: 'cancelled' };
      const error = back.get('error');
      if (error === 'user_cancelled_authorize') return { action: 'cancelled' };
      const identityToken = back.get('id_token');
      if (error || !identityToken) return { action: 'failed', message: error || 'SIGN_IN_DENIED' };
      // Apple gives the name, once, as {"name":{"firstName","lastName"},"email"}.
      let user = /** @type {any} */ ({});
      try {
        user = JSON.parse(back.get('user') || '{}') || {};
      } catch {
        // A name that cannot be read is no reason to refuse the sign-in.
      }
      return {
        action: 'done',
        identityToken,
        authorizationCode: back.get('code') || '',
        email: String(user.email ?? ''),
        givenName: String(user.name?.firstName ?? ''),
        familyName: String(user.name?.lastName ?? ''),
      };
    } catch (e) {
      log(`The Apple sign-in failed: ${/** @type {any} */ (e)?.message ?? e}`);
      return { action: 'failed', message: String(/** @type {any} */ (e)?.message ?? e) };
    }
  }

  return { google, apple, cancel: () => waiting?.cancel() };
}

/**
 * The window's door to it: `bc:signin` (op 'google' or 'apple', options).
 * @param {{ ipcMain: any, signIn: ReturnType<typeof createProviderSignIn> }} options
 */
function setupProviderSignIn({ ipcMain, signIn }) {
  ipcMain.handle('bc:signin', async (_event, op, options) => {
    try {
      if (op === 'google') return { ok: true, value: await signIn.google(options) };
      if (op === 'apple') return { ok: true, value: await signIn.apple(options) };
      return { ok: false, error: 'BAD_ARGUMENT: unknown sign-in' };
    } catch (e) {
      return { ok: false, error: String(/** @type {any} */ (e)?.message ?? e), ...(/** @type {any} */ (e)?.code ? { code: /** @type {any} */ (e).code } : {}) };
    }
  });
  return signIn;
}

module.exports = { createProviderSignIn, setupProviderSignIn, loadSignInClient, pkcePair };
