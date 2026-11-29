// To-do 243: the brands suggested for a regulator; the field still takes any text.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGULATOR_BRANDS, brandSuggestions } from '../../app/src/lib/gear-brands.js';

test('a regulator is offered the makers of regulators, once each', () => {
  const list = brandSuggestions('regulator', []);
  assert.deepEqual(list, REGULATOR_BRANDS);
  for (const brand of ['Apeks', 'Aqua Lung', 'Atomic Aquatics', 'Scubapro', 'Mares', 'Cressi', 'Oceanic', 'Poseidon', 'Hollis', 'Tusa', 'Sherwood', 'Zeagle', 'XS Scuba', 'Halcyon', 'Dive Rite', 'Beuchat', 'Seac', 'Subgear', 'Tecline']) assert.ok(list.includes(brand), brand);
  assert.equal(new Set(list.map((b) => b.toLowerCase())).size, list.length);
});

test('the brands the diver typed on other regulators follow the list; a spelling the list has is not repeated', () => {
  const list = brandSuggestions('regulator', [
    { type: 'regulator', brand: 'ScubaPro' },
    { type: 'regulator', brand: 'Petit atelier' },
    { type: 'regulator', brand: 'petit atelier ' },
    { type: 'mask', brand: 'Cressi sub' },
    { type: 'regulator' },
  ]);
  assert.deepEqual(list, [...REGULATOR_BRANDS, 'Petit atelier']);
});

test('the other types have no list: their brand stays a free text', () => {
  assert.deepEqual(brandSuggestions('mask', [{ type: 'mask', brand: 'Cressi' }]), []);
});

test('the field of a regulator is a combo field that accepts any text', () => {
  const source = fs.readFileSync(new URL('../../app/src/pages/ProfilePieceEdit.svelte', import.meta.url), 'utf8');
  assert.match(source, /\{:else if brandOptions\.length\}\s*<ComboField label=\{t\('gear\.pieceEdit\.brand'\)\} bind:value=\{brand\} options=\{brandOptions\}/);
});
