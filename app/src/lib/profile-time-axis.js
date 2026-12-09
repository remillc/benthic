// @ts-check
// The time axis of the dive profile (DiveProfile.svelte).
//
// The plot ends at the exit, the end of the profile (Christian, 9 December 2026: « le graphique ne peut que se terminer
// au moment de la sortie »): no empty band after the dive. The ticks sit on round minutes inside the plot; the last
// labelled tick is the last round step at or before the exit, never one past it (« Sortie hh:mm » under the axis gives
// the end). This replaces the axis of task 2026-11-30-456, which ran on to the next labelled tick (« 80 min » for a
// 67-minute dive); the mock-ups (detail3-android: an 82:50 dive, its axis ending at 82:50 with « 80 min » inside) draw it
// this way too.

/**
 * @typedef {{ m: number, major: boolean, label: string }} TimeTick
 *   m: minutes from the entry; major: a long tick with a label place; label: its text ('' when none)
 */

/**
 * The ticks of the time axis.
 * @param {object} o
 * @param {number} o.seconds length of the profile (the exit), in seconds
 * @param {number} o.plotWidth width of the plot, in px
 * @param {number} o.rightRoom room between the plot's right edge and the chart's, in px
 * @param {boolean} o.everyUnit every label carries the unit (desktop); else only the last one
 * @param {string} o.unit the minutes' unit (« min »)
 * @param {(text: string) => number} o.labelWidth width of a label in the axis font, in px
 * @returns {{ list: TimeTick[], step: number, lastMajor: number, axisSeconds: number }}
 *   axisSeconds: the time at the plot's right edge, the exit; lastMajor: the minutes of the last labelled tick
 */
export function profileTimeAxis({ seconds, plotWidth, rightRoom, everyUnit, unit, labelWidth }) {
  const axisSeconds = Math.max(1, seconds);
  const minutes = axisSeconds / 60;
  const withUnit = (/** @type {number} */ m) => `${m} ${unit}`;
  // Phone and tablet: a label every 20 min (10 or 5 for short dives, 1 under 5 min). Desktop: every 10 min (5 under
  // 15 min, 1 under 5 min). A wider step is taken when two labels would come closer than 12 px (a long dive on a narrow
  // chart).
  const usual = minutes < 5 ? 1 : everyUnit ? (minutes < 15 ? 5 : 10) : minutes >= 40 ? 20 : minutes >= 15 ? 10 : 5;
  const steps = [usual, ...[2, 5, 10, 20, 30, 60, 120].filter((s) => s > usual)];
  const lastOf = (/** @type {number} */ step) => Math.floor(minutes / step + 1e-9) * step;
  const step =
    steps.find((s) => lastOf(s) === 0 || (plotWidth * s) / minutes >= labelWidth(withUnit(lastOf(s))) + 12) ?? steps[steps.length - 1];
  const x = (/** @type {number} */ m) => (plotWidth * m * 60) / axisSeconds;
  // The last label stays inside the chart: a round minute just before the exit, whose label would cross the chart's
  // right edge, keeps its tick but no label (the unit goes to the label before it).
  /** @param {number} m @param {boolean} last */
  const fits = (m, last) => x(m) + labelWidth(last || everyUnit ? withUnit(m) : String(m)) / 2 <= plotWidth + rightRoom;
  let lastMajor = lastOf(step);
  if (lastMajor > 0 && !fits(lastMajor, true)) lastMajor -= step;
  const minor = step / 2;
  /** @type {TimeTick[]} */
  const list = [];
  for (let i = 0; i * minor <= minutes + 1e-9; i++) {
    const m = i * minor;
    const major = i % 2 === 0;
    const label = !major || m > lastMajor ? '' : everyUnit || (m === lastMajor && m > 0) ? withUnit(m) : String(m);
    list.push({ m, major, label });
  }
  return { list, step, lastMajor, axisSeconds };
}
