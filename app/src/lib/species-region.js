// @ts-check
// The species search ranks the species living near the dive first (25 and 26 December 2026, Benthic+). Two kinds of region:
// - the seas (marine and brackish species): the IHO seas of Marine Regions' intersect of the EEZs and IHO sea areas (v5, CC BY 4.0),
//   as the server has them (benthic-server api/src/species-seas.js);
// - the freshwater ecoregions (fresh water and brackish species): FEOW (Abell et al. 2008, TNC and WWF, https://feow.org), as the
//   server has them (api/src/species-ecoregions.js).
// The offline list brings, for each kind, a coarse grid (0.25° cells, each the area of its centre, or the nearest ashore or offshore:
// 200 km for a sea, 100 km for an ecoregion) and each area's neighbours; each species has the seas OBIS recorded it in and the
// ecoregions GBIF recorded it in, as indexes coded by the server's encodeCells. Pure: tests/app/species-region.test.mjs reads every rule.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * The numbers of an offline species' `seas` or `ecoregions`, or of an area's neighbours: each in two characters (base 64), a run as
 * its first and last joined by « . » (« BBBF.BK » = 65, 69 to 74). A text that is not one gives what it could read.
 * @param {unknown} text
 * @returns {number[]}
 */
export function decodeCells(text) {
  if (typeof text !== 'string') return [];
  /** @param {number} i */
  const at = (i) => {
    const a = ALPHABET.indexOf(text[i]);
    const b = ALPHABET.indexOf(text[i + 1]);
    return a < 0 || b < 0 ? -1 : a * 64 + b;
  };
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i + 1 < text.length;) {
    const first = at(i);
    i += 2;
    if (first < 0) break;
    if (text[i] === '.') {
      const last = at(i + 1);
      i += 3;
      if (last < first) break;
      for (let c = first; c <= last; c++) out.push(c);
    } else out.push(first);
  }
  return out;
}

// ---- The grids ----

/**
 * The offline list's `seas` or `ecoregions`, as the server gives them: `ids` the areas (a sea's Marine Regions MRGID, an ecoregion's
 * FEOW id), `deg` the grid's cell size, `grid` the cells as text (runs: a value in two characters, 0 none, else 1 + the area's index
 * in `ids`; a length in one character, or « . » and two), `neighbours` each area's neighbours as indexes into `ids`, coded as above,
 * `names` each area's name in the list's language, else English, in the order of `ids` (nothing shows them yet).
 * @typedef {{ version: number, deg: number, ids: number[], grid: string, neighbours: string[], names?: string[] }} SeaLookup
 */
/** @typedef {{ deg: number, rows: number, cols: number, cells: Uint16Array, neighbours: number[][] }} SeaGrid */

/**
 * The cells of the grid's text, `size` of them (a text that is not one leaves the rest at 0).
 * @param {string} text @param {number} size
 */
export function decodeSeaGrid(text, size) {
  const cells = new Uint16Array(size);
  let at = 0;
  for (let i = 0; i + 2 < text.length && at < size;) {
    const a = ALPHABET.indexOf(text[i]);
    const b = ALPHABET.indexOf(text[i + 1]);
    i += 2;
    let n;
    if (text[i] === '.') {
      n = ALPHABET.indexOf(text[i + 1]) * 64 + ALPHABET.indexOf(text[i + 2]);
      i += 3;
    } else n = ALPHABET.indexOf(text[i++]);
    if (a < 0 || b < 0 || !(n > 0)) break;
    cells.fill(a * 64 + b, at, Math.min(size, at + n));
    at += n;
  }
  return cells;
}

/** @type {WeakMap<object, SeaGrid|null>} */
const grids = new WeakMap();

/**
 * The grid of a SeaLookup, decoded once per lookup, or null when it is not one (an older list, a list from an older server).
 * @param {unknown} lookup
 * @returns {SeaGrid|null}
 */
export function seaGridOf(lookup) {
  if (!lookup || typeof lookup !== 'object') return null;
  if (grids.has(lookup)) return grids.get(lookup) ?? null;
  const l = /** @type {Partial<SeaLookup>} */ (lookup);
  const deg = Number(l.deg);
  let out = null;
  if (deg > 0 && typeof l.grid === 'string' && Array.isArray(l.ids) && Array.isArray(l.neighbours)) {
    const rows = Math.round(180 / deg);
    const cols = Math.round(360 / deg);
    out = { deg, rows, cols, cells: decodeSeaGrid(l.grid, rows * cols), neighbours: l.ids.map((_, i) => decodeCells(l.neighbours?.[i])) };
  }
  grids.set(lookup, out);
  return out;
}

