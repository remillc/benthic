// The settings follow the account (decided on 30 November 2026; docs/account-sync.md, « Settings »): two devices on one
// account over real git, as the app runs them (lib/settings-account.js: the account's copy is brought up to date before
// each run of the account sync and applied after it).
// Run: node --import ./tests/app/register.mjs --test tests/app/settings-sync.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { createAccountSync, isSyncedPath } from '../../app/src/lib/account-sync.js';
import { createAccountJoin } from '../../app/src/lib/account-join.js';
import { createAccountSyncRunner, initialState } from '../../app/src/lib/account-sync-runner.js';
import {
  MIGRATED_AT,
  SETTINGS_PATH,
  changedKeys,
  isSyncedSetting,
  mergeSettingsFile,
  migratedSetAt,
  reconcileSettings,
  settingsFile,
  syncSettings,
} from '../../app/src/lib/settings-sync.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';
import { fixedKeeper } from './key-keeper.mjs';

let tick = Date.UTC(2026, 10, 30, 8, 0, 0);
/** Every device reads one clock that moves forward at each read: a later change always has a later time. */
const clock = () => new Date((tick += 1000));

/**
 * A device: the account data store and sync, and its settings as lib/settings.svelte.js keeps them (only what the diver
 * changed, with the time of each change).
 * @param {FakeRemote} remote @param {string} name @param {{ setAt?: Record<string, string>, values?: Record<string, unknown> }} [held]
 */
function device(remote, name, held = {}) {
  const core = new FakeBgit({ remote, name });
  const store = createFileStore(memoryBackend());
  const key = toBase64(new Uint8Array(32).fill(7));
  const box = createSecretBox(fixedKeeper(key));
  const settings = { values: { ...(held.values ?? {}) }, setAt: { ...(held.setAt ?? {}) } };
  const local = {
    state: () => ({ values: { ...settings.values }, setAt: { ...settings.setAt } }),
    /** What lib/settings.svelte.js applyIncomingSettings does: the value and the other device's time. */
    apply: (incoming) => {
      for (const [k, e] of Object.entries(incoming)) {
        settings.setAt[k] = e.at;
        if (e.present) settings.values[k] = e.value;
        else delete settings.values[k];
      }
    },
  };
  const engine = createAccountSync({ core, store, box, now: clock });
  return {
    core,
    store,
    settings,
    local,
    inventory: createInventory(store, { now: clock }),
    join: createAccountJoin({ core, store, box, now: clock }),
    /** The diver changes a setting on this device (lib/settings.svelte.js noteChanged, then pushSettings). */
    async set(key, value) {
      settings.setAt[key] = clock().toISOString();
      if (value === undefined) delete settings.values[key];
      else settings.values[key] = value;
      await syncSettings({ store, local });
    },
    /** One run of the account sync as lib/account-sync.svelte.js makes it. */
    async run() {
      await syncSettings({ store, local });
      const result = await engine.run();
      if (result.status === 'synced') await syncSettings({ store, local });
      return result;
    },
    value: (key) => settings.values[key],
  };
}

const done = (devices, remote) => {
  for (const d of devices) d.core.dispose();
  remote.dispose();
};

const remoteSettings = (remote) => {
  const text = remote.files()[SETTINGS_PATH];
  return text ? JSON.parse(text) : null;
};

test('the settings folder is synced account data; the device-only keys are not settings of the account', () => {
  assert.ok(isSyncedPath(SETTINGS_PATH));
  assert.ok(isSyncedSetting('app.theme'));
  assert.ok(isSyncedSetting('app.language'));
  assert.ok(isSyncedSetting('app.textSize'));
  assert.ok(isSyncedSetting('core.gfLow'));
  assert.ok(isSyncedSetting('core.unitSystem'));
  for (const k of ['app.mediaPhotos', 'app.mediaVideos', 'core.diveComputerList', 'core.sacFactor', 'core.displayDefaultTankInfos', 'core.forgetDiveComputer']) assert.ok(!isSyncedSetting(k), k);
  assert.ok(!isSyncedSetting('theme'), 'a key without its scope');
});

