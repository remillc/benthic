// A new device signs in to a Benthic+ account (bug of 19 December 2026: a new Mac showed units that were not the account's).
// Device A is the model of tests/app/settings-sync.test.mjs; device B is the app's own lib/settings.svelte.js (a new install:
// nothing in its store), its settings applied to a core that follows Subsurface's rules for the units
// (core/libbenthic/settings.cpp `set_prefs`: the changes in their order, a system sets the five units, one unit alone makes the
// system « personalize »). Both over real git.
// Run: node --import ./tests/app/register.mjs --test tests/app/settings-fresh-device.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BenthicCore } from 'benthic-core';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createAccountSync } from '../../app/src/lib/account-sync.js';
import { SETTINGS_PATH, syncSettings } from '../../app/src/lib/settings-sync.js';
import { applyIncomingSettings, localSettingsState, settings } from '../../app/src/lib/settings.svelte.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';
import { fixedKeeper } from './key-keeper.mjs';

let tick = Date.UTC(2026, 11, 19, 8, 0, 0);
const clock = () => new Date((tick += 1000));

const UNITS = ['length', 'temperature', 'pressure', 'volume', 'weight'];
const METRIC = { length: 'm', temperature: 'C', pressure: 'bar', volume: 'l', weight: 'kg' };
const IMPERIAL = { length: 'ft', temperature: 'F', pressure: 'psi', volume: 'cuft', weight: 'lbs' };
const DEFAULTS = { unitSystem: 'metric', ...METRIC, gfLow: 30, gfHigh: 75 };

/** The core of device B: Subsurface's preferences, changed as set_prefs does. */
function fakeCore() {
  const prefs = { ...DEFAULTS };
  BenthicCore.getPrefs = async () => ({ ...prefs, defaults: { ...DEFAULTS } });
  BenthicCore.setPrefs = async ({ changes }) => {
    let unitChanged = false;
    for (const [key, value] of Object.entries(changes)) {
      if (key === 'unitSystem') {
        prefs.unitSystem = value;
        if (value !== 'personalize') Object.assign(prefs, value === 'imperial' ? IMPERIAL : METRIC);
      } else {
        if (UNITS.includes(key)) unitChanged = true;
        prefs[key] = value;
      }
    }
    if (unitChanged && !('unitSystem' in changes)) prefs.unitSystem = 'personalize';
    return {};
  };
  return prefs;
}

/** A device's account data store and sync. */
function account(remote, name) {
  const core = new FakeBgit({ remote, name });
  const store = createFileStore(memoryBackend());
  const box = createSecretBox(fixedKeeper(toBase64(new Uint8Array(32).fill(7))));
  return { core, store, engine: createAccountSync({ core, store, box, now: clock }) };
}

test('a new device that signs in takes the account\'s units and settings, and writes nothing back', async () => {
  const remote = new FakeRemote();
  const a = account(remote, 'a');
  const b = account(remote, 'b');
  const core = fakeCore();
  try {
    // Device A, as lib/settings.svelte.js records it: the diver first set the units one by one (Personnalisé), then chose
    // Impérial, which forgets the five units kept one by one (setCorePrefs: they leave `setAt` without a value).
    const held = { values: {}, setAt: {} };
    const localA = {
      state: () => ({ values: { ...held.values }, setAt: { ...held.setAt } }),
      apply: () => assert.fail('A receives nothing'),
    };
    let at = clock().toISOString();
    Object.assign(held.values, { 'core.unitSystem': 'personalize', 'core.length': 'ft', 'core.temperature': 'C', 'core.pressure': 'psi', 'core.volume': 'l', 'core.weight': 'kg' });
    for (const k of Object.keys(held.values)) held.setAt[k] = at;
    await syncSettings({ store: a.store, local: localA });
    at = clock().toISOString();
    held.values['core.unitSystem'] = 'imperial';
    for (const u of UNITS) delete held.values[`core.${u}`];
    for (const k of ['core.unitSystem', ...UNITS.map((u) => `core.${u}`)]) held.setAt[k] = at;
    held.values['core.gfLow'] = 40;
    held.setAt['core.gfLow'] = at;
    held.values['app.theme'] = 'dark';
    held.setAt['app.theme'] = at;
    held.values['app.ppUnit'] = 'ata';
    held.setAt['app.ppUnit'] = at;
    await syncSettings({ store: a.store, local: localA });
    assert.equal((await a.engine.run()).status, 'synced');
    const sent = remote.files()[SETTINGS_PATH];
    assert.ok(sent);

    // Device B: a new install that signs in. One run of the account sync as lib/account-sync.svelte.js makes it.
    const localB = { state: localSettingsState, apply: applyIncomingSettings };
    assert.deepEqual(localSettingsState().setAt, {}, 'a new install has changed nothing');
    const { wrote } = await syncSettings({ store: b.store, local: localB });
    assert.equal(wrote, false, 'a new install writes no copy before its first sync');
    assert.equal((await b.engine.run()).status, 'synced');
    await syncSettings({ store: b.store, local: localB });

    // B shows the account's settings.
    assert.equal(core.unitSystem, 'imperial');
    assert.deepEqual(Object.fromEntries(UNITS.map((u) => [u, core[u]])), IMPERIAL, 'the five units are Impérial\'s, not the defaults');
    assert.equal(core.gfLow, 40);
    assert.equal(settings.theme, 'dark');
    assert.equal(settings.ppUnit, 'ata');

    // Nothing goes back to the account: its copy is unchanged.
    const head = remote.head();
    await syncSettings({ store: b.store, local: localB });
    await b.engine.run();
    assert.equal(remote.head(), head, 'B sends nothing');
    assert.equal(remote.files()[SETTINGS_PATH], sent, 'the account\'s copy is A\'s');
  } finally {
    delete BenthicCore.getPrefs;
    delete BenthicCore.setPrefs;
    a.core.dispose();
    b.core.dispose();
    remote.dispose();
  }
});
