// @ts-check
// The species search ranks the species living near the dive first (25 December 2026, Benthic+). A region is a cell of a plain 5° grid,
// the same as the server's (benthic-server api/src/species-regions.js): 36 rows from the South Pole up, 72 columns from 180° W
// eastwards, cell = row * 72 + column. The device finds the cell of a dive site by arithmetic, so it needs no table; the offline list
// gives each species the cells it was recorded in (OBIS and GBIF counts), coded by the server's encodeCells.
// Pure: tests/app/species-region.test.mjs reads every rule.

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

/**
 * Where the search looks from: the cell of a position and the cells around it, or null without a position.
 * @typedef {{ cell: number, around: Set<number> }} Near
 */

/**
 * The Near of a position kept in micro-degrees (a dive's `siteCoordinates`, the phone's position), or null.
 * @param {{ latUdeg: number, lonUdeg: number }|null|undefined} p
 * @returns {Near|null}
 */
export function nearOf(p) {
  if (!p || typeof p.latUdeg !== 'number' || typeof p.lonUdeg !== 'number') return null;
  const cell = cellOf(p.latUdeg / 1e6, p.lonUdeg / 1e6);
  return cell == null ? null : { cell, around: new Set(neighbours(cell)) };
}

/**
 * The position sent with the server's search, rounded to a tenth of a degree (about 11 km: the cells are 5°, and the server needs no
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
 * How near a species lives, for the order of the results: 0 recorded in the cell, 1 in a cell around it, 2 neither (every species
 * when there is no position, or when the list has no regions: the order stays the list's).
 * @param {unknown} regions the species' coded cells @param {Near|null} near
 */
export function nearness(regions, near) {
  if (!near || typeof regions !== 'string' || !regions) return 2;
  let best = 2;
  for (const c of decodeCells(regions)) {
    if (c === near.cell) return 0;
    if (near.around.has(c)) best = 1;
  }
  return best;
}
