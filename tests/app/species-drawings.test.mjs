// Species drawings (task 2026-12-24-665, to-do #416; follow-up 2026-12-24-666): the 26 drawings (23, then the salamander, the isopod and the dolphin of tasks 667, 669, 671) and their gradients are the
// board's (docs/mockups/icones-especes), a species with no photo shows its group's drawing (no « Votre photo », no credit), a
// photo replaces it, a key the app does not know shows the leaf on grey, and the credits screen names the artwork used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPECIES_DRAWINGS, FALLBACK_DRAWING, drawingKey, speciesDrawing, drawingSize } from '../../app/src/lib/species-drawings.js';
import { newObservation, newOwnSpecies, searchOffline, speciesSummaries } from '../../app/src/lib/species.js';
import { createServerApi } from '../../app/src/lib/server-api.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const board = read('docs/mockups/icones-especes.dc.html');
const theme = read('app/src/theme.css');
const KEYS = ['grouper', 'eel', 'seahorse', 'flatfish', 'shark', 'ray', 'crab', 'shrimp', 'lobster', 'isopod', 'octopus', 'nudibranch', 'shell', 'seastar',
  'urchin', 'cucumber', 'coral', 'anemone', 'jellyfish', 'sponge', 'worm', 'salamander', 'turtle', 'seal', 'dolphin', 'alga'];
