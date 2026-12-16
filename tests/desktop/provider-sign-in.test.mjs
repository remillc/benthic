// SPDX-License-Identifier: GPL-2.0
// « Continuer avec Google » and « Continuer avec Apple » on the desktop (desktop/provider-sign-in.cjs), against a fake browser
// and a fake token endpoint: the pages opened, the loopback return, PKCE, the state check, and the answers of the contract.
// Run: node --test tests/desktop/provider-sign-in.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createProviderSignIn, setupProviderSignIn, loadSignInClient } = require('../../desktop/provider-sign-in.cjs');

const NONCE = 'n'.repeat(8) + 'abcdef0123456789';
const b64u = (/** @type {any} */ x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const idToken = b64u({ alg: 'RS256' }) + '.' + b64u({ email: 'ana@example.org', name: 'Ana Lima' }) + '.sig';

/** A browser that follows the sign-in page's redirect to the loopback address, as the provider's page would. */
function browser(/** @type {(page: URL) => Promise<void>} */ visit) {
  /** @type {URL[]} */
  const opened = [];
  return { opened, openExternal: async (/** @type {string} */ url) => { const page = new URL(url); opened.push(page); void visit(page).catch(() => {}); } };
}

function tokenEndpoint(/** @type {any} */ answer = { id_token: idToken }, status = 200) {
  /** @type {any[]} */
  const calls = [];
  return { calls, fetchImpl: async (/** @type {string} */ url, /** @type {any} */ init) => { calls.push({ url, form: new URLSearchParams(init.body) }); return new Response(JSON.stringify(answer), { status }); } };
}

const client = () => ({ clientId: 'desk.apps.googleusercontent.com', clientSecret: 'shh' });

test('Google: PKCE and state go to the page, the code is exchanged with the verifier, the ID token comes back', async () => {
  const token = tokenEndpoint();
  const b = browser(async (page) => {
    const back = new URL(page.searchParams.get('redirect_uri') ?? '');
    back.searchParams.set('code', 'code-1');
    back.searchParams.set('state', page.searchParams.get('state') ?? '');
    assert.equal((await fetch(back)).status, 200);
  });
  const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: client, fetchImpl: token.fetchImpl, endpoints: { googleAuth: 'https://auth.test/o', googleToken: 'https://auth.test/token' } });
  const answer = await signIn.google({ nonce: NONCE });
  assert.deepEqual(answer, { action: 'done', idToken, email: 'ana@example.org', name: 'Ana Lima' });
  const page = b.opened[0];
  assert.equal(page.origin + page.pathname, 'https://auth.test/o');
  assert.equal(page.searchParams.get('client_id'), 'desk.apps.googleusercontent.com');
  assert.equal(page.searchParams.get('nonce'), NONCE);
  assert.equal(page.searchParams.get('scope'), 'openid email profile');
  assert.equal(page.searchParams.get('code_challenge_method'), 'S256');
  assert.match(page.searchParams.get('redirect_uri') ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
  const form = token.calls[0].form;
  assert.equal(token.calls[0].url, 'https://auth.test/token');
  assert.equal(form.get('code'), 'code-1');
  assert.equal(form.get('client_secret'), 'shh');
  assert.equal(form.get('redirect_uri'), page.searchParams.get('redirect_uri'));
  assert.equal(crypto.createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url'), page.searchParams.get('code_challenge'));
});

test('Google: a request with another state is refused and ignored, the right one still signs in', async () => {
  const token = tokenEndpoint();
  /** @type {number[]} */
  const statuses = [];
  const b = browser(async (page) => {
    const back = new URL(page.searchParams.get('redirect_uri') ?? '');
    back.searchParams.set('code', 'evil');
    back.searchParams.set('state', 'wrong');
    statuses.push((await fetch(back)).status);
    back.searchParams.set('code', 'good');
    back.searchParams.set('state', page.searchParams.get('state') ?? '');
    statuses.push((await fetch(back)).status);
  });
  const answer = await createProviderSignIn({ openExternal: b.openExternal, googleClient: client, fetchImpl: token.fetchImpl }).google({ nonce: NONCE });
  assert.equal(answer.action, 'done');
  for (let i = 0; i < 50 && statuses.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(statuses, [400, 200]);
  assert.equal(token.calls[0].form.get('code'), 'good');
});

test('Google: a refusal at the page is cancelled, an error is failed, a refused exchange is failed', async () => {
  const run = async (/** @type {Record<string, string>} */ params, /** @type {any} */ endpoint = tokenEndpoint()) => {
    const b = browser(async (page) => {
      const back = new URL(page.searchParams.get('redirect_uri') ?? '');
      back.searchParams.set('state', page.searchParams.get('state') ?? '');
      for (const [k, v] of Object.entries(params)) back.searchParams.set(k, v);
      await fetch(back);
    });
    return createProviderSignIn({ openExternal: b.openExternal, googleClient: client, fetchImpl: endpoint.fetchImpl }).google({ nonce: NONCE });
  };
  assert.deepEqual(await run({ error: 'access_denied' }), { action: 'cancelled' });
  assert.deepEqual(await run({ error: 'server_error' }), { action: 'failed', message: 'server_error' });
  assert.equal((await run({ code: 'c' }, tokenEndpoint({}, 400))).action, 'failed');
  assert.equal((await run({ code: 'c' }, tokenEndpoint({ access_token: 'x' }))).action, 'failed');
});

test('Google: no client in the file is unavailable and opens nothing; a short nonce is refused', async () => {
  const b = browser(async () => {});
  const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: () => null });
  assert.deepEqual(await signIn.google({ nonce: NONCE }), { action: 'unavailable' });
  assert.equal(b.opened.length, 0);
  await assert.rejects(signIn.google({ nonce: 'short' }), /BAD_ARGUMENT/);
});

