// The gear of an imported dive file into the Benthic+ inventory (Christian, 20 December 2026): MacDive's `<gear>` and UDDF's
// `<equipment>` read in JavaScript (Subsurface's core drops them), mapped to Benthic's types, each piece made once, the dives tied.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createInventory, ReadOnlyError } from '../../app/src/lib/inventory.js';
import { readGear, readMacDiveGear, readUddfGear, mapGearType, samePiece, planGearImport, xmlChildren, xmlText, startOf, withGearCount } from '../../app/src/lib/gear-import.js';

const sample = readFileSync(new URL('../data/real-logs/macdive-imperial-gear.xml', import.meta.url), 'utf8');
const START = '2026-12-14T12:05:53';

const macdive = (dives) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE dives SYSTEM "http://www.mac-dive.com/macdive_logbook.dtd">
<dives><units>Metric</units><schema>2.2.0</schema>
${dives.map(([date, items]) => `<dive><date>${date}</date><gear>${items.map(([type, maker, name, serial = '']) => `<item><type>${type}</type><manufacturer>${maker}</manufacturer><name>${name}</name><serial>${serial}</serial></item>`).join('')}</gear><samples><sample><time>0</time></sample></samples></dive>`).join('\n')}
</dives>`;

let n = 0;
const inventory = () => createInventory(createFileStore(memoryBackend()), { now: () => new Date('2026-12-20T10:00:00Z'), id: () => `id${String(++n).padStart(8, '0')}` });

test('the real MacDive sample: seven pieces, each mapped', () => {
  const read = readGear('macdive-imperial-gear.xml', sample);
  assert.equal(read?.dives.length, 1);
  assert.equal(read.dives[0].start, START);
  const got = read.dives[0].pieces.map((p) => [p.type, p.brand, p.model, p.serial, p.details?.suitType ?? '']);
  assert.deepEqual(got, [
    ['light', 'DiveRite', 'Ex35', '', ''],
    ['computer', 'Shearwater', 'Perdix', '0000A001', ''],
    ['undersuit', 'DUI', 'Powerstrech underwear', '', ''],
    ['other', 'Light Monkey', 'LM battery pack', '', ''],
    ['suit', 'DUI', 'CF200', '', 'dry'],
    ['heatedGloves', 'Gears Canada', 'Heated Gloves', '', ''],
    ['heatedUndersuit', 'Gears Canada', 'Heated Vest', '', ''],
  ]);
  // The « Set Point » events are setpoint changes, not gear.
  assert.ok(!read.dives[0].pieces.some((p) => /set point/i.test(p.model)));
});

test('type texts of other programs map to Benthic types; the unknown ones are « Autre »', () => {
  const cases = [
    ['BCD', '', 'bcd'], ['Wing', '', 'bcd'], ['Regulator', '', 'regulator'], ['Fins', '', 'fins'], ['Mask', '', 'mask'],
    ['Wetsuit', '', 'suit'], ['Drysuit', '', 'suit'], ['Undergarment', '', 'undersuit'], ['Hood', '', 'hood'],
    ['Gloves', '', 'wetGloves'], ['Dry gloves', '', 'dryGloves'], ['Computer', '', 'computer'], ['Compass', '', 'compass'],
    ['Knife', '', 'diveKnife'], ['Line cutter', '', 'knife'], ['Lamp', '', 'light'], ['Light', '', 'light'], ['Camera', '', 'camera'],
    ['Tank', '', 'cylinder'], ['Cylinder', '', 'cylinder'], ['Weights', '', 'weights'], ['Ankle weights', '', 'ankleWeights'],
    ['Scooter', '', 'scooter'], ['DPV', '', 'scooter'], ['SMB', '', 'dsmb'], ['Rebreather', '', 'rebreather'], ['O2 cells', '', 'o2Cells'],
    ['Reel', '', 'other'], ['Housing', '', 'other'], ['Strobe', '', 'other'], ['battery', 'LM battery pack', 'other'],
    ['', 'Mystery thing', 'other'], ['', 'Apeks XTX50', 'other'], ['underwear', 'Heated Socks', 'heatedSocks'],
    // Task 2026-12-22-652: boots, slate, snorkel, speargun and transmitter, in English and French.
    ['Boots', '', 'boots'], ['Bottes', '', 'boots'], ['Chaussons', '', 'boots'], ['Slate', '', 'slate'], ['Ardoise', '', 'slate'],
    ['Snorkel', '', 'snorkel'], ['Tuba', '', 'snorkel'], ['Speargun', '', 'speargun'], ['Arbalète', '', 'speargun'], ['Fusil', '', 'speargun'],
    ['Transmitter', '', 'transmitter'], ['Émetteur', '', 'transmitter'], ['Transmetteur', '', 'transmitter'], ['', 'Bottes Beuchat 5 mm', 'boots'],
    ['Drysuit', 'Rock boots', 'boots'], ['', 'Fin boots', 'boots'],
  ];
  for (const [type, name, want] of cases) assert.equal(mapGearType(type, name, '').type, want, `${type} / ${name}`);
  assert.deepEqual(mapGearType('Drysuit', 'Trilam', ''), { type: 'suit', details: { suitType: 'dry' } });
  assert.deepEqual(mapGearType('Wetsuit', '7 mm', ''), { type: 'suit', details: { suitType: 'wet' } });
});

test('a piece of type « Autre » keeps the file type as its free type name', async () => {
  const inv = inventory();
  await inv.importGear(readMacDiveGear(macdive([['2026-01-02 10:00:00', [['Reel', 'Halcyon', 'Defender 45']]]])), () => '');
  const [piece] = await inv.listGear();
  assert.equal(piece.type, 'other');
  assert.equal(piece.name, 'Halcyon Defender 45');
  assert.equal(piece.details?.typeName, 'Reel');
});

test('the same piece over many dives is one inventory piece; each dive is tied to it', async () => {
  const dives = Array.from({ length: 300 }, (_, i) => [`2026-01-01 ${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00`, [['Lamp', 'DiveRite', 'Ex35'], ['Drysuit', 'DUI', 'CF200'], ['Undergarment', 'Fourth Element', 'Arctic']]]);
  const inv = inventory();
  const done = await inv.importGear(readMacDiveGear(macdive(dives)), (start) => `key-${start}`);
  assert.deepEqual(done, { pieces: 3, dives: 300 });
  const pieces = await inv.listGear();
  assert.equal(pieces.length, 3);
  const lamp = pieces.find((g) => g.type === 'light');
  const suit = pieces.find((g) => g.type === 'suit');
  const under = pieces.find((g) => g.type === 'undersuit');
  const records = await inv.listDiveEquipment();
  assert.equal(records.length, 300);
  for (const r of records) {
    assert.equal(r.suitGearId, suit.id);
    assert.deepEqual(r.undersuitGearIds, [under.id]);
    assert.deepEqual(r.gearIds, [lamp.id]);
  }
  // Importing the same file again adds nothing.
  assert.deepEqual(await inv.importGear(readMacDiveGear(macdive(dives)), (start) => `key-${start}`), { pieces: 0, dives: 0 });
  assert.equal((await inv.listGear()).length, 3);
});

test('a piece already in the inventory is reused: brand and model any case, the serial number wins', async () => {
  const inv = inventory();
  const lamp = await inv.saveGear({ type: 'light', name: 'My lamp', brand: 'diverite', model: 'EX35' });
  const reg = await inv.saveGear({ type: 'regulator', name: 'Apeks', brand: 'Apeks', model: 'XTX50', serial: 'A1' });
  const named = await inv.saveGear({ type: 'mask', name: 'Atomic Venom' });
  const read = readMacDiveGear(macdive([['2026-01-02 10:00:00', [['Lamp', 'DiveRite', 'Ex35'], ['Regulator', 'Apeks', 'XTX50', 'B2'], ['Regulator', 'APEKS', 'other name', 'a1'], ['Mask', 'Atomic', 'Venom']]]]));
  const done = await inv.importGear(read, () => 'dive1');
  assert.equal(done.pieces, 1, 'only the regulator with another serial number is new');
  const rec = (await inv.listDiveEquipment())[0];
  assert.ok(rec.gearIds.includes(lamp.id));
  assert.ok(rec.gearIds.includes(reg.id));
  assert.ok(rec.gearIds.includes(named.id));
  assert.equal(rec.gearIds.length, 4);
});

test('a computer is compared as the logbook computers are and never ticked on a dive', async () => {
  const inv = inventory();
  await inv.applyComputerPlan([{ id: 'comp000001', name: 'Shearwater Perdix', computerModel: 'Shearwater Perdix', computerSerial: '0000A001' }]);
  const done = await inv.importGear(readGear('a.xml', sample), () => 'dive1');
  assert.equal(done.pieces, 6);
  assert.equal((await inv.listGear()).filter((g) => g.type === 'computer').length, 1);
  const rec = (await inv.listDiveEquipment())[0];
  assert.ok(!rec.gearIds.includes('comp000001'));
});

test('what a dive already holds stays; the imported pieces are added', async () => {
  const inv = inventory();
  const suit = await inv.saveGear({ type: 'suit', name: 'Old suit' });
  await inv.saveDiveEquipment('dive1', { suitGearId: suit.id, undersuitGearIds: [], gearIds: [], adhoc: [{ id: 'a', name: 'Snorkel' }], kitId: '' });
  await inv.importGear(readMacDiveGear(macdive([['2026-01-02 10:00:00', [['Drysuit', 'DUI', 'CF200'], ['Fins', 'Scubapro', 'Jet']]]])), () => 'dive1');
  const rec = (await inv.listDiveEquipment())[0];
  assert.equal(rec.suitGearId, suit.id, 'the suit slot already had a suit');
  assert.deepEqual(rec.adhoc, [{ id: 'a', name: 'Snorkel' }]);
  assert.equal(rec.gearIds.length, 1, 'the fins; a dive holds one suit');
});

test('a dive not found in the logbook still brings its pieces, without a record', async () => {
  const inv = inventory();
  const done = await inv.importGear(readGear('a.xml', sample), () => '');
  assert.deepEqual(done, { pieces: 7, dives: 0 });
  assert.equal((await inv.listDiveEquipment()).length, 0);
});

test('nothing is written while the inventory is read only', async () => {
  const inv = inventory();
  await inv.setReadOnly(true);
  await assert.rejects(inv.importGear(readGear('a.xml', sample), () => 'dive1'), ReadOnlyError);
});

test('UDDF: the owner equipment and each dive links, through a configuration too', () => {
  const uddf = `<?xml version="1.0"?><uddf version="3.2.0"><diver><owner id="me"><equipment>
    <divecomputer id="dc"><name>Perdix</name><serialnumber>1</serialnumber></divecomputer>
    <suit id="s1"><name>Drysuit</name><manufacturer id="m1"><name>Santi</name></manufacturer><model>E.Lite</model><suittype>dry-suit</suittype></suit>
    <light id="l1"><manufacturer id="m2"><name>Light Monkey</name></manufacturer><model>12W LED</model><serialnumber>LM-9</serialnumber></light>
    <gloves id="g1"><model>Dry gloves Si-Tech</model></gloves>
    <tank id="t1"><name>D12</name></tank>
    <equipmentconfiguration id="cold"><name>Cold</name><link ref="s1"/><link ref="g1"/></equipmentconfiguration>
  </equipment></owner></diver><profiledata><repetitiongroup><dive id="d1"><informationbeforedive><datetime>2016-05-21T10:05:00</datetime>
    <equipmentused><leadquantity>2</leadquantity><link ref="cold"/><link ref="l1"/><link ref="t1"/><link ref="dc"/></equipmentused></informationbeforedive></dive>
    <dive id="d2"><informationbeforedive><datetime>2016-05-22T09:00</datetime></informationbeforedive></dive></repetitiongroup></profiledata></uddf>`;
  const read = readGear('log.uddf', uddf);
  assert.equal(read?.dives.length, 1);
  assert.equal(read.dives[0].start, '2016-05-21T10:05:00');
  assert.deepEqual(read.dives[0].pieces.map((p) => [p.type, p.brand, p.model, p.serial, p.details?.suitType ?? '']), [
    ['suit', 'Santi', 'E.Lite', '', 'dry'],
    ['dryGloves', '', 'Dry gloves Si-Tech', '', ''],
    ['light', 'Light Monkey', '12W LED', 'LM-9', ''],
  ]);
});

test("UDDF files of Subsurface's samples bring no gear: no equipment beside the computer", () => {
  const empty = `<uddf version="3.2.0"><diver><owner id="o"><equipment><divecomputer id="x"><serialnumber>0</serialnumber></divecomputer></equipment></owner></diver>
    <profiledata><repetitiongroup><dive id="d"><informationbeforedive><datetime>2020-01-01T10:00:00</datetime><equipmentused><leadquantity>2</leadquantity></equipmentused></informationbeforedive></dive></repetitiongroup></profiledata></uddf>`;
  assert.equal(readGear('x.uddf', empty), null);
  assert.deepEqual(readUddfGear('<uddf/>'), { dives: [] });
});

test('other files are not read; a MacDive file without gear gives nothing', () => {
  assert.equal(readGear('log.ssrf', sample), null);
  assert.equal(readGear('log.xml', '<divelog program="subsurface"><dives/></divelog>'), null);
  assert.equal(readGear('log.xml', macdive([['2026-01-01 10:00:00', []]])), null);
});

test('the XML reader: entities, CDATA, nested elements, start keys', () => {
  assert.equal(xmlText('<![CDATA[A & B]]>'), 'A & B');
  assert.equal(xmlText('Scubapro &amp; Co &#233;'), 'Scubapro & Co é');
  assert.deepEqual(xmlChildren('<a x="1"><b><a/></b></a><c/>').map((c) => [c.name, c.attrs.x ?? '', c.inner]), [['a', '1', '<b><a/></b>'], ['c', '', '']]);
  assert.equal(startOf('2026-12-14 12:05:53'), '2026-12-14T12:05:53');
  assert.equal(startOf('2016-05-22T09:00+02:00'), '2016-05-22T09:00:00');
  assert.equal(startOf('nonsense'), '');
});

test('samePiece: the type must match; serials decide when both have one', () => {
  const p = { type: 'regulator', brand: 'Apeks', model: 'XTX50', serial: 'A1' };
  assert.ok(samePiece(/** @type {any} */ (p), { type: 'regulator', brand: 'x', model: 'y', serial: 'a1', sourceType: '' }));
  assert.ok(!samePiece(/** @type {any} */ (p), { type: 'regulator', brand: 'Apeks', model: 'XTX50', serial: 'B', sourceType: '' }));
  assert.ok(samePiece(/** @type {any} */ (p), { type: 'regulator', brand: 'apeks', model: 'xtx50', serial: '', sourceType: '' }));
  assert.ok(!samePiece(/** @type {any} */ (p), { type: 'bcd', brand: 'Apeks', model: 'XTX50', serial: '', sourceType: '' }));
});

test('planGearImport ties nothing to a dive the logbook does not have', () => {
  const plan = planGearImport(readGear('a.xml', sample), [], () => '');
  assert.equal(plan.create.length, 7);
  assert.deepEqual(plan.links, []);
});

test('the import message names the pieces added to the inventory, and nothing when none was', () => {
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8')).logbook;
  const en = JSON.parse(readFileSync(new URL('../../app/src/i18n/en.json', import.meta.url), 'utf8')).logbook;
  /** @param {any} strings */
  const tOf = (strings, rules) => (/** @type {string} */ key, /** @type {any} */ params = {}) => {
    let v = strings[key.replace('logbook.', '')];
    if (typeof v === 'object') v = v[rules.select(params.n)] ?? v.other;
    return v.replace(/\{(\w+)\}/g, (_, k) => String(params[k]));
  };
  const tFr = tOf(fr, new Intl.PluralRules('fr'));
  const tEn = tOf(en, new Intl.PluralRules('en'));
  assert.equal(withGearCount('3 plongées importées', 7, tFr), '3 plongées importées. 7 pièces ajoutées à l’inventaire');
  assert.equal(withGearCount('3 plongées importées', 1, tFr), '3 plongées importées. 1 pièce ajoutée à l’inventaire');
  assert.equal(withGearCount('3 dives imported', 2, tEn), '3 dives imported. 2 pieces added to the inventory');
  assert.equal(withGearCount('3 plongées importées', 0, tFr), '3 plongées importées');
});
