// « Se déconnecter » of Benthic+ without « Effacer aussi la copie de cet appareil » (Christian, 15 December 2026): the phones and
// tablets stay in the free edition with a logbook open, a copy of the account's logbook made the device's own
// (lib/sign-out-keep.js, deviceLog 'keepOpen'). Before, the app went back to the first launch. A fake plugin plays the core.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BenthicCore } from 'benthic-core';
import { afterSignOut } from '../../app/src/lib/sign-out-keep.js';
import { logbook, signOut } from '../../app/src/lib/logbook.svelte.js';
import { benthicPlusAccount } from '../../app/src/lib/benthic-plus-state.svelte.js';
import { deviceStore } from '../../app/src/lib/device-store.js';
import { DEVICE_ACCOUNT_KEY } from '../../app/src/lib/two-logbooks.js';
import { repositoryKey } from '../../app/src/lib/server-logbook.js';

const REPO = 'https://git.benthic.test/u/r.git';

test('what signing out leaves: the copy kept only on the release edition\'s phones and tablets, never over another logbook', () => {
  const base = { release: true, desktop: false, deleteCopy: false, accountOpen: true, deviceExists: false, deviceDives: 0, sameAccount: false };
  assert.equal(afterSignOut(base), 'keep');
  assert.equal(afterSignOut({ ...base, deleteCopy: true }), 'welcome');
  assert.equal(afterSignOut({ ...base, desktop: true }), 'welcome');
  assert.equal(afterSignOut({ ...base, release: false }), 'welcome');
  // An empty device logbook, or an older copy of the same account's, is replaced.
  assert.equal(afterSignOut({ ...base, deviceExists: true, deviceDives: 0 }), 'keep');
  assert.equal(afterSignOut({ ...base, deviceExists: true, deviceDives: 5, sameAccount: true }), 'keep');
  // Another logbook with dives is never written over: it opens as it is.
  assert.equal(afterSignOut({ ...base, deviceExists: true, deviceDives: 5 }), 'device');
  // The open logbook is already the device's (« Quel carnet gardez-vous ? », a subscriber whose logbook is on the device).
  assert.equal(afterSignOut({ ...base, accountOpen: false, deviceExists: true, deviceDives: 5 }), 'device');
  assert.equal(afterSignOut({ ...base, accountOpen: false }), 'welcome');
});

/**
 * The core: the account's logbook is open; `device` is this device's own logbook (null: none). Records the calls.
 * @param {{ device?: { dives: number }|null, keepFails?: boolean }} [o]
 */
function fakeCore({ device = null, keepFails = false } = {}) {
  const calls = [];
  let own = device;
  BenthicCore.deviceLog = async ({ action, replace }) => {
    calls.push(`deviceLog ${action}${replace ? ' replace' : ''}`);
    if (action === 'exists') return { exists: !!own };
    if (action === 'count') return { count: own?.dives ?? 0 };
    if (action === 'keepOpen') {
      if (keepFails) throw Object.assign(new Error('FAILED'), { code: 'FAILED' });
      if (own && !replace) throw Object.assign(new Error('EXISTS'), { code: 'EXISTS' });
      own = { dives: 42 };
      return { kept: true };
    }
    throw new Error(`unexpected ${action}`);
  };
  BenthicCore.signOut = async ({ deleteCopy }) => void calls.push(`signOut${deleteCopy ? ' deleteCopy' : ''}`);
  BenthicCore.configureCloud = async () => ({ available: false });
  BenthicCore.listDives = async () => {
    calls.push('listDives');
    return own ? { exists: true, dives: Array.from({ length: own.dives }, (_, i) => ({ id: i + 1 })) } : { exists: false, dives: [] };
  };
  BenthicCore.importSample = async () => void calls.push('importSample');
  BenthicCore.serverSessionAccess = async () => {
    throw new Error('NO_SESSION');
  };
  return {
    calls,
    restore() {
      for (const name of ['deviceLog', 'signOut', 'configureCloud', 'listDives', 'importSample', 'serverSessionAccess']) delete BenthicCore[name];
    },
  };
}