test('Google: a sign-in nobody answers ends as cancelled, and a new one ends the one before', async () => {
  const b = browser(async () => {});
  const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: client, timeoutMs: 80 });
  assert.deepEqual(await signIn.google({ nonce: NONCE }), { action: 'cancelled' });
  const slow = createProviderSignIn({ openExternal: b.openExternal, googleClient: client, timeoutMs: 5000 });
  const first = slow.google({ nonce: NONCE });
  await new Promise((r) => setTimeout(r, 50));
  slow.cancel();
  assert.deepEqual(await first, { action: 'cancelled' });
});

test('Google: a browser that does not open is failed', async () => {
  const signIn = createProviderSignIn({ openExternal: async () => { throw new Error('no browser'); }, googleClient: client });
  assert.deepEqual(await signIn.google({ nonce: NONCE }), { action: 'failed', message: 'no browser' });
});

const SERVICES = 'app.benthicdivelog.web';
const CALLBACK = 'https://api.example.org/v1/auth/apple/callback';

test('Apple: the page asks for form_post to the server, with a state that names the loopback port; the answer comes back by it', async () => {
  const b = browser(async (page) => {
    const state = page.searchParams.get('state') ?? '';
    const port = /^lb(\d+)\./.exec(state)?.[1];
    // What the server's return page does: on to the app's loopback address.
    const back = new URL(`http://127.0.0.1:${port}/apple`);
    back.search = new URLSearchParams({ state, id_token: 'a.b.c', code: 'ac-1', user: JSON.stringify({ name: { firstName: 'Ana', lastName: 'Lima' }, email: 'ana@example.org' }) }).toString();
    assert.equal((await fetch(back)).status, 200);
  });
  const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: () => null, endpoints: { appleAuth: 'https://apple.test/authorize' } });
  const answer = await signIn.apple({ nonceHash: 'h'.repeat(64), servicesId: SERVICES, callbackUrl: CALLBACK });
  assert.deepEqual(answer, { action: 'done', identityToken: 'a.b.c', authorizationCode: 'ac-1', email: 'ana@example.org', givenName: 'Ana', familyName: 'Lima' });
  const page = b.opened[0];
  assert.equal(page.origin + page.pathname, 'https://apple.test/authorize');
  assert.equal(page.searchParams.get('response_mode'), 'form_post');
  assert.equal(page.searchParams.get('response_type'), 'code id_token');
  assert.equal(page.searchParams.get('client_id'), SERVICES);
  assert.equal(page.searchParams.get('redirect_uri'), CALLBACK);
  assert.equal(page.searchParams.get('nonce'), 'h'.repeat(64));
  assert.equal(page.searchParams.get('scope'), 'name email');
  assert.match(page.searchParams.get('state') ?? '', /^lb\d{4,5}\.[A-Za-z0-9_-]{16,}$/);
});

