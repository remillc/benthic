// @ts-check
// The profile's rebreather layers (task 2026-12-21-638), computer data drawn as it was logged:
// - « Cellules O₂ »: one thin curve per O₂ cell (get_dive's samples.o2SensorMbar), each with its colour AND its line style
//   (C1 ochre solid, C2 cyan dashed, C3 magenta dotted, C4 indigo dash-dot; a fifth and sixth cell take the first colours
//   again with other styles), named « C1 », « C2 »… at its end and beside the cursor line, never in a bubble;
// - « Consigne »: the setpoint the computer logged (samples.setpointMbar), a long-dashed stepped line labelled once;
// - the ppO₂ scale shared by these and the ppO₂ curve: 0 at the bottom, 1.6 bar at the top (more when a value is higher),
//   labelled in round steps kept away from the setpoints, where the cells' names sit.

// Pure: the texts and formats are handed in (node:test, tests/app/profile-o2.test.mjs).

/** Each cell's colour (a --bc-o2-cell-N variable, 1 to 4) and line style, in cell order. */
export const CELL_LOOKS = /** @type {const} */ ([
  { colour: 1, style: 'solid' },
  { colour: 2, style: 'dashed' },
  { colour: 3, style: 'dotted' },
  { colour: 4, style: 'dashdot' },
  { colour: 1, style: 'dashed' },
  { colour: 2, style: 'dotted' },
]);

/** @typedef {{ cell: number, name: string, colour: number, style: string, mbar: number[] }} CellSeries */

/**
 * The curves of « Cellules O₂ »: the cells that have a series, named after their place in the computer (« C1 » is the
 * first cell even when another one never reported).
 * @param {import('benthic-core').DiveSamples} samples
 * @returns {CellSeries[]}
 */
export function cellSeries(samples) {
  const all = samples.o2SensorMbar;
  if (!Array.isArray(all)) return [];
  /** @type {CellSeries[]} */
  const list = [];
  all.forEach((mbar, cell) => {
    if (!Array.isArray(mbar) || !mbar.some((v) => v > 0)) return;
    const look = CELL_LOOKS[cell % CELL_LOOKS.length];
    list.push({ cell, name: `C${cell + 1}`, colour: look.colour, style: look.style, mbar });
  });
  return list;
}

/**
 * Whether the dive offers « Consigne »: a closed-circuit dive whose samples carry a setpoint.
 * @param {import('benthic-core').DiveSamples} samples
 * @param {string} divemode
 */
export function hasSetpoint(samples, divemode) {
  return divemode === 'CCR' && Array.isArray(samples.setpointMbar) && samples.setpointMbar.some((v) => v > 0);
}

/**
 * The setpoint at each sample: a logged value holds until the next one (a sample without one, 0, keeps the last); 0
 * before the first.
 * @param {number[]} mbar
 * @returns {number[]}
 */
export function heldSetpoints(mbar) {
  let last = 0;
  return mbar.map((v) => (last = v > 0 ? v : last));
}

/**
 * Where « Consigne 1,3 » goes: at the start of the longest stretch at one setpoint.
 * @param {number[]} times seconds
 * @param {number[]} held heldSetpoints(...)
 * @returns {{ index: number, mbar: number }|null}
 */
export function setpointLabelAt(times, held) {
  /** @type {{ index: number, mbar: number }|null} */
  let best = null;
  let bestLength = -1;
  let start = -1;
  for (let i = 0; i <= held.length; i++) {
    if (i < held.length && start >= 0 && held[i] === held[start]) continue;
    if (start >= 0 && held[start] > 0) {
      const length = times[i - 1] - times[start];
      if (length > bestLength) {
        bestLength = length;
        best = { index: start, mbar: held[start] };
      }
    }
    start = i;
  }
  return best;
}

/**
 * A setpoint in bar as computers show it: one decimal (« 1,3 »), two when it has them (« 1,25 »).
 * @param {number} mbar
 * @param {(value: number, decimals: number) => string} number format.js, formatNumber
 */
export function setpointText(mbar, number) {
  const bar = mbar / 1000;
  return number(bar, Math.round(mbar) % 100 === 0 ? 1 : 2);
}

/**
 * The top of the ppO₂ scale: 1.6 bar, or the highest value drawn rounded up to 0.2 bar.
 * @param {(ArrayLike<number>|null|undefined)[]} series mbar
 */
export function ppo2Top(series) {
  let highest = 0;
  for (const s of series) if (s) for (let i = 0; i < s.length; i++) if (s[i] > highest) highest = s[i];
  return Math.max(1.6, Math.ceil(highest / 200 - 1e-9) / 5);
}

/**
 * The labels of the ppO₂ axis, from the top down: the top, then round values (0.2 bar steps) at least 0.4 bar under the
 * one above and 0.2 bar away from every setpoint, so that they never sit beside the cells' names; 0 last when it fits.
 * @param {number} top ppo2Top(...)
 * @param {number[]} setpoints bar
 * @returns {number[]}
 */
export function ppo2Ticks(top, setpoints) {
  const clear = (/** @type {number} */ v) => setpoints.every((s) => Math.abs(s - v) >= 0.2 - 1e-9);
  const ticks = [top];
  for (let k = Math.round(top * 5) - 1; k >= 0; k--) {
    const v = k / 5;
    if (ticks[ticks.length - 1] - v >= 0.4 - 1e-9 && clear(v)) ticks.push(v);
  }
  return ticks;
}

/**
 * The distinct setpoints of a dive, in bar.
 * @param {number[]|null|undefined} mbar
 * @returns {number[]}
 */
export function setpointValues(mbar) {
  if (!mbar) return [];
  return [...new Set(mbar.filter((v) => v > 0))].map((v) => v / 1000);
}

/**
 * The cells' values at the cursor, for the bar above the chart: « Cellules C1 1,30 · C2 1,33 · C3 1,22 ».
 * @param {CellSeries[]} cells
 * @param {number} i the sample at the cursor
 * @param {(bar: number) => string} format
 * @returns {{ name: string, colour: number, value: string }[]}
 */
export function cellReadout(cells, i, format) {
  return cells.filter((c) => c.mbar[i] > 0).map((c) => ({ name: c.name, colour: c.colour, value: format(c.mbar[i] / 1000) }));
}