/** Signed in to Benthic+, the account's logbook open. */
function accountOpen() {
  Object.assign(logbook, { benthicPlus: true, mode: 'git', repository: REPO, email: '', loading: false, error: null, welcome: false, dives: [{ id: 1 }] });
  Object.assign(benthicPlusAccount, { signedIn: true, email: 'diver@benthic.test', subscribed: true });
  deviceStore.removeItem(DEVICE_ACCOUNT_KEY);
}

test('« Se déconnecter »: a copy of the account\'s logbook becomes the device\'s, written before the core closes it, and opens', async () => {
  const core = fakeCore();
  try {
    accountOpen();
    assert.equal(await signOut({ deleteCopy: false }), 'keep');
    assert.deepEqual(core.calls.slice(0, 4), ['deviceLog exists', 'deviceLog keepOpen', 'signOut', 'listDives']);
    assert.ok(!core.calls.includes('importSample'), 'the sample is never added to the copy');
    assert.equal(logbook.welcome, false, 'no first launch');
    assert.equal(logbook.benthicPlus, false);
    assert.equal(logbook.sync, 'local');
    assert.equal(logbook.dives.length, 42);
    assert.equal(benthicPlusAccount.signedIn, false);
  } finally {
    core.restore();
  }
});

test('the copy is a logbook of its own: the next sign-in to the same account asks which one to keep', async () => {
  const core = fakeCore({ device: { dives: 7 } });
  try {
    accountOpen();
    // The device's logbook was sent to this account earlier: it is an older copy of the same logbook, replaced.
    deviceStore.setItem(DEVICE_ACCOUNT_KEY, repositoryKey(REPO));
    assert.equal(await signOut({ deleteCopy: false }), 'keep');
    assert.ok(core.calls.includes('deviceLog keepOpen replace'));
    assert.equal(deviceStore.getItem(DEVICE_ACCOUNT_KEY), null);
  } finally {
    core.restore();
  }
});

test('another logbook with dives on the device is never written over: it opens as it was', async () => {
  const core = fakeCore({ device: { dives: 7 } });
  try {
    accountOpen();
    assert.equal(await signOut({ deleteCopy: false }), 'device');
    assert.ok(!core.calls.some((c) => c.startsWith('deviceLog keepOpen')));
    assert.equal(logbook.welcome, false);
    assert.equal(logbook.dives.length, 7);
  } finally {
    core.restore();
  }
});

test('« Effacer aussi la copie de cet appareil »: as before, no copy and the first launch', async () => {
  const core = fakeCore();
  try {
    accountOpen();
    assert.equal(await signOut({ deleteCopy: true }), 'welcome');
    assert.deepEqual(core.calls, ['signOut deleteCopy']);
    assert.equal(logbook.welcome, true);
  } finally {
    core.restore();
  }
});

test('the desktop app keeps the first launch: no free edition to open a logbook in', async () => {
  const core = fakeCore();
  /** @type {any} */ (globalThis).benthicDesktop = {};
  try {
    accountOpen();
    assert.equal(await signOut({ deleteCopy: false }), 'welcome');
    assert.deepEqual(core.calls, ['signOut']);
    assert.equal(logbook.welcome, true);
  } finally {
    delete (/** @type {any} */ (globalThis).benthicDesktop);
    core.restore();
  }
});

test('a copy that fails still signs out, to the first launch as before', async () => {
  const core = fakeCore({ keepFails: true });
  try {
    accountOpen();
    assert.equal(await signOut({ deleteCopy: false }), 'welcome');
    assert.ok(core.calls.includes('signOut'));
    assert.equal(logbook.welcome, true);
    assert.equal(benthicPlusAccount.signedIn, false);
  } finally {
    core.restore();
  }
});
