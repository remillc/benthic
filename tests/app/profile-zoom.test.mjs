// The full-screen profile's zoom (task 2026-12-18-626): the window, its gestures and the axes fitted to it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MIN_SPAN,
  clampWindow,
  depthRange,
  depthTicks,
  fullWindow,
  isWhole,
  keptDepthRange,
  nearestIndex,
  niceStep,
  panBy,
  pinchWindow,
  recentre,
  setEdge,
  sliderKey,
  timeTicks,
  zoomAt,
  zoomBy,
} from '../../app/src/lib/profile-zoom.js';
import { decimate } from '../../app/src/lib/profile-decimate.js';

const T = 3600;

test('a window stays inside the dive, keeps its width when pushed back in, and is never narrower than a minute', () => {
  assert.deepEqual(clampWindow({ start: -100, end: 500 }, T), { start: 0, end: 600 });
  assert.deepEqual(clampWindow({ start: 3400, end: 4000 }, T), { start: 3000, end: 3600 });
  assert.deepEqual(clampWindow({ start: 100, end: 110 }, T), { start: 100, end: 100 + MIN_SPAN });
  assert.deepEqual(clampWindow({ start: -5, end: 9000 }, T), { start: 0, end: T });
  // A dive shorter than a minute cannot be zoomed.
  assert.deepEqual(clampWindow({ start: 10, end: 20 }, 40), { start: 0, end: 40 });
  assert.ok(isWhole(fullWindow(T), T));
  assert.ok(!isWhole({ start: 0, end: 1800 }, T));
});

test('zooming keeps the time under the fingers or the pointer in place', () => {
  const win = zoomAt(fullWindow(T), 2, 900, T);
  assert.equal(win.end - win.start, 1800);
  // 900 s was at a quarter of the plot; it still is.
  assert.equal((900 - win.start) / (win.end - win.start), 0.25);
  // − / + zoom around the middle.
  assert.deepEqual(zoomBy({ start: 1000, end: 2000 }, 2, T), { start: 1250, end: 1750 });
  assert.deepEqual(zoomBy({ start: 1250, end: 1750 }, 0.5, T), { start: 1000, end: 2000 });
  // Zooming out past the whole dive gives the whole dive; zooming in stops at a minute.
  assert.deepEqual(zoomBy({ start: 1000, end: 2000 }, 0.01, T), fullWindow(T));
  const close = zoomAt({ start: 0, end: 120 }, 100, 60, T);
  assert.equal(close.end - close.start, MIN_SPAN);
});

test('a drag moves the window without changing its width; a tap on the strip centres it', () => {
  assert.deepEqual(panBy({ start: 600, end: 1200 }, 300, T), { start: 900, end: 1500 });
  assert.deepEqual(panBy({ start: 600, end: 1200 }, -9999, T), { start: 0, end: 600 });
  assert.deepEqual(recentre({ start: 0, end: 600 }, 2000, T), { start: 1700, end: 2300 });
  assert.deepEqual(recentre({ start: 0, end: 600 }, 3590, T), { start: 3000, end: 3600 });
});

test('a pinch scales the window by the fingers’ distance and follows their middle', () => {
  const start = { start: 0, end: 3600 };
  // Fingers twice as far apart, their middle still in the middle: half the window around 1800 s.
  assert.deepEqual(pinchWindow(start, 100, 200, 1800, 0.5, T), { start: 900, end: 2700 });
  // Same distance, the middle moved from 0.5 to 0.25: the window slides so that 1800 s is under the fingers.
  const zoomed = { start: 900, end: 2700 };
  assert.deepEqual(pinchWindow(zoomed, 200, 200, 1800, 0.25, T), { start: 1350, end: 3150 });
  // Fingers closing past the whole dive: the whole dive.
  assert.deepEqual(pinchWindow(zoomed, 200, 20, 1800, 0.5, T), fullWindow(T));
});

test('the strip’s handles move one end, keep a minute between them, and answer the slider keys', () => {
  const win = { start: 600, end: 1200 };
  assert.deepEqual(setEdge(win, 'start', 300, T), { start: 300, end: 1200 });
  assert.deepEqual(setEdge(win, 'start', 1190, T), { start: 1200 - MIN_SPAN, end: 1200 });
  assert.deepEqual(setEdge(win, 'end', 5000, T), { start: 600, end: T });
  assert.deepEqual(setEdge(win, 'end', 0, T), { start: 600, end: 600 + MIN_SPAN });
  assert.deepEqual(sliderKey(win, 'start', 'ArrowRight', T), { start: 636, end: 1200 });
  assert.deepEqual(sliderKey(win, 'end', 'PageDown', T), { start: 600, end: 840 });
  assert.deepEqual(sliderKey(win, 'start', 'Home', T), { start: 0, end: 1200 });
  assert.deepEqual(sliderKey(win, 'end', 'End', T), { start: 600, end: T });
  assert.equal(sliderKey(win, 'end', 'Enter', T), null);
});

