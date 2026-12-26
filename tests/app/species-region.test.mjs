// The species search ranks the species living near the dive first (25 and 26 December 2026): the seas and the freshwater ecoregions
// (FEOW) of the offline list (their grids and neighbours, benthic-server api/src/species-seas.js and species-ecoregions.js), the
// offline list's coded seas and ecoregions, and the order of the offline search (app/src/lib/species-region.js, species.js
// searchOffline). Until 26 December 2026 fresh water was ranked by a 5° grid computed on the device: those tests are gone with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCells, decodeSeaGrid, nearOf, nearness, seaAt, seaGridOf, searchPosition } from '../../app/src/lib/species-region.js';
import { searchOffline } from '../../app/src/lib/species.js';

test('the offline list codes the cells two characters each, runs with a dot', () => {
  assert.deepEqual(decodeCells('BBBF.BK'), [65, 69, 70, 71, 72, 73, 74]);   // the server's encodeCells([65, 69…74])
  assert.deepEqual(decodeCells('ABACof'), [1, 2, 2591]);
  assert.deepEqual(decodeCells(''), []);
  assert.deepEqual(decodeCells(undefined), []);
  assert.deepEqual(decodeCells('AB!!'), [1]);                // a broken text gives what it could read
});

test('the dive site is sent rounded to a tenth of a degree, or not at all', () => {
  assert.deepEqual(searchPosition({ latUdeg: 43296482, lonUdeg: 5369780 }), { lat: 43.3, lon: 5.4 });
  assert.deepEqual(searchPosition({ latUdeg: -17549999, lonUdeg: 147123456 }), { lat: -17.5, lon: 147.1 });
  assert.equal(searchPosition(null), null);
  assert.equal(searchPosition(/** @type {any} */ ({ latUdeg: 1 })), null);
  assert.equal(nearOf(null), null);
  assert.equal(nearOf({ latUdeg: 95000000, lonUdeg: 0 }), null);
});

// A lookup as the server's offlineSeaLookup gives it, on a grid of 30° cells (6 rows from the South Pole, 12 columns from 180° W):
// the cell 30–60° N, 0–30° E is sea 0 (« A »), the one east of it sea 1 (« B »), the row 60–30° S sea 2 but its first cell. A and B are
// neighbours. The grid's text was made by the server's encodeSeaGrid.
const lookup = { version: 1, deg: 30, ids: [4279, 3386, 1910], grid: 'AANADLAAeABBACBAAQ', neighbours: ['AB', 'AA', ''] };

test('the grid of seas: runs of a value, lengths past 63 and 4095 included, as the server codes them', () => {
  const cells = decodeSeaGrid(lookup.grid, 72);
  assert.equal(cells[4 * 12 + 6], 1);
  assert.equal(cells[4 * 12 + 7], 2);
  assert.equal(cells[12], 0);
  assert.equal(cells[13], 3);
  assert.equal(cells.reduce((n, v) => n + (v ? 1 : 0), 0), 13);
  const big = decodeSeaGrid('BG.BkAA.__AA.ExAB.H0', 5000);       // the server's encodeSeaGrid: 100 × 70, 4,400 × 0, 500 × 1
  assert.equal(big[99], 70);
  assert.equal(big[100], 0);
  assert.equal(big[4499], 0);
  assert.equal(big[4500], 1);
  assert.equal(big[4999], 1);
  assert.equal(decodeSeaGrid('A!', 10).reduce((n, v) => n + v, 0), 0);   // not a grid: nothing
});

test('a position falls in the sea of its grid cell; none inland or without a lookup', () => {
  const grid = seaGridOf(lookup);
  assert.equal(seaGridOf(lookup), grid);                                // decoded once
  assert.equal(seaAt(grid, 43.3, 5.4), 0);                              // Marseille: A
  assert.equal(seaAt(grid, 45, 40), 1);
  assert.equal(seaAt(grid, -45, -170), null);                           // the row's first cell has no sea
  assert.equal(seaAt(grid, -45, 179.9), 2);
  assert.equal(seaAt(grid, -45, 215), 2);                               // 215° is 145° W
  assert.equal(seaAt(grid, 95, 0), null);
  assert.equal(seaAt(null, 43.3, 5.4), null);
  assert.equal(seaGridOf({ deg: 30 }), null);                            // an older list: no seas
  assert.deepEqual(grid?.neighbours, [[1], [0], []]);
  const near = nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }, lookup);
  assert.equal(near?.sea, 0);
  assert.deepEqual([...(near?.seaAround ?? [])], [1]);
  assert.equal(near?.ecoregion, null);                                  // a list without ecoregions
  assert.equal(nearOf({ latUdeg: 43300000, lonUdeg: 5400000 })?.sea, null);   // no lookup at all
});

