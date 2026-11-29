// Signing in with an account whose Benthic+ subscription ENDED (to-do #239): the session is kept, signed in and not
// subscribed, so that « Gérer le compte » › « Supprimer le compte » can be reached; an account that never subscribed keeps nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterSignIn, keepsFreeSession } from '../../app/src/lib/benthic-plus.js';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');

test('an ended subscription keeps a free session', () => {
  const ended = { subscribed: false, subscriptionEndedOn: '2026-11-20' };
  assert.equal(afterSignIn(ended), 'offer');
  assert.equal(keepsFreeSession(ended), true);
});

test('an account that never subscribed keeps nothing', () => {
  assert.equal(keepsFreeSession({ subscribed: false, subscriptionEndedOn: null }), false);
  assert.equal(keepsFreeSession({ subscribed: false }), false);
  assert.equal(keepsFreeSession({ subscribed: false, subscriptionEndedOn: '' }), false);
  assert.equal(keepsFreeSession(undefined), false);
});

test('a subscribed account is not a free session', () => {
  assert.equal(keepsFreeSession({ subscribed: true, subscriptionEndedOn: null }), false);
  assert.equal(keepsFreeSession({ subscribed: true, subscriptionEndedOn: '2026-01-01' }), false);
});

test('the three sign-in paths keep the free session before the offer', () => {
  const plus = read('components/FirstLaunchBenthicPlus.svelte');
  assert.equal((plus.match(/keepsFreeSession\(session\.user\)/g) ?? []).length, 2);
  assert.match(plus, /keepFreeSession\(session, dev\.saveSession\)/);
  assert.match(read('components/FirstLaunchServer.svelte'), /keepsFreeSession\(session\.user\)[\s\S]*keepFreeSession\(session\)/);
});

test('nothing syncs for a signed-in account that is not subscribed', () => {
  assert.match(read('lib/account-sync.svelte.js'), /!benthicPlusAccount\.signedIn \|\| !benthicPlusAccount\.subscribed\) return false/);
  assert.match(read('App.svelte'), /!benthicPlusAccount\.signedIn \|\| !benthicPlusAccount\.subscribed \|\| logbook\.loading/);
});