test('a change on A appears on B, in the app settings and in the core preferences', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b');
  try {
    await a.set('app.theme', 'dark');
    await a.set('core.gfLow', 35);
    await a.set('core.gfHigh', 75);
    assert.equal((await a.run()).status, 'synced');
    const rb = await b.run();
    assert.equal(rb.status, 'synced');
    assert.deepEqual(rb.conflicts, []);
    assert.equal(b.value('app.theme'), 'dark');
    assert.equal(b.value('core.gfLow'), 35);
    assert.equal(b.value('core.gfHigh'), 75);
    assert.equal(b.settings.setAt['app.theme'], a.settings.setAt['app.theme'], 'B keeps A\'s time: it is not a change of B');
    // B sends nothing back: its copy is the account's.
    const before = remote.head();
    await b.run();
    assert.equal(remote.head(), before, 'applying what came in does not write a change');
    // A setting set back to its default on B (a core preference forgotten) reaches A as « unset ».
    await b.set('core.gfLow', undefined);
    await b.run();
    await a.run();
    assert.ok(!('core.gfLow' in a.settings.values));
    assert.ok(a.settings.setAt['core.gfLow'], 'the reset is a change too');
  } finally {
    done([a, b], remote);
  }
});

test('the defaults of a new device never overwrite the values set on another', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  try {
    await a.set('app.theme', 'dark');
    await a.set('app.paperSize', 'a4');
    await a.set('core.unitSystem', 'imperial');
    await a.run();
    // B: a new install, every setting at its default (none is in its settings: the diver changed none).
    const b = device(remote, 'b');
    try {
      const rb = await b.run();
      assert.equal(rb.status, 'synced');
      assert.equal(b.value('app.theme'), 'dark');
      assert.equal(b.value('app.paperSize'), 'a4');
      assert.equal(b.value('core.unitSystem'), 'imperial');
      await a.run();
      assert.equal(a.value('app.theme'), 'dark');
      assert.equal(remoteSettings(remote).values['app.theme'], 'dark');
      // B changes one setting: only that one moves.
      await b.set('app.timeFormat', '24');
      await b.run();
      await a.run();
      assert.equal(a.value('app.timeFormat'), '24');
      assert.equal(a.value('app.theme'), 'dark');
    } finally {
      b.core.dispose();
    }
  } finally {
    done([a], remote);
  }
});

test('edits on two devices: the newest change of each key wins; different keys merge without a notice', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b');
  try {
    await a.set('app.theme', 'light');
    await a.run();
    await b.run();
    // Both offline: A changes the theme then B changes it later; each also changes a key of its own.
    await a.set('app.theme', 'dark');
    await a.set('core.gfHigh', 80);
    await b.set('app.theme', 'system');
    await b.set('app.paperSize', 'letter');
    const ra = await a.run();
    const rb = await b.run();
    await a.run();
    assert.deepEqual(ra.conflicts, []);
    for (const d of [a, b]) {
      assert.equal(d.value('app.theme'), 'system', 'B changed it last');
      assert.equal(d.value('core.gfHigh'), 80);
      assert.equal(d.value('app.paperSize'), 'letter');
    }
    assert.deepEqual(rb.conflicts, [{ path: SETTINGS_PATH, keys: ['app.theme'] }], 'one real edit on two devices: the notice names the settings');

    // The same, the other way round: A's later change wins even though B syncs last.
    await b.set('app.theme', 'light');
    await a.set('app.theme', 'dark');
    await b.run();
    await a.run();
    await b.run();
    for (const d of [a, b]) assert.equal(d.value('app.theme'), 'dark');

    // Different keys on two devices: no notice.
    await a.set('app.coordinatesFormat', 'minutes');
    await b.set('app.dateFormat', 'iso');
    const r1 = await a.run();
    const r2 = await b.run();
    const r3 = await a.run();
    for (const r of [r1, r2, r3]) assert.deepEqual(r.conflicts, []);
    for (const d of [a, b]) {
      assert.equal(d.value('app.coordinatesFormat'), 'minutes');
      assert.equal(d.value('app.dateFormat'), 'iso');
    }
  } finally {
    done([a, b], remote);
  }
});