// The ecoregions' lookup, the same shape and grid as the seas': 404 is where Marseille's cell is, 403 the cell east of it, 606 the
// southern row; 404 and 403 touch.
const eco = { ...lookup, ids: [404, 403, 606] };

test('nearness: the sea or the freshwater ecoregion, whichever is nearer', () => {
  const near = nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }, lookup, eco);
  assert.equal(near?.ecoregion, 0);
  assert.deepEqual([...(near?.ecoregionAround ?? [])], [1]);
  assert.equal(nearness(undefined, near, 'AA'), 0);                     // recorded in sea A
  assert.equal(nearness(undefined, near, 'AB'), 1);                     // in B, next to it
  assert.equal(nearness(undefined, near, 'AC'), 2);
  assert.equal(nearness('AA', near, 'AC'), 0);                          // in the position's ecoregion
  assert.equal(nearness('AB', near, 'AC'), 1);                          // in one that touches it
  assert.equal(nearness('AC', near, undefined), 2);
  assert.equal(nearness('AA', null), 2);
  assert.equal(nearness('AA', nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }), 'AA'), 2);   // no lookup: nothing is read
  assert.equal(nearness('AA', nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }, null, eco)), 0);   // ecoregions without seas
});

test('the offline search in fresh water: the kind of match first, then the species of the ecoregion, then of those that touch it', () => {
  const sp = (/** @type {string} */ id, /** @type {string} */ fr, /** @type {string} [ecoregions] */ ecoregions) => ({ id, scientificName: `Perca ${id}`, names: { fr }, ...(ecoregions ? { ecoregions } : {}) });
  const list = [sp('a', 'Perche alpha', 'AC'), sp('b', 'Perche beta', 'AA'), sp('c', 'Perche gamma', 'AB'), sp('d', 'Grandperche', 'AA'), sp('e', 'Perche delta')];
  const ids = (/** @type {any} */ near, limit = 20) => searchOffline(list, 'perche', 'fr', limit, near).map((s) => s.id);
  assert.deepEqual(ids(null), ['a', 'b', 'c', 'e', 'd']);
  assert.deepEqual(ids(nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }, null, eco)), ['b', 'c', 'a', 'e', 'd']);   // « Grandperche » only contains it
  assert.deepEqual(ids(nearOf({ latUdeg: 45000000, lonUdeg: 40000000 }, null, eco), 1), ['c']);                  // in 403
});

test('the offline search: the species of the dive\'s sea first, then of the seas next to it, within each kind of match', () => {
  const sp = (/** @type {string} */ id, /** @type {string} */ fr, /** @type {string} */ seas) => ({ id, scientificName: `Scorpaena ${id}`, names: { fr }, seas });
  const list = [sp('a', 'Rascasse alpha', 'AC'), sp('b', 'Rascasse beta', 'AA'), sp('c', 'Rascasse gamma', 'AB'), sp('d', 'Pararascasse', 'AA')];
  const ids = (/** @type {any} */ near) => searchOffline(list, 'rascasse', 'fr', 20, near).map((s) => s.id);
  assert.deepEqual(ids(null), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(nearOf({ latUdeg: 43300000, lonUdeg: 5400000 }, lookup)), ['b', 'c', 'a', 'd']);     // in A
  assert.deepEqual(ids(nearOf({ latUdeg: 45000000, lonUdeg: 40000000 }, lookup)), ['c', 'b', 'a', 'd']);    // in B
  assert.deepEqual(ids(nearOf({ latUdeg: -45000000, lonUdeg: 100000000 }, lookup)), ['a', 'b', 'c', 'd']);  // in the third sea
});
