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
  speciesDescriptionOf, descriptionParagraphs, speciesTabs, recentDives, RECENT_DIVES, splitAround, descriptionFresh, DESCRIPTION_REFRESH_MS, descriptionLines,
  offlineNameOf, nameSourceOf, groupNameLine, descriptionOtherLang, languageName,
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
  const list = await api.speciesOfflineList('tok', 'fr');
  assert.match(calls[1].url, /\/v1\/species\/offline-list\?lang=fr$/);
  assert.equal(list.thumbs, null);
  assert.equal(list.seas, null);                                       // an older server: no seas
  assert.equal(list.ecoregions, null);                                 // nor freshwater ecoregions
  assert.equal(list.species.length, 3);
});

// --- Descriptions (tasks 2026-12-23-661 and 2026-12-24-662) ----------------------------------------------

const DESC_TEXT = 'La truite brune est un poisson.\nElle vit dans les rivières.';
const DESC_FR = { lang: 'fr', title: 'Truite brune', text: DESC_TEXT, url: 'https://fr.wikipedia.org/wiki/Truite_brune', license: 'CC BY-SA 4.0' };

test('a description is a text with a Wikipedia address, never another link; it is never written to the observation', () => {
  assert.deepEqual(speciesDescriptionOf({ ...DESC_FR, text: `  ${DESC_TEXT} ` }), DESC_FR);
  assert.equal(speciesDescriptionOf({ ...DESC_FR, url: 'https://evil.example/wiki/x' }), null);
  assert.equal(speciesDescriptionOf({ ...DESC_FR, url: 'javascript:alert(1)' }), null);
  assert.equal(speciesDescriptionOf({ ...DESC_FR, text: '  ' }), null);
  assert.equal(speciesDescriptionOf(null), null);
  assert.equal(speciesDescriptionOf({ text: 'x', url: 'https://ja.wikipedia.org/wiki/x' }).license, 'CC BY-SA 4.0');
  assert.deepEqual(descriptionParagraphs('Un.\n\n Deux. \n'), ['Un.', 'Deux.']);
  const o = newObservation({ id: 'o', diveId: 'd', now: '2026-12-24T10:00:00.000Z', species: { ...DESC_SPECIES, description: DESC_FR } });
  assert.ok(!('description' in o));
  assert.ok(!JSON.stringify(o).includes('rivières'));
});
const DESC_SPECIES = { id: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', family: 'Salmonidae', habitats: ['freshwater'], photo: null };

test('a species with an article has the tabs « Description » then « Plongées »; without one, no tabs', () => {
  assert.deepEqual(speciesTabs(DESC_FR), ['description', 'dives']);
  assert.deepEqual(speciesTabs(null), []);
});

test('« Plongées » lists the 5 most recent; 12 dives: titled, with the link to the logbook; 3 dives: no title, no link', () => {
  assert.equal(RECENT_DIVES, 5);
  const dives = (n) => ({ dives: Array.from({ length: n }, (_, i) => ({ diveId: `d${i}` })) });
  const twelve = recentDives(/** @type {any} */ (dives(12)));
  assert.deepEqual(twelve.dives.map((d) => d.diveId), ['d0', 'd1', 'd2', 'd3', 'd4']);   // newest first, as the summary gives them
  assert.equal(twelve.titled, true);
  assert.equal(twelve.link, true);
  assert.equal(twelve.total, 12);
  const three = recentDives(/** @type {any} */ (dives(3)));
  assert.equal(three.dives.length, 3);
  assert.equal(three.titled, false);
  assert.equal(three.link, false);
  const five = recentDives(/** @type {any} */ (dives(5)));
  assert.deepEqual([five.dives.length, five.titled, five.link], [5, false, false]);
});

test('the attribution reads around its link in every language', () => {
  assert.deepEqual(splitAround('Extrait de {link}'), ['Extrait de ', '']);
  assert.deepEqual(splitAround('{link}より抜粋'), ['', 'より抜粋']);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const sp = JSON.parse(read(`i18n/${lang}.json`)).species;
    for (const k of ['description', 'recentDives', 'seeDivesInLogbook', 'sourceLine', 'sourceLink', 'readMore']) assert.ok(sp[k], `${lang}: species.${k}`);
    assert.match(sp.sourceLine, /\{link\}/, lang);
    assert.match(sp.recentDives, /\{n\}/, lang);
    assert.ok(!('seeInLogbook' in sp) && !('seeAllDives' in sp), `${lang}: the former button's texts are gone`);
  }
});

