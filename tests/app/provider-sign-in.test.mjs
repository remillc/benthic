// « Continuer avec Google » and « Continuer avec Apple »: the nonce and the answers of the plugin (signInWithGoogle), the bridge
// each platform gets and the ids it needs (lib/provider-config.js), the server call, and the plugin's contract on every side.
// Run: node --test tests/app/provider-sign-in.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signInWithApple, signInWithGoogle } from '../../app/src/lib/benthic-plus-billing.js';
import { APPLE_CALLBACK_PATH, APPLE_SERVICES_ID, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, appleBridge, googleBridge, providerConfig, signInPlatform } from '../../app/src/lib/provider-config.js';
import { createServerApi } from '../../app/src/lib/server-api.js';

const source = (/** @type {string} */ path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const none = { googleWebClientId: '', googleIosClientId: '', appleServicesId: '' };
const all = { googleWebClientId: 'web.apps.googleusercontent.com', googleIosClientId: 'ios.apps.googleusercontent.com', appleServicesId: 'app.benthicdivelog.web' };

test('Google: a fresh nonce goes to the plugin, the ID token and the raw nonce come back for the server', async () => {
  /** @type {any[]} */
  const asked = [];
  const done = await signInWithGoogle(async (o) => {
    asked.push(o);
    return { action: 'done', idToken: 'g.id.token', email: 'a@example.org', name: ' Ana Lima ' };
  });
  assert.equal(done.status, 'signedIn');
  if (done.status !== 'signedIn') return;
  assert.match(done.nonce ?? '', /^[0-9a-f]{64}$/);
  assert.deepEqual(asked, [{ nonce: done.nonce }]);
  assert.deepEqual({ ...done, nonce: '' }, { status: 'signedIn', idToken: 'g.id.token', nonce: '', name: 'Ana Lima' });
  const nameless = await signInWithGoogle(async () => ({ action: 'done', idToken: 't', email: '', name: '' }));
  assert.ok(nameless.status === 'signedIn' && !('name' in nameless));
  assert.deepEqual(await signInWithGoogle(async () => ({ action: 'cancelled' })), { status: 'cancelled' });
  assert.deepEqual(await signInWithGoogle(async () => ({ action: 'unavailable' })), { status: 'unavailable' });
  assert.deepEqual(await signInWithGoogle(async () => ({ action: 'failed', message: 'x' })), { status: 'failed' });
  assert.deepEqual(await signInWithGoogle(async () => ({ action: 'done', idToken: '', email: '', name: '' })), { status: 'failed' });
  assert.deepEqual(await signInWithGoogle(async () => { throw new Error('no activity'); }), { status: 'failed' });
  assert.deepEqual(await signInWithGoogle(), { status: 'unavailable' });
  const nonces = new Set();
  for (let i = 0; i < 3; i++) {
    const r = await signInWithGoogle(async () => ({ action: 'done', idToken: 't', email: '', name: '' }));
    if (r.status === 'signedIn') nonces.add(r.nonce);
  }
  assert.equal(nonces.size, 3);
});

test("the server's nonce (benthic-server assessment F2, F3): asked first, sent to the provider, back for the server", async () => {
  const issued = 'a'.repeat(64);
  /** @type {any[]} */
  const asked = [];
  const google = await signInWithGoogle(async (o) => { asked.push(o); return { action: 'done', idToken: 't', email: '', name: '' }; }, async () => issued);
  assert.ok(google.status === 'signedIn' && google.nonce === issued);
  assert.deepEqual(asked, [{ nonce: issued }]);
  const apple = await signInWithApple(async (o) => { asked.push(o); return { action: 'done', identityToken: 't', authorizationCode: 'c', email: '', givenName: '', familyName: '' }; }, async () => issued);
  assert.ok(apple.status === 'signedIn' && apple.nonce === issued);
  assert.equal(asked[1].nonceHash, 'ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb');   // SHA-256 of 64 « a »
  // An older server (null): the app makes its own nonce, as before.
  const own = await signInWithGoogle(async () => ({ action: 'done', idToken: 't', email: '', name: '' }), async () => null);
  assert.ok(own.status === 'signedIn' && /^[0-9a-f]{64}$/.test(own.nonce ?? '') && own.nonce !== issued);
  // The server cannot be asked: the sign-in fails, and the provider is never opened.
  let opened = false;
  const down = async () => { throw new Error('UNREACHABLE'); };
  assert.deepEqual(await signInWithGoogle(async () => { opened = true; return { action: 'cancelled' }; }, down), { status: 'failed' });
  assert.deepEqual(await signInWithApple(async () => { opened = true; return { action: 'cancelled' }; }, down), { status: 'failed' });
  assert.equal(opened, false);
  // No bridge: nothing is asked of the server either.
  let calls = 0;
  assert.deepEqual(await signInWithGoogle(undefined, async () => { calls++; return issued; }), { status: 'unavailable' });
  assert.equal(calls, 0);
});

test('authNonce: POST /v1/auth/nonce; null only for a server without the route (404)', async () => {
  /** @type {any[]} */
  const sent = [];
  /** @param {number} status @param {string} text */
  const api = (status, text) => createServerApi({ baseUrl: 'https://api.test', transport: async (r) => { sent.push(r); return { status, text }; } });
  assert.equal(await api(200, JSON.stringify({ nonce: 'b'.repeat(64), expiresInSeconds: 600 })).authNonce('apple'), 'b'.repeat(64));
  assert.deepEqual(sent[0], { method: 'POST', url: 'https://api.test/v1/auth/nonce', body: { provider: 'apple' } });
  assert.equal(await api(404, JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Unknown route.' } })).authNonce('google'), null);
  await assert.rejects(api(429, JSON.stringify({ error: { code: 'TOO_MANY_ATTEMPTS', retryAfterSeconds: 60 } })).authNonce('google'), { code: 'TOO_MANY_ATTEMPTS' });
  await assert.rejects(api(502, '').authNonce('google'), { code: 'UNREACHABLE' });
  await assert.rejects(api(200, JSON.stringify({ nonce: 'short' })).authNonce('google'), { code: 'UNREACHABLE' });
});

test('the platform: the desktop app first, then Capacitor\'s', () => {
  assert.equal(signInPlatform('web', true), 'desktop');
  assert.equal(signInPlatform('android', false), 'android');
  assert.equal(signInPlatform('ios', false), 'ios');
  assert.equal(signInPlatform('web', false), 'web');
});

test('Google bridge: Android asks for the Web client, iOS for the iOS client, the desktop reads its own; no id, no bridge', async () => {
  /** @type {any[]} */
  const calls = [];
  const core = /** @type {any} */ ({ googleSignIn: async (/** @type {any} */ o) => { calls.push(o); return { action: 'cancelled' }; } });
  await googleBridge(core, 'android', all)?.({ nonce: 'n1' });
  await googleBridge(core, 'ios', all)?.({ nonce: 'n2' });
  await googleBridge(core, 'desktop', none)?.({ nonce: 'n3' });
  assert.deepEqual(calls, [{ nonce: 'n1', clientId: 'web.apps.googleusercontent.com' }, { nonce: 'n2', clientId: 'ios.apps.googleusercontent.com' }, { nonce: 'n3' }]);
  assert.equal(googleBridge(core, 'android', none), undefined, 'a build without the Web client id');
  assert.equal(googleBridge(core, 'ios', { ...all, googleIosClientId: '' }), undefined);
  assert.equal(googleBridge(core, 'web', all), undefined, 'a browser has none');
});

test('Apple bridge: iPhone and iPad use the sheet; Android and the desktop need the Services ID and the server', async () => {
  /** @type {any[]} */
  const calls = [];
  const core = /** @type {any} */ ({ appleSignIn: async (/** @type {any} */ o) => { calls.push(o); return { action: 'cancelled' }; } });
  await appleBridge(core, 'ios', none, '')?.({ nonceHash: 'h1' });
  await appleBridge(core, 'android', all, 'https://api.example.org/')?.({ nonceHash: 'h2' });
  await appleBridge(core, 'desktop', all, 'https://api.example.org')?.({ nonceHash: 'h3' });
  const web = { servicesId: 'app.benthicdivelog.web', callbackUrl: `https://api.example.org${APPLE_CALLBACK_PATH}` };
  assert.deepEqual(calls, [{ nonceHash: 'h1' }, { nonceHash: 'h2', ...web }, { nonceHash: 'h3', ...web }]);
  assert.equal(APPLE_CALLBACK_PATH, '/v1/auth/apple/callback');
  assert.equal(appleBridge(core, 'android', none, 'https://api.example.org'), undefined, 'no Services ID');
  assert.equal(appleBridge(core, 'desktop', all, ''), undefined, 'no server');
  assert.equal(appleBridge(core, 'web', all, 'https://api.example.org'), undefined);
});

test('without Vite\'s environment (these tests) the config holds Benthic\'s public ids (Google Web and iOS clients, Apple Services ID)', () => {
  assert.deepEqual(providerConfig(), { googleWebClientId: GOOGLE_WEB_CLIENT_ID, googleIosClientId: GOOGLE_IOS_CLIENT_ID, appleServicesId: APPLE_SERVICES_ID });
  assert.equal(APPLE_SERVICES_ID, 'app.benthicdivelog.web');
  assert.match(GOOGLE_WEB_CLIENT_ID, /^1098683733019-[a-z0-9]+.apps.googleusercontent.com$/);
  assert.match(GOOGLE_IOS_CLIENT_ID, /^1098683733019-[a-z0-9]+.apps.googleusercontent.com$/);
  const config = source('app/src/lib/provider-config.js');
  for (const name of ['VITE_GOOGLE_WEB_CLIENT_ID', 'VITE_GOOGLE_IOS_CLIENT_ID', 'VITE_APPLE_SERVICES_ID']) assert.ok(config.includes('import.meta.env.' + name), name + ' is written out for Vite');
});

test('the server call: POST /v1/auth/google with the ID token and the raw nonce, the device only when there is one', async () => {
  const answer = { status: 200, text: JSON.stringify({ sessionToken: 'a'.repeat(64), user: { id: '1', email: 'm@example.org', isNew: true }, repository: { url: 'https://g/x.git', branch: 'main' }, git: { username: 'u', token: 't' } }) };
  /** @type {any[]} */
  const seen = [];
  const api = createServerApi({ baseUrl: 'https://s.test', transport: async (req) => { seen.push(req); return answer; } });
  const session = await api.signInGoogle({ idToken: 'i', nonce: 'n' });
  await api.signInGoogle({ idToken: 'i', nonce: 'n', name: 'Ana', device: /** @type {any} */ ({ type: 'phone' }) });
  assert.equal(seen[0].path ?? seen[0].url, seen[0].path ? '/v1/auth/google' : 'https://s.test/v1/auth/google');
  assert.deepEqual(seen[0].body, { idToken: 'i', nonce: 'n' });
  assert.deepEqual(seen[1].body, { idToken: 'i', nonce: 'n', name: 'Ana', device: { type: 'phone' } });
  assert.equal(session.user.email, 'm@example.org');
});

test('the way back of Apple\'s web sign-in (benthic://auth/apple) is not opened as a link', () => {
  assert.match(source('app/src/lib/open-link.js'), /\^benthic:\\\/\\\/\\\/\?auth\\\//);
  assert.match(source('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/ProviderSignIn.kt'), /data\.scheme != "benthic" \|\| data\.host != "auth" \|\| data\.path != "\/apple"/);
});

test('every side of the plugin has both methods: contract, Android, iOS, desktop', () => {
  const contract = source('plugins/benthic-core/core-api.js');
  assert.match(contract, /googleSignIn: \(options\) => native\.googleSignIn\(options\)/);
  assert.match(contract, /appleSignIn: \(options\) => native\.appleSignIn\(options\)/);
  const kotlin = source('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(kotlin, /fun googleSignIn\(call: PluginCall\)/);
  assert.match(kotlin, /fun appleSignIn\(call: PluginCall\)/);
  const swift = source('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /CAPPluginMethod\(name: "googleSignIn"/);
  assert.match(swift, /@objc func googleSignIn\(/);
  const desktop = source('plugins/benthic-core/desktop.js');
  assert.match(desktop, /async googleSignIn\(options\)/);
  assert.match(desktop, /bridge\.signIn\.google/);
  assert.match(source('desktop/preload.cjs'), /signIn: \{ google: .*'bc:signin', 'google'/);
  assert.match(source('desktop/main.cjs'), /setupProviderSignIn\(/);
});

test('no client id other than the public Web and iOS clients, and no secret or key, is written in the sources', () => {
  const files = ['app/src/lib/provider-config.js', 'desktop/provider-sign-in.cjs', 'plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/ProviderSignIn.kt', 'plugins/benthic-core/ios/Plugin/GoogleWebSignIn.swift'];
  for (const file of files.filter((f) => !f.endsWith('provider-config.js'))) assert.doesNotMatch(source(file), /\d{6,}-[a-z0-9]{20,}\.apps\.googleusercontent\.com|GOCSPX-/, file);
});
