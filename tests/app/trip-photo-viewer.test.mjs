// A trip's photo in full screen (inbox task 2026-12-23-659): the viewer of the dive photos opened from « Photos » of a trip,
// with Partager and Télécharger only, « n sur N » over all the trip's photos, the caption that opens the photo's dive, and
// Télécharger followed by « Annuler », which deletes the saved copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photoDiveOf } from '../../app/src/lib/trips.js';
import { downloadPhoto, savePhotoToDevice } from '../../app/src/lib/media-share.js';
import { t } from '../../app/src/lib/i18n.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const viewer = read('app/src/components/MediaViewerBody.svelte');
const trip = read('app/src/pages/Trip.svelte');

const dives = [
  { id: 4, benthicId: 'b-298', number: 298, date: '2026-03-12T09:00:00', site: 'Palancar Gardens', trip: null },
  { id: 5, benthicId: 'b-299', number: 299, date: '2026-03-12T14:00:00', site: 'Colombia', trip: null },
];

test('the caption names the dive a photo belongs to; the trip’s own photos have none', () => {
  assert.equal(photoDiveOf({ own: false, diveId: 'b-299' }, dives)?.id, 5);
  assert.equal(photoDiveOf({ own: true }, dives), null);
  assert.equal(photoDiveOf({ own: false, diveId: 'b-gone' }, dives), null);
  assert.equal(t('trips.photoDive', { site: 'Palancar Gardens', number: 298 }).replace(/\s/g, ' '), 'Palancar Gardens · N° 298');
});

