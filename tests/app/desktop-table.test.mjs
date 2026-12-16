// Desktop logbook table (task 2026-11-15-169): sorting, trip rows, selection and the
// right-click menu's items for one and several dives.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COLUMNS,
  DEFAULT_COLUMNS,
  DEFAULT_SORT,
  shownColumns,
  toggleColumn,
  nextSort,
  sortDives,
  tableRows,
  rowDiveIds,
  clickSelect,
  stepSelect,
  stepStop,
  keepSelection,
  contextMenuEntries,
  emptyAreaMenuEntries,
  selectionSummary,
  clampTableWidth,
  EMPTY_SELECTION,
} from '../../app/src/lib/desktop-table.js';

/** @returns {any} */
const dive = (id, number, date, site, maxDepthMm, durationSeconds, trip = null) => ({
  id,
  number,
  date,
  site,
  maxDepthMm,
  durationSeconds,
  profile: [],
  trip: trip ? { id: trip, location: '', autogen: false } : null,
});

// The mock-up's logbook: dives 1 to 4 in a trip, the others alone.
const dives = [
  dive(11, 1, '2013-02-02T08:21:00', '', 28700, 3660, 100),
  dive(12, 2, '2013-02-02T14:05:00', '', 22000, 3960, 100),
  dive(13, 3, '2013-02-03T09:10:00', '', 20900, 3660, 100),
  dive(14, 4, '2013-02-04T08:47:00', '', 21700, 3540, 100),
  dive(15, 5, '2014-04-02T10:00:00', 'Lake Coleridge', 39000, 4680),
  dive(16, 6, '2015-05-23T13:23:00', 'Hälvälä', 79600, 6000),
  dive(17, 7, '2022-04-24T10:30:00', 'Northern Arch', 60400, 6240),
  dive(18, 8, '2025-09-27T11:55:00', '', 101500, 6120),
  dive(19, 9, '2026-02-07T09:09:00', '', 27700, 3300),
];
const extras = new Map([
  [15, { id: 15, waterTempMk: 282150, buddies: ['Marc'] }],
  [16, { id: 16, waterTempMk: 277150, buddies: ['Anne', 'Marc'] }],
  [19, { id: 19, waterTempMk: 277150, buddies: [] }],
]);
const numbers = (list) => list.map((d) => d.number);

test('default columns are those of the mock-up, N° and Date always shown', () => {
  // Compagnons replaced Temp. in the defaults (task 2026-11-15-182).
  assert.deepEqual(DEFAULT_COLUMNS, ['number', 'date', 'site', 'maxDepth', 'duration', 'buddies']);
  assert.deepEqual(
    shownColumns(['site', 'unknown']).map((c) => c.key),
    ['number', 'date', 'site'],
  );
  assert.deepEqual(toggleColumn(DEFAULT_COLUMNS, 'waterTemp'), [...DEFAULT_COLUMNS, 'waterTemp']);
  assert.deepEqual(toggleColumn(DEFAULT_COLUMNS, 'site'), ['number', 'date', 'maxDepth', 'duration', 'buddies']);
  assert.deepEqual(toggleColumn(DEFAULT_COLUMNS, 'date'), DEFAULT_COLUMNS);
  assert.ok(COLUMNS.every((c) => c.label.startsWith('desktop.column.')));
});

test('a header click sorts, a second click reverses', () => {
  assert.deepEqual(nextSort(DEFAULT_SORT, 'date'), { key: 'date', descending: false });
  assert.deepEqual(nextSort(DEFAULT_SORT, 'maxDepth'), { key: 'maxDepth', descending: true });
  assert.deepEqual(nextSort(DEFAULT_SORT, 'site'), { key: 'site', descending: false });
  assert.deepEqual(nextSort({ key: 'site', descending: false }, 'site'), { key: 'site', descending: true });
});

test('sorting by date, number, depth, duration and temperature', () => {
  assert.deepEqual(numbers(sortDives(dives, extras, DEFAULT_SORT)), [9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'date', descending: false })), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'number', descending: true })), [9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'maxDepth', descending: true })), [8, 6, 7, 5, 1, 9, 2, 4, 3]);
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'duration', descending: false })).slice(0, 4), [9, 4, 3, 1]);
  // Unknown temperatures (0) sort with the smallest; ties keep newest first.
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'waterTemp', descending: true })).slice(0, 3), [5, 9, 6]);
});

