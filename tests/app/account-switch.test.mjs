// Another Benthic+ account on a device that already synced (inbox task 2026-12-06-520; docs/account-sync.md, « Another account
// on a device that already synced »): the device names the account it last synced with, counts the changes not sent to it, and
// « Prendre les données de … » replaces its copy with the signed-in account's without writing anything to either account.
// The engine (app/src/lib/account-sync.js) runs over real git (tests/app/fake-bgit.mjs): one remote per account.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { createAccountSync, isSyncedPath, pendingItemCount } from '../../app/src/lib/account-sync.js';
import { takenSettings } from '../../app/src/lib/settings-sync.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';

let tick = Date.UTC(2026, 11, 6, 8, 0, 0);
const now = () => new Date((tick += 1000));

const URL_A = 'https://server.example/a/log.git';
const URL_B = 'https://server.example/b/log.git';

/** @param {number} byte */
const boxFor = (byte) => {
  let key = toBase64(new Uint8Array(32).fill(byte));
  return createSecretBox({ read: async () => key, write: async (k) => void (key = k), hadKey: async () => true });
};

/**
 * A device signed in to one account at a time: `signIn(remote, url, email)` points its core and its e-mail at another account,
 * as signing out and in again does; the store and the key stay.
 * @param {FakeRemote} remote @param {string} url @param {string} email @param {string} name @param {number} keyByte
 */
function device(remote, url, email, name, keyByte = 7) {
  const core = new FakeBgit({ remote, url, name });
  const store = createFileStore(memoryBackend());
  const box = boxFor(keyByte);
  const inventory = createInventory(store, { now });
  const who = { email };
  const sync = createAccountSync({ core, store, box, now, accountEmail: () => who.email });
  return {
    core,
    store,
    box,
    inventory,
    sync,
    /** @param {FakeRemote} r @param {string} u @param {string} e */
    signIn(r, u, e) {
      core.remote = r;
      core.url = u;
      who.email = e;
    },
    names: async () => (await inventory.listGear()).map((g) => g.name).sort(),
    pending: async () => (await store.read('meta/pending.json'))?.paths ?? [],
    meta: () => store.read('meta/sync.json'),
    syncedPaths: async () => (await store.list('')).filter(isSyncedPath).sort(),
  };
}

/** Account A synced from this device (« Masque A »), account B synced from another device (« Palmes B »). */
async function twoAccounts() {
  const remoteA = new FakeRemote();
  const remoteB = new FakeRemote();
  const tablet = device(remoteA, URL_A, 'marc@example.com', 'tablet');
  const other = device(remoteB, URL_B, 'vous@example.com', 'other', 9);
  await tablet.inventory.saveGear({ name: 'Masque A', type: 'mask' });
  assert.equal((await tablet.sync.run()).status, 'synced');
  const fins = await other.inventory.saveGear({ name: 'Palmes B', type: 'fins' });
  await other.inventory.saveKit({ name: 'Kit B', gearIds: [fins.id] });
  assert.equal((await other.sync.run()).status, 'synced');
  return {
    remoteA,
    remoteB,
    tablet,
    other,
    cleanup() {
      tablet.core.dispose();
      other.core.dispose();
      remoteA.dispose();
      remoteB.dispose();
    },
  };
}

test('each successful run keeps the signed-in account’s address with the account it synced', async () => {
  const s = await twoAccounts();
  try {
    const meta = await s.tablet.meta();
    assert.equal(meta.email, 'marc@example.com');
    assert.ok(meta.accountKey);
  } finally {
    s.cleanup();
  }
});

test('signed in to another account: nothing is sent or received, the other account is named, no change is waiting', async () => {
  const s = await twoAccounts();
  try {
    const headA = s.remoteA.head();
    const headB = s.remoteB.head();
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const run = await s.tablet.sync.run();
    assert.equal(run.status, 'differentAccount');
    assert.equal(run.otherEmail, 'marc@example.com');
    assert.equal(run.unsentItems, 0, 'no warning when everything reached the other account');
    assert.equal(s.remoteA.head(), headA);
    assert.equal(s.remoteB.head(), headB);
    assert.deepEqual(await s.tablet.names(), ['Masque A']);
  } finally {
    s.cleanup();
  }
});

