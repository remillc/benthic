// @ts-check
// The full-screen dive profile's zoom (task 2026-12-18-626): the time window shown, its changes (pinch, wheel, − / +,
// drag, the overview strip's handles and keys), and the axes fitted to it. Plain numbers in seconds and millimetres;
// components/DiveProfile.svelte and components/ProfileFullscreen.svelte draw from them.

/** @typedef {{ start: number, end: number }} TimeWindow seconds from the start of the dive */

/** The narrowest window, in seconds (a shorter dive cannot be zoomed). */
export const MIN_SPAN = 60;
/** − / + and a double tap: twice as close or twice as far. */
export const STEP_FACTOR = 2;

/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The narrowest window of a dive of `total` seconds. @param {number} total */
export function minSpan(total) {
  return Math.min(total, MIN_SPAN);
}

/** The whole dive. @param {number} total @returns {TimeWindow} */
export function fullWindow(total) {
  return { start: 0, end: Math.max(0, total) };
}

/**
 * A window kept inside the dive, no narrower than minSpan and no wider than the dive; a window pushed past an end slides
 * back in, keeping its width.
 * @param {TimeWindow} win
 * @param {number} total
 * @returns {TimeWindow}
 */
export function clampWindow(win, total) {
  if (!(total > 0)) return { start: 0, end: 0 };
  const span = clamp(win.end - win.start, minSpan(total), total);
  const start = clamp(win.start, 0, total - span);
  return { start, end: start + span };
}

/** Whether the window shows the whole dive. @param {TimeWindow} win @param {number} total */
export function isWhole(win, total) {
  return win.start <= 0.5 && win.end >= total - 0.5;
}

/**
 * Zoomed in (factor > 1) or out (factor < 1) around a time that stays at the same place on the screen.
 * @param {TimeWindow} win
 * @param {number} factor
 * @param {number} anchor seconds
 * @param {number} total
 * @returns {TimeWindow}
 */
export function zoomAt(win, factor, anchor, total) {
  const span = win.end - win.start;
  if (!(span > 0) || !(factor > 0)) return clampWindow(win, total);
  const next = clamp(span / factor, minSpan(total), total);
  const at = clamp(anchor, win.start, win.end);
  const fraction = (at - win.start) / span;
  const start = at - fraction * next;
  return clampWindow({ start, end: start + next }, total);
}

/** − / + : around the middle of the window. @param {TimeWindow} win @param {number} factor @param {number} total */
export function zoomBy(win, factor, total) {
  return zoomAt(win, factor, (win.start + win.end) / 2, total);
}

/** The window moved by `seconds` (positive: later), its width kept. @param {TimeWindow} win @param {number} seconds @param {number} total */
export function panBy(win, seconds, total) {
  return clampWindow({ start: win.start + seconds, end: win.end + seconds }, total);
}

/** The window centred on a time (a tap on the overview strip outside the window). @param {TimeWindow} win @param {number} at @param {number} total */
export function recentre(win, at, total) {
  const span = win.end - win.start;
  return clampWindow({ start: at - span / 2, end: at + span / 2 }, total);
}

/**
 * One end of the window moved (a handle of the overview strip); the other end stays, the window keeps minSpan.
 * @param {TimeWindow} win
 * @param {'start'|'end'} edge
 * @param {number} value seconds
 * @param {number} total
 * @returns {TimeWindow}
 */
export function setEdge(win, edge, value, total) {
  const least = minSpan(total);
  if (edge === 'start') return { start: clamp(value, 0, Math.max(0, win.end - least)), end: win.end };
  return { start: win.start, end: clamp(value, Math.min(total, win.start + least), total) };
}

/**
 * Two fingers: the window as wide as the distance between them says (closer together: wider), the time that was under
 * the middle of the fingers at the start kept under their middle now (a pinch also pans).
 * @param {TimeWindow} startWin the window when the second finger came down
 * @param {number} startDistance px between the fingers then
 * @param {number} distance px between them now
 * @param {number} anchor seconds under their middle then
 * @param {number} fraction where their middle is now, 0 at the plot's left edge, 1 at its right
 * @param {number} total
 * @returns {TimeWindow}
 */
export function pinchWindow(startWin, startDistance, distance, anchor, fraction, total) {
  const span0 = startWin.end - startWin.start;
  const ratio = startDistance > 0 && distance > 0 ? startDistance / distance : 1;
  const span = clamp(span0 * ratio, minSpan(total), total);
  const start = anchor - clamp(fraction, 0, 1) * span;
  return clampWindow({ start, end: start + span }, total);
}

/**
 * A key on one of the overview strip's handles (WAI-ARIA slider): arrows move by 1 % of the dive, Page Up / Down by 10 %,
 * Home and End to the limit. Null for any other key.
 * @param {TimeWindow} win
 * @param {'start'|'end'} edge
 * @param {string} key
 * @param {number} total
 * @returns {TimeWindow|null}
 */
