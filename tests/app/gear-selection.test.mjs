// The equipment selection (to-do 227): every piece, active and retired, can be checked; the ⋮ menu offers « Remettre en
// service » for the retired ones and « Retirer de l'équipement » for the active ones only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { selectionActions, mergeGroups } = await import('../../app/src/lib/gear-selection.js');

const read = (rel) => readFileSync(new URL(`../../app/src/${rel}`, import.meta.url), 'utf8');

const A = { id: 'a', type: 'regulator', name: 'Reg A' };
const B = { id: 'b', type: 'regulator', name: 'Reg B', retired: true };
const M = { id: 'm', type: 'mask', name: 'Mask', retired: true };

test('nothing checked, no action', () => {
  assert.deepEqual(selectionActions([]), []);
});

test('a retired piece alone: Remettre en service and Supprimer, no Retirer', () => {
  assert.deepEqual(selectionActions([M]), ['restore', 'delete']);
});

test('an active piece alone: Retirer and Supprimer, no Remettre en service', () => {
  assert.deepEqual(selectionActions([A]), ['retire', 'delete']);
});

test('active and retired together: the merge (a retired piece counts), Remettre en service, Retirer, Supprimer', () => {
  assert.deepEqual(selectionActions([A, B, M]), [{ merge: 'regulator' }, 'restore', 'retire', 'delete']);
  assert.deepEqual(mergeGroups([A, B]).map((m) => m.pieces.map((g) => g.id)), [['a', 'b']]);
});

test('the translations of the restore snackbar', () => {
  for (const [lang, word] of [['fr', 'remises en service'], ['en', 'back in service']]) {
    const j = JSON.parse(read(`i18n/${lang}.json`));
    assert.ok(j.gear.inventory.restoredMany.other.includes(word) && j.gear.inventory.restoredMany.other.includes('{n}'), lang);
    assert.ok(j.gear.inventory.restoredMany.one.includes('{n}'), lang);
  }
});

test('the selection checks retired pieces, runs « Remettre en service » on them and « Retirer » on the active ones only', () => {
  const src = read('lib/gear-selection.svelte.js');
  assert.match(src, /selectionActions\(pieces\)\.map/);
  assert.match(src, /const pieces = \$derived\(gear\.pieces\.filter\(\(g\) => checked\[g\.id\]\)\);/);
  assert.match(src, /const ids = retired\.map\(\(g\) => g\.id\);[\s\S]*inv\.restoreGear\(id\)[\s\S]*'gear\.inventory\.restoredMany'/);
  assert.match(src, /const ids = active\.map\(\(g\) => g\.id\);[\s\S]*inv\.retireGear\(id, reason\)/);
  assert.match(read('components/GearSelectionDialogs.svelte'), /dialog === 'retire' && toRetire\.length/);
});

test('the retired rows have boxes while selecting: the phone lists them, the wide list opens their group', () => {
  const page = read('pages/ProfileGear.svelte');
  assert.match(page, /\{#if retiredChecking\.length && selection\.active\}[\s\S]*use:rowSelection=\{selectOptions\(\)\}[\s\S]*class="bc-gear-page--row" data-gear=\{g\.id\} aria-pressed=\{selection\.isChecked\(g\.id\)\}[\s\S]*bc-gear-page--check/);
  const list = read('components/ProfileGearList.svelte');
  assert.match(list, /const retiredShown = \$derived\(retiredOpen \|\| selection\.active\);/);
  assert.match(list, /\{#if retiredShown\}[\s\S]*\{#each retired as g \(g\.id\)\}[\s\S]*class="bc-gear-list--row" data-gear=\{g\.id\}[\s\S]*bc-gear-list--check/);
});
