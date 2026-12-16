// The cylinder types a new logbook starts with (task 2026-12-12-582): the ten names, the creation paths, the rule that an
// existing logbook is never changed and that a deleted type never comes back. The core is a small stand-in.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { BenthicCore } from 'benthic-core';
import { NEW_LOGBOOK_CYLINDER_TYPES, newLogbookTypeFiles } from '../../app/src/lib/default-cylinder-types.js';
import { createDeviceLogbook } from '../../app/src/lib/release-welcome.js';
import { markNewLogbook, takeNewLogbook } from '../../app/src/lib/desktop-first-launch.js';

const library = await import('../../app/src/lib/cylinder-type-library.svelte.js');
const inventoryState = await import('../../app/src/lib/inventory.svelte.js');

const TEN = ['AL40', 'AL80', 'LP85', 'HP100', 'HP119', '3L 232 bar', '10L 232 bar', '12L 232 bar', '15L 232 bar', 'D12 232 bar'];
const DEFAULTS = [...TEN, 'AL50', 'HP80'].map((name, i) => ({ name, ml: 1000 * (i + 3), mbar: 200000 + i }));

function fakeCore(dives = {}) {
  const state = { dives, added: /** @type {any[]} */ ([]) };
  BenthicCore.cylinderTypes = async ({ action, value }) => {
    if (action === 'defaults') return { types: [], library: [], defaults: DEFAULTS };
    if (action === 'added') {
      state.added = JSON.parse(value).added.map((l) => {
        const [name, ml, mbar] = l.split('\t');
        return { name, ml: Number(ml), mbar: Number(mbar) };
      });
      return { types: [], library: [] };
    }
    if (action === 'list') {
      const rows = Object.entries(state.dives).map(([name, v]) => ({ name, ml: v.ml, mbar: v.mbar, dives: v.dives, library: false }));
      for (const a of state.added) if (!rows.some((r) => r.name === a.name)) rows.push({ ...a, dives: 0, library: true });
      return { types: rows, library: [] };
    }
    throw new Error(`unexpected ${action}`);
  };
  return state;
}

beforeEach(async () => {
  for (const f of await inventoryState.readCylinderTypes()) await inventoryState.changeCylinderTypes([], [f.id]);
});

const fileNames = async () => (await inventoryState.readCylinderTypes()).map((f) => f.name).sort();

test('the list is the ten of the task, in Subsurface\'s names', () => {
  assert.deepEqual(NEW_LOGBOOK_CYLINDER_TYPES, TEN);
});

test('a new empty logbook gets the ten types, with the core\'s volumes and pressures', async () => {
  fakeCore();
  assert.equal(await library.addNewLogbookTypes(), 10);
  assert.deepEqual(await fileNames(), [...TEN].sort());
  const files = await inventoryState.readCylinderTypes();
  for (const f of files) {
    const d = DEFAULTS.find((x) => x.name === f.name);
    assert.equal(f.ml, d.ml);
    assert.equal(f.mbar, d.mbar);
  }
});

test('an imported logbook gets the ten plus the dives\' own types, no duplicate', async () => {
  fakeCore({ 'alu 3l': { ml: 3000, mbar: 200000, dives: 4 }, 'AL80': { ml: 11100, mbar: 206843, dives: 9 } });
  assert.equal(await library.addNewLogbookTypes(), 9, 'AL80 is already in the dives');
  const rows = await library.readTypeRows();
  assert.equal(rows.length, 11);
  assert.equal(new Set(rows.map((r) => r.name.toLowerCase())).size, rows.length);
  assert.equal(rows.find((r) => r.name === 'AL80').dives, 9);
});

test('a name already added is not added twice', () => {
  const made = newLogbookTypeFiles({ defaults: DEFAULTS, files: [{ name: 'hp 100' }], coreTypes: [], newId: () => Math.random().toString(36), stamp: 'x' });
  assert.equal(made.length, 9);
});

test('an existing logbook is unchanged: the device\'s logbook that already exists gets nothing', async () => {
  fakeCore();
  let created = 0;
  const deps = (hadLogbook) => ({ deviceLogExists: async () => hadLogbook, start: async () => {}, sampleIds: () => [], remove: async () => {}, created: async () => void created++ });
  await createDeviceLogbook(deps(true), async () => 3);
  assert.equal(created, 0);
  await createDeviceLogbook(deps(false), async () => 3);
  assert.equal(created, 1, 'a new logbook (after its import) gets them');
});

test('a deleted default type does not come back: only creation adds them', async () => {
  const core = fakeCore();
  await library.addNewLogbookTypes();
  const rows = await library.readTypeRows();
  await library.deleteType(rows.find((r) => r.name === 'LP85'));
  // A restart and a sync read and feed the types; none of them adds.
  await library.startCylinderTypes();
  await library.readTypeRows();
  assert.equal((await fileNames()).includes('LP85'), false);
  assert.equal(core.added.some((a) => a.name === 'LP85'), false);
  assert.equal((await fileNames()).length, 9);
});

test('a type added at creation can be renamed like any other', async () => {
  fakeCore();
  await library.addNewLogbookTypes();
  const row = (await library.readTypeRows()).find((r) => r.name === 'D12 232 bar');
  await library.saveCylinderType(row, { name: 'Twinset', ml: row.ml, mbar: row.mbar });
  assert.ok((await fileNames()).includes('Twinset'));
});

test('the desktop mark is read once', () => {
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k) };
  assert.equal(takeNewLogbook(storage), false);
  markNewLogbook(storage);
  assert.equal(takeNewLogbook(storage), true);
  assert.equal(takeNewLogbook(storage), false);
});
