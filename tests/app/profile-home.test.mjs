// SPDX-License-Identifier: GPL-2.0
// The profile's home rows (task 2026-12-23-660, profil-accueil-android, ios-profil-accueil, bureau-profil-accueil,
// android-tablette-profil-accueil-paysage, tablette-profil-voyages): « Fiche d'urgence » and « Informations ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
const fr = JSON.parse(read('i18n/fr.json'));
const en = JSON.parse(read('i18n/en.json'));

test('the texts of the mock-ups', () => {
  assert.equal(fr.emergency.entryText, 'Groupe sanguin, contact, assurance. Sans réseau.');
  assert.equal(fr.gear.profile.informationLine, 'Contact d’urgence, date de naissance, groupe sanguin');
  assert.equal(fr.gear.profile.informationLineShort, 'Contact d’urgence, groupe sanguin');
  assert.ok(en.gear.profile.informationLineShort);
});

test('the phone page: an asterisk in a red disc, a heart with a cross on Android, a plain heart on the iPhone', () => {
  const page = read('pages/ProfileDiver.svelte');
  assert.match(page, /bc-profile--emergency-icon"><Icon name="asterisk"/);
  assert.match(page, /Icon name=\{theme\.ios \? "heart" : "heartCross"\}/);
  assert.match(page, /background: var\(--bc-emergency-container\)/);
});

test('the panes of the tablets and the desktop: the short line, a plain heart on the iPad', () => {
  const nav = read('components/ProfileNav.svelte');
  assert.match(nav, /t\('gear\.profile\.informationLineShort'\)/);
  assert.match(nav, /onIpad && e\.id === 'info' \? 'heart' : e\.icon/);
});
