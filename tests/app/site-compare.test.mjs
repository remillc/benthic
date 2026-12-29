// SPDX-License-Identifier: GPL-2.0
// The public site's comparison table (tasks 2026-12-06-518 and 527; mock-ups docs/mockups/site-comparer.dc.html,
// site-m-comparer.dc.html): the rows of the Benthic+ feature list, read from site/build.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const build = readFileSync(new URL('../../site/build.mjs', import.meta.url), 'utf8');
const groups = build.slice(build.indexOf('const COMPARE_GROUPS = ['), build.indexOf('\n];', build.indexOf('const COMPARE_GROUPS = [')));
/** The row keys of one group, in order. @param {string} key */
const rows = (key) => {
  const body = groups.slice(groups.indexOf(`key: '${key}'`));
  return [...body.slice(0, body.indexOf('],\n  },')).matchAll(/^\s*\['([a-zA-Z]+)',/gm)].map((m) => m[1]);
};

test('the encrypted information, the kits and the undergarment are rows; the public profile and the trips row are gone', () => {
  assert.deepEqual(rows('devices'), ['onDevice', 'sync', 'anywhere', 'history', 'encrypted', 'desktopApp', 'media']);
  assert.deepEqual(rows('gear'), ['inventory', 'kits', 'otherGear', 'reminders', 'diverProfile', 'certifications', 'profile', 'gasAnalyses']);
  assert.deepEqual(rows('buddies'), ['validation']);
  for (const key of ['encrypted', 'kits', 'otherGear']) assert.match(groups, new RegExp(`\\['${key}', false, false, true\\]`), `${key}: Benthic+ only`);
  assert.doesNotMatch(build, /publicProfile|Profil public|public profile/i);
  // Task 690: the « Fiche de voyage complète » row of the logbook replaces the trips row (not in the mock-ups).
  assert.doesNotMatch(groups, /\['trips',/);
});

test('the names, French and English', () => {
  for (const text of [
    "encrypted: 'Informations chiffrées de bout en bout'", "kits: 'Kits d’équipement'", "otherGear: 'Sous-vêtement et autre équipement'",
    "profile: 'Fiche d’urgence'", "validation: 'Signature par un buddy de plongée'",
    "encrypted: 'End-to-end encrypted information'", "kits: 'Equipment kits'", "otherGear: 'Undergarment and other equipment'",
    "profile: 'Emergency card'", "validation: 'Signed by a dive buddy'",
  ]) assert.ok(build.includes(text), text);
});

// Task 2026-12-14-599: a Benthic Desktop buyer saves the logbook where they want; a git repository keeps its versions.
test('the logbook saved anywhere is Benthic Desktop only, and its history comes with a git repository', () => {
  assert.match(groups, /\['anywhere', false, true, false\]/);
  assert.match(groups, /\['history', false, 'withGit', true\]/);
  assert.equal(build.match(/^ {10}anywhere: '/gm)?.length, 8, 'one name per language (en, fr, de, es, ja, it, ko, zh)');
  assert.equal(build.match(/withGit: '/g)?.length, 8, 'one cell text per language');
});

// The desktop app links to this anchor (« Où trouver cette adresse ? »): it never changes.
test('the Help page has the section #webdav in every language', () => {
  assert.match(build, /const HELP_WEBDAV = 'webdav';/);
  assert.match(build, /id="\$\{HELP_WEBDAV\}"/);
  assert.equal(build.match(/^ {8}webdav: \{/gm)?.length, 8);
});

// Task 2026-12-29-690: each group restarts the stripes on a plain row, as docs/mockups/site-comparer.dc.html and
// site-m-comparer.dc.html draw them (the grey first rows of 15 December 2026 are gone).
test('the striped rows restart after each group heading, on a plain row', () => {
  assert.match(build, /\(\[key, \.\.\.cells\], i\) =>\s*`<tr class="bc-compare-table--row\$\{i % 2 \? ' bc-compare-table--alt' : ''\}">/);
  assert.doesNotMatch(groups, /altFirst/);
});

// Task 2026-12-29-690: the trip page, the species, the merge of noted dives, the gas tools and the diver profile.
test('the rows of task 690, in every language, with their offers', () => {
  assert.deepEqual(rows('logbook'), ['logbook', 'tripSheet', 'species', 'download', 'import', 'health', 'merge', 'export', 'gauge']);
  assert.deepEqual(rows('plan'), ['planner', 'gasTools', 'statistics']);
  for (const key of ['tripSheet', 'species', 'diverProfile']) assert.match(groups, new RegExp(`\\['${key}', false, false, true\\]`), `${key}: Benthic+ only`);
  assert.match(groups, /\['merge', true, true, true\]/);
  assert.match(groups, /\['gasTools', true, true, true\]/);
  for (const key of ['tripSheet', 'species', 'merge', 'diverProfile', 'gasTools']) assert.equal(build.match(new RegExp(`^ {10}${key}: ['\`]`, 'gm'))?.length, 8, key);
  assert.equal(build.match(/^ {10}species: `[^`]*\$\{SPECIES_COUNT\.toLocaleString\('[a-z]{2}-[A-Z]{2}'\)\}/gm)?.length, 8, 'the species count comes from the build');
  for (const text of [
    "tripSheet: 'Fiche de voyage complète : couverture, centre de plongée, documents, souvenirs'",
    "merge: 'Fusion des plongées notées à la main avec les plongées téléchargées'",
    "gasTools: 'Outils de gaz : EAD, MOD, meilleur mélange, mélangeur, désaturation et attente avant l’avion'",
    "diverProfile: 'Profil du plongeur'",
  ]) assert.ok(build.includes(text), text);
  assert.doesNotMatch(groups, /offline/i, 'no offline maps');
});

// Task 2026-12-22-648 (and 649): « Benthic+ à vie », 49.99 USD once, beside the yearly price; the Conditions and the
// Help page say what it is, with the 90-day notice before any end of the service.
const LANGS = ['en', 'fr', 'de', 'es', 'ja', 'it', 'ko', 'zh'];
const NAMES = { en: 'Benthic+ for life', fr: 'Benthic+ à vie', de: 'Benthic+ auf Lebenszeit', es: 'Benthic+ de por vida', ja: 'Benthic+ 永久版', it: 'Benthic+ a vita', ko: 'Benthic+ 평생 이용권', zh: 'Benthic+ 终身版' };

test('the lifetime line sits under the Benthic+ price on the home page and on the comparison page, in every language', () => {
  const lines = [...build.matchAll(/plusLife: '([^']+)'/g)].map((m) => m[1]);
  assert.equal(lines.length, 8);
  for (const line of lines) assert.match(line, /49[.,]99/);
  assert.ok(lines.includes('ou 49,99\u00a0$\u00a0US une fois, à vie'));
  assert.ok(lines.includes('or $49.99\u00a0US once, for life'));
  assert.match(build, /<p class="bc-plan-card--price"><strong>\$\{l\.price\.plus\}<\/strong> <span>\$\{l\.price\.plusPer\}<\/span><\/p>\n\s*<p class="bc-plan-card--life">\$\{l\.price\.plusLife\}<\/p>/);
  assert.match(build, /<span class="bc-compare-plan--price"><strong>\$\{l\.price\.plus\}<\/strong> <span>\$\{l\.price\.plusPer\}<\/span><\/span>\n\s*<span class="bc-compare-plan--life">\$\{l\.price\.plusLife\}<\/span>/);
});

test('the Benthic+ terms have the section #benthic-plus-a-vie, with the 90-day notice, in every language', () => {
  for (const lang of LANGS) {
    const terms = readFileSync(new URL(`../../app/public/terms/${lang}.html`, import.meta.url), 'utf8');
    assert.ok(terms.includes(`<h2 id="benthic-plus-a-vie">${NAMES[lang]}</h2>`), lang);
    assert.match(terms.slice(terms.indexOf('benthic-plus-a-vie')), /90/, `${lang}: the notice`);
  }
  assert.match(readFileSync(new URL('../../app/public/terms/fr.html', import.meta.url), 'utf8'), /Si le service devait un jour s'arrêter, nous vous préviendrons au moins 90 jours à l'avance, pour que vous puissiez exporter votre carnet et vos données\./);
  // The site keeps a heading's own id, so the anchor is the same in every language.
  assert.ok(build.includes('let id = own || slugify('));
});

test('the Help page explains Benthic+ for life in every language', () => {
  for (const name of Object.values(NAMES)) assert.ok(build.includes(name), name);
  assert.ok(build.includes("['Que veut dire « Benthic+ à vie » ?', 'Un seul paiement de 49,99"));
  assert.ok(build.includes("['What does “Benthic+ for life” mean?', 'A single payment of $49.99"));
});

test('Benthic Desktop\'s questions link to the comparison page in every language', () => {
  assert.equal(build.match(/\$\{compare\('Benthic\+'\)\}/g)?.length, 8);
  assert.ok(build.includes("téléphone compris, et offre plus de fonctions. ${compare('Comparer les offres')}"));
  assert.match(build, /\(\/\*\* @type \{string\} \*\/ text\) => `<a href="\$\{href\(lang, 'compare'\)\}">\$\{text\}<\/a>`/);
});
