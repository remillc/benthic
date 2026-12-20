// The gear of an imported file goes into the inventory for Benthic+ only (Christian, 20 December 2026): without it nothing of
// the gear is kept. The real MacDive sample, through the inventory store the screens read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BenthicCore } from 'benthic-core';
import { readGear } from '../../app/src/lib/gear-import.js';
import { logbook } from '../../app/src/lib/logbook.svelte.js';
import { setBenthicPlusAccount } from '../../app/src/lib/benthic-plus-state.svelte.js';

const { gear, importGear, loadInventory, inventoryApi } = await import('../../app/src/lib/inventory.svelte.js');
const sample = readFileSync(new URL('../data/real-logs/macdive-imperial-gear.xml', import.meta.url), 'utf8');

BenthicCore.diveComputers = async () => [];
BenthicCore.statsQuery = async () => [];
BenthicCore.cylinderTypes = async () => ({});
logbook.dives = /** @type {any} */ ([{ id: 1, date: '2026-12-14T12:05:53', benthicId: 'abcdefghjk' }]);

test('without Benthic+ the gear of an imported file is not kept', async () => {
  setBenthicPlusAccount({ signedIn: false });
  await loadInventory();
  const before = gear.pieces.length;
  assert.deepEqual(await importGear(readGear('macdive.xml', sample)), { pieces: 0, dives: 0 });
  await loadInventory();
  assert.equal(gear.pieces.length, before);
  assert.equal(gear.records.length, 0);
});

test('with Benthic+ the pieces fill the inventory and the dive is tied to them', async () => {
  setBenthicPlusAccount({ signedIn: true, email: 'a@example.org', subscribed: true });
  try {
    // A signed-in device makes pieces once its first sync is done.
    assert.deepEqual(await importGear(readGear('macdive.xml', sample)), { pieces: 0, dives: 0 });
    await inventoryApi().store.write('meta/sync.json', { accountKey: 'k' });
    const done = await importGear(readGear('macdive.xml', sample));
    assert.deepEqual(done, { pieces: 7, dives: 1 });
    const types = gear.pieces.map((g) => g.type).sort();
    assert.deepEqual(types, ['computer', 'heatedGloves', 'heatedUndersuit', 'light', 'other', 'suit', 'undersuit']);
    const rec = gear.records.find((r) => r.diveKey.benthicId === 'abcdefghjk');
    assert.ok(rec);
    const byId = new Map(gear.pieces.map((g) => [g.id, g]));
    assert.equal(byId.get(rec.suitGearId)?.name, 'DUI CF200');
    assert.deepEqual(rec.undersuitGearIds.map((id) => byId.get(id)?.name).sort(), ['DUI Powerstrech underwear', 'Gears Canada Heated Vest']);
    assert.deepEqual(rec.gearIds.map((id) => byId.get(id)?.name).sort(), ['DiveRite Ex35', 'Gears Canada Heated Gloves', 'Light Monkey LM battery pack']);
    // The same file again: nothing new.
    assert.deepEqual(await importGear(readGear('macdive.xml', sample)), { pieces: 0, dives: 0 });
  } finally {
    setBenthicPlusAccount({ signedIn: false, subscribed: false });
  }
});

test('the import reads a file for its gear only for Benthic+, before the core reads it, and hands it over after', () => {
  const src = readFileSync(new URL('../../app/src/lib/logbook.svelte.js', import.meta.url), 'utf8');
  assert.match(src, /async function gearOf\(file\) \{\n\s+if \(!mayHoldGear\(file\.name\) \|\| file\.size > MAX_GEAR_FILE_BYTES \|\| !isSubscriber\(\)\) return null;/);
  assert.match(src, /const gearRead = await gearOf\(file\);\n\s+file = await macDiveInImperial\(file\);/);
  assert.match(src, /const added = await importData\(file\.name, \{ path: staged\.path \}\);\n\s+await gearArrived\(\[gearRead\]\);/);
});
