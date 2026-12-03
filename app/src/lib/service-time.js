/**
 * Time a piece of gear served: from its purchase date to its retirement
 * date, in whole years and months (task 479, to-do #300).
 *
 * A month is complete when the same day of the month is reached; a purchase
 * on the 31st completes a month on the last day of a shorter month
 * (2023-01-31 → 2023-02-28 is one month).
 */

/** @param {string} text */
function parseDay(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(text ?? ''));
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** @param {number} y @param {number} m 1 to 12 */
function daysIn(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Whole years and months between two days (YYYY-MM-DD, extra time ignored).
 * Null when a date is missing or unreadable, or when the end comes first.
 * @param {string|undefined|null} from purchase date
 * @param {string|undefined|null} to retirement date
 * @returns {{ years: number, months: number }|null}
 */
export function serviceTime(from, to) {
  const a = parseDay(from ?? '');
  const b = parseDay(to ?? '');
  if (!a || !b) return null;
  let total = (b.y - a.y) * 12 + (b.m - a.m);
  // The month is complete on the same day, or on the end day of a month too short for it.
  if (b.d < Math.min(a.d, daysIn(b.y, b.m))) total -= 1;
  if (total < 0) return null;
  return { years: Math.floor(total / 12), months: total % 12 };
}

/**
 * The years-of-service text: « 7 ans et 9 mois de service », months only
 * under a year, years only on a whole number of years; empty under a month.
 * @param {{ years: number, months: number }|null} time
 * @param {(key: string, params?: Record<string, unknown>) => string} t
 */
export function serviceText(time, t) {
  if (!time || (!time.years && !time.months)) return '';
  if (!time.years) return t('gear.retire.service.months', { n: time.months });
  if (!time.months) return t('gear.retire.service.years', { n: time.years });
  return t('gear.retire.service.both', { years: t('gear.retire.service.yearCount', { n: time.years }), months: t('gear.retire.service.monthCount', { n: time.months }) });
}
