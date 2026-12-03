// SPDX-License-Identifier: GPL-2.0
// iPad's dive page in reading style (task 2026-12-01-470): what the Équipement tab writes, read from the sources.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
const fields = read('components/DesktopDiveFields.svelte');

test('no « Combinaison | Étanche » choice is left (dropped by task 2026-12-02-476): the suit\'s own name says it', () => {
  assert.doesNotMatch(fields, /protection(Options|Of)\b|saveProtection|PROTECTIONS/);
  assert.doesNotMatch(read('lib/inventory.js'), /protectionOf|PROTECTIONS|asProtection/);
  for (const lang of ['fr', 'en']) assert.equal(JSON.parse(read(`i18n/${lang}.json`)).desktopDetail.reading.protection, undefined, lang);
});

test('the undergarments write the dive equipment record only, never the Subsurface log; the suit stays the log\'s one text', () => {
  const pick = fields.slice(fields.indexOf('async function pickUndersuit('), fields.indexOf('\n  }', fields.indexOf('async function pickUndersuit(')));
  assert.match(pick, /saveEquipment\(addUndersuit\(equipment, id\)\)/);
  assert.doesNotMatch(pick, /\b(save|write|saveWeights)\(/, 'no field of the dive (the log) is written');
  assert.match(fields, /onremove=\{editable && !gear\.readOnly \? \(id\) => saveEquipment\(removeUndersuit\(equipment, id\)\) : undefined\}/);
  // The suit: one row from the dive's `suit` text, its ✕ clears that text, « + Ajouter » only while there is none.
  assert.match(fields, /onadd=\{editable && !suitItems\.length \? openSuitSheet : undefined\}/);
  assert.match(fields, /onremove=\{editable \? \(\) => saveSuit\(''\) : undefined\}/);
  // iPhone and iPad (Christian, 2 December 2026): iOS rows (a red ⊖, « Ajouter … » as the last row).
  assert.match(fields, /ios=\{reading \|\| ios\}\s*addLabel=\{t\('desktopDetail\.addUndersuitRow'\)\}/);
  const rows = read('components/DiveWornRows.svelte');
  assert.match(rows, /class="bc-dive-worn-rows--minus"/);
  assert.match(rows, /<button type="button" class="bc-dive-worn-rows--row bc-dive-worn-rows--add-row" onclick=\{onadd\}>\{addLabel\}<\/button>/);
  const fr = JSON.parse(read('i18n/fr.json')).desktopDetail;
  assert.equal(fr.label.undersuits, 'Sous-vêtements');
  assert.equal(fr.addUndersuitRow, 'Ajouter un sous-vêtement');
});

test('the weights as rows read and write the same weight systems as the chips', () => {
  assert.match(fields, /<DesktopWeights rows=\{reading\} weights=\{dive\.weights \?\? \[\]\} previous=\{previousWeights\} \{prefs\} label=\{t\('desktopDetail\.label\.weights'\)\} suggestion=\{suggestionShown\} .*onsave=\{\(rows\) => saveWeights\(rows\)\} \/>/);
  const weights = read('components/DesktopWeights.svelte');
  // One row per weight of the dive, labelled by its type, its edit is the chips' own (edit(index), then onsave).
  assert.match(weights, /\{#each others as chip \(chip\.index\)\}\s*<button type="button" class="bc-desktop-weights--row" data-weight=\{chip\.description\} onclick=\{\(\) => edit\(chip\.index\)\}>/);
  assert.match(weights, /bc-desktop-weights--total-row/);
});