test('sorting by text keeps empty values last in both directions', () => {
  const up = numbers(sortDives(dives, extras, { key: 'site', descending: false }));
  const down = numbers(sortDives(dives, extras, { key: 'site', descending: true }));
  assert.deepEqual(up.slice(0, 3), [6, 5, 7]);
  assert.deepEqual(down.slice(0, 3), [7, 5, 6]);
  assert.deepEqual(up.slice(3), [9, 8, 4, 3, 2, 1]);
  assert.deepEqual(down.slice(3), [9, 8, 4, 3, 2, 1]);
  assert.deepEqual(numbers(sortDives(dives, extras, { key: 'buddies', descending: false })).slice(0, 2), [6, 5]);
});

test('by date, a trip is one expandable row at its place; folded, its dives hide', () => {
  const sorted = sortDives(dives, extras, DEFAULT_SORT);
  const rows = tableRows(sorted, DEFAULT_SORT, {});
  assert.deepEqual(
    rows.map((r) => (r.type === 'trip' ? `trip${r.id}` : r.dive.number)),
    [9, 8, 7, 6, 5, 'trip100', 4, 3, 2, 1],
  );
  const trip = rows[5];
  assert.equal(trip.type === 'trip' && trip.dives.length, 4);
  assert.equal(rows[6].type === 'dive' && rows[6].inTrip, true);
  const folded = tableRows(sorted, DEFAULT_SORT, { 100: true });
  assert.deepEqual(
    folded.map((r) => (r.type === 'trip' ? `trip${r.id}` : r.dive.number)),
    [9, 8, 7, 6, 5, 'trip100'],
  );
  assert.deepEqual(rowDiveIds(folded), [19, 18, 17, 16, 15]);
});

test('a trip of one dive is no trip row: its dive stands alone, as on the phone', () => {
  const lone = [...dives, dive(20, 10, '2026-03-01T09:00:00', '', 20000, 3000, 200)];
  const rows = tableRows(sortDives(lone, extras, DEFAULT_SORT), DEFAULT_SORT, {});
  assert.deepEqual(
    rows.map((r) => (r.type === 'trip' ? `trip${r.id}` : r.dive.number)),
    [10, 9, 8, 7, 6, 5, 'trip100', 4, 3, 2, 1],
  );
  assert.equal(rows[0].type === 'dive' && rows[0].inTrip, false);
});

test('by another column, rows are the dives alone', () => {
  const sort = { key: 'maxDepth', descending: true };
  const rows = tableRows(sortDives(dives, extras, sort), sort, {});
  assert.equal(rows.length, 9);
  assert.ok(rows.every((r) => r.type === 'dive' && !r.inTrip));
});

test('click, Ctrl+click and Shift+click select dives', () => {
  const order = rowDiveIds(tableRows(sortDives(dives, extras, DEFAULT_SORT), DEFAULT_SORT, {}));
  let s = clickSelect(EMPTY_SELECTION, 17, {}, order);
  assert.deepEqual(s.ids, [17]);
  s = clickSelect(s, 16, { toggle: true }, order);
  assert.deepEqual(s.ids, [17, 16]);
  s = clickSelect(s, 17, { toggle: true }, order);
  assert.deepEqual(s.ids, [16]);
  s = clickSelect(clickSelect(EMPTY_SELECTION, 18, {}, order), 15, { shift: true }, order);
  assert.deepEqual(s.ids, [18, 17, 16, 15]);
  // Shift from the same anchor the other way replaces the range.
  s = clickSelect(s, 19, { shift: true }, order);
  assert.deepEqual(s.ids, [19, 18]);
  // Ctrl+Shift adds the range to what was selected.
  s = clickSelect(clickSelect(clickSelect(EMPTY_SELECTION, 11, {}, order), 19, { toggle: true }, order), 17, { shift: true, toggle: true }, order);
  assert.deepEqual(s.ids.sort(), [11, 17, 18, 19]);
});

test('↑ and ↓ move between dives, Shift grows the range', () => {
  const order = [19, 18, 17];
  let s = stepSelect(EMPTY_SELECTION, 1, order);
  assert.deepEqual(s.ids, [19]);
  s = stepSelect(s, 1, order);
  assert.deepEqual(s.ids, [18]);
  s = stepSelect(s, 1, order);
  s = stepSelect(s, 1, order);
  assert.deepEqual(s.ids, [17]);
  s = stepSelect(s, -1, order, true);
  assert.deepEqual(s.ids, [18, 17].sort().reverse());
  assert.deepEqual(keepSelection({ ids: [18, 5], anchor: 5, focus: 18 }, order), { ids: [18], anchor: 18, focus: 18 });
});

