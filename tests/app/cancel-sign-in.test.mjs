// « Annuler la connexion » of « Quel carnet gardez-vous ? » (bug of 15 December 2026): the sign-in saved the server's session
// before the question, while neither the open logbook nor the Benthic+ state said « signed in » yet. signOut only cleared the
// session in that case, so the session stayed in the secure storage, and the device's logbook opening right after (and every
// later start) read it again: the device was still signed in. A fake session store plays the plugin here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BenthicCore } from 'benthic-core';
import { logbook, signOut } from '../../app/src/lib/logbook.svelte.js';
import { benthicPlusAccount, loadBenthicPlusAccount } from '../../app/src/lib/benthic-plus-state.svelte.js';

/** The plugin's session store and core calls, recording what ran. Under node:test no server is configured: ending the session on
 * the server fails as offline (tests/app/server-session-end.test.mjs checks that call). */
function fakeDevice() {
  const calls = [];
  /** @type {any} */
  let session = { email: 'diver@benthic.test', sessionToken: 'TOKEN-1', repositoryUrl: 'https://git.benthic.test/r.git', branch: 'main', username: 'u', token: 'g' };
  BenthicCore.signOut = async () => void calls.push('core signOut');
  BenthicCore.serverSessionAccess = async () => {
    if (!session) throw new Error('NO_SESSION');
    return session;
  };
  BenthicCore.serverSessionInfo = async () => (session ? { signedIn: true, email: session.email } : { signedIn: false });
  BenthicCore.serverSessionClear = async () => {
    calls.push('session cleared');
    session = null;
  };
  return {
    calls,
    restore() {
      for (const name of ['signOut', 'serverSessionAccess', 'serverSessionInfo', 'serverSessionClear']) delete BenthicCore[name];
    },
  };
}

/** The state of « Quel carnet gardez-vous ? »: the session is saved, the device's logbook is the open one, nothing says signed in. */
function twoLogbooksState() {
  logbook.benthicPlus = false;
  logbook.email = '';
  logbook.repository = '';
  Object.assign(benthicPlusAccount, { signedIn: false, email: '', subscribed: false });
}

test('« Annuler la connexion » ends the session saved by the sign-in, here and after a restart', async () => {
  const d = fakeDevice();
  try {
    twoLogbooksState();
    await signOut({ deleteCopy: false });
    assert.ok(d.calls.includes('session cleared'), `the saved session is cleared (calls: ${d.calls.join(', ')})`);
    // The next start (or the device's logbook opening right after) reads the session store again.
    await loadBenthicPlusAccount();
    assert.equal(benthicPlusAccount.signedIn, false);
  } finally {
    d.restore();
  }
});

test('a server that cannot be reached does not keep the device signed in', async () => {
  const d = fakeDevice();
  try {
    twoLogbooksState();
    await signOut({ deleteCopy: false });
    assert.ok(d.calls.includes('session cleared'));
    await loadBenthicPlusAccount();
    assert.equal(benthicPlusAccount.signedIn, false);
  } finally {
    d.restore();
  }
});
