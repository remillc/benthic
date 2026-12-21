// @ts-check
// The profile's « Pression » layer (task 2026-12-21-636): the cylinder pressures the computer logged over time (a
// transmitter, or a computer that logs tank pressure), one teal curve per cylinder told apart by its line style
// (solid, dashed, dotted, in cylinder order) and by its name at the curve's end; an axis of its own on the right in
// the diver's pressure unit, from 0 at the bottom of the chart to a little above the highest pressure, in round steps
// (1000 psi, 50 bar). The core's get_dive gives the series (samples.cylinderPressureMbar); a dive with only start and
// end pressures has none, and no « Pression » button.

// Pure: the texts and the dive sheet's tiles are handed in (node:test, tests/app/profile-pressure.test.mjs).

/** mbar in one psi (format.js). */
const MBAR_PER_PSI = 68.947572932;
/** The line styles, in cylinder order; a fourth cylinder starts again. */
export const PRESSURE_STYLES = /** @type {const} */ (['solid', 'dashed', 'dotted']);

/**
 * Each cylinder's name as the dive sheet gives it (desktop-detail.js, gasTiles): its gas in open circuit (« Air »,
 * « Nitrox 50 »), its role on a rebreather (« Oxygène », « Diluant », « Secours »). Two cylinders with the same name are
 * numbered as the editor numbers them (« Bouteille 2 »), so that no two curves read alike.
 * @param {number} count the dive's cylinders
 * @param {{ kind: string, indexes: number[], title: string, parts: { title: string, card: { index: number } }[] }[]} tiles gasTiles(...)
 * @param {(n: number) => string} numbered « Bouteille 2 » for the cylinder n (from 1)
 * @returns {string[]} one name per cylinder, in its order
 */
export function cylinderNames(count, tiles, numbered) {
  /** @type {string[]} */
  const names = Array.from({ length: count }, (_, i) => numbered(i + 1));
  for (const tile of tiles) {
    if (tile.kind === 'cylinder') names[tile.indexes[0]] = tile.title;
    else for (const part of tile.parts) names[part.card.index] = part.title;
  }
  const counts = new Map();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return names.map((n, i) => (counts.get(n) > 1 ? numbered(i + 1) : n));
}

/**
 * @typedef {{ cylinder: number, name: string, style: typeof PRESSURE_STYLES[number], mbar: number[] }} PressureSeries
 */

/**
 * The curves of the layer: the cylinders that have a series, in cylinder order, each with its name and line style.
 * @param {import('benthic-core').DiveSamples} samples
 * @param {string[]} names cylinderNames(...)
 * @returns {PressureSeries[]}
 */
export function pressureSeries(samples, names) {
  const all = samples.cylinderPressureMbar;
  if (!Array.isArray(all)) return [];
  /** @type {PressureSeries[]} */
  const list = [];
  all.forEach((mbar, cylinder) => {
    if (!Array.isArray(mbar) || !mbar.some((v) => v > 0)) return;
    list.push({ cylinder, name: names[cylinder] ?? String(cylinder + 1), style: PRESSURE_STYLES[list.length % PRESSURE_STYLES.length], mbar });
  });
  return list;
}

/**
 * The right-hand pressure axis: its top (the highest pressure plus a tenth, so the full cylinder sits just under the
 * chart's top) and its labelled steps from 0: every 1000 psi or 50 bar, a wider step (×2, ×5…) when the labels would
 * come closer than `minGap` px. The 0 carries the unit (« 0 psi »); the others are plain numbers (« 3000 »).
 * @param {PressureSeries[]} series
 * @param {'bar'|'psi'|string} unit
 * @param {number} heightPx the scale's height, in px
 * @param {string} unitLabel « psi », « bar »
 * @param {number} [minGap] px between two labels at least
 * @returns {{ topMbar: number, ticks: { mbar: number, label: string }[] }|null}
 */
export function pressureAxis(series, unit, heightPx, unitLabel, minGap = 14) {
  let highest = 0;
  for (const s of series) for (const v of s.mbar) if (v > highest) highest = v;
  if (!(highest > 0)) return null;
  const psi = unit === 'psi';
  const perUnit = psi ? MBAR_PER_PSI : 1000;
  const topMbar = highest * 1.1;
  const topValue = topMbar / perUnit;
  let step = psi ? 1000 : 50;
  const widen = [2, 2.5, 2];
  for (let k = 0; heightPx > 0 && (step / topValue) * heightPx < minGap && k < 12; k++) step *= widen[k % widen.length];
  /** @type {{ mbar: number, label: string }[]} */
  const ticks = [];
  for (let v = 0; v <= topValue + 1e-9; v += step) ticks.push({ mbar: v * perUnit, label: v === 0 ? `0\u00A0${unitLabel}` : String(v) });
  return { topMbar, ticks };
}

/**
 * The bar's items at the cursor: one per curve with a value there (« Air 1 690 psi »), in cylinder order.
 * @param {PressureSeries[]} series
 * @param {number} i the sample at the cursor
 * @param {(mbar: number) => string} format
 * @returns {{ key: string, label: string, value: string }[]}
 */
export function pressureReadout(series, i, format) {
  return series.filter((s) => s.mbar[i] > 0).map((s) => ({ key: `pressure${s.cylinder}`, label: s.name, value: format(s.mbar[i]) }));
}

/**
 * Where each curve's name goes at its end (the last point drawn): its baseline just above the line, or just under it
 * when the line runs along the chart's top or just under another curve's end; then moved apart so that no two names
 * overlap.
 * @param {number[]} ends each curve's y at its end, in px
 * @param {number} top the chart's top, in px
 * @param {number} bottom the chart's bottom, in px
 * @param {number} size the font size, in px
 * @returns {number[]} each name's baseline, in the input's order
 */
export function pressureLabelPlaces(ends, top, bottom, size) {
  const gap = 2;
  // Tops of the boxes (a box is `size` high, its baseline at its bottom less a fifth). Two lines ending close together:
  // the upper name above its line, the lower one under its own, so that no name sits on the other curve.
  const byEnd = ends.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const under = new Set(byEnd.filter((e, k) => k > 0 && e.y - byEnd[k - 1].y < size + 6).map((e) => e.i));
  const wanted = ends.map((y, i) => (under.has(i) || y - 4 - size < top ? y + 4 : y - 4 - size));
  const order = wanted.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  /** @type {number[]} */
  const tops = new Array(ends.length);
  let floor = top;
  for (const b of order) {
    tops[b.i] = Math.max(b.y, floor);
    floor = tops[b.i] + size + gap;
  }
  let ceiling = bottom;
  for (let k = order.length - 1; k >= 0; k--) {
    const b = order[k];
    tops[b.i] = Math.min(tops[b.i], ceiling - size);
    ceiling = tops[b.i] - gap;
  }
  return tops.map((y) => y + size * 0.8);
}