test('a device synced before the address was kept names « un autre compte »', async () => {
  const s = await twoAccounts();
  try {
    const { email: _gone, ...older } = await s.tablet.meta();
    await s.tablet.store.write('meta/sync.json', older);
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const run = await s.tablet.sync.run();
    assert.equal(run.status, 'differentAccount');
    assert.equal(run.otherEmail, '');
  } finally {
    s.cleanup();
  }
});

test('« Prendre les données de B » replaces this device’s account data with B’s and leaves A intact on the server', async () => {
  const s = await twoAccounts();
  try {
    const filesA = s.remoteA.files();
    const headA = s.remoteA.head();
    const headB = s.remoteB.head();
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    assert.equal((await s.tablet.sync.run()).status, 'differentAccount');

    const taken = await s.tablet.sync.takeAccount();
    assert.equal(taken.status, 'synced');
    assert.equal(taken.removed, 1, 'A’s piece left this device');
    assert.deepEqual(await s.tablet.names(), ['Palmes B'], 'B’s gear is here, A’s is not');
    assert.deepEqual((await s.tablet.inventory.listKits()).map((k) => k.name), ['Kit B']);
    assert.deepEqual(await s.tablet.syncedPaths(), await s.other.syncedPaths(), 'the device holds exactly B’s files');
    assert.deepEqual(await s.tablet.pending(), []);
    const meta = await s.tablet.meta();
    assert.equal(meta.email, 'vous@example.com');
    assert.equal(meta.head, headB);
    assert.equal(s.remoteA.head(), headA, 'nothing was written to A');
    assert.deepEqual(s.remoteA.files(), filesA);
    assert.equal(s.remoteB.head(), headB, 'taking writes nothing to B either');

    // The sync goes on with B: nothing of A goes up.
    const next = await s.tablet.sync.run();
    assert.equal(next.status, 'synced');
    assert.equal(next.sent, 0);
    assert.deepEqual(Object.keys(s.remoteB.files()).filter((p) => p.startsWith('gear/')).length, 1);

    // Back to A: A still has its data, and this device asks again (it now holds B's).
    s.tablet.signIn(s.remoteA, URL_A, 'marc@example.com');
    const back = await s.tablet.sync.run();
    assert.equal(back.status, 'differentAccount');
    assert.equal(back.otherEmail, 'vous@example.com');
    assert.deepEqual(s.remoteA.files(), filesA);
    await s.tablet.sync.takeAccount();
    assert.deepEqual(await s.tablet.names(), ['Masque A'], 'taking A again brings A’s data back');
  } finally {
    s.cleanup();
  }
});

test('changes made offline are counted as items; « Prendre » drops them, A and B stay as they were', async () => {
  const s = await twoAccounts();
  try {
    const headA = s.remoteA.head();
    // Offline edits for A: a new piece, a renamed piece, a kit (three items, whatever the commits).
    s.tablet.core.before.bgitPull = () => {
      throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
    };
    const mask = (await s.tablet.inventory.listGear())[0];
    await s.tablet.inventory.saveGear({ ...mask, name: 'Masque A2' });
    const lamp = await s.tablet.inventory.saveGear({ name: 'Lampe', type: 'light' });
    assert.equal((await s.tablet.sync.run()).status, 'offline');
    await s.tablet.inventory.saveKit({ name: 'Kit A', gearIds: [lamp.id] });
    assert.equal((await s.tablet.sync.run()).status, 'offline');
    delete s.tablet.core.before.bgitPull;
    assert.equal((await s.tablet.pending()).length, 3);

    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const run = await s.tablet.sync.run();
    assert.equal(run.status, 'differentAccount');
    assert.equal(run.unsentItems, 3, 'pieces and kits, not commits');

    await s.tablet.sync.takeAccount();
    assert.deepEqual(await s.tablet.names(), ['Palmes B']);
    assert.deepEqual(await s.tablet.pending(), [], 'the changes made for A are gone, as the dialog said');
    assert.equal(s.remoteA.head(), headA);
  } finally {
    s.cleanup();
  }
});

