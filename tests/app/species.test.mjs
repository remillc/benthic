// « Faune et flore » (task 2026-12-22-653, Benthic+): the rules of lib/species.js (offline search, results, summaries, sorts,
// the trip's species, credits), the store of observations and own species (tracked changes, read-only account), the server's
// two species calls, the sync of the two folders, the migration of a trip's older « Faune observée » words, and what the screens
// show only to a Benthic+ subscriber (read from their source).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSpeciesStore } from '../../app/src/lib/species-store.js';
import { ReadOnlyError } from '../../app/src/lib/inventory.js';
import {
  searchOffline, offlineName, searchOwn, seenCounts, resultRows, newObservation, changeObservation, newOwnSpecies, speciesSummaries,
  sortSpecies, filterSpecies, profileLine, tripSpecies, diveObservations, habitatsText, creditLine, firstAndLast, speciesParam,
  speciesIdOfParam, observationPath, ownSpeciesPath,
} from '../../app/src/lib/species.js';
import { SYNCED_PREFIXES, isSyncedPath } from '../../app/src/lib/account-sync.js';
import { createServerApi } from '../../app/src/lib/server-api.js';
import { wildlifeIntoNotes } from '../../app/src/lib/trips.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const OFFLINE = [
  { id: 'worms:127186', scientificName: 'Salmo trutta', names: { fr: 'Truite brune', en: 'Brown trout', de: 'Bachforelle' }, family: 'Salmonidae', habitats: ['freshwater', 'marine'] },
  { id: 'worms:126281', scientificName: 'Anguilla anguilla', names: { fr: 'Anguille d’Europe', en: 'European eel' }, family: 'Anguillidae', habitats: ['freshwater', 'brackish', 'marine'] },
  { id: 'gbif:5', scientificName: 'Esox lucius', names: { en: 'Northern pike', fr: 'Grand brochet' }, family: 'Esocidae', habitats: ['freshwater'] },
];

