// @ts-check
// Dives noted by hand, completed by the dive computer (task 2026-12-17-614). On a trip a diver notes each dive by hand
// (site, buddies, notes, photos), often without the right time, but in order; the evening's download brings the same dives
// from the computer. After a download or a file import, Benthic offers to merge each dive that came in with the dive noted
// for it: the computer's measurements, the hand's site, buddies, notes and number (the core's merge_noted_dives).
//
// What is here is pure, so that tests read it:
//  - `mergeCandidates`: the dives that came in with computer data, and the dives noted by hand they may complete;
//  - `planPairs`: day by day and in order, the noted dive guessed for each dive that came in, and whether every day has as
//    many of each (the automatic screen) or not (the screen where the diver pairs them);
//  - `pickerChoices`: the noted dives the picker of one dive offers (that day's, then the others);
//  - `checkOf`: « À vérifier » when the noted duration or depth is more than 30 % away from the measured one;
//  - `chosenPairs`, `leftAlone`: the pairs chosen, and the noted dives of a day that keep no dive.

/**
 * One dive of the logbook's list (BenthicCore.listLoadedDives): `noted` when no dive computer recorded it (a dive noted by
 * hand: Subsurface's "manually added dive", or no computer data at all). The planner's dives are never in the list.
 * @typedef {{ id: number, number?: number, date: string, durationSeconds: number, maxDepthMm: number, noted?: boolean, site?: string }} ListDive
 */

/** The share of the measured value past which a noted duration or depth is called out. */
export const CHECK_SHARE = 0.3;

/** How many noted dives of other days the picker offers (the closest in time). */
export const OTHERS = 3;

/** « 2026-11-08 » of a local date and time « 2026-11-08T10:42:00 ». @param {string} date */
export const dayOf = (date) => String(date ?? '').slice(0, 10);

/** @template {ListDive} T @param {T[]} list */
const byDate = (list) => [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));

/**
 * The dives that came in with computer data (`measured`, by date) and the dives noted by hand they may complete (`noted`, by
 * date): every noted dive of the logbook that did not come in now, from the day of the oldest dive that came in onward.
 * Nothing to offer when either list is empty.
 * @template {ListDive} T
 * @param {readonly T[]} dives the logbook after the download or the import
 * @param {readonly T[]} arrived the dives the operation added
 * @returns {{ measured: T[], noted: T[] }}
 */
export function mergeCandidates(dives, arrived) {
  const came = new Set(arrived.map((d) => d.id));
  const measured = byDate(arrived.filter((d) => !d.noted));
  if (!measured.length) return { measured: [], noted: [] };
  const first = dayOf(measured[0].date);
  const noted = byDate(dives.filter((d) => d.noted && !came.has(d.id) && dayOf(d.date) >= first));
  return { measured: noted.length ? measured : [], noted };
}

/**
 * Day by day and in order: on each day of the dives that came in, the first noted dive goes with the first dive measured, and
 * so on. `automatic` when every such day has as many noted dives as measured ones; else the diver pairs them, starting from
 * these guesses (a measured dive past the day's noted dives has none).
 * @template {ListDive} T
 * @param {readonly T[]} measured by date
 * @param {readonly T[]} noted by date
 * @returns {{ automatic: boolean, days: { day: string, measured: T[], noted: T[] }[], guess: Map<number, number> }}
 *   `guess`: measured dive id → noted dive id
 */
export function planPairs(measured, noted) {
  /** @type {{ day: string, measured: T[], noted: T[] }[]} */
  const days = [];
  for (const d of measured) {
    const day = dayOf(d.date);
    let entry = days.find((e) => e.day === day);
    if (!entry) days.push((entry = { day, measured: [], noted: noted.filter((n) => dayOf(n.date) === day) }));
    entry.measured.push(d);
  }
  /** @type {Map<number, number>} */
  const guess = new Map();
  for (const { measured: m, noted: n } of days) m.forEach((d, i) => n[i] && guess.set(d.id, n[i].id));
  const automatic = days.length > 0 && days.every((e) => e.measured.length === e.noted.length);
  return { automatic, days, guess };
}

