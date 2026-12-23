// The screens of « Voyages » (task 2026-12-06-523, with 524 and 525): routes, the profile's row, the trip screen's rules that
// the mock-ups fix (the centre row without a chevron, the Android phone cover), the emergency card's trip block, and every
// translation key the screens read present in French and English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tripBlock } from '../../app/src/lib/emergency.js';
import { photoTiles } from '../../app/src/lib/trips.js';

const src = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
const fr = JSON.parse(src('i18n/fr.json'));
const en = JSON.parse(src('i18n/en.json'));
const has = (dict, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), dict) !== undefined;

test('routes: the list in the profile, the trip (release: the new screen) and its edit screen', () => {
  const app = src('App.svelte');
  assert.match(app, /path: '\/profile\/trips\/', \.\.\.lazy\(\(\) => import\('\.\/pages\/Trips\.svelte'\)\)/);
  // Benthic+'s sheet or the free one, chosen when the trip opens (task 2026-12-17-615); each page its own lazy() chunk.
  assert.match(app, /const tripPlusPage = lazy\(\(\) => import\('\.\/pages\/Trip\.svelte'\)\);/);
  assert.match(app, /const tripFreePage = lazy\(\(\) => import\('\.\/pages\/TripFree\.svelte'\)\);/);
  assert.match(app, /path: '\/trips\/:id', \.\.\.\(isRelease \? \{ async: \([^)]*\) => \(tripsPlus\(\) \? tripPlusPage : tripFreePage\)\.async\(context\) \} : lazy\(\(\) => import\('\.\/pages\/TripAlpha\.svelte'\)\)\)/);
  assert.match(app, /path: '\/trips\/:id\/edit', \.\.\.lazy\(\(\) => import\('\.\/pages\/TripEdit\.svelte'\)\), beforeEnter: tripsPlusGuard/);
  assert.match(app, /path: '\/trips\/new', \.\.\.lazy\(\(\) => import\('\.\/pages\/TripEdit\.svelte'\)\), beforeEnter: tripsPlusGuard/);
  assert.match(app, /const tripsPlusGuard = \(\{ resolve, reject \}\) => \(tripsPlus\(\) \? resolve\(\) : reject\(\)\);/);
});