test('the trip opens the viewer on the photo tapped, over all its photos, with Télécharger and the dive', () => {
  assert.match(trip, /onclick=\{\(\) => \(viewer = i\)\}/);
  assert.match(trip, /items=\{photos\.map\(\(p\) => p\.item\)\}/);
  assert.match(trip, /ondownload=\{\(item\) => downloadPhoto\(item, openOriginal, \{ show: \(text, options\) => showSnackbar\(text, \{ \.\.\.options, placement: 'viewer' \}\) \}\)\}/);
  assert.match(trip, /diveOf=\{photoDiveLabel\}/);
  assert.match(trip, /onopendive=\{openPhotoDive\}/);
  // The caption's dive closes the viewer and opens that dive over the trip.
  assert.match(trip, /function openPhotoDive\(item\) \{[\s\S]*?viewer = null;\s*f7router\.navigate\(`\/trips\/\$\{tripId\}\/dives\/\$\{diveParamOf\(d\.id\)\}`\);/);
});

test('in a trip, the viewer offers Partager and Télécharger only, « n sur N », and the dive in the caption on every device', () => {
  assert.match(viewer, /const trip = \$derived\(!!ondownload\);/);
  assert.match(viewer, /const hasMenu = \$derived\(!trip && (?:!lead && )?menuOptions\.length > 0\);/);   // `lead`: a species' photo (task 695)
  assert.match(viewer, /const positionText = \$derived\(t\('detail\.mediaViewerOf', \{ n: index \+ 1, total: items\.length \}\)\);/);
  // One Télécharger per layout: Android (top bar), iPhone and iPad (toolbar), desktop (top bar).
  assert.equal(viewer.match(/onclick=\{\(\) => item && ondownload\?\.\(item\)\}/g)?.length, 3);
  // The dive opens from the caption: Android, iPhone and iPad, desktop.
  assert.equal(viewer.match(/onclick=\{\(\) => item && onopendive\?\.\(item\)\}/g)?.length, 3);
  // No trash on the desktop or the iPhone in a trip.
  assert.match(viewer, /\{#if !readOnly && !trip(?: && !lead)?\}/);
  assert.equal(t('detail.mediaViewerOf', { n: 3, total: 22 }).replace(/\s/g, ' '), '3 sur 22');
});

/** A plugin that keeps what it is asked. */
function fakeCore(place) {
  const calls = [];
  return {
    calls,
    async writeShareFile(o) {
      calls.push(['writeShareFile', o.name]);
      return { uri: `file:///cache/share/${o.name}` };
    },
    async savePhoto(o) {
      calls.push(['savePhoto', o]);
      return { id: place === 'downloads' ? 'C:/Users/x/Downloads/p.jpg' : 'content://media/external_primary/images/media/12', place, name: o.name };
    },
    async deleteSavedPhoto(o) {
      calls.push(['deleteSavedPhoto', o.id]);
      return { deleted: true };
    },
  };
}

const photo = { hash: 'a'.repeat(64), mime: 'image/jpeg', name: 'IMG_0412.jpg' };
const source = async () => 'data:image/jpeg;base64,/9j/';

test('Télécharger saves the original, then « Annuler » deletes the saved copy', async () => {
  const core = fakeCore('photos');
  const shown = [];
  const saved = await downloadPhoto(photo, source, { core, show: (text, options) => shown.push({ text, options }) });
  assert.equal(saved?.place, 'photos');
  assert.deepEqual(core.calls[0], ['writeShareFile', 'IMG_0412.jpg']);
  assert.deepEqual(core.calls[1], ['savePhoto', { uri: 'file:///cache/share/IMG_0412.jpg', name: 'IMG_0412.jpg', mime: 'image/jpeg' }]);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].text, 'Photo enregistrée dans Photos');
  assert.equal(shown[0].options.action, 'Annuler');
  shown[0].options.onAction();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(core.calls[2], ['deleteSavedPhoto', 'content://media/external_primary/images/media/12']);
});

test('on the desktop the photo goes to Téléchargements', async () => {
  const shown = [];
  await downloadPhoto(photo, source, { core: fakeCore('downloads'), show: (text) => shown.push(text) });
  assert.deepEqual(shown, ['Photo enregistrée dans Téléchargements']);
});

test('a photo that cannot be saved says so, with nothing to undo', async () => {
  const core = fakeCore('photos');
  core.savePhoto = async () => {
    throw Object.assign(new Error('No access to the photo library'), { code: 'DENIED' });
  };
  const shown = [];
  assert.equal(await downloadPhoto(photo, source, { core, show: (text, options) => shown.push({ text, options }) }), null);
  assert.deepEqual(shown, [{ text: t('trips.photoSaveFailed'), options: undefined }]);
  // An original not yet on the server: its own message.
  const later = [];
  await downloadPhoto(photo, async () => Promise.reject(new Error('NOT_ON_SERVER')), { core: fakeCore('photos'), show: (text) => later.push(text) });
  assert.deepEqual(later, [t('detail.mediaNotOnServer')]);
});

test('an « Annuler » that fails says the copy stays', async () => {
  const core = fakeCore('photos');
  core.deleteSavedPhoto = async () => {
    throw new Error('FAILED');
  };
  const shown = [];
  await downloadPhoto(photo, source, { core, show: (text, options) => shown.push({ text, options }) });
  shown[0].options.onAction();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(shown[1].text, t('trips.photoUndoFailed'));
});

test('savePhotoToDevice names the file after the photo', async () => {
  const core = fakeCore('photos');
  const saved = await savePhotoToDevice({ hash: 'b'.repeat(64), mime: 'image/png' }, source, core);
  assert.equal(saved.name, 'benthic-bbbbbbbb.png');
});

test('savePhoto and deleteSavedPhoto exist on Android, iOS and the desktop, with their contract', () => {
  const api = read('plugins/benthic-core/core-api.js');
  assert.match(api, /savePhoto: \(options\) => native\.savePhoto\(options\)/);
  assert.match(api, /deleteSavedPhoto: \(options\) => native\.deleteSavedPhoto\(options\)/);
  const kotlin = read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(kotlin, /@PluginMethod\s+fun savePhoto\(call: PluginCall\)/);
  assert.match(kotlin, /@PluginMethod\s+fun deleteSavedPhoto\(call: PluginCall\)/);
  const swift = read('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /CAPPluginMethod\(name: "savePhoto"/);
  assert.match(swift, /CAPPluginMethod\(name: "deleteSavedPhoto"/);
  assert.match(swift, /@objc func savePhoto\(_ call: CAPPluginCall\)/);
  assert.match(swift, /@objc func deleteSavedPhoto\(_ call: CAPPluginCall\)/);
  assert.match(read('app/ios/App/App/Info.plist'), /NSPhotoLibraryAddUsageDescription/);
  const desktop = read('plugins/benthic-core/desktop.js');
  assert.match(desktop, /async savePhoto\(options\)/);
  assert.match(desktop, /async deleteSavedPhoto\(options\)/);
  // The desktop deletes only a file it saved during this run.
  const bridge = read('desktop/bridge.cjs');
  assert.match(bridge, /if \(!savedVisible\.has\(target\)\) throw new Error\('BAD_ARGUMENT/);
});