test('« Ajouter ces données à B » goes to the join with the changes not sent: they are still waiting, for B', async () => {
  const s = await twoAccounts();
  try {
    s.tablet.core.before.bgitPull = () => {
      throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
    };
    await s.tablet.inventory.saveGear({ name: 'Lampe', type: 'light' });
    await s.tablet.sync.run();
    delete s.tablet.core.before.bgitPull;
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    assert.equal((await s.tablet.sync.run()).unsentItems, 1);
    // What account-sync.svelte.js forgetLastAccount does: the last sync is forgotten, the next run asks to join.
    await s.tablet.store.remove('meta/sync.json');
    const join = await s.tablet.sync.run();
    assert.equal(join.status, 'joinNeeded');
    assert.deepEqual(await s.tablet.names(), ['Lampe', 'Masque A'], 'nothing was dropped');
    assert.equal((await s.tablet.pending()).length, 1, 'the change waits for the join, which sends it to B');
  } finally {
    s.cleanup();
  }
});

test('« Prendre » offline changes nothing on the device', async () => {
  const s = await twoAccounts();
  try {
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const metaBefore = await s.tablet.meta();
    s.tablet.core.before.bgitClone = () => {
      throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
    };
    await assert.rejects(s.tablet.sync.takeAccount(), /UNREACHABLE/);
    assert.deepEqual(await s.tablet.names(), ['Masque A']);
    assert.deepEqual(await s.tablet.meta(), metaBefore);
    delete s.tablet.core.before.bgitClone;
    assert.equal((await s.tablet.sync.run()).status, 'differentAccount', 'the choice is still asked');
  } finally {
    s.cleanup();
  }
});

test('« Prendre » with B’s encrypted items under a key this device does not hold: they are written locked, the run reports the key missing', async () => {
  const s = await twoAccounts();
  try {
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const taken = await s.tablet.sync.takeAccount();
    assert.equal(taken.keyMissing, true, 'B’s key is the other device’s: the usual unlock flow follows');
    assert.equal(s.tablet.box.getAccountKid(), JSON.parse(s.remoteB.files()['keys/account.json']).kid);
  } finally {
    s.cleanup();
  }
});

test('the count of changes not sent: one per synced file waiting, never meta files or key files', () => {
  assert.equal(pendingItemCount([]), 0);
  assert.equal(pendingItemCount(['gear/a.json', 'gear/a.json', 'kits/k.json', 'profile/diver.json', 'settings/settings.json']), 4);
  assert.equal(pendingItemCount(['meta/other.json', 'keys/recovery.json', 'gear/b.json']), 1);
});

test('the settings of the account taken apply as they are; this device’s own choices are forgotten, not sent', () => {
  const local = { values: { 'app.theme': 'dark', 'core.gfLow': 40, 'app.mediaPhotos': 'all' }, setAt: { 'app.theme': '2026-12-06T10:00:00.000Z', 'core.gfLow': '2026-12-06T10:00:00.000Z', 'app.mediaPhotos': '2026-12-06T10:00:00.000Z' } };
  const file = { format: 1, values: { 'app.theme': 'light' }, setAt: { 'app.theme': '2026-11-01T00:00:00.000Z', 'core.gfHigh': '2026-11-02T00:00:00.000Z' }, updatedAt: '2026-11-02T00:00:00.000Z' };
  const incoming = takenSettings(local, file);
  assert.deepEqual(incoming['app.theme'], { at: '2026-11-01T00:00:00.000Z', present: true, value: 'light' }, 'the account’s older value wins anyway');
  assert.deepEqual(incoming['core.gfHigh'], { at: '2026-11-02T00:00:00.000Z', present: false });
  assert.deepEqual(incoming['core.gfLow'], { at: '', present: false, forget: true });
  assert.equal(incoming['app.mediaPhotos'], undefined, 'a setting of this device alone stays');
  assert.deepEqual(takenSettings({ values: { 'app.theme': 'light' }, setAt: { 'app.theme': '2026-11-01T00:00:00.000Z' } }, file)['app.theme'], undefined, 'nothing to do when they agree');
});