test('the device keeps a description a week, in the language asked; the observation clamps it to 5 lines on phones, 4 in dialogs', () => {
  const now = Date.parse('2026-12-24T10:00:00Z');
  assert.equal(descriptionFresh({ lang: 'fr', at: now - 3600e3, description: DESC_FR }, 'fr', now), true);
  assert.equal(descriptionFresh({ lang: 'fr', at: now - 3600e3, description: null }, 'fr', now), true);   // « no article » is kept too
  assert.equal(descriptionFresh({ lang: 'fr', at: now - DESCRIPTION_REFRESH_MS - 1, description: DESC_FR }, 'fr', now), false);
  assert.equal(descriptionFresh({ lang: 'en', at: now, description: DESC_FR }, 'fr', now), false);
  assert.equal(descriptionFresh(null, 'fr', now), false);
  assert.equal(descriptionLines(true), 5);
  assert.equal(descriptionLines(false), 4);
  // The description is kept as soon as a species from the search is added, and the logbook's species are brought up to date.
  const store = read('lib/species.svelte.js');
  assert.match(store, /if \(o\.species && o\.species\.description !== undefined\) keepDescription\(/);
  assert.match(store, /loadSpecies\(\)\.then\(\(\) => refreshDescriptions\(\)\)/);
});

test('the species page and the observation show the description as the mock-ups do', () => {
  const page = read('components/SpeciesPage.svelte');
  assert.match(page, /role="tablist"/);
  assert.match(page, /<Icon name="menuBook" size=\{20\} \/>\{t\('species\.description'\)\}/);
  assert.match(page, /<GearIcon type="diver" size=\{22\} \/>\{t\('species\.dives'\)\}<span class="bc-species-page--count">/);
  assert.match(page, /\{#if recent\.titled\}<p class="bc-species-page--recent">/);
  assert.match(page, /\{#if recent\.link\}[\s\S]*?filterLogbookBySpecies|showInLogbook/);
  assert.doesNotMatch(page, /seeInLogbook|seeAllDives/);                                   // the former button is gone
  const body = read('components/SpeciesObservationBody.svelte');
  const notes = body.indexOf('bc-species-obs--field');
  const about = body.indexOf('{#if description}');
  const remove = body.indexOf('bc-species-obs--remove-row"');
  assert.ok(notes < about && about < remove, 'Description between Notes and « Retirer de cette plongée »');
  assert.match(body, /<SpeciesDescription \{description\} lines=\{descriptionLines\(phoneDevice\)\} ios=\{iosLook\} \/>/);
  const text = read('components/SpeciesDescription.svelte');
  assert.match(text, /href=\{description\.url\} target="_blank" rel="noopener"/);
  assert.match(text, /\{#if overflows\}[\s\S]*?species\.readMore/);
});

test('the species lookup reads the descriptions; search results carry theirs', async () => {
  const calls = [];
  const answers = [
    { status: 200, text: JSON.stringify({ species: [{ ...DESC_SPECIES, description: DESC_FR }, { id: 'worms:3', scientificName: 'Hippocampus guttulatus', description: null }, { bad: 1 }] }) },
    { status: 200, text: JSON.stringify({ results: [{ ...DESC_SPECIES, description: { ...DESC_FR, url: 'http://x' } }, { id: 'worms:9', scientificName: 'X y' }] }) },
  ];
  const api = createServerApi({ baseUrl: 'https://server.example', transport: async (r) => (calls.push(r), answers.shift()) });
  const { species } = await api.speciesLookup('tok', { ids: ['worms:127186', 'worms:3'], lang: 'fr' });
  assert.match(calls[0].url, /\/v1\/species\/lookup\?ids=worms%3A127186%2Cworms%3A3&lang=fr$/);
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
  assert.deepEqual(species.map((s) => [s.id, s.description?.lang ?? null]), [['worms:127186', 'fr'], ['worms:3', null]]);
  const found = await api.speciesSearch('tok', { q: 'trut', lang: 'fr' });
  assert.equal(found.results[0].description, null);                                       // not a Wikipedia address
  assert.ok(!('description' in found.results[1]));                                          // an older server: unknown, asked later
});

// --- A genus or family name (task 2026-12-24-668) ----------------------------------------------------------

const REDFISH = { id: 'worms:127252', scientificName: 'Sebastes fasciatus', names: { en: 'Acadian redfish' }, groupNames: { fr: { rank: 'genus', name: 'Sébaste' }, de: { rank: 'order', name: 'Drachenkopfartige' } }, family: 'Sebastidae', habitats: ['marine'] };
const OCEAN_PERCH = { id: 'worms:127254', scientificName: 'Sebastes norvegicus', names: { fr: 'Grand sébaste', en: 'Golden redfish' }, family: 'Sebastidae', habitats: ['marine'] };

test('a genus or family name is shown with where it comes from, before the English name; an order or a guess never', () => {
  assert.deepEqual(offlineNameOf(REDFISH, 'fr-CA'), { name: 'Sébaste', nameSource: 'genus' });
  assert.deepEqual(offlineNameOf(REDFISH, 'de'), { name: 'Acadian redfish' });                 // an order: no tag for it, English
  assert.deepEqual(offlineNameOf(REDFISH, 'en'), { name: 'Acadian redfish' });
  assert.deepEqual(offlineNameOf(OCEAN_PERCH, 'fr'), { name: 'Grand sébaste' });
  const found = searchOffline([OCEAN_PERCH, REDFISH], 'sébaste', 'fr');
  assert.deepEqual(found.map((s) => [s.name, s.nameSource ?? null]), [['Grand sébaste', null], ['Sébaste', 'genus']]);
  assert.equal(nameSourceOf('species'), undefined);
  assert.equal(nameSourceOf('family'), 'family');
  // the observation keeps it, the summary and the profile list read it; an own species never has it
  const o = newObservation({ id: 'o', diveId: 'd1', now: '2026-12-24T10:00:00Z', species: found[1] });
  assert.equal(o.nameSource, 'genus');
  assert.ok(!('nameSource' in newObservation({ id: 'p', diveId: 'd1', now: '2026-12-24T10:00:00Z', species: found[0] })));
  const [summary] = speciesSummaries([o], [{ benthicId: 'd1', date: '2026-08-02' }]);
  assert.equal(summary.nameSource, 'genus');
  // the species page's line, in the app's language
  const line = (source, p) => `Pas de nom en ${p.language} pour cette espèce ; ${p.name} est le nom de ${source === 'genus' ? 'son genre' : 'sa famille'}.`;
  assert.equal(groupNameLine(summary, 'fr-CA', line), 'Pas de nom en français pour cette espèce ; Sébaste est le nom de son genre.');
  assert.equal(groupNameLine({ name: 'Grand sébaste' }, 'fr', line), '');
  assert.equal(groupNameLine({ name: 'Rotbarsche', nameSource: 'family' }, 'de', (s, p) => `${p.language} ${s}`), 'Deutsch family');
});

test('the server says where the name comes from; an older server or an unknown value: the species\' own', async () => {
  const answers = [{ status: 200, text: JSON.stringify({ results: [
    { id: 'worms:127252', name: 'Sébaste', nameSource: 'genus', scientificName: 'Sebastes fasciatus' },
    { id: 'worms:127254', name: 'Grand sébaste', nameSource: 'species', scientificName: 'Sebastes norvegicus' },
    { id: 'worms:1', name: 'X', nameSource: 'order', scientificName: 'X y' },
    { id: 'worms:2', name: 'Y', scientificName: 'Y z' },
  ] }) }];
  const api = createServerApi({ baseUrl: 'https://server.example', transport: async () => answers.shift() });
  const { results } = await api.speciesSearch('tok', { q: 'seb', lang: 'fr' });
  assert.deepEqual(results.map((s) => s.nameSource ?? null), ['genus', null, null, null]);
});

test('an extract in another language than the app\'s says so after the link; a translated one is in the app\'s language', () => {
  assert.equal(descriptionOtherLang({ ...DESC_FR, lang: 'en' }, 'fr-CA'), 'en');
  assert.equal(descriptionOtherLang(DESC_FR, 'fr-CA'), '');
  assert.equal(descriptionOtherLang({ ...DESC_FR, lang: '' }, 'fr'), '');
  assert.equal(languageName('en', 'fr'), 'anglais');
  const fr = JSON.parse(read('i18n/fr.json')).species;
  assert.equal(fr.sourceInLanguage.replace('{language}', languageName('en', 'fr')), '(en anglais)');
  assert.equal(fr.nameTag.genus, 'genre');
  assert.equal(fr.nameTag.family, 'famille');
  const text = read('components/SpeciesDescription.svelte');
  assert.match(text, /\{after\}\{#if inLanguage\}\{' '\}\{inLanguage\}\{\/if\} · \{description\.license\}/);
  // the tag follows the name on every screen that shows one
  for (const [file, name] of [['components/SpeciesAddBody.svelte', 'bc-species-add--name'], ['components/DiveSpeciesSection.svelte', 'bc-dive-species--name'],
    ['components/SpeciesObservationBody.svelte', 'bc-species-obs--name'], ['components/SpeciesPage.svelte', 'bc-species-page--name'],
    ['components/SpeciesList.svelte', 'bc-species-list--name'], ['pages/Trip.svelte', 'bc-trip--species-name']]) {
    assert.match(read(file), new RegExp(`class="${name}"[^>]*>\\{[^}]+\\}<SpeciesNameTag source=`), file);
  }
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

// --- « Espèces observées » on a phone (task 2026-12-29-691) ----------------------------------------------------

test('the phone list shows 96 px pictures and the count and the date on two lines', () => {
  const list = read('components/SpeciesList.svelte');
  assert.match(list, /size=\{phone \|\| iosPhone \? 96 : 60\} radius=\{phone \|\| iosPhone \? 16 : 12\} drawn=\{iosPhone \? 40 : phone \? 42 : 0\}/);
  assert.match(list, /<span class="bc-species-list--meta">\{t\('species\.countDives', \{ n: s\.count \}\)\}<\/span>\s*<span class="bc-species-list--meta">\{rowDate\(s\)\}<\/span>/);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const sp = JSON.parse(read(`i18n/${lang}.json`)).species;
    for (const k of ['rowLastDate', 'rowOneDate', 'rowOwnNote']) assert.ok(sp[k], `${lang} ${k}`);
    assert.ok(sp.rowLastDate.includes('{date}') && sp.rowOneDate.includes('{date}'), lang);
  }
  const fr = JSON.parse(read('i18n/fr.json')).species;
  assert.deepEqual([fr.rowLastDate, fr.rowOneDate, fr.rowOwnNote], ['dernière le {date}', 'le {date}', 'ajoutée par vous']);
});
