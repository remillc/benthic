// SPDX-License-Identifier: GPL-2.0
// Task 2026-12-03-481: duplicate dive computers are settled in Profil › Équipement for a Benthic+ diver. Merging computer
// pieces also merges their logbook computers (the core's `merge`, Christian's decision of 3 December 2026), and « Annuler »
// undoes both: the logbook steps, then the pieces' files as they were. « Ordinateurs du carnet » leaves Réglages and the
// Carnet's ⋮ menu for a Benthic+ diver only.
// Run: node --import ./tests/app/register.mjs --test tests/app/computer-duplicates-profile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { pieceDuplicates, logbookMerges, mergeWithLogbook, mergeTargets } from '../../app/src/lib/computer-duplicates.js';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

function setup() {
  let tick = 0;
  return createInventory(createFileStore(memoryBackend()), { now: () => new Date(Date.UTC(2026, 11, 3, 12, 0, tick++)) });
}

/** @param {string} model @param {string} serial @param {number} dives @param {string} [nickname] */
const dc = (model, serial, dives, nickname = '') => ({ model, serial, dives, nickname, firmware: '', listed: true, shared: [] });

/**
 * A fake logbook as the core keeps it: computers by model and serial with their dives, merges as undoable steps.
 * @param {ReturnType<typeof dc>[]} start
 */
function fakeLogbook(start) {
  let computers = start.map((c) => ({ ...c }));
  /** @type {typeof computers[]} */
  const undo = [];
  return {
    get computers() {
      return computers;
    },
    /** @param {{ model: string, serial: string, intoModel: string, intoSerial: string }} m */
    async merge(m) {
      const from = computers.find((c) => c.model === m.model && c.serial === m.serial);
      const into = computers.find((c) => c.model === m.intoModel && c.serial === m.intoSerial);
      if (!from || !into || from === into) throw new Error('NOT_FOUND');
      undo.push(computers);
      computers = computers.filter((c) => c !== from).map((c) => (c === into ? { ...c, dives: c.dives + from.dives } : c));
    },
    async undo() {
      if (!undo.length) throw new Error('NOTHING_TO_UNDO');
      computers = /** @type {typeof computers} */ (undo.pop());
    },
    get steps() {
      return undo.length;
    },
  };
}

test('the real case: « Perdix AI » without a serial is a duplicate of « Shearwater Perdix AI », brand or not', () => {
  const perdix = dc('Shearwater Perdix AI', '370d0f3a', 4, 'Perdix AI');
  const bare = dc('Perdix AI', '', 1);
  assert.deepEqual(mergeTargets(bare, [perdix, bare]), [perdix], 'the one without a serial goes into the one with it');
  assert.deepEqual(mergeTargets(perdix, [perdix, bare]), []);
  assert.deepEqual(mergeTargets(dc('Petrel 3', '', 2), [dc('Shearwater Perdix AI', '1', 3)]), [], 'another model stays apart');
});

test('the banner and the chip: the duplicate piece with the pieces it may go into; a piece-less duplicate still shows', () => {
  const kept = { id: 'k', type: 'computer', name: 'Shearwater Perdix 2', computerModel: 'Shearwater Perdix 2', computerSerial: '4A21F7' };
  const dup = { id: 'd', type: 'computer', name: 'Perdix 2', computerModel: 'Shearwater Perdix 2', computerSerial: '' };
  const garmin = { id: 'g', type: 'computer', name: 'Garmin Descent G1', computerModel: 'Garmin Descent G1', computerSerial: '3390071' };
  const computers = [dc('Shearwater Perdix 2', '4A21F7', 212), dc('Garmin Descent G1', '3390071', 64), dc('Shearwater Perdix 2', '', 3)];
  const found = pieceDuplicates([kept, dup, garmin], computers);
  assert.equal(found.length, 1);
  assert.equal(found[0].piece?.id, 'd');
  assert.deepEqual(found[0].keepers.map((k) => k.piece.id), ['k']);

  // The diver merged the pieces before this task: the duplicate has no piece, its dives wait in the logbook.
  const left = pieceDuplicates([kept, garmin], computers);
  assert.equal(left.length, 1);
  assert.equal(left[0].piece, null);
  assert.equal(left[0].computer.serial, '');
  assert.deepEqual(pieceDuplicates([kept, garmin], [computers[0], computers[1], dc('Shearwater Perdix 2', '', 0)]), [], 'nothing to move');
  assert.deepEqual(pieceDuplicates([{ ...kept, retired: true }, dup], computers), [], 'no piece to keep');
});

