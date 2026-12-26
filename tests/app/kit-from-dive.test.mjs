// A kit from a dive's equipment (task 2026-12-26-681): the rules of lib/kit-from-dive.js, and the Kit card of the dive's
// Équipement tab with « Mettre à jour », « Nouveau kit », their dialogs and the « Kit » tip.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { divePieces, kitDifference, kitPieces, newKitName, updatedKitPieces } from '../../app/src/lib/kit-from-dive.js';
import { applyKit, emptyEquipment } from '../../app/src/lib/inventory.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh'];

const gearById = new Map(
  [
    { id: 'suit', type: 'suit' },
    { id: 'under', type: 'undersuit' },
    { id: 'reg', type: 'regulator' },
    { id: 'bcd', type: 'bcd' },
    { id: 'fins', type: 'fins' },
    { id: 'pc', type: 'computer' },
    { id: 'old', type: 'mask', retired: true },
  ].map((g) => [g.id, g]),
);
const kit = { id: 'k1', name: 'Eau froide', gearIds: ['suit', 'under', 'reg', 'bcd', 'pc', 'old'] };

test('the dive holds the same pieces as its kit: nothing to offer (computers and retired pieces are not compared)', () => {
  const eq = applyKit(emptyEquipment(), kit, gearById);
  assert.deepEqual(kitPieces(kit, gearById), ['suit', 'under', 'reg', 'bcd']);
  assert.equal(kitDifference(eq, kit, gearById), null);
  assert.equal(kitDifference({ ...eq, kitId: '' }, kit, gearById), null, 'no kit named, nothing to compare');
});

test('a piece added or removed: the counts of the note and the dive’s pieces', () => {
  const eq = applyKit(emptyEquipment(), kit, gearById);
  eq.gearIds.push('fins');
  assert.deepEqual(kitDifference(eq, kit, gearById), { dive: 5, kit: 4, pieces: ['suit', 'under', 'reg', 'bcd', 'fins'] });
  eq.gearIds = ['reg'];
  assert.deepEqual(kitDifference(eq, kit, gearById)?.dive, 3);
  assert.deepEqual(divePieces(eq), ['suit', 'under', 'reg']);
});

test('« Mettre à jour » keeps the kit’s computers and retired pieces', () => {
  assert.deepEqual(updatedKitPieces(kit, ['suit', 'reg', 'fins'], gearById), ['suit', 'reg', 'fins', 'pc', 'old']);
});

test('« Nouveau kit » offers the name plus « 2 », or the next free number', () => {
  assert.equal(newKitName('Eau froide', ['Eau froide']), 'Eau froide 2');
  assert.equal(newKitName('Eau froide', ['Eau froide', 'eau froide 2', 'Eau froide 3']), 'Eau froide 4');
});

test('the Kit card: the two buttons always, « Mettre à jour » off while the equipment is the kit\'s; the note when it differs; iPad rows and footer; the dialogs', () => {
  const src = read('app/src/components/DesktopDiveFields.svelte');
  assert.match(src, /kitDiff = \$derived\(plus && editable \? kitDifference\(equipment, appliedKit, gearMap\(\)\) : null\)/);
  assert.match(src, /kitActions = \$derived\(plus && editable && !!equipment\)/);
  assert.match(src, /\{#if kitActions && reading\}[\s\S]*disabled=\{!kitDiff\} onclick=\{updateKit\}>\{t\('desktopDetail\.kitSave\.updateLong'\)[\s\S]*disabled=\{!divePiecesNow\.length\} onclick=\{askKitName\}>\{t\('desktopDetail\.kitSave\.createLong'\)/);
  assert.match(src, /\{:else if kitActions\}\s*\{#if kitDiff\}[\s\S]*desktopDetail\.kitSave\.differs[\s\S]*bc-desktop-dive-fields--kit-actions[\s\S]*disabled=\{!kitDiff\} onclick=\{updateKit\}[\s\S]*desktopDetail\.kitSave\.update'[\s\S]*disabled=\{!divePiecesNow\.length\} onclick=\{askKitName\}[\s\S]*desktopDetail\.kitSave\.create'/);
  assert.match(src, /saveKit\(\{ id: kit\.id, name: kit\.name, gearIds: before \}\)/, '« Annuler » restores the kit’s pieces');
  assert.match(src, /inv\.deleteKit\(kitId\)[\s\S]*saveDiveEquipment\(diveKeyOf\(dive\), before\)/, '« Annuler » deletes the new kit and restores the selection');
  assert.match(src, /if \(ios\) askKitNameIos\(/);
  assert.match(src, /<KitNameDialog /);
  assert.match(src, /<TipBubble id="kit" anchor=\{kitAnchor\}/);
  assert.match(src, /offerTip\('kit', 'diveEquipment', ready\)/);
  const dialog = read('app/src/components/KitNameDialog.svelte');
  assert.match(dialog, /input\?\.select\(\)/, 'the name is selected so it can be retyped');
  assert.match(dialog, /desktopDetail\.kitSave\.text/);
  const alert = read('app/src/lib/kit-name-ios.js');
  assert.match(alert, /desktopDetail\.kitSave\.textIos/);
});

test('every text in the 8 languages', () => {
  for (const l of LANGS) {
    const k = JSON.parse(read(`app/src/i18n/${l}.json`)).desktopDetail.kitSave;
    for (const key of ['differs', 'update', 'create', 'updateLong', 'createLong', 'text', 'textIos', 'created', 'updated', 'failed']) assert.ok(k[key], `${l}: ${key}`);
  }
});
