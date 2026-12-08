// The desktop logbook table draws only the rows in view (performance audit, finding F1). Since task 2026-12-08-564 the rows
// are 48 px with their separator inside, a block that follows another is 8 px taller, and the table adds nothing around a spacer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROW_HEIGHT, TRIP_HEIGHT, BODY_TOP, BLOCK_GAP, YEAR_HEIGHT, OVERSCAN, rowOffsets, rowAt, windowRange, scrollForRow, scrollForStop } from '../../app/src/lib/desktop-table.js';

const dives = (n) => Array.from({ length: n }, () => ({ type: 'dive' }));

test('offsets add 48 px per dive or trip row, 8 more above a block that follows another, 44 per year heading', () => {
  assert.deepEqual([ROW_HEIGHT, TRIP_HEIGHT, BLOCK_GAP, YEAR_HEIGHT, BODY_TOP], [48, 48, 8, 44, 36]);
  const o = rowOffsets([{ type: 'trip' }, { type: 'dive' }, { type: 'dive' }]);
  assert.deepEqual([...o], [0, TRIP_HEIGHT, TRIP_HEIGHT + ROW_HEIGHT, TRIP_HEIGHT + 2 * ROW_HEIGHT]);
  const g = rowOffsets([{ type: 'year' }, { type: 'dive' }, { type: 'trip', gapBefore: true }, { type: 'year' }, { type: 'dive' }]);
  assert.deepEqual([...g], [0, 44, 92, 148, 192, 240]);
});

test('rowAt finds the row under a position', () => {
  const o = rowOffsets(dives(100));
  assert.equal(rowAt(o, 0), 0);
  assert.equal(rowAt(o, 47), 0);
  assert.equal(rowAt(o, 48), 1);
  assert.equal(rowAt(o, 4799), 99);
  assert.equal(rowAt(o, 99999), 100);
  assert.equal(rowAt(rowOffsets([]), 10), 0);
});

test('the window at the top draws the visible rows and the overscan, with a bottom spacer only', () => {
  const o = rowOffsets(dives(3000));
  const w = windowRange(o, 0, 800);
  assert.equal(w.start, 0);
  assert.equal(w.padTop, 0);
  // Rows reach 800 - 36 = 764 px: row 15 is the last one touched.
  assert.equal(w.end, 16 + OVERSCAN);
  assert.equal(w.padBottom, o[3000] - o[w.end]);
  assert.ok(w.end - w.start < 40);
});

test('spacer rows plus drawn rows keep the full height (a spacer replaces k rows by their height)', () => {
  const o = rowOffsets(dives(3000));
  const w = windowRange(o, 60000, 800);
  const drawn = (w.end - w.start) * ROW_HEIGHT;
  assert.equal(w.padTop + drawn + w.padBottom, o[3000]);
  assert.ok(w.start > 0 && w.end < 3000);
});

test('the window at the bottom has no bottom spacer and never passes the last row', () => {
  const o = rowOffsets(dives(3000));
  const w = windowRange(o, BODY_TOP + o[3000] - 800, 800);
  assert.equal(w.end, 3000);
  assert.equal(w.padBottom, 0);
});

test('a short list is drawn whole, an empty one is empty', () => {
  assert.deepEqual(windowRange(rowOffsets(dives(5)), 0, 800), { start: 0, end: 5, padTop: 0, padBottom: 0 });
  assert.deepEqual(windowRange(rowOffsets([]), 0, 800), { start: 0, end: 0, padTop: 0, padBottom: 0 });
});

test('an unmeasured view draws a tall screen of rows', () => {
  const w = windowRange(rowOffsets(dives(3000)), 0, 0);
  assert.ok(w.end >= 18);
});

test('scrollForRow leaves a visible row alone and brings the others in view under the sticky header', () => {
  const o = rowOffsets(dives(3000));
  assert.equal(scrollForRow(o, 3, 0, 800), 0);
  // Row 100 is below the view: its bottom lands on the view's bottom.
  const down = scrollForRow(o, 100, 0, 800);
  assert.equal(down, BODY_TOP + 100 * ROW_HEIGHT + ROW_HEIGHT - 800);
  // Row 10 above the view: its top lands under the header (36 px).
  const up = scrollForRow(o, 10, 5000, 800);
  assert.equal(up, 10 * ROW_HEIGHT);
  assert.equal(scrollForRow(o, -1, 123, 800), 123);
  assert.equal(scrollForRow(o, 3000, 123, 800), 123);
});

test('scrollForStop brings a year heading into view with the first row of its year', () => {
  const rows = [{ type: 'year' }, { type: 'dive' }, { type: 'dive' }, { type: 'year' }, { type: 'dive' }, { type: 'dive' }];
  const o = rowOffsets(rows);
  // Going up to the first dive of the second year: its heading shows above it.
  assert.equal(scrollForStop(rows, o, 4, 1000, 300), o[3]);
  // A row inside a year: the heading plays no part.
  assert.equal(scrollForStop(rows, o, 5, 1000, 300), o[5]);
  // Going down to it: the row's bottom lands on the view's bottom, its heading above it in view.
  const down = scrollForStop(rows, o, 4, 0, 120);
  assert.equal(down, BODY_TOP + o[5] - 120);
});