test('the nearest sample to a time', () => {
  const times = [0, 10, 20, 30];
  assert.equal(nearestIndex(times, -5), 0);
  assert.equal(nearestIndex(times, 14), 1);
  assert.equal(nearestIndex(times, 16), 2);
  assert.equal(nearestIndex(times, 99), 3);
  assert.equal(nearestIndex([], 5), -1);
});

test('the depth axis fits the depths of the window, with room above and below', () => {
  const times = [0, 600, 1200, 1800, 2400];
  const depths = [0, 30000, 20000, 15000, 0];
  // 900 to 1500 s: 30 m (just before), 20 m, 15 m (just after): 15 to 30 m, padded by 1.5 m.
  assert.deepEqual(depthRange(times, depths, { start: 900, end: 1500 }), { lo: 13500, hi: 31500 });
  // Never above the surface.
  assert.equal(depthRange(times, depths, { start: 0, end: 2400 }).lo, 0);
  // Feet: the mock-up's window (about 40 to 135 ft over 230 px) is labelled every 20 ft.
  const ticks = depthTicks(40 * 304.8, 135 * 304.8, 230, true);
  assert.deepEqual(ticks.map((t) => t.value), [40, 60, 80, 100, 120]);
  assert.deepEqual(depthTicks(13500, 31500, 230, false).map((t) => t.value), [15, 20, 25, 30]);
});

test('the time axis of a window: round minutes, the last with its unit; minutes and seconds when narrow', () => {
  // The mock-up: 14 to 44 min over 770 px, a mark every 5 min.
  const ticks = timeTicks({ start: 14 * 60, end: 44 * 60 }, 770, 'min');
  assert.deepEqual(ticks.map((t) => t.label), ['15', '20', '25', '30', '35', '40 min']);
  const narrow = timeTicks({ start: 600, end: 690 }, 770, 'min');
  assert.deepEqual(narrow.map((t) => t.label), ['10:00', '10:15', '10:30', '10:45', '11:00', '11:15', '11:30']);
  assert.equal(niceStep(100, 0, 10, [1, 2]), 2);
});

test('the decimation of a zoomed window counts its columns from the window’s start', () => {
  const n = 10800;
  const times = Array.from({ length: n }, (_, i) => i);
  const values = times.map((i) => (i % 7) * 100);
  const picked = /** @type {number[]} */ (decimate(times, values, { width: 100, tMin: 5000, tMax: 6000 }));
  // About four samples per column inside the window, a handful for the folded ends.
  const inside = picked.filter((i) => i >= 5000 && i <= 6000);
  assert.ok(inside.length >= 300 && inside.length <= 420, String(inside.length));
  assert.ok(picked.length < 440);
  // Without tMin, as before.
  assert.deepEqual(decimate(times, values, { width: 100, tMax: n - 1 }), decimate(times, values, { width: 100, tMin: 0, tMax: n - 1 }));
});

test('keptDepthRange: a zoom fits the depth axis, a pan keeps it and only grows it to keep the curve whole', () => {
  const fitted = { lo: 5000, hi: 12000 };
  // First draw: the fitted axis.
  assert.deepEqual(keptDepthRange(null, null, { start: 0, end: 600 }, fitted), fitted);
  const kept = { lo: 4000, hi: 15000 };
  // Zoom (the span changes): fitted again.
  assert.deepEqual(keptDepthRange(kept, { start: 0, end: 600 }, { start: 100, end: 400 }, fitted), fitted);
  // Pan (same span) with the visible values inside: the same axis.
  assert.equal(keptDepthRange(kept, { start: 0, end: 600 }, { start: 300, end: 900 }, fitted), kept);
  // Pan to deeper water: the axis grows, never shrinks.
  assert.deepEqual(keptDepthRange(kept, { start: 0, end: 600 }, { start: 300, end: 900 }, { lo: 6000, hi: 20000 }), { lo: 4000, hi: 20000 });
});
