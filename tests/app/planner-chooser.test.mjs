// The planner's « Changer » sheet opens at once (2 December 2026): it is built with the latest dives on the tap, the rest of
// the logbook follows in batches once the sheet is open, and nothing is built while it is closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const planner = readFileSync(new URL('../../app/src/pages/Planner.svelte', import.meta.url), 'utf8');

test('the chooser opens with the first rows and grows once open', () => {
  assert.match(planner, /onclick=\{openChooser\}>\{t\('plan\.change'\)\}/);
  assert.match(planner, /function openChooser\(\) \{\s*chooserRows = CHOOSER_FIRST;\s*choosing = true;\s*\}/);
  assert.match(planner, /<Popup opened=\{choosing\} onPopupOpened=\{\(\) => requestAnimationFrame\(growChooser\)\}/);
  assert.match(planner, /\{#each choosing \? choices\.slice\(0, chooserRows\) : \[\] as dive \(dive\.id\)\}/);
});