const TROUT = { id: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', family: 'Salmonidae', habitats: ['freshwater'], photo: { url: 'https://x/t.jpg', thumbUrl: 'https://x/t-s.jpg', author: 'J. Dupont', license: 'CC BY 4.0', licenseUrl: null, source: 'wikimedia_commons', sourceUrl: null } };
const EEL = { id: 'worms:126281', name: 'Anguille d’Europe', scientificName: 'Anguilla anguilla', family: 'Anguillidae', habitats: ['marine'], photo: null };

// --- The offline list -------------------------------------------------------------------------------------

test('the offline list is searched by every common name and the scientific name, a match at a word start first', () => {
  assert.equal(offlineName(OFFLINE[0], 'fr-CA'), 'Truite brune');
  assert.equal(offlineName(OFFLINE[0], 'ja'), 'Brown trout');
  assert.deepEqual(searchOffline(OFFLINE, 'trut', 'fr').map((s) => s.id), ['worms:127186']);
  assert.deepEqual(searchOffline(OFFLINE, 'BRUNE', 'fr').map((s) => s.name), ['Truite brune']);
  // « aussi appelée »: the name the text matched, when it is not the one shown.
  const [hit] = searchOffline(OFFLINE, 'bachfor', 'fr');
  assert.equal(hit.name, 'Truite brune');
  assert.equal(hit.alias, 'bachforelle');
  assert.equal(hit.photo, null);
  // A word start ranks before a match inside a word.
  assert.deepEqual(searchOffline(OFFLINE, 'an', 'fr').map((s) => s.id)[0], 'worms:126281');
  assert.deepEqual(searchOffline(OFFLINE, '  ', 'fr'), []);
});

test('the own species come first in the results, and a catalogue species linked to one is not repeated', () => {
  const own = [{ format: 1, id: 'o1', name: 'Kōura', catalogueId: 'worms:127186', createdAt: '', updatedAt: '' }];
  assert.deepEqual(searchOwn(own, 'koura', 'fr').map((s) => s.id), ['o1']);
  const seen = seenCounts([
    { id: 'a', diveId: 'd1', speciesId: 'worms:126281', name: 'x' },
    { id: 'b', diveId: 'd1', speciesId: 'worms:126281', name: 'x' },
    { id: 'c', diveId: 'd2', speciesId: 'worms:126281', name: 'x' },
    { id: 'd', diveId: 'gone', speciesId: 'worms:126281', name: 'x' },
  ], new Set(['d1', 'd2']));
  assert.equal(seen.get('worms:126281'), 2);
  const rows = resultRows({ own, catalogue: [TROUT, EEL], seen, offline: false });
  assert.deepEqual(rows.map((r) => r.key), ['own:o1', 'worms:126281']);
  assert.equal(rows[1].seen, 2);
});

// --- Observations and summaries ---------------------------------------------------------------------------

test('an observation keeps the catalogue id, names and photo; the diver’s photo replaces it for this observation only', () => {
  const o = newObservation({ id: 'x', diveId: 'd1', now: '2026-12-22T10:00:00.000Z', species: TROUT, notes: '  Deux  ' });
  assert.equal(o.speciesId, 'worms:127186');
  assert.equal(o.notes, 'Deux');
  assert.equal(o.photo?.author, 'J. Dupont');
  const mine = changeObservation(o, { ownPhoto: { hash: 'h', diveId: 'd1' } }, 'later');
  assert.deepEqual(mine.ownPhoto, { hash: 'h', diveId: 'd1' });
  assert.equal(mine.photo?.author, 'J. Dupont');
  const back = changeObservation(mine, { ownPhoto: null, notes: '' }, 'later');
  assert.equal('ownPhoto' in back, false);
  assert.equal('notes' in back, false);
  assert.throws(() => newOwnSpecies({ id: 'o', now: 'n', name: '  ' }), /NAME_REQUIRED/);
  const own = newOwnSpecies({ id: 'o', now: 'n', name: 'Kōura', photo: { hash: 'p', diveId: 'd1' } });
  const ownObs = newObservation({ id: 'y', diveId: 'd1', now: 'n', own });
  assert.equal(ownObs.speciesId, 'own:o');
  assert.deepEqual(ownObs.ownPhoto, { hash: 'p', diveId: 'd1' });
});

const dives = [
  { benthicId: 'd1', date: '2026-07-01T10:00:00' },
  { benthicId: 'd2', date: '2026-08-01T10:00:00' },
  { benthicId: 'd3', date: '2025-03-01T10:00:00' },
];
const obs = (id, diveId, species, created = '2026-12-22T10:00:00.000Z') => ({ ...newObservation({ id, diveId, now: created, species }) });

test('the summaries count dives, not observations, keep only dives still in the logbook, and sort three ways', () => {
  const list = speciesSummaries([
    obs('1', 'd1', TROUT), obs('2', 'd2', TROUT), obs('3', 'd2', TROUT), obs('4', 'd3', EEL), obs('5', 'deleted', EEL),
  ], dives);
  const trout = list.find((s) => s.speciesId === TROUT.id);
  assert.equal(trout?.count, 2);
  assert.equal(trout?.last, '2026-08-01T10:00:00');
  assert.equal(trout?.first, '2026-07-01T10:00:00');
  assert.equal(list.find((s) => s.speciesId === EEL.id)?.count, 1);
  assert.deepEqual(sortSpecies(list, 'most', 'fr').map((s) => s.name), ['Truite brune', 'Anguille d’Europe']);
  assert.deepEqual(sortSpecies(list, 'az', 'fr').map((s) => s.name), ['Anguille d’Europe', 'Truite brune']);
  assert.deepEqual(sortSpecies(list, 'recent', 'fr').map((s) => s.name), ['Truite brune', 'Anguille d’Europe']);
  assert.deepEqual(filterSpecies(list, 'salmo').map((s) => s.name), ['Truite brune']);
  assert.deepEqual(profileLine(list), { count: 2, last: 'Truite brune' });
  assert.deepEqual(profileLine([]), { count: 0, last: '' });
  assert.equal(firstAndLast(/** @type {any} */ (trout), 'fr').first, '2026');
});

test('a trip gathers its dives’ species, each once, with the number of the trip’s dives; the filtered logbook agrees', () => {
  const list = speciesSummaries([obs('1', 'd1', TROUT), obs('2', 'd2', TROUT), obs('3', 'd2', EEL), obs('4', 'd3', EEL)], dives);
  const trip = tripSpecies(list, ['d1', 'd2'], 'fr');
  assert.deepEqual(trip.map((x) => [x.summary.name, x.count]), [['Truite brune', 2], ['Anguille d’Europe', 1]]);
  // The species page and the logbook filtered by it count the same dives.
  const trout = list.find((s) => s.speciesId === TROUT.id);
  assert.deepEqual(trout?.dives.map((d) => d.diveId), ['d2', 'd1']);
  assert.equal(trout?.count, trout?.dives.length);
});

test('a dive’s observations keep the order they were added in', () => {
  const list = [obs('b', 'd1', EEL, '2026-12-22T10:00:00.002Z'), obs('a', 'd1', TROUT, '2026-12-22T10:00:00.001Z'), obs('c', 'd2', TROUT)];
  assert.deepEqual(diveObservations(list, 'd1').map((o) => o.id), ['a', 'b']);
});

test('every catalogue photo shows its author, licence and source; the names give their source', () => {
  const labels = { photo: (v) => `Photo : ${v}`, name: (v) => `Nom : ${v}` };
  assert.equal(creditLine(TROUT.photo, TROUT.id, labels), 'Photo : J. Dupont, CC BY 4.0, Wikimedia Commons · Nom : WoRMS');
  assert.equal(creditLine(null, 'gbif:5', labels), 'Nom : GBIF');
  assert.equal(creditLine(null, 'own:o', labels), '');
  assert.equal(habitatsText(['marine', 'freshwater'], (h) => ({ freshwater: 'eau douce', marine: 'eau salée' })[h], 'fr'), 'Eau douce et eau salée');
  assert.equal(speciesIdOfParam(speciesParam('worms:127186')), 'worms:127186');
  assert.equal(speciesParam('own:ab12'), 'own-ab12');
});

// --- The store --------------------------------------------------------------------------------------------

function device() {
  const store = createFileStore(memoryBackend());
  let n = 0;
  let t = Date.parse('2026-12-22T10:00:00Z');
  const species = createSpeciesStore(store, { now: () => new Date(t++), newId: () => `id${++n}`.padEnd(10, '0') });
  return { store, species };
}

test('the store writes tracked files in two synced folders and refuses a read-only account', async () => {
  const { store, species } = device();
  const o = await species.add({ diveId: 'd1', species: TROUT, notes: 'Deux' });
  assert.equal((await store.read(observationPath(o.id)))?.speciesId, 'worms:127186');
  const { species: own, observation } = await species.addOwn({ diveId: 'd1', name: 'Kōura', notes: 'Sous une pierre' });
  assert.equal((await store.read(ownSpeciesPath(own.id)))?.name, 'Kōura');
  assert.equal(observation.speciesId, `own:${own.id}`);
  assert.equal((await species.own()).length, 1);
  assert.deepEqual(diveObservations(await species.observations(), 'd1').map((x) => x.name), ['Truite brune', 'Kōura']);
  await species.change(o.id, { notes: 'Trois' });
  assert.equal((await store.read(observationPath(o.id)))?.notes, 'Trois');
  await species.remove(o.id);
  assert.equal((await species.observations()).length, 1);
  const pending = await store.pendingChanges?.();
  if (pending) assert.ok(pending.every((c) => isSyncedPath(c.path)));
  await store.write('meta/state.json', { readOnlyFrom: '2026-12-01' });
  await assert.rejects(species.add({ diveId: 'd1', species: EEL }), ReadOnlyError);
});

test('observations and own species are synced account data', () => {
  assert.ok(SYNCED_PREFIXES.includes('observations/'));
  assert.ok(SYNCED_PREFIXES.includes('species/'));
  assert.ok(isSyncedPath('observations/abc.json'));
  assert.ok(isSyncedPath('species/abc.json'));
});

// --- The server -------------------------------------------------------------------------------------------

test('the species search and the offline list are read from the server with the session token', async () => {
  const calls = [];
  const answers = [
    { status: 200, text: JSON.stringify({ results: [{ id: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', family: 'Salmonidae', habitats: ['freshwater'], matchedName: 'Truite de mer', photo: { url: 'u', author: 'A', license: 'CC0', source: 'inaturalist' } }, { bad: true }], nextOffset: 20 }) },
    { status: 200, text: JSON.stringify({ version: 2, generatedAt: '2026-12-22', species: OFFLINE }) },
  ];
  const api = createServerApi({ baseUrl: 'https://server.example', transport: async (r) => (calls.push(r), answers.shift()) });
  const found = await api.speciesSearch('tok', { q: 'trut', lang: 'fr' });
  assert.match(calls[0].url, /\/v1\/species\/search\?q=trut&lang=fr&limit=20&offset=0$/);
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
  assert.equal(found.results.length, 1);
  assert.equal(found.results[0].alias, 'truite de mer');
  assert.equal(found.results[0].photo?.thumbUrl, 'u');
  assert.equal(found.nextOffset, 20);
  const list = await api.speciesOfflineList('tok');
  assert.match(calls[1].url, /\/v1\/species\/offline-list$/);
  assert.equal(list.species.length, 3);
});

// --- The trip's older words -------------------------------------------------------------------------------

test('the trip’s older « Faune observée » words move to the end of its notes, once', () => {
  const line = (list) => `Faune observée : ${list}`;
  assert.equal(wildlifeIntoNotes('Super séjour', ['Tortue', ' Raie ', 'tortue'], line), 'Super séjour\n\nFaune observée : Tortue, Raie');
  assert.equal(wildlifeIntoNotes('', ['Tortue'], line), 'Faune observée : Tortue');
  assert.equal(wildlifeIntoNotes('Super séjour\n\nFaune observée : Tortue', ['Tortue'], line), 'Super séjour\n\nFaune observée : Tortue');
  assert.equal(wildlifeIntoNotes(' Notes ', undefined, line), 'Notes');
  // « Modifier le voyage » no longer offers the field.
  assert.doesNotMatch(read('pages/TripEdit.svelte'), /chipsEditor\('wildlife'\)/);
});

// --- Benthic+ only ----------------------------------------------------------------------------------------

test('a free user sees no trace: every entry point waits for speciesPlus()', () => {
  assert.match(read('lib/species.svelte.js'), /export const speciesPlus = \(\) => isRelease && isSubscriber\(\) && !storedDemo\(deviceStore\)/);
  assert.match(read('pages/DiveDetail.svelte'), /\{#if dive && speciesPlus\(\) && !preview\}\s*<DiveSpeciesSection/);
  assert.match(read('pages/ProfileDiver.svelte'), /speciesPlus\(\)/);
  assert.match(read('components/ProfileNav.svelte'), /speciesPlus\(\)/);
  assert.match(read('pages/Trip.svelte'), /trip && speciesPlus\(\) \? tripSpecies/);
  assert.match(read('App.svelte'), /'\/profile\/species\/'[\s\S]*?beforeEnter: speciesPlusGuard/);
  // Without Benthic+, writing is refused.
  assert.match(read('lib/species.svelte.js'), /SPECIES_PLUS_ONLY/);
});
