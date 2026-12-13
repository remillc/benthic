// Another Benthic+ account on a device that already synced (inbox task 2026-12-06-520; docs/account-sync.md, « Another account
// on a device that already synced »): the device names the account it last synced with, counts the changes not sent to it, and
// « Garder seulement les données de mon compte » replaces its copy with the signed-in account's without writing anything to either account.
// The engine (app/src/lib/account-sync.js) runs over real git (tests/app/fake-bgit.mjs): one remote per account.
import test from 'node:test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, keyringOf, toBase64 } from '../../app/src/lib/secret-box.js';
import { createProfile, emptyInfo } from '../../app/src/lib/profile.js';
import { repositoryKey } from '../../app/src/lib/server-logbook.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { createAccountSync, isSyncedPath, pendingItemCount, workingCopyName, workingCopyOf } from '../../app/src/lib/account-sync.js';
import { takenSettings } from '../../app/src/lib/settings-sync.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';

let tick = Date.UTC(2026, 11, 6, 8, 0, 0);
const now = () => new Date((tick += 1000));

const URL_A = 'https://server.example/a/log.git';
const URL_B = 'https://server.example/b/log.git';

/** @param {number} byte */
const boxFor = (byte) => {
  const keeper = keeperFor(byte);
  return Object.assign(createSecretBox(keeper), { keeper });
};

/** A keeper that keeps what is written (the secure storage). @param {number} byte */
function keeperFor(byte) {
  let key = toBase64(new Uint8Array(32).fill(byte));
  return { read: async () => key, write: async (/** @type {string} */ k) => void (key = k), hadKey: async () => true, text: () => key };
}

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

