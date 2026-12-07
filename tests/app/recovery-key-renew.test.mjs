// A new recovery key (inbox task 2026-12-06-521, TODO #322; app/src/lib/recovery-key-renew.js): the new key opens the account
// key, the old one is refused once the new file is on the server, and a push that fails leaves the old key working, also after
// the next sync. The engine (app/src/lib/account-sync.js) runs over real git (tests/app/fake-bgit.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { createAccountSync } from '../../app/src/lib/account-sync.js';
import { recoverAccountKey, RECOVERY_PATH } from '../../app/src/lib/account-keys.js';
import { renewRecoveryKey } from '../../app/src/lib/recovery-key-renew.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';

let tick = Date.UTC(2026, 11, 7, 8, 0, 0);
const now = () => new Date((tick += 1000));
const offline = () => {
  throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
};

/** A device that synced once with its account: it holds the account key. */
async function syncedDevice() {
  const remote = new FakeRemote();
  const core = new FakeBgit({ remote, url: 'https://server.example/a/log.git', name: 'phone' });
  const store = createFileStore(memoryBackend());
  let key = toBase64(new Uint8Array(32).fill(5));
  const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k), hadKey: async () => true });
  const sync = createAccountSync({ core, store, box, now });
  await createInventory(store, { now }).saveGear({ name: 'Masque', type: 'mask' });
  assert.equal((await sync.run()).status, 'synced');
  const kid = box.getAccountKid();
  const account = { key: /** @type {string} */ (await box.accountKeyBase64()), kid: /** @type {string} */ (kid) };
  const deps = {
    account,
    fetchKeys: () => sync.fetchKeys(),
    commitKeyFiles: (/** @type {any} */ c) => sync.commitKeyFiles({ ...c, keysOnly: true }),
  };
  return {
    remote,
    core,
    sync,
    account,
    deps,
    /** The recovery file as the server holds it. */
    serverFile: () => {
      const text = remote.files()[RECOVERY_PATH];
      return text ? JSON.parse(text) : null;
    },
    cleanup() {
      core.dispose();
      remote.dispose();
    },
  };
}

test('an account without a recovery key gets one: it opens the account key', async () => {
  const d = await syncedDevice();
  try {
    assert.equal(d.serverFile(), null);
    const made = await renewRecoveryKey(d.deps);
    assert.equal(made.replaced, false);
    const opened = await recoverAccountKey(made.recoveryKey, d.serverFile());
    assert.deepEqual(opened, d.account);
  } finally {
    d.cleanup();
  }
});

test('a new recovery key opens the account key; the old one is refused once the new file is on the server', async () => {
  const d = await syncedDevice();
  try {
    const old = await renewRecoveryKey(d.deps);
    const made = await renewRecoveryKey(d.deps);
    assert.equal(made.replaced, true);
    assert.notEqual(made.recoveryKey, old.recoveryKey);
    assert.deepEqual(await recoverAccountKey(made.recoveryKey, d.serverFile()), d.account);
    await assert.rejects(recoverAccountKey(old.recoveryKey, d.serverFile()), /RECOVERY_KEY_WRONG/);
    // What another device reads after its next sync: the same file.
    assert.equal((await d.sync.run()).status, 'synced');
    await assert.rejects(recoverAccountKey(old.recoveryKey, (await d.sync.readKeys()).recovery), /RECOVERY_KEY_WRONG/);
  } finally {
    d.cleanup();
  }
});

test('a push that fails shows nothing and leaves the old key working, also after the next sync', async () => {
  const d = await syncedDevice();
  try {
    const old = await renewRecoveryKey(d.deps);
    const fileBefore = d.serverFile();
    /** @type {string[]} */
    const made = [];
    d.core.before.bgitPush = offline;
    await assert.rejects(
      renewRecoveryKey({
        ...d.deps,
        // The pull before the push still works: offline only at the push.
        fetchKeys: d.deps.fetchKeys,
        create: async (account) => {
          const { createRecoveryKey } = await import('../../app/src/lib/account-keys.js');
          const m = await createRecoveryKey(account);
          made.push(m.recoveryKey);
          return m;
        },
      }),
      /offline|UNREACHABLE/,
    );
    assert.equal(made.length, 1, 'a key was made, and not returned');
    assert.deepEqual(d.serverFile(), fileBefore, 'the server keeps the old file');
    delete d.core.before.bgitPush;
    // The next sync sends the two commits: the server ends on the old file.
    assert.equal((await d.sync.run()).status, 'synced');
    assert.deepEqual(d.serverFile(), fileBefore);
    assert.deepEqual(await recoverAccountKey(old.recoveryKey, d.serverFile()), d.account);
    await assert.rejects(recoverAccountKey(made[0], d.serverFile()), /RECOVERY_KEY_WRONG/);
  } finally {
    d.cleanup();
  }
});