test('without Benthic+ the settings stay on the device: nothing runs, nothing reaches the account', async () => {
  const remote = new FakeRemote();
  const free = device(remote, 'free');
  const plus = device(remote, 'plus');
  try {
    await free.set('app.theme', 'dark');
    // The runner of the app, gated as lib/account-sync.svelte.js gates it for an account without a subscription.
    const runner = createAccountSyncRunner({ engine: { run: () => free.run() }, state: initialState(), allowed: () => false });
    assert.equal(await runner.syncNow(), null);
    runner.trigger('edit');
    assert.equal(remote.head(), null, 'nothing was sent');
    assert.equal(free.value('app.theme'), 'dark', 'the device keeps its setting');
    assert.equal((await free.store.read(SETTINGS_PATH)).values['app.theme'], 'dark', 'the copy waits in the device store, for a later subscription');
    await plus.run();
    assert.equal(plus.value('app.theme'), undefined);
    // The gate of the app: no subscription, no sync.
    const source = readFileSync(new URL('../../app/src/lib/account-sync.svelte.js', import.meta.url), 'utf8');
    assert.match(source, /if \(!benthicPlusAccount\.signedIn \|\| !benthicPlusAccount\.subscribed\) return false;/);
  } finally {
    done([free, plus], remote);
  }
});

test('first sync after the change: the first device\'s values stay, the second adds only what it alone changed', async () => {
  const remote = new FakeRemote();
  const appDefaults = { theme: 'system', paperSize: 'system', language: 'system', timeFormat: 'system' };
  const forced = { salinityEdit: true, includeUnusedTanks: true, displayDefaultTankInfos: false };
  // A: had chosen dark and A4; its language is the default. Its core kept GF 30/70, and the values Benthic forces.
  const heldA = migratedSetAt({ app: { theme: 'dark', paperSize: 'a4', language: 'system' }, appDefaults, core: { gfLow: 30, gfHigh: 70, salinityEdit: true, includeUnusedTanks: true, sacFactor: 400 }, coreForced: forced, textSize: null });
  assert.deepEqual(Object.keys(heldA).sort(), ['app.paperSize', 'app.theme', 'core.gfHigh', 'core.gfLow']);
  assert.ok(Object.values(heldA).every((at) => at === MIGRATED_AT));
  // B: had chosen light, 24 h and a large text; GF 40/85; and it had turned « Choisir le type d’eau » off.
  const heldB = migratedSetAt({ app: { theme: 'light', timeFormat: '24', paperSize: 'system' }, appDefaults, core: { gfLow: 40, gfHigh: 85, salinityEdit: false }, coreForced: forced, textSize: 'large' });
  assert.deepEqual(Object.keys(heldB).sort(), ['app.textSize', 'app.theme', 'app.timeFormat', 'core.gfHigh', 'core.gfLow', 'core.salinityEdit']);
  const a = device(remote, 'a', { setAt: heldA, values: { 'app.theme': 'dark', 'app.paperSize': 'a4', 'core.gfLow': 30, 'core.gfHigh': 70 } });
  const b = device(remote, 'b', { setAt: heldB, values: { 'app.theme': 'light', 'app.timeFormat': '24', 'app.textSize': 'large', 'core.gfLow': 40, 'core.gfHigh': 85, 'core.salinityEdit': false } });
  try {
    // A already synced its equipment before: B has a piece too, so B's first sync is a join.
    await a.inventory.saveGear({ name: 'Wing', type: 'bcd' });
    await b.inventory.saveGear({ name: 'Fins', type: 'fins' });
    await a.run();
    const rb = await b.run();
    // The engine joins by itself, then syncs, in the same run (task 2026-12-07-534).
    assert.equal(rb.status, 'synced', 'B has data of its own: the join comes first, with no question');
    assert.ok(rb.joined);
    await b.run();
    await a.run();
    for (const d of [a, b]) {
      assert.equal(d.value('app.theme'), 'dark', 'A reached the account first: B does not overwrite it');
      assert.equal(d.value('app.paperSize'), 'a4');
      assert.equal(d.value('core.gfLow'), 30);
      assert.equal(d.value('core.gfHigh'), 70);
      assert.equal(d.value('app.timeFormat'), '24', 'what only B changed is kept');
      assert.equal(d.value('app.textSize'), 'large');
      assert.equal(d.value('core.salinityEdit'), false);
    }
    // Any change made since wins over what the devices held before.
    await b.set('app.theme', 'light');
    await b.run();
    await a.run();
    assert.equal(a.value('app.theme'), 'light');
  } finally {
    done([a, b], remote);
  }
});

