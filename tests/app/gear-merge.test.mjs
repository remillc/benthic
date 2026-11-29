// SPDX-License-Identifier: GPL-2.0
// To-do 227: merging pieces of the same type, and the selection helpers of the equipment lists.
// Run: node --import ./tests/app/register.mjs --test tests/app/gear-merge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createInventory } from '../../app/src/lib/inventory.js';

function setup() {
  let tick = 0;
  return createInventory(createFileStore(memoryBackend()), { now: () => new Date(Date.UTC(2026, 10, 29, 12, 0, tick++)) });
}

test('merging moves the kits, the dives and the reminders to the kept piece and fills what it lacks', async () => {
  const inventory = setup();
  const a = await inventory.saveGear({ type: 'regulator', name: 'Apeks A', brand: 'Apeks', note: 'first' });
  const b = await inventory.saveGear({ type: 'regulator', name: 'Apeks B', model: 'XTX50', serial: 'B-1', details: { connection: 'din' }, tags: ['trip'] });
  const c = await inventory.saveGear({ type: 'regulator', name: 'Apeks C', serial: 'C-1', details: { connection: 'yoke', coldWater: 'yes' } });
  const kit = await inventory.saveKit({ name: 'Cold', gearIds: [a.id, b.id, c.id] });
  await inventory.saveDiveEquipment('2026-06-01T10:00:00', { suitGearId: '', undersuitGearId: '', gearIds: [b.id, c.id], adhoc: [], kitId: kit.id });
  const ra = await inventory.saveMaintenance({ gearId: a.id, task: 'service', intervalMonths: 12, intervalDives: null });
  const rb = await inventory.saveMaintenance({ gearId: b.id, task: 'service', intervalMonths: 24, intervalDives: null });
  const rc = await inventory.saveMaintenance({ gearId: c.id, task: 'hydrostatic', intervalMonths: 60, intervalDives: null });
  await inventory.noteMaintenance({ id: ra.id, gearId: a.id, task: 'service' }, { kind: 'service', doneOn: '2026-01-10' });
  await inventory.noteMaintenance({ id: rb.id, gearId: b.id, task: 'service' }, { kind: 'service', doneOn: '2026-05-01' });

  await inventory.mergeGear(a.id, [b.id, c.id, a.id]);

  assert.deepEqual((await inventory.listGear()).map((g) => g.id), [a.id]);
  const kept = await inventory.getGear(a.id);
  assert.equal(kept.brand, 'Apeks');
  assert.equal(kept.note, 'first');
  assert.equal(kept.model, 'XTX50');
  assert.equal(kept.serial, 'B-1', 'the first piece that has one, in the order given');
  assert.deepEqual(kept.details, { connection: 'din', coldWater: 'yes' }, 'the kept piece wins, the others fill');
  assert.deepEqual(kept.tags, ['trip']);
  assert.deepEqual((await inventory.listKits())[0].gearIds, [a.id], 'one entry, no repeat');
  assert.deepEqual((await inventory.listDiveEquipment())[0].gearIds, [a.id]);
  const reminders = await inventory.listMaintenance();
  assert.equal(reminders.length, 2, 'the two « Révision » reminders became one; the other task moved');
  const service = reminders.find((m) => m.task === 'service');
  assert.equal(service.gearId, a.id);
  assert.equal(service.intervalMonths, 12, 'the kept piece’s rule stays');
  assert.deepEqual(service.history.map((h) => h.doneOn), ['2026-05-01', '2026-01-10'], 'both histories, latest first');
  assert.equal(reminders.find((m) => m.task === 'hydrostatic').gearId, a.id);
  assert.equal(rc.gearId, c.id);
});

test('merging suits keeps every logbook text; a lone selected piece changes nothing', async () => {
  const inventory = setup();
  const a = await inventory.saveGear({ type: 'suit', name: 'Fourth Element', suitNames: ['Fourth Element'] });
  const b = await inventory.saveGear({ type: 'suit', name: 'FE', suitNames: ['FE', 'FE 5mm'] });
  await inventory.mergeGear(a.id, []);
  assert.equal((await inventory.listGear()).length, 2);
  await inventory.mergeGear(a.id, [b.id]);
  const kept = await inventory.getGear(a.id);
  assert.deepEqual(kept.suitNames, ['Fourth Element', 'FE', 'FE 5mm']);
  assert.equal((await inventory.listGear()).length, 1);
});

test('merging computers keeps one tie to the logbook and dismisses the other, with its photo', async () => {
  const inventory = setup();
  const a = await inventory.saveGear({ type: 'computer', name: 'Perdix', brand: 'Shearwater' });
  const b = await inventory.saveGear({ type: 'computer', name: 'Perdix AI', computerModel: 'Shearwater Perdix AI', computerSerial: '0x1', photoId: 'p1' });
  const c = await inventory.saveGear({ type: 'computer', name: 'Petrel', computerModel: 'Shearwater Petrel 3', computerSerial: '0x2' });
  await inventory.mergeGear(a.id, [b.id, c.id]);
  const kept = await inventory.getGear(a.id);
  assert.equal(kept.computerModel, 'Shearwater Perdix AI');
  assert.equal(kept.computerSerial, '0x1');
  assert.equal(kept.photoId, 'p1');
  const dismissed = await inventory.store.readAll('dismissed-computers/');
  assert.equal(dismissed.length, 1, 'the second tie is not made into a piece again');
});