test('« Garder seulement les données de mon compte » replaces this device’s account data with B’s and leaves A intact on the server', async () => {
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
    // What account-sync.svelte.js forgetLastAccount does: the last sync is forgotten, the next run joins; here it first waits
    // for B's key, which this device does not hold (with the key it joins by itself, task 2026-12-07-534).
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

test('« Prendre » with a folder the system will not let go: another folder is used, and the next syncs stay on it', async () => {
  const s = await twoAccounts();
  try {
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    const usual = workingCopyName(URL_B);
    // What an interrupted removal left, and a file in it held open by another program.
    mkdirSync(join(s.tablet.core.root, usual, '.git'), { recursive: true });
    s.tablet.core.heldFolders.add(usual);
    const taken = await s.tablet.sync.takeAccount();
    assert.equal(taken.status, 'synced');
    assert.equal(await workingCopyOf(s.tablet.store, URL_B), `${usual}-1`);
    assert.ok(!(await s.tablet.names()).includes('Masque A'), 'the device holds B’s data');
    await s.tablet.inventory.saveGear({ name: 'Lampe', type: 'light' });
    const next = await s.tablet.sync.run();
    assert.equal(next.status, 'synced');
    assert.equal(next.sent, 1);
    assert.ok(!isSyncedPath('meta/working-copy.json'));
  } finally {
    s.cleanup();
  }
});

test('a first sync (« Ajouter ») with a folder the system will not let go uses another one too', async () => {
  const s = await twoAccounts();
  try {
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    s.tablet.core.heldFolders.add(workingCopyName(URL_B));
    await s.tablet.store.remove('meta/sync.json');
    assert.equal((await s.tablet.sync.run()).status, 'joinNeeded');
    assert.equal(await workingCopyOf(s.tablet.store, URL_B), `${workingCopyName(URL_B)}-1`);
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

// ---- The keys of two accounts on one device (follow-up of task 2026-12-06-520) ----

test('a device key kept by an older version is recorded as the key of the account it last synced with, unchanged', async () => {
  const s = await twoAccounts();
  try {
    const kidA = await s.tablet.box.deviceKid();
    // What an older version kept: the single key, nothing recorded.
    const legacy = toBase64(new Uint8Array(32).fill(7));
    let current = legacy;
    const older = createSecretBox({ read: async () => current, write: async (k) => void (current = k), hadKey: async () => true });
    const sync = createAccountSync({ core: s.tablet.core, store: s.tablet.store, box: older, now, accountEmail: () => 'vous@example.com' });
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    assert.equal((await sync.run()).status, 'differentAccount');
    const ring = keyringOf(current);
    assert.equal(ring.device, kidA);
    assert.equal(ring.keys[kidA], legacy, 'the same key, kept');
    assert.equal(ring.tied[kidA], repositoryKey(URL_A), 'recorded as A’s');
  } finally {
    s.cleanup();
  }
});

test('taking B’s key never overwrites A’s: both stay on the device, and back on A its sealed data open and seal with A’s key', async () => {
  const s = await twoAccounts();
  try {
    const profileA = createProfile(s.tablet.store, s.tablet.box, { now });
    const info = emptyInfo();
    info.bloodGroup = 'AB+';
    await profileA.saveInfo(info);
    assert.equal((await s.tablet.sync.run()).status, 'synced');
    const kidA = /** @type {string} */ (await s.tablet.box.deviceKid());
    const sealedA = JSON.parse(s.remoteA.files()['profile/diver.json']).enc;
    assert.equal(sealedA.kid, kidA);

    // B: take its data, then receive its key (as pairing or the recovery key do).
    s.tablet.signIn(s.remoteB, URL_B, 'vous@example.com');
    assert.equal((await s.tablet.sync.run()).status, 'differentAccount');
    const taken = await s.tablet.sync.takeAccount();
    assert.equal(taken.keyMissing, true);
    const keyB = /** @type {string} */ (await s.other.box.accountKeyBase64());
    const kidB = await s.tablet.box.adoptAccountKey(keyB);
    await s.tablet.box.persistAccountKey();
    assert.notEqual(kidB, kidA);
    const ring = keyringOf(s.tablet.box.keeper.text());
    assert.equal(ring.device, kidB);
    assert.equal(ring.keys[kidA], toBase64(new Uint8Array(32).fill(7)), 'A’s key is still kept');
    assert.ok(ring.keys[kidB]);

    // After a restart (a new box over the same storage), back to A.
    const box = createSecretBox(s.tablet.box.keeper);
    const sync = createAccountSync({ core: s.tablet.core, store: s.tablet.store, box, now, accountEmail: () => 'marc@example.com' });
    s.tablet.signIn(s.remoteA, URL_A, 'marc@example.com');
    assert.equal((await sync.run()).status, 'differentAccount');
    const back = await sync.takeAccount();
    assert.equal(back.keyMissing, false, 'A’s key is found');
    assert.equal(box.getAccountKid(), kidA);
    assert.deepEqual(await box.open(sealedA, { id: 'profile', format: 1 }).then((v) => v.bloodGroup), 'AB+');
    const again = await box.seal({ x: 1 }, { id: 'x', format: 1 });
    assert.equal(again.kid, kidA, 'A’s data are sealed with A’s key, not B’s');
  } finally {
    s.cleanup();
  }
});

test('an account without a key never gets another account’s key: B gets a new one, A’s data stay closed to it', async () => {
  const remoteA = new FakeRemote();
  const remoteB = new FakeRemote();
  const tablet = device(remoteA, URL_A, 'marc@example.com', 'tablet');
  try {
    const profile = createProfile(tablet.store, tablet.box, { now });
    const info = emptyInfo();
    info.bloodGroup = 'AB+';
    await profile.saveInfo(info);
    assert.equal((await tablet.sync.run()).status, 'synced');
    const kidA = JSON.parse(remoteA.files()['keys/account.json']).kid;
    assert.equal(kidA, await tablet.box.deviceKid(), 'A took the device’s own key');
    const sealedA = JSON.parse(remoteA.files()['profile/diver.json']).enc;

    // B is new and empty. « Ajouter ces données à B »: the device's data go to B.
    tablet.signIn(remoteB, URL_B, 'vous@example.com');
    assert.equal((await tablet.sync.run()).status, 'differentAccount');
    await tablet.store.remove('meta/sync.json');
    assert.equal((await tablet.sync.run()).status, 'synced');
    const kidB = JSON.parse(remoteB.files()['keys/account.json']).kid;
    assert.notEqual(kidB, kidA, 'B got a key of its own');
    assert.equal(JSON.parse(remoteB.files()['profile/diver.json']).enc.kid, kidB, 'what went to B is sealed with B’s key');

    // B's key alone (another device of B) cannot open A's sealed data.
    const keyB = keyringOf(tablet.box.keeper.text()).keys[kidB];
    assert.ok(keyB);
    const onlyB = createSecretBox({ read: async () => keyB, write: async () => {}, hadKey: async () => true });
    await assert.rejects(onlyB.open(sealedA, { id: 'profile', format: 1 }), /MISSING_DATA_KEY/);
    // This device keeps both, each recorded with its account.
    const ring = keyringOf(tablet.box.keeper.text());
    assert.equal(ring.tied[kidA], repositoryKey(URL_A));
    assert.equal(ring.tied[kidB], repositoryKey(URL_B));
  } finally {
    tablet.core.dispose();
    remoteA.dispose();
    remoteB.dispose();
  }
});

test('a device key never tied to an account becomes the first account’s key, as before', async () => {
  const remote = new FakeRemote();
  const fresh = device(remote, URL_A, 'marc@example.com', 'fresh', 5);
  try {
    await fresh.inventory.saveGear({ name: 'Lampe', type: 'light' });
    assert.equal((await fresh.sync.run()).status, 'synced');
    assert.equal(JSON.parse(remote.files()['keys/account.json']).kid, await fresh.box.deviceKid());
  } finally {
    fresh.core.dispose();
    remote.dispose();
  }
});
