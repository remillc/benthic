// Every date field with a widget shows its date in the format of Settings (task of 30 November 2026): the filter's date range,
// the .benthic file card, and the date and time of the CSV import (no native datetime-local input).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { exportDay } from '../../app/src/lib/benthic-import-text.js';
import { applyFilter, emptyCriteria, filter, startDraft, valueText } from '../../app/src/lib/filter.svelte.js';
import { readTypedDate, typedDate } from '../../app/src/lib/format.js';
import { settings } from '../../app/src/lib/settings.svelte.js';

const FORMATS = ['iso', 'dmy', 'mdy', 'medium', 'system'];
const prefs = /** @type {any} */ ({});

test('the file card shows the export day in each format, and what is not a date as written', () => {
  const shown = { iso: '2026-11-20', dmy: '20/11/2026', mdy: '11/20/2026' };
  for (const [choice, text] of Object.entries(shown)) {
    settings.dateFormat = /** @type {any} */ (choice);
    assert.equal(exportDay('2026-11-20T08:15:00Z'), text, choice);
  }
  settings.dateFormat = 'dmy';
  assert.equal(exportDay(''), '');
  assert.equal(exportDay('hier'), 'hier');
});

test('the filter keeps a date bound as YYYY-MM-DD and shows it in the format of Settings', async () => {
  for (const choice of FORMATS) {
    settings.dateFormat = /** @type {any} */ (choice);
    const c = emptyCriteria();
    c.date.min = typedDate('2026-03-04');
    c.date.max = typedDate('2026-11-20');
    // The core is not there: the filter fails to match, but the applied criteria are what is checked.
    await applyFilter(c, prefs).catch(() => {});
    assert.equal(filter.applied.date.min, '2026-03-04', choice);
    assert.equal(filter.applied.date.max, '2026-11-20', choice);
  }
  // Changing the format afterwards never rereads the bound wrongly: 04/03 stays the 4th of March.
  settings.dateFormat = 'dmy';
  assert.match(valueText('date', filter.applied, prefs), /04\/03\/2026.*20\/11\/2026/);
  settings.dateFormat = 'mdy';
  assert.match(valueText('date', filter.applied, prefs), /03\/04\/2026.*11\/20\/2026/);
  startDraft();
  assert.equal(filter.draft.date.min, '03/04/2026');
  assert.equal(readTypedDate(filter.draft.date.min), '2026-03-04');
  settings.dateFormat = 'iso';
  startDraft();
  assert.equal(filter.draft.date.max, '2026-11-20');
});

test('a half-typed or empty date bound is kept as typed', async () => {
  settings.dateFormat = 'dmy';
  const c = emptyCriteria();
  c.date.min = '04/0';
  await applyFilter(c, prefs).catch(() => {});
  assert.equal(filter.applied.date.min, '04/0');
  assert.equal(filter.applied.date.max, '');
  startDraft();
  assert.equal(filter.draft.date.min, '04/0');
  assert.equal(filter.draft.date.max, '');
});

test('no component draws a native date input except the hidden iOS picker', () => {
  const dir = new URL('../../app/src/', import.meta.url);
  const files = ['components', 'pages'].flatMap((d) => readdirSync(new URL(`${d}/`, dir)).map((f) => `${d}/${f}`)).filter((f) => f.endsWith('.svelte'));
  const native = files.filter((f) => /type="(date|datetime-local|month|week)"|type=\{?['"](date|datetime-local|month)/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(native, ['components/DatePickerDialog.svelte']);
});
