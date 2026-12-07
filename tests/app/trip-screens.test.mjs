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
