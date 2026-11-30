// @ts-check
// The suggestions of « Nom » on « Nouveau site » (to-do #202): while the diver types, the sites whose name holds the
// typed text, from the logbook and from the world map (Benthic+, online), nearest first from the map's pin (or the
// map's centre when there is no pin yet). A world map's site the logbook already has (linked) is the logbook's.
// Choosing a logbook site offers to use it instead of a duplicate; choosing a world map's site reuses it.
import { distanceKm } from './geo.js';
import { inYourSites } from './shared-sites.js';

/** At most this many suggestions under the field. */
export const NAME_SUGGESTIONS_MAX = 6;

/** Lower case, without accents: « Écueil » matches « ecu ». @param {string} s */
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * @typedef {{ kind: 'logbook', key: string, name: string, metres: number|null, site: { uuid: number, name: string } }
 *   | { kind: 'world', key: string, name: string, metres: number|null, site: import('./shared-sites.js').BaseSite }} NameSuggestion
 */

/**
 * The suggestions for the typed text.
 * @param {string} text what is typed in « Nom »
 * @param {{
 *   logbook: { uuid: number, name: string, hasLocation?: boolean, latUdeg: number, lonUdeg: number }[],
 *   world?: import('./shared-sites.js').BaseSite[],
 *   worldOn: boolean,
 *   links?: Record<string, string>,
 *   from: { latUdeg: number, lonUdeg: number }|null,
 *   limit?: number,
 * }} o
 * world: the world map's sites; worldOn: the account may read it now (Benthic+, online), else none of them.
 * links: logbook site uuid → base site id (a linked base site is not offered twice).
 * from: the pin, else the map's centre; null: no distance, by name.
 * @returns {NameSuggestion[]}
 */
export function nameSuggestions(text, { logbook, world = [], worldOn, links = {}, from, limit = NAME_SUGGESTIONS_MAX }) {
  const q = fold(text.trim());
  if (!q) return [];
  /** @param {number} lat @param {number} lon degrees */
  const away = (lat, lon) => (from ? distanceKm(from.lonUdeg / 1e6, from.latUdeg / 1e6, lon, lat) * 1000 : null);
  /** @type {NameSuggestion[]} */
  const rows = [];
  for (const s of logbook) {
    if (!s.name || !fold(s.name).includes(q)) continue;
    const placed = s.hasLocation !== false && (s.latUdeg !== 0 || s.lonUdeg !== 0);
    rows.push({ kind: 'logbook', key: `l${s.uuid}`, name: s.name, metres: placed ? away(s.latUdeg / 1e6, s.lonUdeg / 1e6) : null, site: s });
  }
  if (worldOn) {
    for (const b of world) {
      if (!b.name || inYourSites(b.id, links) || !fold(b.name).includes(q)) continue;
      rows.push({ kind: 'world', key: `w${b.id}`, name: b.name, metres: away(b.lat, b.lon), site: b });
    }
  }
  rows.sort((a, b) => {
    if (a.metres !== null && b.metres !== null && a.metres !== b.metres) return a.metres - b.metres;
    if (a.metres !== null && b.metres === null) return -1;
    if (a.metres === null && b.metres !== null) return 1;
    return a.name.localeCompare(b.name) || (a.kind === b.kind ? 0 : a.kind === 'logbook' ? -1 : 1);
  });
  return rows.slice(0, limit);
}