test('right-click menu for one dive and for several', () => {
  const available = new Set(['merge', 'addToTrip', 'edit', 'editTogether', 'renumberFrom', 'copy', 'export', 'share', 'delete']);
  const keys = (entries) => entries.map((e) => e.key);
  const one = contextMenuEntries(1, { mac: false, available });
  assert.deepEqual(keys(one), ['addToTrip', 'edit', 'renumberFrom', 'separator', 'copy', 'export', 'share', 'separator', 'delete']);
  const two = contextMenuEntries(2, { mac: false, available });
  assert.deepEqual(keys(two), ['merge', 'addToTrip', 'editTogether', 'separator', 'copy', 'export', 'share', 'separator', 'delete']);
  assert.deepEqual(
    two.filter((e) => 'shortcut' in e && e.shortcut).map((e) => e.shortcut),
    ['Ctrl+M', 'Ctrl+E', 'Ctrl+C', 'Ctrl+Maj+E', 'Suppr'],
  );
  assert.deepEqual(
    contextMenuEntries(2, { mac: true, available }).filter((e) => 'shortcut' in e && e.shortcut).map((e) => e.shortcut),
    ['⌘M', '⌘E', '⌘C', '⇧⌘E', '⌫'],
  );
  assert.equal(two.at(-1).danger, true);
  // Only what the app can do: no empty group, no separator at either end.
  assert.deepEqual(keys(contextMenuEntries(2, { mac: false, available: new Set(['export', 'delete']) })), ['export', 'separator', 'delete']);
  assert.deepEqual(contextMenuEntries(0, { mac: false, available }), []);
  // « Faire signer… » (Benthic+): several dives, seal icon, after « Modifier ensemble », disabled above 20.
  const signable = new Set([...available, 'sign']);
  assert.deepEqual(keys(contextMenuEntries(2, { mac: false, available: signable })).slice(0, 4), ['merge', 'addToTrip', 'editTogether', 'sign']);
  assert.equal(contextMenuEntries(2, { mac: false, available: signable }).find((e) => e.key === 'sign').icon, 'seal');
  assert.ok(!keys(contextMenuEntries(1, { mac: false, available: signable })).includes('sign'));
  assert.ok(!keys(contextMenuEntries(2, { mac: false, available })).includes('sign'));
  assert.equal(contextMenuEntries(21, { mac: false, available: signable }).find((e) => e.key === 'sign').disabled, true);
});

test('merge stays in the menu, disabled with its reason, when the dives cannot be merged (task 178)', () => {
  const available = new Set(['merge', 'addToTrip', 'edit', 'editTogether', 'copy', 'export', 'share', 'delete']);
  const merge = (opts) => contextMenuEntries(2, { mac: false, available, ...opts }).find((e) => e.key === 'merge');
  assert.equal(merge({ mergeable: true }).disabled, undefined);
  assert.equal(merge({ mergeable: true }).hint, undefined);
  assert.equal(merge({ mergeable: false }).disabled, true);
  assert.equal(merge({ mergeable: false }).hint, 'multiDive.mergeBlocked');
  // One dive: no merge item at all; the other entries stay, in the task's order, Partager… included.
  assert.equal(contextMenuEntries(1, { mac: false, available, mergeable: false }).some((e) => e.key === 'merge'), false);
  assert.deepEqual(
    contextMenuEntries(3, { mac: false, available, mergeable: false }).map((e) => e.key),
    ['merge', 'addToTrip', 'editTogether', 'separator', 'copy', 'export', 'share', 'separator', 'delete'],
  );
});

test('the menu of the empty area offers Coller, disabled without dives on the clipboard', () => {
  assert.deepEqual(emptyAreaMenuEntries({ mac: false, canPaste: true }).map((e) => [e.key, e.disabled, e.shortcut]), [['paste', false, 'Ctrl+V']]);
  assert.equal(emptyAreaMenuEntries({ mac: true, canPaste: false })[0].disabled, true);
  assert.equal(emptyAreaMenuEntries({ mac: true, canPaste: false })[0].shortcut, '⌘V');
});

