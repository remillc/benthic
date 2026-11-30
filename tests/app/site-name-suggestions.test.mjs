// The suggestions of « Nom » on « Nouveau site » (to-do #202): logbook and world map merged, nearest first from the
// pin or the map's centre, filtered by the typed text, and no world map's site when the account cannot read it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameSuggestions } from '../../app/src/lib/site-name-suggestions.js';

const logbook = [
  { uuid: 1, name: 'Les Escoumins', hasLocation: true, latUdeg: 48350000, lonUdeg: -69400000 },
  { uuid: 2, name: 'Cap-de-Bon-Désir', hasLocation: true, latUdeg: 48250000, lonUdeg: -69570000 },
  { uuid: 3, name: 'Escoumins sans position', hasLocation: false, latUdeg: 0, lonUdeg: 0 },
  { uuid: 4, name: 'Lake Coleridge', hasLocation: true, latUdeg: -43350000, lonUdeg: 171550000 },
];
const base = (id, name, lat, lon) => ({ id, name, lat, lon, country: '', region: '', waterType: '', closed: false, dives: 3, fewDives: false });
const world = [
  base('10', 'Mur des Escoumins', 48.3300, -69.4200),
  base('11', 'Baie des Escoumins', 48.3600, -69.3800),
  base('12', 'Escoumins lointain', 49.5, -68.0),
  base('13', 'Les Escoumins (lié)', 48.35, -69.40),
];
const pin = { latUdeg: 48330000, lonUdeg: -69420000 };

test('logbook and world map merged, nearest first from the pin', () => {
  const got = nameSuggestions('escou', { logbook, world, worldOn: true, links: { 1: '13' }, from: pin, limit: 10 });
  assert.deepEqual(got.map((s) => `${s.kind}:${s.name}`), [
    'world:Mur des Escoumins',
    'logbook:Les Escoumins',
    'world:Baie des Escoumins',
    'world:Escoumins lointain',
    'logbook:Escoumins sans position',
  ]);
  assert.ok(got[0].metres !== null && got[0].metres < 1);
  for (let i = 1; i < 4; i++) assert.ok(/** @type {number} */ (got[i].metres) >= /** @type {number} */ (got[i - 1].metres));
  assert.equal(got[4].metres, null, 'a site without coordinates has no distance and comes last');
});

test('a world map site linked to a logbook site is not offered twice', () => {
  const got = nameSuggestions('escoumins', { logbook, world, worldOn: true, links: { 1: '13' }, from: pin });
  assert.ok(!got.some((s) => s.kind === 'world' && s.site.id === '13'));
});

test('the typed text filters the names, without case or accents', () => {
  assert.deepEqual(nameSuggestions('DESIR', { logbook, world, worldOn: true, from: pin }).map((s) => s.name), ['Cap-de-Bon-Désir']);
  assert.deepEqual(nameSuggestions('  ', { logbook, world, worldOn: true, from: pin }), []);
  assert.deepEqual(nameSuggestions('zzz', { logbook, world, worldOn: true, from: pin }), []);
});

test('the map centre stands in for the pin; without either, by name', () => {
  const centre = { latUdeg: 48360000, lonUdeg: -69380000 };
  assert.equal(nameSuggestions('escou', { logbook, world, worldOn: true, from: centre })[0].name, 'Baie des Escoumins');
  const byName = nameSuggestions('escou', { logbook, world, worldOn: true, links: { 1: '13' }, from: null });
  assert.deepEqual(byName.map((s) => s.name), ['Baie des Escoumins', 'Escoumins lointain', 'Escoumins sans position', 'Les Escoumins', 'Mur des Escoumins']);
});

test('free or offline: no world map site, the logbook only', () => {
  const got = nameSuggestions('escou', { logbook, world, worldOn: false, from: pin });
  assert.ok(got.length > 0);
  assert.ok(got.every((s) => s.kind === 'logbook'));
});

test('at most `limit` suggestions', () => {
  assert.equal(nameSuggestions('e', { logbook, world, worldOn: true, from: pin, limit: 3 }).length, 3);
});
