// @ts-check
// The logbook on the start screen (task 2026-11-16-241; mock-ups docs/mockups/bureau-premier-lancement-production-recents.dc.html):
// which screen shows, and what the row says. One logbook since 12 December 2026: the list holds it alone, once it was opened.
// Pure logic; the main process keeps the list (desktop/logbooks.cjs).
import { sourceKind, sourceText, whenText, displayName } from './desktop-logbooks.js';

/** @typedef {import('./desktop-logbooks.js').LogbookEntry} LogbookEntry */

/**
 * Which screen the start screen shows: the first launch while the logbook was never opened, the logbook above the
 * choices from then on. `null` while the list is not read yet.
 * @param {LogbookEntry[]|null} recent
 * @returns {'first'|'recents'|null}
 */
export function startMode(recent) {
  if (recent === null) return null;
  return recent.length ? 'recents' : 'first';
}

/**
 * The row of the logbook: the icon of where it is kept, its name, the place with when it was last closed or opened.
 * @param {LogbookEntry[]} recent as the main process gives it
 * @param {number} now
 * @param {(key: string, params?: Record<string, any>) => string} t
 * @param {(time: number) => string} formatDate
 */
export function recentRows(recent, now, t, formatDate) {
  return recent.slice(0, 1).map((entry) => {
    const place = sourceText(entry, t);
    return {
      id: entry.id,
      kind: sourceKind(entry),
      name: displayName(entry, t),
      place,
      detail: [place, whenText(entry, now, t, formatDate)].filter(Boolean).join(' · '),
    };
  });
}