test('the summary of several dives', () => {
  assert.deepEqual(selectionSummary([dives[6], dives[5]]), { count: 2, numbers: [6, 7], seconds: 12240, maxDepthMm: 79600 });
});

test('pane widths stay within the window', () => {
  assert.equal(clampTableWidth(720, 1344), 720);
  assert.equal(clampTableWidth(1200, 1344), 944);
  assert.equal(clampTableWidth(100, 1344), 420);
});

test('the trips a run of dives can join, above and below (task 194)', async () => {
  const { adjacentTrips } = await import('../../app/src/lib/desktop-table.js');
  // Newest first: 9 8 7 6 5 | trip 100: 4 3 2 1.
  assert.deepEqual(adjacentTrips(dives, [15]), { previous: null, next: { id: 100, location: '' } });
  assert.deepEqual(adjacentTrips(dives, [16, 15]).next?.id, 100);
  assert.deepEqual(adjacentTrips(dives, [19]), { previous: null, next: null });
  // Not consecutive: nothing.
  assert.deepEqual(adjacentTrips(dives, [17, 15]), { previous: null, next: null });
  // A dive of the trip itself does not join its own trip.
  assert.deepEqual(adjacentTrips(dives, [14]), { previous: null, next: null });
  // A dive just below a trip: the trip is « previous ».
  const below = [...dives, { ...dives[0], id: 10, number: 0, date: '2012-01-01T10:00:00', trip: null }];
  assert.equal(adjacentTrips(below, [10]).previous?.id, 100);
});

test("columns keep the diver's order, N° first (task 181)", async () => {
  const { shownColumns, moveColumn, dropTarget } = await import('../../app/src/lib/desktop-table.js');
  assert.deepEqual(shownColumns(['site', 'date', 'number', 'duration']).map((c) => c.key), ['number', 'site', 'date', 'duration']);
  assert.deepEqual(shownColumns(['site']).map((c) => c.key), ['number', 'date', 'site']);
  const keys = ['number', 'date', 'site', 'maxDepth', 'duration', 'buddies'];
  // « Site » dropped between Durée and Compagnons.
  assert.deepEqual(moveColumn(keys, 'site', 4), ['number', 'date', 'maxDepth', 'duration', 'site', 'buddies']);
  assert.deepEqual(moveColumn(keys, 'buddies', 0), ['number', 'buddies', 'date', 'site', 'maxDepth', 'duration']);
  assert.deepEqual(moveColumn(keys, 'number', 3), keys);
  const heads = keys.map((key, i) => ({ key, left: i * 100, right: i * 100 + 100 }));
  assert.deepEqual(dropTarget(heads, 'site', 470), { index: 4, before: 'duration', after: 'buddies' });
  assert.deepEqual(dropTarget(heads, 'site', 10), { index: 1, before: 'number', after: 'date' });
  assert.deepEqual(dropTarget(heads, 'site', 900), { index: 5, before: 'buddies', after: null });
});

test('fittingColumns drops the trailing columns that do not fit and keeps N° and Date', async () => {
  const { fittingColumns, shownColumns } = await import('../../app/src/lib/desktop-table.js');
  const all = shownColumns(['number', 'date', 'site', 'maxDepth', 'duration', 'buddies', 'waterTemp', 'computer']);
  const keys = (w) => fittingColumns(all, w).map((c) => c.key);
  assert.deepEqual(keys(0), all.map((c) => c.key), 'not measured yet: everything');
  assert.deepEqual(keys(2000), all.map((c) => c.key));
  assert.deepEqual(keys(100), ['number', 'date'], 'N° and Date are never dropped');
  assert.deepEqual(keys(560), ['number', 'date', 'site', 'maxDepth', 'duration']);
  assert.ok(keys(700).length > keys(560).length);
});

test('tableWidthFor: 760 in a wide window, 57 % of the view in a narrow one, the remembered share otherwise', async () => {
  const { tableWidthFor } = await import('../../app/src/lib/desktop-table.js');
  assert.equal(tableWidthFor(null, 1344), 760);
  assert.equal(tableWidthFor(null, 1104), 629);
  assert.equal(tableWidthFor(null, 1824), 760);
  assert.equal(tableWidthFor(500, 1104), 500);
  // The handle is remembered as a share of the view: the pane follows the window when it changes size.
  assert.equal(tableWidthFor(0.5, 1104), 552);
  assert.equal(tableWidthFor(0.5, 1600), 800);
  assert.equal(clampTableWidth(tableWidthFor(0.5, 700), 700), 420);
  assert.equal(clampTableWidth(tableWidthFor(0.9, 1600), 1600), 1200);
});

