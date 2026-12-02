// @ts-check
// The planned profile of the planner on phones, tablets and the iPad (pages/Planner.svelte, components/DesktopPlanner.svelte
// in reading style): the water under the line, the decompression ceiling, and a label on each held level of a new dive
// ("100 ft · 15 min"), on the same water scale as the logbook. No axes: the Levels and the Result give the values.
import { placeLevelLabels } from './chart-labels.js';
import { waterBottomColor } from './water-column.js';

/**
 * @param {import('benthic-core').PlanResult|null} result the core's plan
 * @param {{ width: number, height: number, levels: boolean, levelText: (depthMm: number, seconds: number) => string }} opts
 *   width, height: the drawing's viewBox; levels: label the held levels (a new dive, or a simplified one);
 *   levelText: the label of a level
 */
export function planProfileShape(result, { width: W, height: H, levels, levelText }) {
  const points = result?.points ?? [];
  if (points.length < 2 || !result) return null;
  const tMax = points[points.length - 1][0] || 1;
  const dMax = result.maxDepthMm || 1;
  /** @param {number} s @param {number} mm */
  const xy = (s, mm) => `${((s / tMax) * W).toFixed(1)} ${(4 + (mm / dMax) * (H - 8)).toFixed(1)}`;
  const line = 'M' + points.map(([s, mm]) => xy(s, mm)).join(' L');
  // The decompression ceiling: from the surface down to the ceiling, on the same scales; none when the plan has no stop.
  const ceiling = result.stops?.length ? (result.ceiling ?? []).filter(([s]) => s <= tMax) : [];
  const deepest = Math.max(0, ...ceiling.map(([, mm]) => mm));
  const ceilingLine = deepest > 0 ? 'M' + ceiling.map(([s, mm]) => xy(s, mm)).join(' L') : '';
  const ceilingArea = ceilingLine ? `${ceilingLine} L${xy(ceiling[ceiling.length - 1][0], 0)} L${xy(ceiling[0][0], 0)} Z` : '';
  /** @type {{ left: number, top: number, text: string, span: number }[]} */
  const levelMarks = [];
  if (levels) {
    const entered = (result.segments ?? []).filter((s) => s.entered);
    for (let i = 1; i < entered.length; i++) {
      const a = entered[i - 1];
      const b = entered[i];
      if (a.depthMm <= 0 || a.depthMm !== b.depthMm) continue;
      levelMarks.push({
        span: ((b.timeSeconds - a.timeSeconds) / tMax) * 100,
        left: ((a.timeSeconds + b.timeSeconds) / 2 / tMax) * 100,
        top: ((4 + (a.depthMm / dMax) * (H - 8)) / H) * 100,
        text: levelText(a.depthMm, b.timeSeconds - a.timeSeconds),
      });
    }
  }
  const labels = placeLevelLabels(levelMarks);
  return { line, water: `${line} L${W} 0 L0 0 Z`, bottom: waterBottomColor(result.maxDepthMm), ceilingLine, ceilingArea, deepest, labels };
}
