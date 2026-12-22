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

test('the encrypted information, the kits, the undergarment and the trips are rows; the public profile is gone', () => {
  assert.deepEqual(rows('devices'), ['onDevice', 'sync', 'anywhere', 'history', 'encrypted', 'desktopApp', 'media']);
  assert.deepEqual(rows('gear'), ['inventory', 'kits', 'otherGear', 'reminders', 'certifications', 'profile', 'trips', 'gasAnalyses']);
  assert.deepEqual(rows('buddies'), ['validation']);
  for (const key of ['encrypted', 'kits', 'otherGear', 'trips']) assert.match(groups, new RegExp(`\\['${key}', false, false, true\\]`), `${key}: Benthic+ only`);
  assert.doesNotMatch(build, /publicProfile|Profil public|public profile/i);
});

test('the names, French and English', () => {
  for (const text of [
    "encrypted: 'Informations chiffrées de bout en bout'", "kits: 'Kits d’équipement'", "otherGear: 'Sous-vêtement et autre équipement'",
    "profile: 'Fiche d’urgence'", "trips: 'Voyages'", "validation: 'Signature par un buddy de plongée'",
    "encrypted: 'End-to-end encrypted information'", "kits: 'Equipment kits'", "otherGear: 'Undergarment and other equipment'",
    "profile: 'Emergency card'", "trips: 'Trips'", "validation: 'Signed by a dive buddy'",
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

// Christian chose the mock-ups (15 December 2026): each group restarts the stripes, but « Équipement et plongeur »
// and « Compagnons » start on a grey row, as docs/mockups/site-comparer.dc.html and site-m-comparer.dc.html draw them.
test('the striped rows restart after each group heading, on a grey row for the gear and the buddies', () => {
  assert.match(build, /\(\[key, \.\.\.cells\], i\) =>\s*`<tr class="bc-compare-table--row\$\{\(i \+ \(g\.altFirst \? 1 : 0\)\) % 2 \? ' bc-compare-table--alt' : ''\}">/);
  const altFirst = [...groups.matchAll(/key: '(\w+)',\n\s*altFirst: true/g)].map((m) => m[1]);
  assert.deepEqual(altFirst, ['gear', 'buddies']);
});