/** The board's cards, in order: [label, from, to, path]. */
const cards = [...board.matchAll(/aria-label="([^"]+)" style="[^"]*linear-gradient\(160deg,(#[0-9A-Fa-f]+),(#[0-9A-Fa-f]+)\)[^"]*"><svg[^>]*><path d="([^"]+)"><\/path><\/svg>/g)].map((m) => m.slice(1));
/** A gradient of theme.css's light block: [from, to]. */
const gradient = (name) => /linear-gradient\(160deg, (#[0-9A-F]+), (#[0-9A-F]+)\)/i.exec(theme.slice(theme.indexOf(`${name}:`)))?.slice(1);

test('the 26 drawings are the board’s, path and gradient, in its order', () => {
  assert.equal(cards.length, 26);
  assert.deepEqual(Object.keys(SPECIES_DRAWINGS), KEYS);
  cards.forEach(([label, from, to, path], i) => {
    assert.equal(SPECIES_DRAWINGS[KEYS[i]], path, label);
    assert.deepEqual(gradient(`--bc-species-art-${KEYS[i]}`), [from, to], label);
  });
});

test('a trout with no photo shows the grouper on the blue gradient; the grey seal shows the seal (task 666)', () => {
  const trout = { id: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', family: 'Salmonidae', habitats: ['freshwater'], drawing: 'grouper', photo: null };
  const seal = { id: 'worms:137080', name: 'Phoque gris', scientificName: 'Halichoerus grypus', family: 'Phocidae', habitats: ['marine'], drawing: 'seal', photo: null };
  const o = newObservation({ id: 'a', diveId: 'd1', now: '2026-12-24T10:00:00.000Z', species: trout });
  const s = newObservation({ id: 'b', diveId: 'd1', now: '2026-12-24T10:01:00.000Z', species: seal });
  assert.equal(o.drawing, 'grouper');
  const list = speciesSummaries([o, s], [{ benthicId: 'd1', date: '2026-12-24T09:00:00' }]);
  const of = (id) => list.find((x) => x.speciesId === id);
  assert.deepEqual(speciesDrawing(of(trout.id).drawing), { key: 'grouper', path: cards[0][3], background: 'var(--bc-species-art-grouper)' });
  assert.deepEqual(gradient('--bc-species-art-grouper'), ['#7FB3D5', '#1F5C99']);
  assert.equal(speciesDrawing(of(seal.id).drawing).path, cards.find((c) => c[0] === 'Phoque gris')[3]);
  assert.deepEqual(gradient('--bc-species-art-seal'), ['#B7C4CF', '#56677A']);
});

test('a mudpuppy, a gammarid, a dolphin and a beluga with no photo show their new drawings; the harbour seal keeps the seal (tasks 667, 669, 671)', () => {
  const card = (label) => cards.find((c) => c[0] === label);
  for (const [key, label] of [['salamander', 'Nectures et salamandres'], ['isopod', 'Isopodes et amphipodes'], ['dolphin', 'Cétacés']]) {
    assert.deepEqual(speciesDrawing(key), { key, path: card(label)[3], background: `var(--bc-species-art-${key})` }, label);
    assert.deepEqual(gradient(`--bc-species-art-${key}`), card(label).slice(1, 3), label);
  }
  const of = (id, family, drawing) => newObservation({ id, diveId: 'd1', now: 'n', species: { id, name: id, scientificName: id, family, habitats: [], drawing, photo: null } }).drawing;
  assert.equal(of('Necturus maculosus', 'Proteidae', 'salamander'), 'salamander');
  assert.equal(of('Gammarus pulex', 'Gammaridae', 'isopod'), 'isopod');
  assert.equal(of('Asellus aquaticus', 'Asellidae', 'isopod'), 'isopod');
  assert.equal(of('Tursiops truncatus', 'Delphinidae', 'dolphin'), 'dolphin');
  assert.equal(of('Delphinapterus leucas', 'Monodontidae', 'dolphin'), 'dolphin');
  assert.equal(of('Phoca vitulina', 'Phocidae', 'seal'), 'seal');
});

test('no group, or a key the app does not know: the section’s leaf on grey', () => {
  assert.equal(drawingKey('kraken'), null);
  assert.equal(drawingKey('toString'), null);
  assert.deepEqual(speciesDrawing(null), { key: null, path: FALLBACK_DRAWING, background: 'var(--bc-species-placeholder)' });
  assert.match(read('app/src/components/Icon.svelte'), new RegExp(`leaf: '${FALLBACK_DRAWING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
  assert.ok(!newObservation({ id: 'x', diveId: 'd', now: 'n', species: { id: 'worms:1', name: 'n', scientificName: 's', family: '', habitats: [], drawing: 'kraken', photo: null } }).drawing);
});

test('an own species has a drawing only when it is linked to a catalogue species, taken then', () => {
  const free = newOwnSpecies({ id: 'o', now: 'n', name: 'Kōura' });
  assert.ok(!('drawing' in free) && !('catalogueId' in free));
  const linked = newOwnSpecies({ id: 'p', now: 'n', name: 'Kōura', linked: { id: 'worms:885186', drawing: 'lobster' } });
  assert.equal(linked.drawing, 'lobster');
  assert.equal(linked.catalogueId, 'worms:885186');
  assert.equal(newObservation({ id: 'q', diveId: 'd', now: 'n', own: linked }).drawing, 'lobster');
});

test('the offline list and the server carry the drawing key', async () => {
  const [hit] = searchOffline([{ id: 'worms:1', scientificName: 'Solea solea', names: { fr: 'Sole commune' }, drawing: 'flatfish' }], 'sole', 'fr');
  assert.equal(hit.drawing, 'flatfish');
  const transport = async () => ({ status: 200, text: JSON.stringify({ results: [
    { id: 'worms:107379', name: 'Crabe bleu', scientificName: 'Callinectes sapidus', drawing: 'crab', photo: null },
    { id: 'worms:2', name: 'X', scientificName: 'X x', drawing: 'kraken', photo: null },
  ], nextOffset: null }) });
  const { results } = await createServerApi({ baseUrl: 'https://api.test', transport }).speciesSearch('tok', { q: 'crabe', lang: 'fr' });
  assert.deepEqual(results.map((r) => r.drawing), ['crab', null]);
});

test('the drawing is about 60 % of the tile, as the mock-ups draw it, and never carries « Votre photo »', () => {
  assert.deepEqual([48, 72, 128, 240].map((s) => drawingSize(s)), [29, 44, 84, 148]);
  assert.equal(drawingSize(456, 282), 282);
  // The phones' 358 px headers (faune-ajouter-fiche-android, ios-faune-observation, ios-profil-espece…) draw it at 221.
  assert.deepEqual([240, 220, 210].map((h) => drawingSize(358, h)), [221, 221, 221]);
  assert.equal(drawingSize(40), 24);
  // the search results draw it at about 80 % (task 670), tiles unchanged
  assert.deepEqual([48, 52, 56].map((s) => drawingSize(s, s, { results: true })), [39, 43, 46]);
  // task 682: the thumbnails 25 % larger, the drawing as the boards draw it (profil-voyage-android, ios-profil-especes,
  // tablette-profil-especes, profil-especes-android; faune-ajouter-android, ios-faune-ajouter, tablette-faune-ajouter)
  assert.deepEqual([50, 55, 60, 65, 70].map((s) => drawingSize(s)), [30, 34, 36, 40, 42]);
  assert.deepEqual([60, 65, 70].map((s) => drawingSize(s, s, { results: true })), [49, 54, 58]);
  assert.match(read('app/src/components/SpeciesAddBody.svelte'), /<SpeciesThumb [^>]*size=\{tile\}[^>]* results \/>/);
  const thumb = read('app/src/components/SpeciesThumb.svelte');
  assert.match(thumb, /\{#if shown && own && label\}/);
  assert.match(thumb, /\{:else if shown && own && badge\}/);
  assert.match(thumb, /stroke-width: 1\.4/);
});

test('every species tile passes its drawing', () => {
  for (const f of ['components/DiveSpeciesSection.svelte', 'components/SpeciesAddBody.svelte', 'components/SpeciesList.svelte', 'components/SpeciesObservationBody.svelte', 'components/SpeciesPage.svelte', 'components/SpeciesPreviewBody.svelte', 'pages/Trip.svelte']) {
    const src = read(`app/src/${f}`);
    for (const m of src.matchAll(/<SpeciesThumb [^>]*>/g)) if (!m[0].includes('speciesId="own:new"')) assert.match(m[0], /drawing=\{/, `${f}: ${m[0]}`);
  }
});

test('the credits screen names the artwork two drawings are based on', () => {
  const about = read('app/src/pages/AboutLibraries.svelte');
  assert.match(about, /\['game-icons\.net', 'CC BY 3\.0', 'https:\/\/game-icons\.net'\]/);
  assert.match(about, /\['Fluent Emoji \(Microsoft\)', 'MIT', /);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) assert.ok(JSON.parse(read(`app/src/i18n/${lang}.json`)).about.librariesGroups.drawings, lang);
});
