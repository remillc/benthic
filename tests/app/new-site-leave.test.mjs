// « Nouveau site »: the leave dialog of the ✕ has no « Rester » (Christian, 19 December 2026); editing a site keeps it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');

test('the leave dialog shows « Rester » only when the form allows it', () => {
  const guard = read('components/LeaveGuard.svelte');
  assert.match(guard, /canStay = true/);
  assert.match(guard, /\{#if canStay\}<button type="button" onclick=\{stay\}>\{t\('leave\.stay'\)\}<\/button>\{\/if\}/);
});

test('a new site leaves without « Rester »; an edited site keeps it', () => {
  assert.match(read('pages/SiteEdit.svelte'), /<LeaveGuard .*noun="site".*canStay=\{!!editing\} \/>/);
});