test('Apple: the name is optional, a cancelled page is cancelled, an error is failed, no Services ID is unavailable', async () => {
  const run = async (/** @type {Record<string, string>} */ params, /** @type {any} */ options = { servicesId: SERVICES, callbackUrl: CALLBACK }) => {
    const b = browser(async (page) => {
      const state = page.searchParams.get('state') ?? '';
      const back = new URL(`http://127.0.0.1:${/^lb(\d+)\./.exec(state)?.[1]}/apple`);
      back.search = new URLSearchParams({ state, ...params }).toString();
      await fetch(back);
    });
    const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: () => null });
    return { answer: await signIn.apple({ nonceHash: 'h', ...options }), opened: b.opened.length };
  };
  assert.deepEqual((await run({ id_token: 'a.b.c', user: 'not json' })).answer, { action: 'done', identityToken: 'a.b.c', authorizationCode: '', email: '', givenName: '', familyName: '' });
  assert.deepEqual((await run({ error: 'user_cancelled_authorize' })).answer, { action: 'cancelled' });
  assert.deepEqual((await run({ error: 'invalid_request' })).answer, { action: 'failed', message: 'invalid_request' });
  assert.equal((await run({})).answer.action, 'failed');
  assert.deepEqual(await run({}, { servicesId: '', callbackUrl: CALLBACK }), { answer: { action: 'unavailable' }, opened: 0 });
  assert.deepEqual(await run({}, { servicesId: SERVICES, callbackUrl: 'http://api.example.org/cb' }), { answer: { action: 'unavailable' }, opened: 0 });
});

test('the loopback server answers nothing else than its path, and goes with the sign-in', async () => {
  /** @type {URL|null} */
  let loopback = null;
  const b = browser(async (page) => {
    loopback = new URL(page.searchParams.get('redirect_uri') ?? '');
  });
  const signIn = createProviderSignIn({ openExternal: b.openExternal, googleClient: client, timeoutMs: 300 });
  const pending = signIn.google({ nonce: NONCE });
  await new Promise((r) => setTimeout(r, 100));
  const url = /** @type {any} */ (loopback);
  assert.equal((await fetch(new URL('/other', url))).status, 404);
  assert.equal((await fetch(url, { method: 'POST' })).status, 404);
  assert.deepEqual(await pending, { action: 'cancelled' });
  await assert.rejects(fetch(url), 'the listener is closed once the sign-in ended');
});

test('the client of oauth-clients.local.json: googleSignIn, never the clouds\' own', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'signin-'));
  const file = path.join(dir, 'oauth-clients.local.json');
  assert.equal(loadSignInClient(file), null);
  fs.writeFileSync(file, JSON.stringify({ google: { clientId: 'drive', clientSecret: 's' } }));
  assert.equal(loadSignInClient(file), null);
  fs.writeFileSync(file, JSON.stringify({ google: { clientId: 'drive' }, googleSignIn: { clientId: ' desk.apps.googleusercontent.com ', clientSecret: 'shh' } }));
  assert.deepEqual(loadSignInClient(file), { clientId: 'desk.apps.googleusercontent.com', clientSecret: 'shh' });
  fs.writeFileSync(file, '{ not json');
  assert.equal(loadSignInClient(file), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the window\'s door: bc:signin answers { ok, value } and an unknown sign-in is an error', async () => {
  /** @type {Record<string, Function>} */
  const handlers = {};
  const signIn = createProviderSignIn({ openExternal: async () => {}, googleClient: () => null });
  setupProviderSignIn({ ipcMain: { handle: (/** @type {string} */ channel, /** @type {Function} */ fn) => { handlers[channel] = fn; } }, signIn });
  assert.deepEqual(await handlers['bc:signin']({}, 'google', { nonce: NONCE }), { ok: true, value: { action: 'unavailable' } });
  assert.deepEqual(await handlers['bc:signin']({}, 'apple', { nonceHash: 'h' }), { ok: true, value: { action: 'unavailable' } });
  assert.equal((await handlers['bc:signin']({}, 'google', { nonce: 'x' })).code, 'BAD_ARGUMENT');
  assert.equal((await handlers['bc:signin']({}, 'other', {})).ok, false);
});