test('the logbook merges of a piece merge: the others into the kept tie, the first other’s when it has none', () => {
  const computers = [dc('Shearwater Perdix AI', '370d0f3a', 4), dc('Perdix AI', '', 1), dc('Shearwater Petrel 3', '9', 2)];
  const a = { id: 'a', type: 'computer', name: 'Perdix', computerModel: 'Shearwater Perdix AI', computerSerial: '370d0f3a' };
  const b = { id: 'b', type: 'computer', name: 'Perdix AI', computerModel: 'Perdix AI', computerSerial: '' };
  const none = { id: 'n', type: 'computer', name: 'Mine' };
  assert.deepEqual(logbookMerges(a, [b], computers), [{ model: 'Perdix AI', serial: '', intoModel: 'Shearwater Perdix AI', intoSerial: '370d0f3a' }]);
  assert.deepEqual(logbookMerges(none, [a, b], computers), [{ model: 'Perdix AI', serial: '', intoModel: 'Shearwater Perdix AI', intoSerial: '370d0f3a' }], 'the kept piece takes the first other’s tie');
  assert.deepEqual(logbookMerges(a, [{ ...b, computerModel: 'Gone', computerSerial: '' }], computers), [], 'a tie not in the logbook needs no merge');
  assert.deepEqual(logbookMerges({ ...a, computerModel: 'Gone' }, [b], computers), [], 'the kept tie is not in the logbook: nothing to merge into');
  assert.deepEqual(logbookMerges({ id: 'r', type: 'regulator', name: 'R' }, [{ id: 's', type: 'regulator', name: 'S' }], computers), []);
});

test('merging two computer pieces moves the dives in the logbook; « Annuler » undoes the logbook and the pieces', async () => {
  const inventory = setup();
  const a = await inventory.saveGear({ type: 'computer', name: 'Perdix AI', computerModel: 'Shearwater Perdix AI', computerSerial: '370d0f3a' });
  const b = await inventory.saveGear({ type: 'computer', name: 'Perdix AI (2)', computerModel: 'Perdix AI', computerSerial: '', photoId: 'p1' });
  await inventory.store.write('gear-photos/p1.json', { id: 'p1', data: 'x' });
  await inventory.saveKit({ name: 'Tech', gearIds: [b.id] });
  const logbook = fakeLogbook([dc('Shearwater Perdix AI', '370d0f3a', 4, 'Perdix AI'), dc('Perdix AI', '', 1)]);
  const filesBefore = JSON.stringify(await Promise.all(['gear/', 'kits/', 'dismissed-computers/', 'gear-photos/'].map((f) => inventory.store.readAll(f))));

  const done = await mergeWithLogbook({
    keep: a,
    others: [b],
    computers: logbook.computers,
    mergeLogbook: (m) => logbook.merge(m),
    undoLogbook: () => logbook.undo(),
    mergePieces: () => inventory.mergeGear(a.id, [b.id]),
  });
  assert.equal(done.steps, 1);
  assert.deepEqual(logbook.computers.map((c) => [c.model, c.serial, c.dives]), [['Shearwater Perdix AI', '370d0f3a', 5]], 'dive #1255 belongs to the kept computer');
  assert.deepEqual((await inventory.listGear()).map((g) => g.id), [a.id]);
  assert.deepEqual((await inventory.listKits())[0].gearIds, [a.id]);
  assert.equal((await inventory.store.readAll('dismissed-computers/')).length, 1, 'another device whose logbook is behind does not make the piece again');
  assert.equal(pieceDuplicates(await inventory.listGear(), logbook.computers).length, 0, 'no banner after the merge');

  // « Annuler »: the logbook steps first (lib/undo.js offerUndo), then the files.
  for (let i = 0; i < done.steps; i++) await logbook.undo();
  await inventory.restoreFiles(done.before);
  assert.deepEqual(logbook.computers.map((c) => [c.model, c.serial, c.dives]), [['Shearwater Perdix AI', '370d0f3a', 4], ['Perdix AI', '', 1]]);
  const strip = (/** @type {any[][]} */ lists) => lists.map((l) => l.map(({ updatedAt, ...rest }) => rest));
  const filesAfter = await Promise.all(['gear/', 'kits/', 'dismissed-computers/', 'gear-photos/'].map((f) => inventory.store.readAll(f)));
  assert.deepEqual(strip(filesAfter), strip(JSON.parse(filesBefore)), 'the pieces, the kit, the photo as they were; no dismissed file');
});

