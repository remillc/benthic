// @ts-check
// The two ready-made charts of the Statistics section (dives per year, dive durations) and the figures of
// « Où je plonge le plus », shared by the list (pages/Statistics.svelte, the cards) and, on a tablet, the
// right pane that shows one of them larger (pages/StatisticsChart.svelte, pages/StatisticsHeatMap.svelte,
// task 2026-11-28-425).
import { formatLongDuration } from './format.js';
import { t } from './i18n.js';

/** The charts a card can open, by the `kind` of /statistics/chart. */
export const CHART_KINDS = ['years', 'durations'];

/** The address of a chart in the right pane. @param {string} kind */
export const chartHref = (kind) => `/statistics/chart?kind=${kind}`;
/** The address of « Où je plonge le plus » in the right pane. */
export const HEATMAP_HREF = '/statistics/heatmap';

/**
 * Dives per year, the oldest year first.
 * @param {{ yearly: { year: number, dives: number }[] }|null} result
 * @returns {{ value: number, label: string }[]}
 */
export const yearBars = (result) =>
  [...(result?.yearly ?? [])].sort((a, b) => a.year - b.year).map((y) => ({ value: y.dives, label: String(y.year) }));

/**
 * One bar per dive, its duration in seconds, in the order given (the oldest first).
 * @param {{ durationSeconds: number }[]} dives
 */
export const durationBars = (dives) => dives.map((d) => ({ value: d.durationSeconds }));

/** « Par plongée, de 12 min à 1 h 05 », or '' without durations. @param {{ durationSeconds: number }[]} dives */
export function durationRange(dives) {
  const durations = dives.map((d) => d.durationSeconds).filter((s) => s > 0);
  if (!durations.length) return '';
  return t('stats.perDiveRange', { min: formatLongDuration(Math.min(...durations)), max: formatLongDuration(Math.max(...durations)) });
}

/**
 * The figures under the heat map of the pane: the busiest site with its dives, the number of countries
 * and of sites (those with coordinates, as on the map).
 * @param {{ name: string, count: number, site: { country?: string } }[]} spots siteHeat(), the busiest first
 */
export function heatFigures(spots) {
  const countries = new Set(spots.map((s) => (s.site.country ?? '').trim()).filter(Boolean));
  return { busiest: spots[0] ?? null, countries: countries.size, sites: spots.length };
}
