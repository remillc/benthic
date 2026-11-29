// To-do #257 (Christian, 29 November 2026): a long press on a row that starts a selection never selects text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

test('the rows a long press selects forbid text selection and iOS\'s callout', () => {
  for (const [file, rule] of [
    ['components/DiveRow.svelte', '.bc-dive-row {'],
    ['components/TripRow.svelte', '.bc-trip-row {'],
    ['components/ProfileGearList.svelte', '.bc-gear-list--row {'],
    ['pages/ProfileGear.svelte', '\n    .bc-gear-page--row {'],
    ['pages/Sites.svelte', '.bc-sites--site-row {'],
  ]) {
    const source = read(file);
    const at = source.indexOf(rule);
    assert.ok(at >= 0, `${file}: ${rule}`);
    const body = source.slice(at, source.indexOf('}', at));
    assert.match(body, /(^|\s)user-select: none;/, file);
    assert.match(body, /-webkit-touch-callout: none;/, file);
  }
});
