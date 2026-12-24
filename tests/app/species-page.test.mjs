// « Faune et flore », task 2026-12-24-673 (corrects point 2 of 670): a search result opens the species' page before anything is added,
// the observation of a species already in the dive has no « Enregistrer » (its changes are written as they are made), and a species
// the diver adds can take a generic drawing, kept with the species (docs/account-sync.md, « Species »).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRAWING_GROUPS, SPECIES_DRAWINGS, drawingSize } from '../../app/src/lib/species-drawings.js';
import { newObservation, newOwnSpecies, speciesSummaries } from '../../app/src/lib/species.js';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSpeciesStore } from '../../app/src/lib/species-store.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh'];

test('« Choisir un dessin » holds the 26 drawings once, by group, with the board’s French labels', () => {
  const keys = DRAWING_GROUPS.flatMap((g) => g.keys);
  assert.deepEqual([...keys].sort(), Object.keys(SPECIES_DRAWINGS).sort());
  assert.equal(new Set(keys).size, keys.length);
  const board = read('docs/mockups/android-tablette-faune-saisie-dessins-paysage.dc.html');
  const fr = JSON.parse(read('app/src/i18n/fr.json')).species;
  // The board's group titles and tile labels, in its order.
  const groups = [...board.matchAll(/<h3 [^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]);
  const labels = [...board.matchAll(/<span role="img" aria-label="([^"]+)" style="width: 72px/g)].map((m) => m[1]);
  assert.deepEqual(DRAWING_GROUPS.map((g) => fr.drawingGroup[g.group]), groups);
  assert.deepEqual(keys.map((k) => fr.drawingName[k]), labels);
  for (const lang of LANGS) {
    const sp = JSON.parse(read(`app/src/i18n/${lang}.json`)).species;
    for (const g of DRAWING_GROUPS) assert.ok(sp.drawingGroup?.[g.group], `${lang}: drawingGroup.${g.group}`);
    for (const k of keys) assert.ok(sp.drawingName?.[k], `${lang}: drawingName.${k}`);
    for (const k of ['speciesTitle', 'addToDive', 'addPhoto', 'addPhotoLine', 'notesExample', 'drawingOffline', 'imageTitle', 'imageLine', 'imagePhotoLine', 'chooseImage', 'changeImage', 'genericDrawing', 'drawingChosen', 'pickDrawingTitle', 'pickDrawingLine', 'pickDrawingLineNoName', 'back']) assert.ok(sp[k], `${lang}: species.${k}`);
    assert.ok(!('save' in sp), `${lang}: « Enregistrer » is gone from Fauna and flora`);
  }
});

test('a drawing the diver chose is kept with the species, wins over a linked one, and shows in the dive and the profile', () => {
  const own = newOwnSpecies({ id: 'o', now: '2026-12-24T10:00:00Z', name: 'Algue étoilée', drawing: 'alga' });
  assert.equal(own.drawing, 'alga');
  assert.equal(newOwnSpecies({ id: 'p', now: 'n', name: 'X', drawing: 'kraken' }).drawing, undefined);
  assert.equal(newOwnSpecies({ id: 'q', now: 'n', name: 'X', drawing: 'crab', linked: { id: 'worms:1', drawing: 'lobster' } }).drawing, 'crab');
  const obs = newObservation({ id: 'b', diveId: 'd1', now: '2026-12-24T10:00:00Z', own });
  assert.equal(obs.drawing, 'alga');
  const [summary] = speciesSummaries([obs], [{ benthicId: 'd1', date: '2026-12-24' }], [own]);
  assert.equal(summary.drawing, 'alga');
  // The 140 px tile of « Nouvelle espèce » draws it at 88 px, as the board does.
  assert.equal(drawingSize(140), 88);
});

test('« Ajouter à la plongée » writes the observation with the notes and the photo of the species’ page, in one change', async () => {
  const files = createFileStore(memoryBackend());
  const store = createSpeciesStore(files);
  const species = { id: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', family: 'Salmonidae', habitats: ['freshwater'], drawing: 'grouper', photo: null };
  const o = await store.add({ diveId: 'd1', species, notes: ' Deux grosses au retour ', ownPhoto: { hash: 'h1', diveId: 'd1' } });
  assert.equal(o.notes, 'Deux grosses au retour');
  assert.deepEqual(o.ownPhoto, { hash: 'h1', diveId: 'd1' });
  const [kept] = await store.observations();
  assert.deepEqual(kept, o);
  // Without a photo, the catalogue's stays the one shown.
  assert.ok(!('ownPhoto' in newObservation({ id: 'x', diveId: 'd1', now: 'n', species })));
});

test('the screens: a result ends with a chevron and opens « Espèce »; the observation has no « Enregistrer »; one image control', () => {
  const add = read('app/src/components/SpeciesAddBody.svelte');
  assert.ok(!/name="plus"/.test(add), 'no + on a result');
  assert.match(add, /bc-species-add--next/);
  const section = read('app/src/components/DiveSpeciesSection.svelte');
  assert.match(section, /function picked\(row\) \{\n    preview = row;/, 'a result opens its page, nothing is added');
  assert.match(section, /<SpeciesDialog title=\{t\('species\.speciesTitle'\)\}[^\n]*onback=/);
  assert.match(section, /<SpeciesDialog title=\{t\('species\.observation'\)\} width=\{620\} done onclose=\{closeObservation\}>/, 'no action, no ← on the observation (iOS: « OK » only)');
  assert.match(section, /onDestroy\(flushObservation\)/, 'a note is written when the dive closes too');
  assert.match(section, /function closeObservation\(\) \{\n    flushObservation\(\);/);
  const body = read('app/src/components/SpeciesNewBody.svelte');
  assert.match(body, /<SpeciesImageChoice /);
  assert.ok(!/SpeciesPhotoChoice/.test(body), 'the two buttons became one control');
  const choice = read('app/src/components/SpeciesImageChoice.svelte');
  for (const k of ['species.divePhoto', 'species.gallery', 'species.genericDrawing']) assert.ok(choice.includes(`t('${k}')`), k);
  assert.match(read('app/src/lib/back-button.js'), /\.bc-species-image-choice--menu/, 'Back closes the menu before its dialog');
});
