// The desktop logbook's blue band while the table scrolls, as the Android tablet's (components/BandBackdrop.svelte and
// Logbook.svelte's stickyMonth): it collapses, its counts fade out and the month of the rows at the top fades in.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAND_COLLAPSED, BAND_FADE, bandCollapse, rowMonths, bandMonth, rowOffsets, blockRows, tableRows, DEFAULT_SORT, YEAR_HEIGHT, ROW_HEIGHT } from '../../app/src/lib/desktop-table.js';

test('the band collapses with the tablet figures: 1 px per px, down to the title row and 64 px', () => {
  assert.equal(BAND_COLLAPSED, 140);
  assert.equal(BAND_FADE, 40);
  const top = bandCollapse(160, 0);
  assert.deepEqual(top, { travel: 20, rise: 0, textOpacity: 1, textShift: 0, monthOpacity: 0 });
  const mid = bandCollapse(160, 10);
  assert.equal(mid.rise, 10);
  assert.equal(mid.textShift, 10);
  assert.equal(mid.textOpacity, 0.75);
  assert.equal(mid.monthOpacity, 0.25);
  const end = bandCollapse(160, 20);
  assert.equal(end.rise, 20);
  assert.equal(end.textOpacity, 0.5);
  assert.equal(end.monthOpacity, 0.5);
  // A short rise (19 px): the counts are whole at the top all the same.
  assert.equal(bandCollapse(159, 0).textOpacity, 1);
  assert.equal(bandCollapse(159, 0).monthOpacity, 0);
  const far = bandCollapse(160, 500);
  assert.deepEqual(far, { travel: 20, rise: 20, textOpacity: 0, textShift: 40, monthOpacity: 1 });
});

test('a band no taller than the collapsed one does not rise; the texts still cross-fade, from the top on', () => {
  const b = bandCollapse(120, 10);
  assert.equal(b.travel, 0);
  assert.equal(b.rise, 0);
  assert.equal(b.textOpacity, 0.5);
  assert.equal(b.monthOpacity, 0.5);
  assert.equal(bandCollapse(120, 0).textOpacity, 1);
  assert.equal(bandCollapse(120, 20).monthOpacity, 1);
  assert.deepEqual(bandCollapse(120, -30), bandCollapse(120, 0));
});

const dive = (id, date, trip) => ({ id, number: id, date, trip: trip ?? null });

test('rows get the month of the tablet groups: a trip that of its oldest dive, a year heading the next row', () => {
  const trip = { id: 7, location: 'Bonaire' };
  const dives = [
    dive(5, '2025-03-02T10:00:00'),
    dive(4, '2025-03-01T09:00:00', trip),
    dive(3, '2025-02-27T09:00:00', trip),
    dive(2, '2024-12-30T09:00:00'),
    dive(1, '2024-12-01T09:00:00'),
  ];
  const rows = blockRows(tableRows(dives, DEFAULT_SORT, {}), DEFAULT_SORT);
  assert.deepEqual(rows.map((r) => r.type), ['year', 'dive', 'trip', 'dive', 'dive', 'year', 'dive', 'dive']);
  const m = rowMonths(rows, DEFAULT_SORT);
  assert.ok(m);
  assert.deepEqual(m.months, ['2025-03', '2025-03', '2025-02', '2025-02', '2025-02', '2024-12', '2024-12', '2024-12']);
  assert.deepEqual([...m.counts], [['2025-03', 1], ['2025-02', 2], ['2024-12', 2]]);
  // A closed trip counts its dives all the same.
  const closed = rowMonths(blockRows(tableRows(dives, DEFAULT_SORT, { 7: true }), DEFAULT_SORT), DEFAULT_SORT);
  assert.equal(closed?.counts.get('2025-02'), 2);
});

test('sorted by a column other than the date or the number, no month', () => {
  const sort = { key: 'maxDepth', descending: true };
  const rows = blockRows(tableRows([dive(1, '2025-01-01T00:00:00')], sort, {}), sort);
  assert.equal(rowMonths(rows, sort), null);
  const byNumber = { key: 'number', descending: false };
  assert.ok(rowMonths(blockRows(tableRows([dive(1, '2025-01-01T00:00:00')], byNumber, {}), byNumber), byNumber));
});

test('the band month is the month of the row at the line, none before the first row has passed it', () => {
  const dives = [dive(3, '2025-03-02T10:00:00'), dive(2, '2025-02-01T10:00:00'), dive(1, '2024-12-01T09:00:00')];
  const rows = blockRows(tableRows(dives, DEFAULT_SORT, {}), DEFAULT_SORT);
  const o = rowOffsets(rows);
  const { months } = /** @type {any} */ (rowMonths(rows, DEFAULT_SORT));
  assert.equal(bandMonth(months, o, 0), null);
  assert.equal(bandMonth(months, o, -12), null);
  // Over the year heading, then the first dive: March.
  assert.equal(bandMonth(months, o, 1), '2025-03');
  assert.equal(bandMonth(months, o, YEAR_HEIGHT + ROW_HEIGHT - 1), '2025-03');
  // The next row (same block, no gap): February.
  assert.equal(bandMonth(months, o, YEAR_HEIGHT + ROW_HEIGHT), '2025-02');
  // The 2024 heading belongs to December; past the end, the last row's month.
  assert.equal(bandMonth(months, o, o[3] + 1), '2024-12');
  assert.equal(bandMonth(months, o, 1e6), '2024-12');
  assert.equal(bandMonth([], rowOffsets([]), 50), null);
});
