// What a failure of a server flow is (app/src/lib/failure-kind.js): « Le serveur ne répond pas » only when a call to the
// server got no answer; an error the server answered with and a failure of the app on this device are told apart.
// Run: node --import ./tests/app/register.mjs --test tests/app/failure-kind.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { failureKind, failureOf } from '../../app/src/lib/failure-kind.js';
import { ServerError, createServerApi, errorFromResponse, sessionOf } from '../../app/src/lib/server-api.js';
import { ServerLogbookError } from '../../app/src/lib/server-logbook.js';

const read = (/** @type {string} */ file) => readFileSync(new URL(`../../app/src/${file}`, import.meta.url), 'utf8');
const quiet = { error() {}, warn() {} };
/** @param {(request: any) => Promise<{ status: number, text: string }>} transport */
const apiWith = (transport) => createServerApi({ baseUrl: 'https://server.test', transport });
const caught = (/** @type {Promise<unknown>} */ promise) => promise.then(() => assert.fail('it must reject'), (e) => e);
const device = { type: 'desktop', os: 'windows' };

test('a transport that rejects is the only failure that is the network', async () => {
  const e = await caught(apiWith(async () => { throw new TypeError('fetch failed'); }).requestCode('a@b.c', 'fr'));
  assert.deepEqual(failureKind(e), { kind: 'unreachable', code: 'UNREACHABLE' });
  assert.equal(e.cause.message, 'fetch failed', 'what the transport said is kept for the log');
});

test('an error the server answered with is never the network', async () => {
  for (const [status, text] of [[500, '{"error":{"code":"INTERNAL"}}'], [502, '<html>Bad gateway</html>'], [404, ''], [200, 'not json']]) {
    const e = await caught(apiWith(async () => ({ status: Number(status), text: String(text) })).requestCode('a@b.c', 'fr'));
    assert.deepEqual(failureKind(e), { kind: 'server', code: 'UNREACHABLE' }, `status ${status}`);
  }
  assert.equal(failureKind(errorFromResponse(503, null)).kind, 'server');
});

test('a sign-in answer the app cannot use is an error of the server, not the network', async () => {
  const e = await caught(apiWith(async () => ({ status: 200, text: '{"user":{"email":"a@b.c"}}' })).verifyCode('a@b.c', '123456', device));
  assert.deepEqual(failureKind(e), { kind: 'server', code: 'UNREACHABLE' });
  assert.equal(failureKind(await caught((async () => sessionOf({ sessionToken: 's', repository: { url: 'https://h/r.git' } }))())).kind, 'server');
});

test('a code the screens have a text for stays that code', async () => {
  const e = await caught(apiWith(async () => ({ status: 400, text: '{"error":{"code":"WRONG_CODE"}}' })).verifyCode('a@b.c', '123456', device));
  assert.deepEqual(failureKind(e), { kind: 'known', code: 'WRONG_CODE' });
  assert.deepEqual(failureKind(new ServerError('TOO_MANY_ATTEMPTS', 60)), { kind: 'known', code: 'TOO_MANY_ATTEMPTS' });
});

test('a failure of the app on this device is never the network', () => {
  // 12 December 2026: the desktop store refused the session of an account without a logbook, after the server had answered 200.
  assert.deepEqual(failureKind(Object.assign(new Error('BAD_ARGUMENT: incomplete credentials'), { code: 'BAD_ARGUMENT' })), { kind: 'local', code: 'BAD_ARGUMENT' });
  assert.deepEqual(failureKind(new Error('CREDENTIALS_NOT_SAVED')), { kind: 'local', code: 'FAILED' });
  assert.deepEqual(failureKind(new TypeError('x is not a function')), { kind: 'local', code: 'FAILED' });
  assert.deepEqual(failureKind(new DOMException('An object could not be cloned.', 'DataCloneError')).kind, 'local');
  assert.deepEqual(failureKind('NOT_SIGNED_IN'), { kind: 'local', code: 'FAILED' });
  assert.deepEqual(failureKind(undefined), { kind: 'local', code: 'FAILED' });
});

test('the errors of the server logbook: only UNREACHABLE is the network', () => {
  assert.equal(failureKind(new ServerLogbookError('UNREACHABLE')).kind, 'unreachable');
  assert.equal(failureKind(new ServerLogbookError('SERVER')).kind, 'server');
  assert.equal(failureKind(new ServerLogbookError('FAILED')).kind, 'local');
  assert.deepEqual(failureKind(new ServerLogbookError('REFUSED')), { kind: 'known', code: 'REFUSED' });
  assert.deepEqual(failureKind(new ServerLogbookError('NOT_EMPTY')), { kind: 'known', code: 'NOT_EMPTY' });
});

test('failureOf logs the real error: a fault as an error with its cause, an unreachable server as a warning', () => {
  /** @type {{ level: string, args: unknown[] }[]} */
  const lines = [];
  const log = { error: (/** @type {unknown[]} */ ...args) => lines.push({ level: 'error', args }), warn: (/** @type {unknown[]} */ ...args) => lines.push({ level: 'warn', args }) };
  const local = new Error('BAD_ARGUMENT: incomplete credentials');
  assert.equal(failureOf('Signing in', local, log).kind, 'local');
  assert.equal(lines[0].level, 'error');
  assert.match(String(lines[0].args[0]), /Signing in: failed on this device \(FAILED\)/);
  assert.equal(lines[0].args[1], local, 'the error itself is logged, not only its code');

  const cause = new TypeError('fetch failed');
  assert.equal(failureOf('Signing in', Object.assign(new ServerError('UNREACHABLE'), { cause }), log).kind, 'unreachable');
  assert.equal(lines[1].level, 'warn');
  assert.equal(lines[1].args[1], cause);

  assert.equal(failureOf('Signing in', errorFromResponse(500, null), log).kind, 'server');
  assert.equal(lines[2].level, 'error');

  assert.equal(failureOf('Signing in', new ServerError('WRONG_CODE'), log).kind, 'known');
  assert.equal(lines.length, 3, 'an expected answer is not logged');
  assert.equal(failureOf('x', new Error('y'), quiet).kind, 'local');
});

test('the sign-in screens name a failure for what it is', () => {
  const screen = read('components/FirstLaunchServer.svelte');
  assert.ok(!/:\s*'UNREACHABLE'/.test(screen), 'no error is the network by default');
  assert.ok(!/\bunreachable\(/.test(screen), 'the screen is chosen from the failure’s kind');
  assert.match(screen, /s\.failure === 'server' \? 'serverSteps\.serverErrorTitle' : s\.failure === 'local' \? 'serverSteps\.localErrorTitle' : 'serverSteps\.offlineTitle'/);
  for (const file of ['components/FirstLaunchServerCreate.svelte', 'components/ValidationSteps.svelte']) {
    assert.ok(!/:\s*'UNREACHABLE'/.test(read(file)), `${file}: no error is the network by default`);
  }
});

test('the texts of a failure of the app exist in French, English, German and Spanish', () => {
  for (const lang of ['fr', 'en', 'de', 'es']) {
    const steps = JSON.parse(read(`i18n/${lang}.json`)).serverSteps;
    for (const key of ['localErrorTitle', 'localErrorHelp']) assert.ok(typeof steps[key] === 'string' && steps[key].length > 0, `${lang}: serverSteps.${key}`);
    assert.notEqual(steps.localErrorTitle, steps.offlineTitle);
  }
});
