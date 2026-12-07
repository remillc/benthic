// The screens of « Voyages » (task 2026-12-06-523, with 524 and 525): routes, the profile's row, the trip screen's rules that
// the mock-ups fix (the centre row without a chevron, the Android phone cover), the emergency card's trip block, and every
// translation key the screens read present in French and English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tripBlock } from '../../app/src/lib/emergency.js';

const src = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
const fr = JSON.parse(src('i18n/fr.json'));
const en = JSON.parse(src('i18n/en.json'));
const has = (dict, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), dict) !== undefined;

test('routes: the list in the profile, the trip (release: the new screen) and its edit screen', () => {
  const app = src('App.svelte');
  assert.match(app, /path: '\/profile\/trips\/', \.\.\.lazy\(\(\) => import\('\.\/pages\/Trips\.svelte'\)\)/);
  assert.match(app, /path: '\/trips\/:id', \.\.\.\(isRelease \? lazy\(\(\) => import\('\.\/pages\/Trip\.svelte'\)\) : lazy\(\(\) => import\('\.\/pages\/TripAlpha\.svelte'\)\)\)/);
  assert.match(app, /path: '\/trips\/:id\/edit', \.\.\.lazy\(\(\) => import\('\.\/pages\/TripEdit\.svelte'\)\)/);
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
  const files = ['pages/Trip.svelte', 'pages/Trips.svelte', 'pages/TripEdit.svelte', 'components/TripDocTile.svelte', 'components/TripCoverSheet.svelte', 'lib/trip-text.js', 'components/ProfileNav.svelte', 'pages/ProfileDiver.svelte'];
  const keys = new Set();
  for (const f of files) for (const m of src(f).matchAll(/\bt\('([a-zA-Z][\w.]+)'/g)) keys.add(m[1]);
  for (const k of ['trips.kinds.cruise', 'trips.kinds.centre', 'trips.kinds.shore', 'trips.kinds.expedition']) keys.add(k);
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
  assert.match(edit, /<ProfileFrame section="trips" bar="main">/);
  assert.doesNotMatch(edit, /bar="dialog"/);
  // The two columns: cover, Lieu, Photos, Organisation on the left; Souvenirs, Sur place, Sécurité, Notes on the right.
  const wide = edit.slice(edit.indexOf('<div class="bc-trip-edit--wide"'));
  const [left, right] = wide.split('<div class="bc-trip-edit--column">').slice(1, 3);
  for (const s of ['coverBlock', 'mdPlace', 'mdPhotos', 'mdOrganisation', 'iosPlace', 'iosPhotos', 'iosOrganisation']) assert.match(left, new RegExp(`@render ${s}\(\)`));
  for (const s of ['mdMemories', 'mdOnSite', 'mdSafety', 'mdNotes', 'iosMemories', 'iosOnSite', 'iosSafety', 'iosNotes']) assert.match(right, new RegExp(`@render ${s}\(\)`));
  // The phone renders the same sections in one column: every field is on both.
  assert.match(edit, /\{@render mdPlace\(\)\}\{@render mdPhotos\(\)\}\{@render mdOrganisation\(\)\}\{@render mdMemories\(\)\}\{@render mdOnSite\(\)\}\{@render mdSafety\(\)\}\{@render mdNotes\(\)\}/);
  assert.match(edit, /\{@render iosPlace\(\)\}\{@render iosPhotos\(\)\}\{@render iosOrganisation\(\)\}\{@render iosMemories\(\)\}\{@render iosOnSite\(\)\}\{@render iosSafety\(\)\}\{@render iosNotes\(\)\}/);
  // The × (iPad: « Annuler ») stays in the pane's bar and goes through the leave guard.
  assert.match(src('components/ProfileFrame.svelte'), /\.bc-trip-edit--pane-close\)\)\)/);
  assert.match(edit, /<LeaveGuard bind:this=\{guard\} noun="trip"/);
  assert.equal((edit.match(/onclick=\{\(e\) => \(e\.preventDefault\(\), guard\?\.attempt\(\)\)\}/g) ?? []).length, 2);
  assert.ok(has(fr, 'leave.text.trip') && has(en, 'leave.text.trip'));
});

test('task 530: « J’y retournerais » shows a thumb up, and is a toggle button (aria-pressed) in editing', () => {
  assert.match(src('pages/Trip.svelte'), /<span class="bc-trip--return"><Icon name="thumbUp" size=\{18\} \/>\{t\('trips\.wouldReturn'\)\}<\/span>/);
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