/**
 * What the picker of one measured dive offers after « Aucune » (it lists them in this order): the noted dives of its day,
 * then, under « Autres plongées notées à la main », the OTHERS candidates of other days closest in time (a dive with no
 * date comes last).
 * @template {ListDive} T
 * @param {T} dive
 * @param {readonly T[]} noted every candidate, by date
 * @param {number} [chosen] the noted dive chosen for it, offered even when farther
 * @returns {{ sameDay: T[], others: T[] }}
 */
export function pickerChoices(dive, noted, chosen = 0) {
  const day = dayOf(dive.date);
  const at = Date.parse(dive.date);
  const away = (/** @type {ListDive} */ n) => Math.abs(Date.parse(n.date) - at) || (Number.isNaN(Date.parse(n.date)) ? Infinity : 0);
  // The other days: the OTHERS closest in time, before or after (and the one chosen, if farther), by date.
  const others = noted.filter((n) => dayOf(n.date) !== day);
  const closest = new Set([...others].sort((a, b) => away(a) - away(b) || a.id - b.id).slice(0, OTHERS));
  return { sameDay: noted.filter((n) => dayOf(n.date) === day), others: others.filter((n) => closest.has(n) || n.id === chosen) };
}

/**
 * The parts of a local date and time « 2026-11-08T08:05:00 » for the merge screens' texts (notedMerge.date and
 * notedMerge.time: « 2026-11-08 » and « 8 h 05 » in French, as the mock-ups draw them, whatever the date format of Settings).
 * @param {string} iso
 */
export function whenParts(iso) {
  const [y = '', m = '', d = ''] = String(iso).slice(0, 10).split('-');
  const hour = Number(String(iso).slice(11, 13)) || 0;
  const mm = String(iso).slice(14, 16) || '00';
  return { y, m, d, h: String(hour), hh: String(hour).padStart(2, '0'), mm, h12: String(hour % 12 || 12), ampm: hour < 12 ? 'AM' : 'PM' };
}

/**
 * The pairs the diver chose, noted dive first (as the core's mergeNotedDives takes them), in the order of the measured dives.
 * A noted dive chosen twice goes with the first measured dive that chose it.
 * @param {readonly ListDive[]} measured by date
 * @param {ReadonlyMap<number, number|0>} choice measured dive id → noted dive id (0 or missing: none)
 * @returns {{ noted: number, measured: number }[]}
 */
export function chosenPairs(measured, choice) {
  const used = new Set();
  /** @type {{ noted: number, measured: number }[]} */
  const out = [];
  for (const d of measured) {
    const n = choice.get(d.id);
    if (!n || used.has(n)) continue;
    used.add(n);
    out.push({ noted: n, measured: d.id });
  }
  return out;
}

/**
 * The noted dives of a day that no measured dive took: they stay as they are (the dashed card).
 * @template {ListDive} T
 * @param {readonly T[]} dayNoted
 * @param {ReadonlyMap<number, number|0>} choice
 * @returns {T[]}
 */
export function leftAlone(dayNoted, choice) {
  const taken = new Set(choice.values());
  return dayNoted.filter((n) => !taken.has(n.id));
}

/**
 * « À vérifier » under a pair: the noted duration, else the noted maximum depth, when it is more than 30 % away from the
 * measured one. A value not noted (0) is never called out.
 * @param {ListDive} noted
 * @param {ListDive} measured
 * @returns {{ kind: 'duration', noted: number, measured: number }|{ kind: 'depth', noted: number, measured: number }|null}
 *   seconds for a duration, millimetres for a depth
 */
export function checkOf(noted, measured) {
  const off = (/** @type {number} */ a, /** @type {number} */ b) => a > 0 && b > 0 && Math.abs(a - b) > CHECK_SHARE * b;
  if (off(noted.durationSeconds, measured.durationSeconds)) return { kind: 'duration', noted: noted.durationSeconds, measured: measured.durationSeconds };
  if (off(noted.maxDepthMm, measured.maxDepthMm)) return { kind: 'depth', noted: noted.maxDepthMm, measured: measured.maxDepthMm };
  return null;
}
