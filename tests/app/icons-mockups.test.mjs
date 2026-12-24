// SPDX-License-Identifier: GPL-2.0
// The icons match the mock-ups (task 2026-11-22-324): the 19 gear types draw what the type board of « Nouvelle pièce »
// draws, and the icons that were reviewed against the canvases keep the drawing of their mock-up.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const mockups = new URL('docs/mockups/', root);

/** A path split into its subpaths (one per M), spaces and commas normalised so « 1.5-.5 » and « 1.5 -.5 » compare equal. */
const norm = (d) => d.replace(/[\s,]+/g, ' ').replace(/ ?([a-zA-Z]) ?/g, '$1').replace(/(\d) (-)/g, '$1$2').trim();
const split = (d) => (d.match(/[Mm][^Mm]*/g) ?? []).map(norm);

/** Every subpath of every <path d> of every mock-up. */
const mockPaths = new Set();
for (const file of readdirSync(mockups).filter((f) => f.endsWith('.html')))
  for (const m of readFileSync(new URL(file, mockups), 'latin1').matchAll(/<path[^>]* d="([^"]+)"/g)) for (const sp of split(m[1])) mockPaths.add(sp);

/** The paths of a component's `paths = { name: 'd', ... }` table. */
function table(source) {
  const body = source.slice(source.indexOf('const paths = {'));
  return Object.fromEntries([...body.matchAll(/^\s*([a-zA-Z0-9]+): '([^']*)',/gm)].map((m) => [m[1], m[2]]));
}

test('the 26 gear types, and the wetsuit, are drawn as the type board of « Nouvelle pièce » draws them (circles and rectangles are written as paths)', () => {
  const gear = table(read('app/src/components/GearIcon.svelte'));
  const types = ['computer', 'regulator', 'suit', 'wetsuit', 'undersuit', 'heatedUndersuit', 'hood', 'rebreather', 'o2Cells', 'bcd', 'light', 'weights', 'ankleWeights', 'mask', 'fins', 'wetGloves', 'dryGloves', 'heatedGloves', 'heatedSocks', 'scooter', 'camera', 'dsmb', 'floatBuoy', 'knife', 'diveKnife', 'compass', 'boots', 'slate', 'snorkel', 'speargun', 'transmitter', 'diver', 'other'];
  assert.deepEqual(Object.keys(gear), types);
  // Task 2026-12-22-652: the five new types are the paths of « Icônes de GearIcon.svelte · Android », copied as they are.
  const icons = readFileSync(new URL('icones-gearicon-svelte.dc.html', mockups), 'utf8');
  for (const type of ['boots', 'slate', 'snorkel', 'speargun', 'transmitter', 'diver']) assert.ok(icons.includes(`<path d="${gear[type]}">`), `${type}: the board's path`);
  // Task 2026-11-30-452: the cylinder piece is no longer a path of the table (the board's stroked drawing): GearIcon draws
  // CylinderIcon, the gas rows' cylinder, filled white with the ink outline.
  const source = read('app/src/components/GearIcon.svelte');
  assert.match(source, /shown === 'cylinder'\}[\s\S]*<CylinderIcon height=\{size\} white \/>/);
  assert.match(read('app/src/components/CylinderIcon.svelte'), /bc-cylinder-icon--white[\s\S]*fill: var\(--bc-surface\)/);
  // The subpaths written as paths in the board are found as they are; the shapes the board draws as <rect> and <circle> are
  // checked by the pieces that are paths.
  const board = readFileSync(new URL('android-tablette-profil-piece-nouvelle-type-paysage.dc.html', mockups), 'latin1');
  // « diveKnife » is the drawing of task 2026-11-23-364 and « wetsuit » that of to-do 225, not the board's: they are not compared.
  // Tasks 429 and 430: the glove, hood, heated and ankle drawings are the board's (the ankle weight's rectangle is written as a path).
  for (const type of ['suit', 'undersuit', 'heatedUndersuit', 'hood', 'heatedGloves', 'heatedSocks', 'wetGloves', 'dryGloves', 'bcd', 'dsmb', 'floatBuoy', 'fins', 'mask', 'knife'])
    for (const sp of split(gear[type]).filter((p) => p.length > 12 && !/ 0 1 0 /.test(p)))
      assert.ok(board.includes(sp.replace(/^M/, 'M').slice(0, 20)) || [...board.matchAll(/ d="([^"]+)"/g)].some((m) => split(m[1]).includes(sp)), `${type}: ${sp}`);
});

// Tasks 2026-11-23-364 and 365: the icons that were reviewed against the canvases one by one (briefcase, wrench, notebook...)
// are Material Symbols Rounded glyphs now, except the ones Material has no faithful equivalent for. tests/app/icon-sets.test.mjs
// checks which keys are symbols and which are Benthic drawings.
test('« notebook » stays the open notebook of its mock-up', () => {
  const icons = table(read('app/src/components/Icon.svelte'));
  for (const sp of split(icons.notebook)) assert.ok(mockPaths.has(sp), `notebook: ${sp}`);
});

test('« Entretien » is a spanner; « Nouveau carnet » a plus and « Importer un carnet… » the tray arrow (task 2026-12-07-535)', () => {
  assert.match(read('app/src/components/ProfileNav.svelte'), /id: 'maintenance', icon: 'wrench'/);
  const page = read('app/src/pages/Logbook.svelte');
  assert.match(page, /<MenuItem icon="plus" text=\{t\('welcomeSteps\.menuNew'\)\}/);
  assert.match(page, /<MenuItem icon="download" text=\{t\('welcomeSteps\.menuImport'\)\}/);
  assert.doesNotMatch(page, /menuOpenOther/);
});

// Task 2026-11-30-453: the ankle weight's leg is stroked and its roll is the one solid part, filled with the stroke colour;
// both subpaths are the mock-ups' (docs/mockups/equipement/tel-ankle-weights-fiche.dc.html).
test('« ankleWeights » is a stroked leg and a solid roll, as its mock-ups draw them; no other icon has a solid part', () => {
  const source = read('app/src/components/GearIcon.svelte');
  const gear = table(source.slice(0, source.indexOf('const solids = {')));
  const solids = Object.fromEntries([...source.slice(source.indexOf('const solids = {')).matchAll(/^\s*([a-zA-Z0-9]+): '([^']*)',/gm)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(solids), ['ankleWeights']);
  const mock = readFileSync(new URL('equipement/tel-ankle-weights-fiche.dc.html', mockups), 'latin1');
  assert.ok(mock.includes(`<path d="${gear.ankleWeights}"></path>`));
  assert.ok(mock.includes(`<path d="${solids.ankleWeights}" style="fill: #1F2124"></path>`));
  assert.match(source, /\.bc-gear-icon--solid \{\s*fill: currentColor;/);
});
