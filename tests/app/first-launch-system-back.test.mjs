// The system Back (Android key and gesture, iOS edge swipe) on the steps of the first launch (lib/first-launch-steps.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enterCreate, enterOffer, systemBack } from '../../app/src/lib/first-launch-steps.js';

test('the first step sends the app to the background, or leaves when entered from the menu', () => {
  assert.deepEqual(systemBack(['start'], false), { kind: 'minimize' });
  assert.deepEqual(systemBack(['start'], true), { kind: 'leave' });
});

test('a step with a Retour goes one step back', () => {
  for (const stack of [['start', 'import'], ['start', 'new'], ['start', 'open', 'server', 'serverCode'], ['start', 'benthicPlusConnect']]) {
    assert.deepEqual(systemBack(stack, false), { kind: 'back' }, stack.join('>'));
  }
});

test('from the menu, the Benthic+ screens over the first screen leave the first launch', () => {
  assert.deepEqual(systemBack(['start', 'benthicPlusConnect'], true), { kind: 'leave' });
  assert.deepEqual(systemBack(['start', 'benthicPlusOffer'], true), { kind: 'leave' });
});

test('running work is cancelled with its own button', () => {
  assert.equal(systemBack(['start', 'import', 'importDivelogs', 'importProgress'], false).kind, 'cancel');
  assert.equal(systemBack(['start', 'open', 'server', 'serverCode', 'serverDownload'], false).kind, 'cancel');
  assert.equal(systemBack(['start', 'benthicPlusConnect', 'server', 'createChoice', 'createSend'], false).kind, 'cancel');
});

test('the offer continues without a subscription', () => {
  assert.equal(systemBack(['start', 'benthicPlusConnect', 'server', 'benthicPlusOffer'], false).kind, 'without');
});

test('what was bought or created is not undone', () => {
  for (const step of ['benthicPlusWelcome', 'benthicPlusReady', 'createInterrupted', 'createOffline']) {
    assert.equal(systemBack(['start', 'benthicPlusOffer', step], false).kind, 'ignore', step);
  }
});

test('after a verified code, Back never returns to the spent code step', () => {
  const signedIn = ['start', 'benthicPlusConnect', 'server', 'serverCode'];
  for (const stack of [enterCreate(signedIn), enterOffer(signedIn)]) {
    assert.ok(!stack.includes('serverCode'));
  }
  assert.deepEqual(enterCreate(signedIn), ['start', 'benthicPlusConnect', 'server', 'createChoice']);
  // « Aucun carnet sur votre compte » after a sign-in: the system Back does nothing (5 December 2026, Christian: signed in, nothing to go back to).
  assert.equal(systemBack(enterCreate(signedIn), false).kind, 'ignore');
});
