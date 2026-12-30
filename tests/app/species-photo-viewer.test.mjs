// A species' photo full screen, followed by the diver's photos of it (inbox task 2026-12-30-695; profil-espece-android-photo,
// ios-profil-espece-photo, android-tablette-profil-espece-photo-paysage, tablette-profil-especes-photo, bureau-profil-especes-photo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditLine, photoCredit, seriesStart, speciesPhotoSeries } from '../../app/src/lib/species.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh'];

const PHOTO = { url: 'https://x/full.jpg', thumbUrl: 'https://x/thumb.jpg', author: 'J. Dupont', license: 'CC BY 4.0', source: 'wikimedia commons' };
const own = (hash, diveId = 'd1') => ({ hash, diveId });
const summary = (photo, ownPhotos) => /** @type {any} */ ({ speciesId: 'worms:127186', name: 'Truite brune', scientificName: 'Salmo trutta', photo, ownPhotos });

test('the series: the species’ photo first, then the diver’s photos in the order of « Vos photos », each once', () => {
  const s = speciesPhotoSeries(summary(PHOTO, [own('a'), own('b', 'd2'), own('a', 'd3'), own('c')]));
  assert.deepEqual(s.map((p) => (p.kind === 'species' ? 'species' : p.photo.hash)), ['species', 'a', 'b', 'c']);
  // « 1 sur N », N = 1 + the diver's photos.
  assert.equal(speciesPhotoSeries(summary(PHOTO, [own('a'), own('b'), own('c')])).length, 4);
  // Without a catalogue photo, only the diver's photos; with neither, nothing to open.
  assert.deepEqual(speciesPhotoSeries(summary(null, [own('a')])).map((p) => p.kind), ['own']);
  assert.deepEqual(speciesPhotoSeries(summary(null, [])), []);
});

test('the species’ photo opens the series at its start, a « Vos photos » thumbnail at that photo', () => {
  const s = speciesPhotoSeries(summary(PHOTO, [own('a'), own('b'), own('c')]));
  assert.equal(seriesStart(s), 0);
  assert.equal(seriesStart(s, null), 0);
  assert.equal(seriesStart(s, 'b'), 2);
  assert.equal(seriesStart(s, 'gone'), 0);
  assert.equal(seriesStart(speciesPhotoSeries(summary(null, [own('a'), own('b')])), 'b'), 1);
});

test('the credit full screen is the page’s without « · Nom : WoRMS »', () => {
  const label = (v) => `Photo : ${v}`;
  assert.equal(photoCredit(PHOTO, label), 'Photo : J. Dupont, CC BY 4.0, Wikimedia Commons');
  assert.equal(creditLine(PHOTO, 'worms:127186', { photo: label, name: (v) => `Nom : ${v}` }), 'Photo : J. Dupont, CC BY 4.0, Wikimedia Commons · Nom : WoRMS');
});

test('the species’ page opens the viewer from its photo and from « Vos photos »', () => {
  const page = read('app/src/components/SpeciesPage.svelte');
  assert.equal(page.match(/badge=\{false\} onopen=\{openTop\} class="bc-species-page--photo"/g)?.length, 3);        // phone, Android tablet, iPad and desktop
  assert.match(page, /own=\{p\}[^>]*onopen=\{\(\) => photoViewer\?\.open\(p\.hash\)\}/);
  assert.match(page, /<SpeciesPhotoViewer bind:this=\{photoViewer\} \{summary\} \/>/);
  const thumb = read('app/src/components/SpeciesThumb.svelte');
  assert.match(thumb, /<svelte:element this=\{onopen \? 'button' : 'span'\}/);
  const viewer = read('app/src/components/SpeciesPhotoViewer.svelte');
  assert.match(viewer, /<MediaViewer [\s\S]*?\{species\} back=\{summary\.name\} \/>/);
});

test('the viewer: no action and no « Précédente » on the species’ photo, its names and credit under it', () => {
  const body = read('app/src/components/MediaViewerBody.svelte');
  assert.match(body, /const lead = \$derived\(!!species\?\.lead && index === 0\);/);
  assert.match(body, /const hasMenu = \$derived\(!trip && !lead && menuOptions\.length > 0\);/);
  assert.match(body, /\{#if !lead\}<button type="button" class="bc-media-viewer--icon" aria-label=\{t\('detail\.mediaShare'\)\}/);   // Android and desktop
  assert.match(body, /\{#if !readOnly && !trip && !lead\}/);                                                                  // desktop trash
  assert.match(body, /\{:else if lead\}\s*<span class="bc-media-viewer--ios-caption">\{@render speciesCaption\(\)\}<\/span>/);  // iOS toolbar
  assert.match(body, /\{#if !\(species && index === 0\)\}\s*<button type="button" class="bc-media-viewer--step bc-media-viewer--prev"/);
  assert.match(body, /<i class="bc-media-viewer--species-sci">/);
  for (const lang of LANGS) {
    const sp = JSON.parse(read(`app/src/i18n/${lang}.json`)).species;
    for (const k of ['photoOf', 'photoSeries', 'openPhoto']) assert.ok(sp[k], `${lang}: species.${k}`);
    assert.match(sp.photoOf, /\{name\}/, lang);
  }
});