test('a failure leaves nothing changed: the logbook steps already made are undone', async () => {
  const logbook = fakeLogbook([dc('X 1', 'A', 3), dc('X 1', '', 1), dc('X 1', 'B', 2)]);
  const keep = { id: 'k', type: 'computer', name: 'X', computerModel: 'X 1', computerSerial: 'A' };
  const others = [
    { id: 'o1', type: 'computer', name: 'X bare', computerModel: 'X 1', computerSerial: '' },
    { id: 'o2', type: 'computer', name: 'X other', computerModel: 'X 1', computerSerial: 'B' },
  ];
  class ReadOnlyError extends Error {
    name = 'ReadOnlyError';
  }
  await assert.rejects(
    mergeWithLogbook({
      keep,
      others,
      computers: logbook.computers,
      mergeLogbook: (m) => logbook.merge(m),
      undoLogbook: () => logbook.undo(),
      mergePieces: async () => {
        throw new ReadOnlyError();
      },
    }),
    { name: 'ReadOnlyError' },
  );
  assert.equal(logbook.steps, 0);
  assert.equal(logbook.computers.length, 3);
});

test('the app wires it: the selection and the banner use the merge with undo; Benthic+ has no « Ordinateurs du carnet »', () => {
  const selection = read('lib/gear-selection.svelte.js');
  assert.match(selection, /mergeAndOfferUndo\(keepId, others,/);
  assert.match(selection, /offerUndo\(done, \(\) => undoPieceMerge\(before\), 6000, steps\)/);
  const store = read('lib/inventory.svelte.js');
  assert.match(store, /mergeLogbook: \(merge\) => computerChange\(\{ action: 'merge', \.\.\.merge \}\)/);
  const undo = read('lib/undo.js');
  assert.match(undo, /for \(let i = 0; i < steps; i\+\+\) result = await undoLastChange\(\);/, 'steps 0: only `after` undoes');
  for (const page of ['pages/ProfileGear.svelte', 'components/ProfileGearList.svelte']) {
    const src = read(page);
    assert.match(src, /group === 'computer' && !searching\}<ComputerDuplicateBanner/, page);
    assert.match(src, /duplicateIds\.has\(g\.id\)/, page);
    assert.match(src, /g\.computerModel && !g\.computerSerial \? t\('gear\.inventory\.noSerialLine'\)/, page);
  }
  assert.match(read('pages/Settings.svelte'), /rows: isSubscriber\(\)\s*\? \[\]/);
  assert.match(read('pages/Logbook.svelte'), /\{#if !isSubscriber\(\)\}<MenuItem icon="computer" text=\{t\('settings\.logbookComputers\.title'\)\}/);
  assert.match(read('pages/DesktopLogbook.svelte'), /\.\.\.\(isSubscriber\(\) \? \[\] : \[\{ key: 'computers'/);
  for (const lang of ['fr', 'en']) {
    const j = JSON.parse(read(`i18n/${lang}.json`));
    assert.ok(j.gear.inventory.duplicateNoSerial.includes('{name}') && j.gear.inventory.duplicateNoSerial.includes('{target}'));
    assert.ok(!/définitif|cannot be undone/.test(j.gear.inventory.mergeKeepNote), 'a merge can be undone now');
  }
  assert.equal(JSON.parse(read('i18n/fr.json')).gear.inventory.duplicateNoSerial, '« {name} » semble être votre {target}, sans n° de série.');
});