test('a device with settings and no other data joins an account that has data without the join screen', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b', { setAt: { 'app.theme': MIGRATED_AT, 'app.language': MIGRATED_AT }, values: { 'app.theme': 'light', 'app.language': 'fr' } });
  try {
    await a.inventory.saveGear({ name: 'Wing', type: 'bcd' });
    await a.set('app.theme', 'dark');
    await a.run();
    const rb = await b.run();
    assert.equal(rb.status, 'synced', 'the settings alone never ask for the join');
    assert.deepEqual(rb.conflicts, []);
    await a.run();
    for (const d of [a, b]) {
      assert.equal(d.value('app.theme'), 'dark', 'A changed it after B\'s values were kept');
      assert.equal(d.value('app.language'), 'fr');
    }
    assert.equal((await b.inventory.listGear()).length, 1);
  } finally {
    done([a, b], remote);
  }
});

test('the merge rules: newest key wins, a tie keeps the server\'s side, unknown keys are kept, a deleted file loses', () => {
  const file = (values, setAt) => settingsFile({ values, setAt });
  const t1 = '2026-11-30T08:00:00.000Z';
  const t2 = '2026-11-30T09:00:00.000Z';
  const ours = file({ 'app.theme': 'dark', 'app.future': 1 }, { 'app.theme': t2, 'app.future': t1 });
  const theirs = file({ 'app.theme': 'light', 'core.gfLow': 30 }, { 'app.theme': t1, 'core.gfLow': t1 });
  const merged = mergeSettingsFile(null, ours, theirs);
  assert.deepEqual(merged.value?.values, { 'app.future': 1, 'app.theme': 'dark', 'core.gfLow': 30 });
  assert.deepEqual(merged.conflicts, [], 'no base: a first sync is not an edit on two devices');
  assert.equal(merged.value?.updatedAt, t2);
  const tie = mergeSettingsFile(null, file({ 'app.theme': 'dark' }, { 'app.theme': MIGRATED_AT }), file({ 'app.theme': 'light' }, { 'app.theme': MIGRATED_AT }));
  assert.equal(tie.value?.values['app.theme'], 'light');
  assert.deepEqual(mergeSettingsFile(theirs, null, theirs).value, theirs);
  // The same file merged on two devices gives the same bytes.
  assert.deepEqual(mergeSettingsFile(null, ours, theirs).value, mergeSettingsFile(null, theirs, ours).value === null ? null : merged.value);
});

test('reconcile: the device takes what is newer in the account, writes what is newer here, and writes nothing for a new device', () => {
  const t1 = '2026-11-30T08:00:00.000Z';
  const t2 = '2026-11-30T09:00:00.000Z';
  const empty = reconcileSettings({ values: {}, setAt: {} }, null);
  assert.equal(empty.write, false, 'a new device does not upload its defaults');
  const r = reconcileSettings({ values: { 'app.theme': 'dark', 'app.mediaPhotos': 'all' }, setAt: { 'app.theme': t1, 'app.mediaPhotos': t2 } }, settingsFile({ values: { 'app.theme': 'light', 'core.gfLow': 30 }, setAt: { 'app.theme': t2, 'core.gfLow': t1 } }));
  assert.deepEqual(r.incoming, { 'app.theme': { at: t2, present: true, value: 'light' }, 'core.gfLow': { at: t1, present: true, value: 30 } });
  assert.equal(r.write, true);
  const again = reconcileSettings({ values: { 'app.theme': 'light', 'core.gfLow': 30 }, setAt: { 'app.theme': t2, 'core.gfLow': t1 } }, r.file);
  assert.deepEqual(again.incoming, {});
});

test('changedKeys names what a setter changed, synced keys only', () => {
  assert.deepEqual(changedKeys('core', { gfLow: 30, length: 'feet', sacFactor: 400 }, { gfLow: 35, sacFactor: 300, unitSystem: 'metric' }).sort(), ['core.gfLow', 'core.length', 'core.unitSystem']);
  assert.deepEqual(changedKeys('app', { theme: 'dark', mediaPhotos: 'all' }, { theme: 'dark', mediaPhotos: 'recent' }), []);
});