test('the first key: a push that fails leaves the account without a recovery file, after the next sync too', async () => {
  const d = await syncedDevice();
  try {
    d.core.before.bgitPush = offline;
    await assert.rejects(renewRecoveryKey(d.deps));
    delete d.core.before.bgitPush;
    assert.equal((await d.sync.run()).status, 'synced');
    assert.equal(d.serverFile(), null);
    assert.equal((await d.sync.readKeys()).recovery, null);
  } finally {
    d.cleanup();
  }
});

test('offline before anything: nothing is made or committed', async () => {
  const d = await syncedDevice();
  try {
    const old = await renewRecoveryKey(d.deps);
    const head = d.remote.head();
    d.core.before.bgitPull = offline;
    let made = 0;
    await assert.rejects(renewRecoveryKey({ ...d.deps, create: async () => (made++, Promise.reject(new Error('not reached'))) }), /UNREACHABLE/);
    delete d.core.before.bgitPull;
    assert.equal(made, 0);
    assert.equal((await d.sync.run()).status, 'synced');
    assert.equal(d.remote.head(), head);
    assert.deepEqual(await recoverAccountKey(old.recoveryKey, d.serverFile()), d.account);
  } finally {
    d.cleanup();
  }
});

test('the « Clé de secours » row: only on a device that holds the account key, not while the data are locked', async () => {
  const { recoveryRow } = await import('../../app/src/lib/recovery-key-renew.js');
  const base = { signedIn: true, keyHeld: true, keyMissing: false, hasRecovery: true };
  assert.equal(recoveryRow(base), 'new');
  assert.equal(recoveryRow({ ...base, hasRecovery: false }), 'first');
  assert.equal(recoveryRow({ ...base, keyHeld: false }), '');
  assert.equal(recoveryRow({ ...base, keyMissing: true }), '');
  assert.equal(recoveryRow({ ...base, signedIn: false }), '');
});

test('a push that reached the server but reported an error: the server is asked, the new key is kept and shown', async () => {
  const d = await syncedDevice();
  try {
    const old = await renewRecoveryKey(d.deps);
    // The server takes the push, the answer is lost on the way.
    const push = d.core.bgitPush.bind(d.core);
    d.core.bgitPush = async (/** @type {any} */ o) => {
      await push(o);
      throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
    };
    const made = await renewRecoveryKey({ ...d.deps, onServer: (path, json) => d.sync.keyFileOnServer(path, json) });
    d.core.bgitPush = push;
    assert.deepEqual(await recoverAccountKey(made.recoveryKey, d.serverFile()), d.account, 'the key shown is the one the server holds');
    await assert.rejects(recoverAccountKey(old.recoveryKey, d.serverFile()), /RECOVERY_KEY_WRONG/);
    // Nothing was put back: the next sync leaves the new file.
    assert.equal((await d.sync.run()).status, 'synced');
    assert.deepEqual(await recoverAccountKey(made.recoveryKey, d.serverFile()), d.account);
  } finally {
    d.cleanup();
  }
});

test('a push that did not reach the server: the server is asked, then the old file is put back', async () => {
  const d = await syncedDevice();
  try {
    const old = await renewRecoveryKey(d.deps);
    d.core.before.bgitPush = offline;
    let asked = 0;
    await assert.rejects(renewRecoveryKey({ ...d.deps, onServer: (path, json) => (asked++, d.sync.keyFileOnServer(path, json)) }));
    delete d.core.before.bgitPush;
    assert.equal(asked, 1);
    assert.equal((await d.sync.run()).status, 'synced');
    assert.deepEqual(await recoverAccountKey(old.recoveryKey, d.serverFile()), d.account);
  } finally {
    d.cleanup();
  }
});