test('column widths: clamped to the minimum and maximum, unknown columns dropped (task 181)', async () => {
  const { clampColumnWidth, cleanColumnWidths, minColumnWidth, COLUMN_MAX_WIDTH, fittingColumns } = await import('../../app/src/lib/desktop-table.js');
  assert.equal(clampColumnWidth('date', 10), minColumnWidth('date'));
  assert.equal(clampColumnWidth('site', 5000), COLUMN_MAX_WIDTH);
  assert.equal(clampColumnWidth('site', 301.4), 301);
  assert.deepEqual(cleanColumnWidths({ site: 300, bogus: 200, date: 'x', duration: 1 }), { site: 300, duration: minColumnWidth('duration') });
  assert.deepEqual(cleanColumnWidths(null), {});
  // A widened column needs its own width: the ones that no longer fit are left out.
  const all = shownColumns(['date', 'site', 'maxDepth', 'duration']);
  assert.equal(fittingColumns(all, 520).length, 5);
  assert.equal(fittingColumns(all, 520, { site: 400 }).length, 4);
});

test('columns and widths are stored per logbook through the device store only (task 181)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../../app/src/lib/desktop-logbook.svelte.js', import.meta.url), 'utf8');
  assert.match(src, /remembered\(logbookKey\(COLUMNS_KEY\)/);
  assert.match(src, /remembered\(logbookKey\(COLUMN_WIDTHS_KEY\)/);
  assert.match(src, /deviceStore\.setItem\(logbookKey\(COLUMNS_KEY\)/);
  assert.match(src, /deviceStore\.setItem\(logbookKey\(COLUMN_WIDTHS_KEY\)/);
  assert.doesNotMatch(src, /localStorage/);
});

// --- Task 2026-11-18-279, item 2: the lighter desktop list. ---

test('the Profile column is in the picker, off by default, and never sortable', async () => {
  const { COLUMNS, DEFAULT_COLUMNS, shownColumns, toggleColumn } = await import('../../app/src/lib/desktop-table.js');
  const profile = COLUMNS.find((c) => c.key === 'profile');
  assert.ok(profile);
  assert.equal(profile.defaultShown, false);
  assert.equal(profile.sortable, false);
  assert.ok(!DEFAULT_COLUMNS.includes('profile'));
  assert.deepEqual(DEFAULT_COLUMNS, ['number', 'date', 'site', 'maxDepth', 'duration', 'buddies']);
  // The picker adds it last; a saved order is kept as it is (defaults apply only when nothing is saved).
  const saved = ['number', 'buddies', 'date', 'site'];
  assert.deepEqual(shownColumns(toggleColumn(saved, 'profile')).map((c) => c.key), ['number', 'buddies', 'date', 'site', 'profile']);
  assert.deepEqual(shownColumns(saved).map((c) => c.key), saved);
});

test('tableRows marks the dive that closes a trip card', async () => {
  const { tableRows, DEFAULT_SORT } = await import('../../app/src/lib/desktop-table.js');
  const d = (id, tripId) => ({ id, number: id, date: `2013-02-0${id}T10:00:00`, trip: tripId ? { id: tripId, location: '' } : null });
  const rows = tableRows([d(3, 7), d(2, 7), d(1, 0)], DEFAULT_SORT, {});
  assert.deepEqual(rows.filter((r) => r.type === 'dive').map((r) => [r.dive.id, r.inTrip, !!r.last]), [[3, true, false], [2, true, true], [1, false, false]]);
});

test('blocks and year headings (task 2026-12-08-564): the tablet card rule, a heading before the first block of each year', async () => {
  const { blockRows, tableRows, DEFAULT_SORT, showsYears } = await import('../../app/src/lib/desktop-table.js');
  const d = (id, date, tripId = 0) => ({ id, number: id, date, trip: tripId ? { id: tripId, location: '' } : null });
  // 2026: two dives, a trip of two, one dive; 2025: two dives (the run crosses the year: two blocks); 2013: a trip.
  const dives = [
    d(10, '2026-03-01T10:00:00'),
    d(9, '2026-02-01T10:00:00'),
    d(8, '2026-01-20T10:00:00', 7),
    d(7, '2026-01-19T10:00:00', 7),
    d(6, '2026-01-10T10:00:00'),
    d(5, '2025-12-01T10:00:00'),
    d(4, '2025-11-01T10:00:00'),
    d(3, '2013-02-03T10:00:00', 1),
    d(2, '2013-02-02T10:00:00', 1),
  ];
  const label = (r) => (r.type === 'year' ? `y${r.year}` : r.type === 'trip' ? `t${r.id}` : r.dive.id);
  const flags = (r) => (r.type === 'year' ? '' : `${r.cardFirst ? 'F' : ''}${r.cardLast ? 'L' : ''}${r.gapBefore ? 'G' : ''}`);
  const rows = blockRows(tableRows(dives, DEFAULT_SORT, {}), DEFAULT_SORT);
  assert.deepEqual(rows.map(label), ['y2026', 10, 9, 't7', 8, 7, 6, 'y2025', 5, 4, 'y2013', 't1', 3, 2]);
  assert.deepEqual(rows.map(flags), ['', 'F', 'L', 'FG', '', 'L', 'FLG', '', 'F', 'L', '', 'F', '', 'L']);
  // The dives of an open trip share its block; the dives around it are other blocks.
  assert.equal(rows[3].card, rows[5].card);
  assert.notEqual(rows[2].card, rows[6].card);
  // Folded: the trip's row is the whole block.
  const folded = blockRows(tableRows(dives, DEFAULT_SORT, { 7: true, 1: true }), DEFAULT_SORT);
  assert.deepEqual(folded.map(label), ['y2026', 10, 9, 't7', 6, 'y2025', 5, 4, 'y2013', 't1']);
  assert.deepEqual(folded.map(flags), ['', 'F', 'L', 'FLG', 'FLG', '', 'F', 'L', '', 'FL']);
  // By number, the headings stay; by another column, none, and the dives form one block that starts under the titles.
  assert.equal(showsYears({ key: 'number', descending: true }), true);
  assert.equal(showsYears({ key: 'maxDepth', descending: true }), false);
  const depth = { key: 'maxDepth', descending: true };
  const flat = blockRows(tableRows(dives, depth, {}), depth);
  assert.equal(flat.filter((r) => r.type === 'year').length, 0);
  assert.deepEqual(flat.map(flags), ['FG', '', '', '', '', '', '', '', 'L']);
  // Heading keys are unique even when a year comes back (numbers out of date order).
  const odd = [d(3, '2026-01-01T10:00:00'), d(2, '2025-01-01T10:00:00'), d(1, '2026-02-01T10:00:00')];
  const byNumber = { key: 'number', descending: true };
  const keys = blockRows(tableRows(odd, byNumber, {}), byNumber).filter((r) => r.type === 'year').map((r) => r.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('a year heading right after a trip keeps the trip block\'s 8 px under it, open or folded (mock-ups of task 564)', async () => {
  const { blockRows, tableRows, DEFAULT_SORT, rowOffsets, YEAR_HEIGHT, BLOCK_GAP } = await import('../../app/src/lib/desktop-table.js');
  const d = (id, date, tripId = 0) => ({ id, number: id, date, trip: tripId ? { id: tripId, location: '' } : null });
  // 2026: a trip of two; 2025: one dive, then 2024 after a dive outside trips.
  const dives = [d(4, '2026-01-20T10:00:00', 7), d(3, '2026-01-19T10:00:00', 7), d(2, '2025-05-01T10:00:00'), d(1, '2024-05-01T10:00:00')];
  for (const collapsed of [{}, { 7: true }]) {
    const rows = blockRows(tableRows(dives, DEFAULT_SORT, collapsed), DEFAULT_SORT);
    const years = rows.filter((r) => r.type === 'year');
    assert.deepEqual(years.map((r) => [r.year, !!r.afterTrip]), [['2026', false], ['2025', true], ['2024', false]]);
    const o = rowOffsets(rows);
    const at = rows.findIndex((r) => r.type === 'year' && r.year === '2025');
    assert.equal(o[at + 1] - o[at], YEAR_HEIGHT + BLOCK_GAP);
    const later = rows.findIndex((r) => r.type === 'year' && r.year === '2024');
    assert.equal(o[later + 1] - o[later], YEAR_HEIGHT);
  }
});

test('a year heading is never a stop: ↑ ↓ and Shift ranges pass over it', async () => {
  const { blockRows, tableRows, DEFAULT_SORT, rowOffsets, scrollForRow } = await import('../../app/src/lib/desktop-table.js');
  const d = (id, date, tripId = 0) => ({ id, number: id, date, trip: tripId ? { id: tripId, location: '' } : null });
  const dives = [d(5, '2026-01-02T10:00:00'), d(4, '2025-12-01T10:00:00', 7), d(3, '2025-11-30T10:00:00', 7), d(2, '2024-05-01T10:00:00'), d(1, '2024-04-01T10:00:00')];
  for (const collapsed of [{}, { 7: true }]) {
    const rows = blockRows(tableRows(dives, DEFAULT_SORT, collapsed), DEFAULT_SORT);
    assert.equal(rows.filter((r) => r.type === 'year').length, 3);
    assert.deepEqual(rowDiveIds(rows), collapsed[7] ? [5, 2, 1] : [5, 4, 3, 2, 1]);
    // From the last dive of 2026, ↓ crosses the 2025 heading to the trip; from the trip ↑ crosses it back.
    assert.deepEqual(stepStop(rows, { dive: 5 }, 1), { trip: 7 });
    assert.deepEqual(stepStop(rows, { trip: 7 }, -1), { dive: 5 });
    // Past the trip, across the 2024 heading.
    const after = collapsed[7] ? { trip: 7 } : { dive: 3 };
    assert.deepEqual(stepStop(rows, after, 1), { dive: 2 });
    assert.deepEqual(stepStop(rows, { dive: 2 }, -1), after);
    // With nothing current, the first stop is a dive, not the heading above it.
    assert.deepEqual(stepStop(rows, null, 1), { dive: 5 });
    // Shift ranges walk the dives only.
    assert.deepEqual(clickSelect({ ids: [5], anchor: 5, focus: 5 }, 2, { shift: true }, rowDiveIds(rows)).ids, collapsed[7] ? [5, 2] : [5, 4, 3, 2]);
    // The offsets count the headings and the gaps: the 2024 dive's row sits below both. The 2024 heading follows the trip,
    // so it is 8 px taller (the trip block's 8 px under it, as the mock-ups draw it).
    const o = rowOffsets(rows);
    const i = rows.findIndex((r) => r.type === 'dive' && r.dive.id === 2);
    assert.equal(rows[i - 1].afterTrip, true);
    assert.equal(o[i], rows.slice(0, i).reduce((h, r) => h + (r.type === 'year' ? 44 + (r.afterTrip ? 8 : 0) : 48 + (r.gapBefore ? 8 : 0)), 0));
    assert.equal(scrollForRow(o, i, 0, 100) > 0, true);
  }
});

test('the Date column reads « lun. 14 sept. 2026 » with the weekday', async () => {
  const { formatWeekdayDate } = await import('../../app/src/lib/format.js');
  const text = formatWeekdayDate('2026-09-14T10:15:00');
  assert.match(text, /^\p{L}+\.? /u);
  assert.match(text, /2026/);
});

test('↑ ↓ stop on a trip row; past it, the trip\'s first dive when open, the dive after it when closed', () => {
  const dive = (id) => ({ type: 'dive', dive: { id } });
  const open = [dive(1), { type: 'trip', id: 7, expanded: true }, dive(2), dive(3), dive(4)];
  const closed = [dive(1), { type: 'trip', id: 7, expanded: false }, dive(4)];
  assert.deepEqual(stepStop(open, { dive: 1 }, 1), { trip: 7 });
  assert.deepEqual(stepStop(open, { trip: 7 }, 1), { dive: 2 });
  assert.deepEqual(stepStop(open, { dive: 2 }, -1), { trip: 7 });
  assert.deepEqual(stepStop(closed, { dive: 1 }, 1), { trip: 7 });
  assert.deepEqual(stepStop(closed, { trip: 7 }, 1), { dive: 4 });
  assert.deepEqual(stepStop(closed, { dive: 4 }, -1), { trip: 7 });
  assert.deepEqual(stepStop(closed, { trip: 7 }, -1), { dive: 1 });
  assert.deepEqual(stepStop(closed, null, 1), { dive: 1 });
  assert.deepEqual(stepStop(closed, { dive: 4 }, 1), { dive: 4 });
  assert.equal(stepStop([], null, 1), null);
});