test('task 615: without Benthic+ nothing writes a trip file, nothing joins by dates', () => {
  const store = src('lib/trips.svelte.js');
  assert.match(store, /export const tripsPlus = \(\) => isRelease && isSubscriber\(\);/);
  assert.match(store, /export async function saveTrip\(o\) \{\s*if \(!tripsPlus\(\)\) throw new Error\('TRIPS_PLUS_ONLY'\);/);
  assert.match(store, /function canReconcile\(\) \{\s*if \(!tripsPlus\(\) \|\|/);
  const joins = src('lib/trip-joins.svelte.js');
  assert.match(joins, /export async function fillEmptyTrip\(file, diveIds\) \{\s*if \(!tripsPlus\(\)\) throw/);
  assert.match(joins, /export async function joinDatedDives\(files, dives = [^\n]*\)\) \{\s*if \(!tripFilesWritable\(\)\) return \[\];/);
  assert.match(joins, /onDivesArrived\(async \(dives\) => \{\s*if \(!tripFilesWritable\(\)\) return;/);
  // The free sheet reads the dives only: no trip file, no form.
  const free = src('pages/TripFree.svelte');
  assert.doesNotMatch(free, /saveTrip|tripStore|tripWithFile|filesByTrip|\/edit|TripEdit/);
  assert.match(free, /tripPhotos\(null, tr\)/);
});

test('task 615: the free sheet shows the figures, the map and the photos only when they have something', () => {
  const free = src('pages/TripFree.svelte');
  assert.match(free, /\{#snippet sitesSection\(\)\}\s*\{#if points\.length\}/);
  assert.match(free, /\{#snippet photosSection\(\)\}\s*\{#if photos\.length\}/);
  assert.match(free, /t\('trips\.sitesCount', \{ n: points\.length \}\)/);
  for (const k of ['tripScreen.kickerDesktop', 'tripScreen.siteNotSetLine']) for (const d of [fr, en]) assert.ok(has(d, k), k);
});

test('the profile: « Voyages » comes right after « Entretien », in the page and in the wide pane', () => {
  const diver = src('pages/ProfileDiver.svelte');
  const maintenance = diver.indexOf('/profile/maintenance/');
  const trips = diver.indexOf('/profile/trips/');
  const certs = diver.indexOf('/profile/certs/');
  assert.ok(maintenance > 0 && trips > maintenance && certs > trips);
  assert.match(src('lib/profile-frame.js'), /trips: '\/profile\/trips\/'/);
  assert.match(src('components/ProfileNav.svelte'), /trips/);
});

test('task 524: the centre row shows the name only (no link row, no chevron, no action)', () => {
  const trip = src('pages/Trip.svelte');
  assert.match(trip, /\{@render row\(t\('trips\.centre'\), file\.centre \?\? '', 'bc-trip--centre'\)\}/);
  assert.doesNotMatch(trip, /linkRow\(t\('trips\.centre'\)/);
  // A plain row is a div, never a button or a link.
  assert.match(trip, /\{#snippet row\([^)]*\)\}\s*\{#if value\}\s*<div class="bc-trip--row/);
});

test('task 525: the Android phone cover is 300 px, its text 22 px from the bottom edge, the figures 20 px below', () => {
  const trip = src('pages/Trip.svelte');
  const cover = trip.match(/\.bc-trip--cover \{[^}]*\}/)?.[0] ?? '';
  assert.match(cover, /height: 300px;/);
  assert.match(trip.match(/\.bc-trip--cover-text \{[^}]*\}/)?.[0] ?? '', /padding: 0 20px 22px;/);
  assert.match(trip.match(/\.bc-trip--figures \{[^}]*\}/)?.[0] ?? '', /margin: 20px var\(--bc-trip-gutter\) 0;/);
  // The place may wrap on a narrow screen: the cover grows its text upwards, never over the bottom padding.
  assert.match(trip.match(/\.bc-trip--place \{[^}]*\}/)?.[0] ?? '', /overflow-wrap: anywhere;/);
});

test('the emergency card: a trip block with the numbers given, under « Voyage · <place> »', () => {
  const t = (k, p) => (k === 'trips.emergencyHeading' ? `Voyage · ${p.place}` : k);
  assert.equal(tripBlock(null, t), null);
  assert.equal(tripBlock({ place: 'Cozumel' }, t), null);
  const b = tripBlock({ place: 'Cozumel', emergencyNumber: '911', chamber: 'Clinique hyperbare', insuranceLine: '+1 919 684-9111' }, t);
  assert.equal(b.title, 'Voyage · Cozumel');
  assert.deepEqual(b.rows.map((r) => [r.label, r.number, r.tel]), [
    ['trips.emergencyNumber', '911', 'tel:911'],
    ['trips.chamber', 'Clinique hyperbare', ''],
    ['trips.insuranceLine', '+1 919 684-9111', 'tel:+19196849111'],
  ]);
  assert.match(src('pages/EmergencySheet.svelte'), /currentTripSafety\(trips, filesByTrip\(trips\), todayIso\(\)\)/);
});

test('every translation key of the trip screens exists in French and in English', () => {
  const files = ['pages/Trip.svelte', 'pages/Trips.svelte', 'components/TripList.svelte', 'pages/TripEdit.svelte', 'components/TripDocTile.svelte', 'components/TripCoverSheet.svelte', 'lib/trip-text.js', 'components/ProfileNav.svelte', 'pages/ProfileDiver.svelte'];
  const keys = new Set();
  for (const f of files) for (const m of src(f).matchAll(/\bt\('([a-zA-Z][\w.]+)'/g)) keys.add(m[1]);
  for (const k of ['trips.kinds.cruise', 'trips.kinds.centre', 'trips.kinds.shore', 'trips.kinds.expedition', 'trips.kinds.certification']) keys.add(k);
  const missing = [...keys].filter((k) => !has(fr, k) || !has(en, k));
  assert.deepEqual(missing, []);
});

// A lazy() whose function holds two import() (a condition between two pages) gets the CSS of only one of them in a
// production build: the release trip screen showed without its styles (7 December 2026).
test('every lazy() route loads one page only', () => {
  const app = src('App.svelte');
  // Each lazy( up to the next one on its line.
  const bad = app.split('\n').flatMap((line) => line.split('lazy(').slice(1)).filter((part) => (part.match(/import\(/g) ?? []).length > 1);
  assert.deepEqual(bad, []);
});

// Christian asked on 7 December 2026: the trip map's numbered points show their site's name from the zoom where the Sites
// map shows names.
test('the trip map names its points from the names zoom', () => {
  assert.match(src('pages/Trip.svelte'), /<SiteMap bind:this=\{map\} \{points\} linked names="atZoom"/);
  const map = src('components/SiteMap.svelte');
  assert.match(map, /text\.className = 'bc-site-map--point-name'/);
  assert.match(map, /\.bc-site-map:not\(:global\(\.bc-site-map--names-on\)\) :global\(\.bc-site-map--point-name\)/);
});

// Task 530 (7 December 2026): on a wide screen (Android tablet, iPad, desktop) the trip's editing is a screen in the profile's
// detail pane, in two columns, with every field of the phone; « J’y retournerais » is a toggle button with a thumb up.
test('task 530: the wide editing screen takes the detail pane, in two columns, and asks before unsaved changes are lost', () => {
  const edit = src('pages/TripEdit.svelte');
  assert.match(edit, /<ProfileFrame section="trips" list=\{panes [^>]*onpick=\{pickTrip\} bar="main">/);
  assert.doesNotMatch(edit, /bar="dialog"/);
  // The two columns: cover, Lieu, Photos, Organisation on the left; Souvenirs, Sur place, Sécurité, Notes on the right.
  // (The editing of a trip with dives: the form of « Nouveau voyage », task 610, comes first in the file.)
  const wide = edit.slice(edit.indexOf('<div class="bc-trip-edit--wide"', edit.indexOf('{:else if trip}')));
  const [left, right] = wide.split('<div class="bc-trip-edit--column">').slice(1, 3);
  for (const s of ['coverBlock', 'mdPlace', 'mdPhotos', 'mdOrganisation', 'iosPlace', 'iosPhotos', 'iosOrganisation']) assert.match(left, new RegExp(`@render ${s}\(\)`));
  for (const s of ['mdMemories', 'mdOnSite', 'mdSafety', 'mdNotes', 'iosMemories', 'iosOnSite', 'iosSafety', 'iosNotes']) assert.match(right, new RegExp(`@render ${s}\(\)`));
  // The phone renders the same sections in one column: every field is on both.
  assert.match(edit, /\{@render mdPlace\(\)\}\{@render mdPhotos\(\)\}\{@render mdOrganisation\(\)\}\{@render mdMemories\(\)\}\{@render mdOnSite\(\)\}\{@render mdSafety\(\)\}\{@render mdNotes\(\)\}/);
  assert.match(edit, /\{@render iosPlace\(\)\}\{@render iosPhotos\(\)\}\{@render iosOrganisation\(\)\}\{@render iosMemories\(\)\}\{@render iosOnSite\(\)\}\{@render iosSafety\(\)\}\{@render iosNotes\(\)\}/);
  // The × (iPad: « Annuler ») stays in the pane's bar and goes through the leave guard.
  assert.match(src('components/ProfileFrame.svelte'), /\.bc-trip-edit--pane-close[,)]/);
  assert.match(edit, /<LeaveGuard bind:this=\{guard\} noun="trip"/);
  assert.equal((edit.match(/onclick=\{\(e\) => \(e\.preventDefault\(\), guard\?\.attempt\(\)\)\}/g) ?? []).length, 2);
  assert.ok(has(fr, 'leave.text.trip') && has(en, 'leave.text.trip'));
});

test('task 530: « J’y retournerais » shows a thumb up, and is a toggle button (aria-pressed) in editing', () => {
  const edit = src('pages/TripEdit.svelte');
  assert.doesNotMatch(edit, /SwitchField/);
  // Android and desktop: the pill with the words; iPhone and iPad: a round button named by the words.
  assert.match(edit, /<button type="button" class="bc-trip-edit--return" aria-pressed=\{wouldReturn\} onclick=\{\(\) => \(wouldReturn = !wouldReturn\)\}>\s*<Icon name="thumbUp" size=\{20\} \/>\{t\('trips\.wouldReturn'\)\}/);
  assert.match(edit, /<button type="button" class="bc-trip-edit--return-round" aria-pressed=\{wouldReturn\} aria-label=\{t\('trips\.wouldReturn'\)\}/);
  const pill = edit.match(/\.bc-trip-edit--return \{[^]*?\n {4}\}/)?.[0] ?? '';
  assert.match(pill, /height: 40px;/);
  assert.match(pill, /background: var\(--bc-trip-return-container\);/);
  assert.match(edit.match(/\.bc-trip-edit--return-round \{[^]*?\n {4}\}/)?.[0] ?? '', /width: 36px;\s*height: 36px;/);
  // The colours, light and dark.
  const theme = src('theme.css');
  assert.match(theme, /--bc-trip-return: #1D6B63;\n(.*\n)?\s*--bc-trip-return-container: #DDF0EE;\n\s*--bc-trip-return-off-line: #75787C;\n\s*--bc-trip-return-off-text: #4B4A47;/);
  assert.match(theme, /--bc-trip-return: #7FCFC4;\n\s*--bc-trip-return-container: #1C3A37;/);
});

test('task 643: the trip screen ends the rating row with the « J’y retournerais » toggle, saved at once and undoable; filled thumb when on', () => {
  const trip = src('pages/Trip.svelte');
  // The toggle itself, always on the row (no condition on wouldReturn), as in the edit form.
  assert.match(trip, /<div class="bc-trip--row bc-trip--row-note">[^]*?<button type="button" class="bc-trip--return" aria-pressed=\{!!file\?\.wouldReturn\} onclick=\{\(\) => setReturn\(!file\?\.wouldReturn\)\}>\s*<Icon name="thumbUp" size=\{20\} \/>\{t\('trips\.wouldReturn'\)\}/);
  assert.doesNotMatch(trip, /\{#if file\.rating \|\| file\.wouldReturn\}/);
  // Saved through the trip's file, with « Annuler » putting the former state back.
  assert.match(trip, /saveTrip\(\{ id: file\?\.id \?\? null, trip: [^]*?fields: \{ \.\.\.\(file \?\? \{\}\), wouldReturn: to \} \}\)/);
  // Souvenirs always shows, even on a trip with no souvenir and no Benthic file yet (Christian, 21 December 2026).
  assert.match(trip, /\{#snippet memoriesCard\(\)\}[^]*?\{#if trip \|\| file\}\s*<section class="bc-trip--section bc-trip--o4">/);
  assert.match(trip, /onAction: \(\) => setReturn\(!to, true\)/);
  const pill = trip.match(/\.bc-trip--return \{[^]*?\n {4}\}/)?.[0] ?? '';
  assert.match(pill, /height: 40px;/);
  assert.match(pill, /border: 1px solid var\(--bc-trip-return-off-line\);/);
  assert.match(pill, /color: var\(--bc-trip-return-off-text\);/);
  assert.match(pill, /background: var\(--bc-trip-return-container\);/);
  assert.match(pill, /fill: currentColor;/);
  assert.match(trip, /:global\(\.bc-trip--ios\) \.bc-trip--return \{\s*height: 36px;/);
  // The edit form: the thumb filled when on, in the pill and the round button.
  const edit = src('pages/TripEdit.svelte');
  for (const cls of ['bc-trip-edit--return', 'bc-trip-edit--return-round']) {
    const rule = edit.match(new RegExp(`\\.${cls} \\{[^]*?\\n {4}\\}`))?.[0] ?? '';
    assert.match(rule, /&\[aria-pressed='true'\] \{[^]*?fill: currentColor;/, cls);
  }
  for (const l of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const j = JSON.parse(src(`i18n/${l}.json`));
    assert.ok(j.trips.returnOn && j.trips.returnOff, l);
  }
});

// Christian's decisions of 7 December 2026 on the differences left by task 530: the editing screen follows its boards.
test('task 530, follow-up: stars, dates, contact hint, iOS bar and chips as the boards draw them', () => {
  const edit = src('pages/TripEdit.svelte');
  // Stars: 32 px, 36 px apart on Android and the desktop; 26 px, 28 px apart on iOS.
  assert.match(edit, /<StarsInput value=\{rating\} label=\{t\('trips\.rating'\)\} onchange=\{\(v\) => \(rating = v\)\} size=\{32\} step=\{36\} \/>/);
  assert.match(edit, /<StarsInput value=\{rating\} label=\{t\('trips\.rating'\)\} onchange=\{\(v\) => \(rating = v\)\} size=\{26\} step=\{28\} \/>/);
  assert.match(src('components/StarsInput.svelte'), /width: var\(--bc-stars-step\);/);
  // Arrival and departure: 2026-03-11, no calendar icon.
  // (Every date field of the form, « Nouveau voyage »'s included since task 610.)
  assert.equal((edit.match(/<DateField [^>]*\bplain\b/g) ?? []).length, (edit.match(/<DateField /g) ?? []).length);
  assert.match(src('components/DateField.svelte'), /value \? \(plain \? value : formatFieldDate\(value\)\) : placeholder/);
  assert.match(src('components/ButtonField.svelte'), /\{#if !bare\}<span class="bc-button-field--arrow">/);
  assert.match(edit, /<span class="bc-trip-edit--ios-input">\{value\}<\/span>/);
  // « Site Web ou contact »: the label above, the hint inside the field; « courriel » in French.
  assert.match(edit, /<TextField label=\{t\('trips\.edit\.contact'\)\} bind:value=\{centreContact\} placeholder=\{t\('trips\.edit\.contactHint'\)\} \/>/);
  assert.match(src('components/TextField.svelte'), /const floated = \$derived\(focused \|\| !!value \|\| !!placeholder\);/);
  assert.equal(fr.trips.edit.contactHint, 'Site Web, courriel ou téléphone');
  assert.equal(fr.trips.edit.contactHintIos, 'Site Web, courriel, téléphone');
  assert.ok(has(en, 'trips.edit.contactHintIos'));
  // iPhone and iPad: a flat bar, plain blue words, a line under it.
  assert.match(edit, /:global\(html\.ios \.bc-trip-edit--sheet > \.navbar \.navbar-bg\) \{\s*background: var\(--bc-ios-bar\);\s*border-bottom: 0\.5px solid var\(--bc-separator\);/);
  assert.match(edit, /:global\(html\.ios \.bc-trip-edit--sheet > \.navbar :is\(\.left, \.right\)\) \{\s*background: none;\s*box-shadow: none;/);
  // iOS chips: no ×; a tap offers « Retirer » in an action sheet.
  assert.match(edit, /\{#if ios\}\s*<!--[^>]*-->\s*<button type="button" class="bc-trip-edit--chip" aria-haspopup="menu" onclick=\{\(\) => askRemoveChip\(which, c\)\}>\{c\}<\/button>/);
  assert.match(edit, /confirmActionSheet\(\{ text: c, action: t\('trips\.edit\.remove', \{ name: c \}\), onConfirm: \(\) => removeChip\(which, c\) \}\)/);
});

test('task 530, follow-up: the iPad profile list and the pane titles at the boards’ height', () => {
  const nav = src('components/ProfileNav.svelte');
  assert.match(nav, /class:bc-profile-nav--ipad=\{onIpad\}/);
  assert.match(nav, /\{onIpad \? t\('tabs\.profile'\) : t\('gear\.profile\.home'\)\}/);
  assert.match(nav, /\{#if !onIpad\}<BenthicPlusChip onLight \/>\{\/if\}/);
  assert.match(nav, /\{#if !onIpad\}<h2 class="bc-profile-nav--section">/);
  assert.match(nav, /\.bc-profile-nav--on,\s*\.bc-profile-nav--on:hover \{\s*background: var\(--bc-ipad-profile-on\);/);
  assert.match(nav, /\.bc-profile-nav--head \{[^}]*height: 66px;\s*margin-top: 8px;/);
  // Every profile pane bar (gear editing, the trip's editing…), Android tablet and desktop.
  const frame = src('components/ProfileFrame.svelte');
  assert.match(frame, /:global\(html:not\(\.ios\) \.page:has\(\.bc-pf--bar-main\) > \.navbar\) \{\s*translate: 0 10px;/);
  assert.match(frame, /:global\(html:not\(\.ios\)\) \.bc-pf--padded \{\s*padding-top: calc\(var\(--f7-navbar-height, 56px\) \+ 10px\);/);
});

test('task 592: a wide desktop window shows the list of trips beside the trip and beside its form', () => {
  const list = src('components/TripList.svelte');
  assert.match(list, /\.bc-trips--pane \{\s*flex: none;\s*width: 400px;/);
  assert.match(list, /a\[aria-current\] \{\s*box-shadow: 0 0 0 2px var\(--bc-secondary\);/);
  // The router must not follow a card's link on its own: the form asks before its changes are lost.
  assert.equal((list.match(/class:prevent-router=\{pane\}/g) ?? []).length, 2);
  assert.match(src('lib/layout.svelte.js'), /tripPanesBreakpoint = navWidth \+ 330 \+ 400 \+ 640;/);
  assert.match(src('pages/Trip.svelte'), /\{#if !panes\}<Link back/);
  assert.match(src('pages/TripEdit.svelte'), /onpick=\{pickTrip\}/);
});

test('the trip grid: up to six photos all show; more show five, then « +N » (Christian, 22 December 2026)', () => {
  assert.deepEqual(photoTiles(0), { shown: 0, more: 0 });
  assert.deepEqual(photoTiles(4), { shown: 4, more: 0 });
  assert.deepEqual(photoTiles(6), { shown: 6, more: 0 }, 'exactly six: all six, no « +N »');
  assert.deepEqual(photoTiles(7), { shown: 5, more: 2 });
  assert.deepEqual(photoTiles(20), { shown: 5, more: 15 });
});

test('tasks 644 and 645: the photos in 3 columns (photoTiles), and « Supprimer la photo » in the form, undoable', () => {
  const screen = src('pages/Trip.svelte');
  assert.match(screen, /const tiles = \$derived\(photoTiles\(photos\.length\)\);/);
  assert.match(screen, /photos\.slice\(0, tiles\.shown\)/);
  assert.match(screen, /\{#if tiles\.more\}/);
  assert.match(screen, /\.bc-trip--photos \{\s*display: grid;\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);\s*gap: 8px;/);
  assert.match(screen, /\.bc-trip--photo \{\s*aspect-ratio: 1;/);
  const form = src('pages/TripEdit.svelte');
  assert.match(form, /\.bc-trip-edit--photos \{\s*padding: 0 16px;\s*display: grid;\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  // Only the trip's own photos carry the ×; « Ajouter des photos » comes last.
  assert.match(form, /\{#each ownPhotos as p \(p\.hash\)\}\s*<span class="bc-trip-edit--photo"><img [^>]*\/><button type="button" class="bc-trip-edit--photo-delete" aria-label=\{t\('trips\.edit\.deletePhoto'\)\} onclick=\{\(\) => deletePhoto\(p\.hash\)\}>/);
  assert.match(form, /\{\/each\}\s*<button type="button" class="bc-trip-edit--photo bc-trip-edit--dashed"/);
  assert.match(form, /showSnackbar\(t\('trips\.edit\.photoDeleted'\), \{\s*action: t\('edit\.undo'\),/);
  // The copy is deleted only when « Annuler » is no longer offered.
  assert.match(form, /onClosed: \(\) => \{\s*if \(!undone\) forgetTripPhoto\(deleted\)/);
  const lib = src('lib/trips.svelte.js');
  assert.match(lib, /export async function deleteTripPhoto\(id, hash\)/);
  assert.match(lib, /export async function restoreTripPhoto\(deleted\)/);
  assert.equal(fr.trips.edit.deletePhoto, 'Supprimer la photo');
  assert.equal(fr.trips.edit.photoDeleted, 'Photo supprimée');
  for (const key of ['trips.edit.deletePhoto', 'trips.edit.photoDeleted', 'trips.edit.photoDeleteFailed']) assert.ok(has(en, key), key);
});

test('tasks 656 and 657: only the newest trip is a large card, its cover 200 px; a missing cover shows the photo icon; the profile counts every trip', () => {
  const list = src('components/TripList.svelte');
  assert.match(list, /\{#if trip\.key === first\}/);
  assert.match(list, /\.bc-trips--cover \{\s*display: block;\s*width: 100%;\s*height: 200px;/);
  assert.match(list, /<Icon name="coverPhoto"/);
  assert.match(src('pages/Trip.svelte'), /bc-trip--cover-icon"><Icon name="coverPhoto"/);
  assert.match(src('pages/TripEdit.svelte'), /fileOnly\}<Icon name="coverPhoto"/);
  for (const p of ['components/ProfileNav.svelte', 'pages/ProfileDiver.svelte']) assert.match(src(p), /tripsLine\(logTrips\(\), tripsState\.files\.filter\(isEmptyTrip\)\.length\)/);
});
