// The planner's « Changer » sheet (2 December 2026): « Nouvelle plongée » and the 10 latest dives only (Christian's
// decision), built only while the sheet is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const planner = readFileSync(new URL('../../app/src/pages/Planner.svelte', import.meta.url), 'utf8');

test('the chooser lists the 10 latest dives, built only while open', () => {
  assert.ok(planner.includes('const CHOOSER_DIVES = 10;'));
  assert.ok(planner.includes('const choices = $derived([...logbook.dives].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, CHOOSER_DIVES));'));
  assert.ok(planner.includes('{#each choosing ? choices : [] as dive (dive.id)}'));
});
