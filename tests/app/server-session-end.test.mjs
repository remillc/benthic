// A session this device drops is ended on the server, so the console lists the device once (9 December 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { endServerSession, replaceServerSession } from '../../app/src/lib/server-session-end.js';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');

test('a new sign-in ends the session it replaces, after saving the new one', async () => {
  const order = [];
  const api = { signOut: async (t) => void order.push(`end ${t}`) };
  await replaceServerSession({ current: async () => 'OLD', save: async () => void order.push('save'), api }, 'NEW');
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(order, ['save', 'end OLD']);
});

test('nothing is ended when the device held no session, or the same one', async () => {
  const ended = [];
  const api = { signOut: async (t) => void ended.push(t) };
  await replaceServerSession({ current: async () => null, save: async () => {}, api }, 'NEW');
  await replaceServerSession({ current: async () => 'NEW', save: async () => {}, api }, 'NEW');
  await replaceServerSession({ current: () => Promise.reject(new Error('no plugin')), save: async () => {}, api }, 'NEW');
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(ended, []);
});

test('ending a session never throws and never waits past its limit', async () => {
  await assert.doesNotReject(endServerSession({ signOut: async () => { throw Object.assign(new Error('x'), { code: 'UNREACHABLE' }); } }, 'T'));
  const started = Date.now();
  await endServerSession({ signOut: () => new Promise(() => {}) }, 'T', 50);
  assert.ok(Date.now() - started < 1000);
  await assert.doesNotReject(endServerSession({ signOut: async () => assert.fail('no token, no call') }, null));
});

test('the sign-in, « Continuer sans abonnement » and the sign-out each end the session they drop', () => {
  const signIn = read('components/FirstLaunchServer.svelte');
  assert.match(signIn, /await saveServerSession\(session\)/);
  assert.doesNotMatch(signIn, /BenthicCore\.serverSessionSave\(/);
  assert.match(read('components/FirstLaunchBenthicPlus.svelte'), /if \(offer && !benthicPlusAccount\.signedIn\) void endDroppedSession\(offer\.sessionToken\)/);
  assert.match(read('lib/logbook.svelte.js'), /await endDroppedSession\(await savedSessionToken\(\)\);\s*\n\s*await BenthicCore\.serverSessionClear\(\)/);
});

test('« Réessayer » of « Le serveur ne répond pas » keeps what it repeats in the flow, since each step mounts the screen anew', () => {
  const screen = read('components/FirstLaunchServer.svelte');
  assert.doesNotMatch(screen, /^\s*let retry\b/m);
  assert.match(screen, /s\.retry = again;/);
  assert.match(screen, /const action = s\.retry;/);
});