/**
 * The area of a position (its index in the lookup's `ids`), or null: none there (too far from any), no lookup.
 * @param {SeaGrid|null} grid @param {number} lat @param {number} lon
 * @returns {number|null}
 */
export function seaAt(grid, lat, lon) {
  if (!grid || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90) return null;
  const row = Math.min(grid.rows - 1, Math.floor((lat + 90) / grid.deg));
  const col = ((Math.floor((lon + 180) / grid.deg) % grid.cols) + grid.cols) % grid.cols;
  const v = grid.cells[row * grid.cols + col];
  return v ? v - 1 : null;
}

// ---- Where the search looks from ----

/**
 * Where the search looks from: with the offline list's `seas`, the sea of the position (an index into its `ids`) and the seas next to
 * it; with its `ecoregions`, the freshwater ecoregion and those that touch it. Null without a position.
 * @typedef {{ sea: number|null, seaAround: Set<number>, ecoregion: number|null, ecoregionAround: Set<number> }} Near
 */

/**
 * The Near of a position kept in micro-degrees (a dive's `siteCoordinates`, the phone's position), or null.
 * @param {{ latUdeg: number, lonUdeg: number }|null|undefined} p
 * @param {unknown} [seas] the offline list's `seas` (SeaLookup), when it has one
 * @param {unknown} [ecoregions] the offline list's `ecoregions`, the same shape, when it has one
 * @returns {Near|null}
 */
export function nearOf(p, seas = null, ecoregions = null) {
  if (!p || typeof p.latUdeg !== 'number' || typeof p.lonUdeg !== 'number' || !Number.isFinite(p.latUdeg) || !Number.isFinite(p.lonUdeg)) return null;
  const lat = p.latUdeg / 1e6;
  const lon = p.lonUdeg / 1e6;
  if (lat < -90 || lat > 90) return null;
  /** @param {unknown} lookup */
  const here = (lookup) => {
    const grid = seaGridOf(lookup);
    const at = seaAt(grid, lat, lon);
    return { at, around: new Set(at == null || !grid ? [] : grid.neighbours[at] ?? []) };
  };
  const sea = here(seas);
  const eco = here(ecoregions);
  return { sea: sea.at, seaAround: sea.around, ecoregion: eco.at, ecoregionAround: eco.around };
}

/**
 * The position sent with the server's search, rounded to a tenth of a degree (about 11 km: seas and ecoregions are far larger, and the server needs no
 * more of where the diver was), or null.
 * @param {{ latUdeg: number, lonUdeg: number }|null|undefined} p
 * @returns {{ lat: number, lon: number }|null}
 */
export function searchPosition(p) {
  if (!p || typeof p.latUdeg !== 'number' || typeof p.lonUdeg !== 'number' || !Number.isFinite(p.latUdeg) || !Number.isFinite(p.lonUdeg)) return null;
  const lat = Math.round(p.latUdeg / 1e5) / 10;
  const lon = Math.round(p.lonUdeg / 1e5) / 10;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/**
 * How near a species lives, for the order of the results: 0 recorded in the position's sea or ecoregion, 1 in a sea next to it or an
 * ecoregion that touches it, 2 neither (every species when there is no position, or when the list has neither: the order stays the
 * list's).
 * @param {unknown} ecoregions the species' coded ecoregions (indexes into the list's `ecoregions.ids`) @param {Near|null} near
 * @param {unknown} [seas] the species' coded seas (indexes into the list's `seas.ids`)
 */
export function nearness(ecoregions, near, seas = null) {
  if (!near) return 2;
  let best = 2;
  /** @param {unknown} coded @param {number|null} at @param {Set<number>} around */
  const look = (coded, at, around) => {
    if (at == null || typeof coded !== 'string' || !coded) return;
    for (const n of decodeCells(coded)) {
      if (n === at) best = 0;
      else if (best > 1 && around?.has(n)) best = 1;
    }
  };
  look(seas, near.sea, near.seaAround);
  look(ecoregions, near.ecoregion, near.ecoregionAround);
  return best;
}
