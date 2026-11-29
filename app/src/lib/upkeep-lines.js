// @ts-check
// The two lines under « Entretien » in the profile hub and the equipment list (task 2026-11-29-429): the piece that is
// the most overdue and for how long (several: « et 2 autres »), then what comes up soon.
import { t } from './i18n.js';
import { daysBetween, todayIso } from './maintenance.js';

/**
 * Days an overdue reminder has been late: since the day it fell due (the due date, or the day of the dive that reached
 * the count).
 * @param {import('./maintenance.js').Evaluation} e
 * @param {string} today
 */
export const daysLate = (e, today) => (e.overdueSince ? Math.max(0, daysBetween(e.overdueSince, today)) : 0);

/**
 * The lines of the card: `late` is the first line in red (empty when nothing is overdue), `soon` the second.
 * @param {{ overdue: import('./maintenance.js').Evaluation[], soon: import('./maintenance.js').Evaluation[] }} sections
 * @param {(gearId: string) => string} nameOf the piece's name
 * @param {{ long?: boolean, today?: string }} [options] `long`: « dans les 60 prochains jours » instead of « bientôt »
 * @returns {{ late: string, soon: string }}
 */
export function upkeepLines(sections, nameOf, options = {}) {
  const today = options.today ?? todayIso();
  let late = '';
  const worst = [...sections.overdue].map((e) => ({ e, days: daysLate(e, today) })).sort((a, b) => b.days - a.days)[0];
  if (worst) {
    const name = nameOf(worst.e.item.gearId);
    late = worst.days > 0 ? t('maintenance.upkeep.late', { name, n: worst.days }) : t('maintenance.upkeep.lateToday', { name });
    const others = sections.overdue.length - 1;
    if (others > 0) late += ` · ${t('maintenance.upkeep.andOthers', { n: others })}`;
  }
  const n = sections.soon.length;
  const key = `maintenance.upkeep.${worst ? 'soonOthers' : 'soonAlone'}${options.long ? 'Range' : ''}`;
  return { late, soon: n ? t(key, { n }) : '' };
}
