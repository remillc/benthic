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

// ---- « Répartition » (task 2026-12-26-678) ----

import { RANGE_ROWS, speciesRange } from '../../app/src/lib/species-region.js';
import { regionGroups } from '../../app/src/lib/species.js';
import { readFileSync } from 'node:fs';

// The lookups' names (the list's language), and a brown trout recorded in 7 freshwater regions and 2 seas.
const seaNames = { ...lookup, names: ['Golfe du Saint-Laurent', 'Mer du Nord', 'Mer Baltique'] };
const ecoNames = { ...lookup, names: ['Saint-Laurent', 'Europe centrale et occidentale', 'Nord des îles Britanniques', 'Bassins du nord de la Baltique', 'Lacs du sud de la Baltique', 'Alpes', 'Danube'] };
const trout = { habitats: ['freshwater', 'brackish', 'marine'], ecoregions: 'AA.AG', seas: 'ABAC' };
const atSite = (ecoregion, sea) => ({ ecoregion, ecoregionAround: new Set(), sea, seaAround: new Set() });

test('« Répartition »: the site\'s area first with « ce site », then by name; a species of both habitats, the site\'s list first', () => {
  const lists = speciesRange(trout, seaNames, ecoNames, atSite(0, null), 'fr');
  assert.deepEqual(lists.map((l) => l.kind), ['freshwater', 'seas']);
  assert.deepEqual(lists[0].rows[0], { name: 'Saint-Laurent', here: true });
  assert.deepEqual(lists[0].rows.slice(1).map((r) => r.name), ['Alpes', 'Bassins du nord de la Baltique', 'Danube', 'Europe centrale et occidentale', 'Lacs du sud de la Baltique', 'Nord des îles Britanniques']);
  assert.equal(lists[1].rows.some((r) => r.here), false);
  assert.ok(lists[0].rows.length > RANGE_ROWS);                          // « Voir les 7 régions »
  // The site in a sea of the species (and in no ecoregion of it): the seas first.
  const sea = speciesRange(trout, seaNames, ecoNames, atSite(null, 1), 'fr');
  assert.deepEqual(sea.map((l) => l.kind), ['seas', 'freshwater']);
  assert.deepEqual(sea[0].rows[0], { name: 'Mer du Nord', here: true });
  // No site (a species' page outside a dive): no pill, the longer list first.
  const none = speciesRange(trout, seaNames, ecoNames, null, 'fr');
  assert.deepEqual(none.map((l) => l.kind), ['freshwater', 'seas']);
  assert.equal(none.flatMap((l) => l.rows).some((r) => r.here), false);
});

test('« Répartition »: the habitat decides the first list; a kind with no area, or a list without names, is left out', () => {
  assert.deepEqual(speciesRange({ ...trout, habitats: ['marine'] }, seaNames, ecoNames, atSite(0, null), 'fr').map((l) => l.kind), ['seas', 'freshwater']);
  assert.deepEqual(speciesRange({ ...trout, habitats: ['brackish'] }, seaNames, ecoNames, null, 'fr').map((l) => l.kind), ['seas', 'freshwater']);
  assert.deepEqual(speciesRange({ ...trout, habitats: ['freshwater'] }, seaNames, ecoNames, atSite(null, 1), 'fr').map((l) => l.kind), ['freshwater', 'seas']);
  assert.deepEqual(speciesRange({ habitats: ['marine'], seas: 'AB' }, seaNames, ecoNames, null, 'fr').map((l) => l.kind), ['seas']);
  assert.deepEqual(speciesRange(trout, lookup, lookup, null, 'fr'), []);   // a list from before the names
  assert.deepEqual(speciesRange(null, seaNames, ecoNames, null, 'fr'), []);
});

const row = (id, name, scientificName = '', alias = '') => ({ key: id, own: null, seen: 0, offline: false, species: { id, name, scientificName, family: '', habitats: [], photo: null, ...(alias ? { alias } : {}) } });

test('the results under « Signalées dans cette région » then « Ailleurs », exact matches on top with no heading', () => {
  const rows = [row('a', 'Truite brune', 'Salmo trutta'), row('b', 'Truite arc-en-ciel'), row('c', 'Truite de mer'), row('d', 'Omble de fontaine', '', 'truite mouchetée')];
  const near = new Set(['a', 'b', 'd']);
  const g = regionGroups(rows, 'truite', (r) => near.has(r.key));
  assert.deepEqual(g && { exact: g.exact.map((r) => r.key), region: g.region.map((r) => r.key), elsewhere: g.elsewhere.map((r) => r.key) }, { exact: [], region: ['a', 'b', 'd'], elsewhere: ['c'] });
  const exact = regionGroups(rows, 'Truite brune', (r) => near.has(r.key));
  assert.deepEqual(exact?.exact.map((r) => r.key), ['a']);
  assert.deepEqual(regionGroups(rows, 'TRUITE MOUCHETEE', () => true)?.exact.map((r) => r.key), ['d']);
  const genus = { ...row('g', 'Sébaste', 'Sebastes fasciatus'), species: { ...row('g', 'Sébaste', 'Sebastes fasciatus').species, nameSource: 'genus' } };
  assert.deepEqual(regionGroups([genus], 'sébaste', () => true)?.region.map((r) => r.key), ['g']);   // a genus's name is not an exact match
  assert.equal(regionGroups(rows, 'truite', () => false), null);                 // none in the region: no heading
  assert.deepEqual(regionGroups(rows, 'truite', () => true)?.elsewhere, []);     // all in it: only « Signalées dans cette région »
});

test('« Répartition » and the region headings have their texts in the 8 languages', () => {
  const keys = ['range', 'rangeFreshwater', 'rangeSeas', 'rangeHere', 'rangeMoreFreshwater', 'rangeMoreSeas', 'rangeLess', 'rangeCreditFreshwater', 'rangeCreditSeas', 'inRegion', 'elsewhere'];
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const sp = JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8')).species;
    for (const k of keys) assert.ok(typeof sp[k] === 'string' && sp[k], `${lang}: species.${k}`);
    for (const k of ['rangeMoreFreshwater', 'rangeMoreSeas']) assert.match(sp[k], /\{n\}/, `${lang}: species.${k}`);
  }
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8')).species;
  const board = readFileSync(new URL('../../docs/mockups/faune-ajouter-fiche-android.dc.html', import.meta.url), 'utf8');
  for (const k of ['range', 'rangeFreshwater', 'rangeSeas', 'rangeHere', 'rangeCreditFreshwater', 'rangeCreditSeas']) assert.ok(board.includes(`>${fr[k]}<`) || board.includes(`>${fr[k]} <`), `fr: ${k}`);
  assert.ok(board.includes(fr.rangeMoreFreshwater.replace('{n}', '37')));
  const results = readFileSync(new URL('../../docs/mockups/faune-ajouter-android.dc.html', import.meta.url), 'utf8');
  assert.ok(results.includes(`>${fr.inRegion}<`) && results.includes(`>${fr.elsewhere}<`));
});