export function sliderKey(win, edge, key, total) {
  const step = Math.max(1, Math.round(total / 100));
  const value = edge === 'start' ? win.start : win.end;
  /** @type {Record<string, number>} */
  const moves = {
    ArrowLeft: value - step,
    ArrowDown: value - step,
    ArrowRight: value + step,
    ArrowUp: value + step,
    PageDown: value - 10 * step,
    PageUp: value + 10 * step,
    Home: 0,
    End: total,
  };
  if (!(key in moves)) return null;
  return setEdge(win, edge, moves[key], total);
}

/**
 * The sample nearest to a time.
 * @param {ArrayLike<number>} times ascending
 * @param {number} s
 */
export function nearestIndex(times, s) {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < s) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(times[lo - 1] - s) <= Math.abs(times[lo] - s)) lo--;
  return lo;
}

/**
 * The depth range the plot shows for a window: from a little above the shallowest to a little below the deepest sample
 * inside it (with the samples just outside, so the curve enters and leaves at its true height), never above the surface.
 * @param {ArrayLike<number>} times
 * @param {ArrayLike<number>} depths mm
 * @param {TimeWindow} win
 * @returns {{ lo: number, hi: number }} mm
 */
export function depthRange(times, depths, win) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < times.length; i++) {
    const inside = times[i] >= win.start && times[i] <= win.end;
    const edge = (i + 1 < times.length && times[i] < win.start && times[i + 1] >= win.start) || (i > 0 && times[i] > win.end && times[i - 1] <= win.end);
    if (!inside && !edge) continue;
    if (depths[i] < lo) lo = depths[i];
    if (depths[i] > hi) hi = depths[i];
  }
  if (!Number.isFinite(lo)) return { lo: 0, hi: 1000 };
  // A tenth of the range above and below, at least 1 m, so the curve never touches the plot's edges.
  const pad = Math.max(1000, (hi - lo) * 0.1);
  return { lo: Math.max(0, lo - pad), hi: hi + pad };
}

/**
 * The depth axis of the full-screen profile as the window changes (Christian, 19 December 2026): a zoom (the window's
 * span changes: pinch, − / +, wheel, a handle) fits the axis to the visible values; a pan (same span: drag, arrows,
 * the strip's window, a tap beside it) keeps the axis, so the curve does not stretch while it slides. It only grows
 * when the visible values leave it, so the curve is never cut.
 * @param {{ lo: number, hi: number }|null} kept the axis shown before, mm
 * @param {TimeWindow|null} before the window shown before
 * @param {TimeWindow} win the new window
 * @param {{ lo: number, hi: number }} fitted depthRange() of the new window
 * @returns {{ lo: number, hi: number }}
 */
export function keptDepthRange(kept, before, win, fitted) {
  if (!kept || !before) return fitted;
  const span = win.end - win.start;
  const panned = Math.abs(span - (before.end - before.start)) <= span * 1e-6;
  if (!panned) return fitted;
  if (fitted.lo >= kept.lo && fitted.hi <= kept.hi) return kept;
  return { lo: Math.min(kept.lo, fitted.lo), hi: Math.max(kept.hi, fitted.hi) };
}

/**
 * The smallest step of `steps` whose marks come at least `minPx` apart.
 * @param {number} range in the steps' unit
 * @param {number} pixels the length that range takes on the screen
 * @param {number} minPx
 * @param {number[]} steps ascending
 */
export function niceStep(range, pixels, minPx, steps) {
  if (!(range > 0) || !(pixels > 0)) return steps[steps.length - 1];
  for (const step of steps) if ((step / range) * pixels >= minPx) return step;
  return steps[steps.length - 1];
}

const DEPTH_STEPS = [1, 2, 5, 10, 20, 50, 100, 200];

/**
 * The labelled depths of a zoomed plot: round values of the display unit inside the range, about 40 px apart or more.
 * @param {number} loMm
 * @param {number} hiMm
 * @param {number} plotHeight px
 * @param {boolean} feet
 * @returns {{ value: number, mm: number }[]}
 */
export function depthTicks(loMm, hiMm, plotHeight, feet) {
  const mmPerUnit = feet ? 304.8 : 1000;
  const lo = loMm / mmPerUnit;
  const hi = hiMm / mmPerUnit;
  const step = niceStep(hi - lo, plotHeight, 40, DEPTH_STEPS);
  /** @type {{ value: number, mm: number }[]} */
  const list = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) list.push({ value: v, mm: v * mmPerUnit });
  return list;
}

const TIME_STEPS = [10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200];

/**
 * The time marks of a zoomed plot, about 90 px apart or more: whole minutes (« 15 », the last one « 40 min »), or minutes
 * and seconds (« 14:30 ») when the window is narrower than a few minutes.
 * @param {TimeWindow} win
 * @param {number} plotWidth px
 * @param {string} unit « min »
 * @returns {{ seconds: number, label: string }[]}
 */
export function timeTicks(win, plotWidth, unit) {
  const step = niceStep(win.end - win.start, plotWidth, 90, TIME_STEPS);
  /** @type {{ seconds: number, label: string }[]} */
  const list = [];
  for (let s = Math.ceil(win.start / step) * step; s <= win.end + 1e-9; s += step) {
    const label = step < 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : String(Math.round(s / 60));
    list.push({ seconds: s, label });
  }
  if (step >= 60 && list.length) list[list.length - 1].label += ` ${unit}`;
  return list;
}
