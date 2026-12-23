// @ts-check
// « 312 plongées depuis 2014 », the diver's line of the Profile (task 2026-12-23-660): the number of dives is the highest
// dive number in the logbook, not the number of dives it holds (a diver who starts Benthic at dive 250 has made 312 dives
// even with 63 in the log), and the year is that of the dive with the lowest number.

/**
 * @param {ReadonlyArray<{ number?: number, date?: string }>} dives the logbook's dives
 * @returns {{ total: number, since: number }} `total` 0 for an empty logbook; `since` 9999 when no dive has a year
 */
export function diveTally(dives) {
  let highest = 0;
  /** @type {{ number?: number, date?: string } | undefined} */
  let first;
  let earliest = 9999;
  for (const d of dives) {
    const n = Number(d.number) || 0;
    const year = Number(String(d.date ?? '').slice(0, 4)) || 9999;
    earliest = Math.min(earliest, year);
    if (n <= 0) continue;
    if (n > highest) highest = n;
    if (!first || n < /** @type {number} */ (first.number) || (n === first.number && year < (Number(String(first.date ?? '').slice(0, 4)) || 9999))) first = d;
  }
  // Unnumbered dives (number 0) still count: the diver has made at least as many dives as the logbook holds.
  const total = Math.max(highest, dives.length);
  const since = first ? Number(String(first.date ?? '').slice(0, 4)) || earliest : earliest;
  return { total, since };
}
