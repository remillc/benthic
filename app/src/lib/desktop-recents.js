// @ts-check
// The logbook on « Carnet fermé » (task 2026-12-12-589; docs/mockups/bureau-carnets-accueil.dc.html): its second line,
// « 312 plongées · 48 sites · sur cet ordinateur », from the counts the page gave when it closed the logbook
// (desktop/logbooks.cjs). Pure logic.

/** @typedef {import('./desktop-logbooks.js').LogbookEntry & { dives?: number|null, sites?: number|null }} ClosedEntry */

/**
 * @param {ClosedEntry|null} entry
 * @param {(key: string, params?: Record<string, any>) => string} t
 */
export function closedDetail(entry, t) {
  const parts = [];
  if (Number.isInteger(entry?.dives)) parts.push(t(entry?.dives === 1 ? 'desktopLogbooks.closed.diveOne' : 'desktopLogbooks.closed.dives', { n: entry?.dives }));
  if (Number.isInteger(entry?.sites)) parts.push(t(entry?.sites === 1 ? 'desktopLogbooks.closed.siteOne' : 'desktopLogbooks.closed.sites', { n: entry?.sites }));
  parts.push(t('desktopLogbooks.closed.here'));
  return parts.join(' · ');
}

/**
 * The line under « Importer {fichier} » on the transition screen: « 312 plongées · Documents · le dernier carnet ouvert »;
 * a cloud logbook names its service.
 * @param {{ kind: string, folder: string, dives: number|null }} former
 * @param {string} service the service's name, for a cloud logbook
 * @param {(key: string, params?: Record<string, any>) => string} t
 */
export function transitionLine(former, service, t) {
  const parts = [];
  if (Number.isInteger(former.dives)) parts.push(t(former.dives === 1 ? 'desktopLogbooks.closed.diveOne' : 'desktopLogbooks.closed.dives', { n: former.dives }));
  const place = former.kind === 'cloud' ? service : former.folder;
  if (place) parts.push(place);
  parts.push(t('desktopLogbooks.transition.last'));
  return parts.join(' · ');
}
