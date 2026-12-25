// @ts-check
// The species search ranks the species living near the dive first (25 December 2026, Benthic+). Two kinds of region:
// - the seas (marine species): the IHO seas of Marine Regions' intersect of the EEZs and IHO sea areas (v5, CC BY 4.0), as the server
//   has them (benthic-server api/src/species-seas.js). The offline list brings a coarse grid of the seas (0.25° cells, each the sea of
//   its centre, or the nearest within 200 km ashore) and each sea's neighbours; each species has the seas OBIS recorded it in;
// - the cells of a plain 5° grid (fresh water), the same as the server's (api/src/species-regions.js): 36 rows from the South Pole up,
//   72 columns from 180° W eastwards, cell = row * 72 + column, computed by arithmetic; each species has the cells GBIF recorded it in.
// Both are coded by the server's encodeCells. Pure: tests/app/species-region.test.mjs reads every rule.

export const CELL_DEG = 5;
export const ROWS = 180 / CELL_DEG;
export const COLS = 360 / CELL_DEG;

/**
 * The cell of a position in degrees, or null (no position, a latitude past a pole). A longitude outside ±180 is wrapped.
 * @param {number|null|undefined} lat @param {number|null|undefined} lon
 * @returns {number|null}
 */
export function cellOf(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90) return null;
  const row = Math.min(ROWS - 1, Math.floor((lat + 90) / CELL_DEG));
  const col = ((Math.floor((lon + 180) / CELL_DEG) % COLS) + COLS) % COLS;
  return row * COLS + col;
}

/**
 * The cells around a cell (8, fewer next to a pole), the columns wrapping round the date line.
 * @param {number} cell
 * @returns {number[]}
 */
export function neighbours(cell) {
  const row = Math.floor(cell / COLS);
  const col = cell % COLS;
  /** @type {Set<number>} */
  const out = new Set();
  for (let dr = -1; dr <= 1; dr++) {
    const r = row + dr;
    if (r < 0 || r >= ROWS) continue;
    for (let dc = -1; dc <= 1; dc++) if (dr || dc) out.add(r * COLS + ((col + dc + COLS) % COLS));
  }
  return [...out];
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * The cells of an offline species' `regions`: each cell in two characters (base 64), a run as its first and last cell joined by
 * « . » (« BBBF.BK » = 65, 69 to 74). A text that is not one gives what it could read.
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

// ---- Seas ----

/**
 * The offline list's `seas`, as the server gives it: `ids` the seas (their Marine Regions MRGID), `deg` the grid's cell size, `grid`
 * the cells as text (runs: a value in two characters, 0 none, else 1 + the sea's index in `ids`; a length in one character, or « . »
 * and two), `neighbours` each sea's neighbours as indexes into `ids`, coded as the cells are.
 * @typedef {{ version: number, deg: number, ids: number[], grid: string, neighbours: string[] }} SeaLookup
 */
/** @typedef {{ deg: number, rows: number, cols: number, cells: Uint8Array, neighbours: number[][] }} SeaGrid */

/**
 * The cells of the grid's text, `size` of them (a text that is not one leaves the rest at 0).
 * @param {string} text @param {number} size
 */
export function decodeSeaGrid(text, size) {
  const cells = new Uint8Array(size);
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
 * The sea of a position (its index in the lookup's `ids`), or null: none there (inland, more than 200 km from a sea), no lookup.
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
 * Where the search looks from: the cell of a position and the cells around it; with the offline list's seas, the sea of the position
 * (an index into its `ids`) and the seas next to it. Null without a position.
 * @typedef {{ cell: number, around: Set<number>, sea: number|null, seaAround: Set<number> }} Near
 */

/**
 * The Near of a position kept in micro-degrees (a dive's `siteCoordinates`, the phone's position), or null.
 * @param {{ latUdeg: number, lonUdeg: number }|null|undefined} p
 * @param {unknown} [seas] the offline list's `seas` (SeaLookup), when it has one
 * @returns {Near|null}
 */
export function nearOf(p, seas = null) {
  if (!p || typeof p.latUdeg !== 'number' || typeof p.lonUdeg !== 'number') return null;
  const cell = cellOf(p.latUdeg / 1e6, p.lonUdeg / 1e6);
  if (cell == null) return null;
  const grid = seaGridOf(seas);
  const sea = seaAt(grid, p.latUdeg / 1e6, p.lonUdeg / 1e6);
  return { cell, around: new Set(neighbours(cell)), sea, seaAround: new Set(sea == null || !grid ? [] : grid.neighbours[sea] ?? []) };
}

/**
 * The position sent with the server's search, rounded to a tenth of a degree (about 11 km: seas and 5° cells are far larger, and the server needs no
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
 * How near a species lives, for the order of the results: 0 recorded in the position's sea or cell, 1 in a sea next to it or a cell
 * around it, 2 neither (every species when there is no position, or when the list has neither: the order stays the list's).
 * @param {unknown} regions the species' coded cells (fresh water) @param {Near|null} near
 * @param {unknown} [seas] the species' coded seas (indexes into the list's `seas.ids`)
 */
export function nearness(regions, near, seas = null) {
  if (!near) return 2;
  let best = 2;
  if (near.sea != null && typeof seas === 'string' && seas) {
    for (const s of decodeCells(seas)) {
      if (s === near.sea) return 0;
      if (near.seaAround?.has(s)) best = 1;
    }
  }
  if (typeof regions === 'string' && regions) {
    for (const c of decodeCells(regions)) {
      if (c === near.cell) return 0;
      if (near.around.has(c)) best = 1;
    }
  }
  return best;
}
