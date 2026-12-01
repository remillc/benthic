// SPDX-License-Identifier: GPL-2.0
// iPad's dive page in reading style (task 2026-12-01-470): what the Équipement tab writes, read from the sources.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
const fields = read('components/DesktopDiveFields.svelte');

test('« Combinaison | Étanche » writes the dive equipment record only, never the Subsurface log', () => {
  const body = fields.slice(fields.indexOf('function saveProtection('), fields.indexOf('}', fields.indexOf('function saveProtection(')) + 1);
  assert.match(body, /saveEquipment\(\{ \.\.\.equipment, protection:/);
  assert.doesNotMatch(body, /\b(save|write|saveWeights)\(/, 'no field of the dive (the log) is written');
  assert.match(fields, /<ButtonGroup options=\{protectionOptions\} value=\{protection\} onchange=\{saveProtection\} clearable/);
  const fr = JSON.parse(read('i18n/fr.json'));
  const en = JSON.parse(read('i18n/en.json'));
  assert.deepEqual(fr.desktopDetail.reading.protection, { wet: 'Combinaison', dry: 'Étanche' });
  assert.deepEqual(en.desktopDetail.reading.protection, { wet: 'Wetsuit', dry: 'Drysuit' });
});

test('the weights as rows read and write the same weight systems as the chips', () => {
  assert.match(fields, /<DesktopWeights rows=\{reading\} weights=\{dive\.weights \?\? \[\]\} previous=\{previousWeights\} \{prefs\} label=\{t\('desktopDetail\.label\.weights'\)\} onsave=\{\(rows\) => saveWeights\(rows\)\} \/>/);
  const weights = read('components/DesktopWeights.svelte');
  // One row per weight of the dive, labelled by its type, its edit is the chips' own (edit(index), then onsave).
  assert.match(weights, /\{#each others as chip \(chip\.index\)\}\s*<button type="button" class="bc-desktop-weights--row" data-weight=\{chip\.description\} onclick=\{\(\) => edit\(chip\.index\)\}>/);
  assert.match(weights, /bc-desktop-weights--total-row/);
});