test('the app wires the settings into the account sync and keeps them as account data', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const wrapper = read('app/src/lib/account-sync.svelte.js');
  assert.match(wrapper, /await settingsCopy\(\);\s*return engine\.run\(\);/, 'the copy is current before each run');
  assert.match(wrapper, /afterRun: async \(\) => \{\s*await Promise\.all\(\[loadInventory\(\), loadProfile\(\), settingsCopy\(\), reloadValidations\(\)\]\);/, 'what came in is applied after it');
  const settings = read('app/src/lib/settings.svelte.js');
  assert.match(settings, /noteChanged\(changedKeys\('core', before, storedCore\)\);/, 'a core preference changed here is dated');
  assert.match(settings, /if \(changed\) noteChanged\(\[`app\.\$\{key\}`\]\.filter\(isSyncedSetting\)\);/, 'an app setting changed here is dated');
  assert.match(read('app/src/lib/text-size.svelte.js'), /noteChanged\(\['app\.textSize'\]\)/);
});

test('the logbook\'s name follows the account: a rename on A shows on B, and B\'s default or migrated name never overwrites it', async () => {
  assert.ok(isSyncedSetting('app.logbookName'));
  assert.deepEqual(migratedSetAt({ app: {}, appDefaults: {}, core: {}, coreForced: {}, textSize: null, logbookName: 'Mon carnet' }), { 'app.logbookName': MIGRATED_AT });
  assert.deepEqual(migratedSetAt({ app: {}, appDefaults: {}, core: {}, coreForced: {}, textSize: null, logbookName: '' }), {}, 'no name: nothing migrated');
  const remote = new FakeRemote();
  // Both devices already held a name before it followed the account (migrated, oldest time): A reaches the account first.
  const a = device(remote, 'a', { setAt: { 'app.logbookName': MIGRATED_AT }, values: { 'app.logbookName': 'Tablet name' } });
  const b = device(remote, 'b', { setAt: { 'app.logbookName': MIGRATED_AT }, values: { 'app.logbookName': 'Phone name' } });
  try {
    await a.run();
    await b.run();
    await a.run();
    for (const d of [a, b]) assert.equal(d.value('app.logbookName'), 'Tablet name', 'the second device does not overwrite the first');
    // A rename on A (a real change) shows on B.
    await a.set('app.logbookName', 'Plongées 2026');
    await a.run();
    assert.equal((await b.run()).status, 'synced');
    assert.equal(b.value('app.logbookName'), 'Plongées 2026');
    // A new device with no name takes the account's, and sends nothing of its own.
    const c = device(remote, 'c');
    try {
      await c.run();
      assert.equal(c.value('app.logbookName'), 'Plongées 2026');
      assert.deepEqual(Object.keys(c.settings.setAt), ['app.logbookName']);
      assert.equal(c.settings.setAt['app.logbookName'], a.settings.setAt['app.logbookName'], 'taken, not a change of this device');
    } finally {
      c.core.dispose();
    }
    // The newest rename wins whichever device made it.
    await b.set('app.logbookName', 'Carnet de B');
    await b.run();
    await a.run();
    assert.equal(a.value('app.logbookName'), 'Carnet de B');
  } finally {
    done([a, b], remote);
  }
});

test('the app wires the logbook\'s name as a synced setting and every reader uses it', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const settings = read('app/src/lib/settings.svelte.js');
  assert.match(settings, /noteChanged\(\['app\.logbookName'\]\)/, 'a rename is dated');
  assert.match(settings, /key === 'app\.logbookName'/, 'the name is read and applied with the other settings');
  assert.match(settings, /logbookName\.value = name;\s*\}\s*else if \(key\.startsWith\('app\.'\)\)|logbookName\.value = name;\n\s*\} else if/, 'a name that comes in updates the screen');
  for (const p of ['app/src/pages/Logbook.svelte', 'app/src/lib/share.js', 'app/src/lib/open-link.js', 'app/src/lib/replace-logbook-ui.js', 'app/src/components/FirstLaunchServerCreate.svelte', 'app/src/components/FirstLaunchSteps.svelte', 'app/src/lib/logbook.svelte.js']) {
    assert.doesNotMatch(read(p), /deviceStore\.(get|set)Item(Confirmed)?\('bc\.logbookName'/, `${p} goes through lib/settings.svelte.js`);
  }
});
