// The species search ranks the species living near the dive first (25 December 2026): the 5° grid shared with the server
// (benthic-server api/src/species-regions.js), the offline list's coded cells, and the order of the offline search
// (app/src/lib/species-region.js, species.js searchOffline).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellOf, decodeCells, nearOf, nearness, neighbours, searchPosition } from '../../app/src/lib/species-region.js';
import { searchOffline } from '../../app/src/lib/species.js';

test('a position falls in one cell of the 5° grid, numbered as the server numbers it', () => {
  assert.equal(cellOf(43.3, 5.4), 26 * 72 + 37);            // Marseille: the server's test gives the same cell
  assert.equal(cellOf(-90, -180), 0);
  assert.equal(cellOf(90, 180), 35 * 72);                   // the North Pole's row; 180° is 180° W
  assert.equal(cellOf(-17.5, 147.5), 14 * 72 + 65);         // the Great Barrier Reef
  assert.equal(cellOf(10, 365), cellOf(10, 5));
  assert.equal(cellOf(91, 0), null);
  assert.equal(cellOf(null, 0), null);
  assert.equal(cellOf(Number.NaN, 0), null);
});

test('the cells around one wrap round the date line and stop at the poles', () => {
  assert.deepEqual(neighbours(72 * 10).sort((a, b) => a - b), [9 * 72, 9 * 72 + 1, 9 * 72 + 71, 10 * 72 + 1, 10 * 72 + 71, 11 * 72, 11 * 72 + 1, 11 * 72 + 71]);
  assert.equal(neighbours(5).length, 5);
  assert.equal(neighbours(35 * 72 + 3).length, 5);
});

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
  assert.deepEqual(nearOf({ latUdeg: 43296482, lonUdeg: 5369780 })?.cell, 1909);
  assert.equal(nearOf(null), null);
});

test('nearness: 0 in the cell, 1 around it, 2 elsewhere, without a position or without regions', () => {
  const near = nearOf({ latUdeg: 43300000, lonUdeg: 5400000 });
  const code = (/** @type {number[]} */ cells) => cells.map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[c >> 6] + 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[c & 63]).join('');
  assert.equal(nearness(code([100, 1909]), near), 0);
  assert.equal(nearness(code([1910]), near), 1);
  assert.equal(nearness(code([100]), near), 2);
  assert.equal(nearness(undefined, near), 2);
  assert.equal(nearness(code([1909]), null), 2);
});

test('the offline search: the kind of match first, then the species of the dive\'s region, then those around it, then the list\'s order', () => {
  const sp = (/** @type {string} */ id, /** @type {string} */ fr, /** @type {string} [regions] */ regions) => ({ id, scientificName: `Scorpaena ${id}`, names: { fr }, ...(regions ? { regions } : {}) });
  // 1909 is the cell of Marseille (« d1 »), 1910 the one east of it (« d2 »)
  const list = [sp('a', 'Rascasse alpha', 'Bk'), sp('b', 'Rascasse beta', 'd1'), sp('c', 'Rascasse gamma', 'd2'), sp('d', 'Pararascasse', 'd1'), sp('e', 'Rascasse delta')];
  assert.deepEqual(decodeCells('d1d2'), [1909, 1910]);
  const ids = (/** @type {any} */ near) => searchOffline(list, 'rascasse', 'fr', 20, near).map((s) => s.id);
  assert.deepEqual(ids(null), ['a', 'b', 'c', 'e', 'd']);                                            // as before
  assert.deepEqual(ids(nearOf({ latUdeg: 43300000, lonUdeg: 5400000 })), ['b', 'c', 'a', 'e', 'd']); // « Pararascasse » only contains it
  assert.deepEqual(ids(nearOf({ latUdeg: -60000000, lonUdeg: 100000000 })), ['a', 'b', 'c', 'e', 'd']);
  assert.deepEqual(searchOffline(list, 'rascasse', 'fr', 1, nearOf({ latUdeg: 43300000, lonUdeg: 10100000 })).map((s) => s.id), ['c']);   // in 1910
});
