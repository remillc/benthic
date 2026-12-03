// The desktop installer holds every module the main process loads (3 December 2026: the macOS app stopped at start with
// « Cannot find module './media.cjs' », because desktop/package.json listed its files one by one and media.cjs was added
// later). Every local require of the packaged .cjs files must match `build.files`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../../desktop/', import.meta.url);
const files = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8')).build.files;
const packaged = (name) => files.some((f) => f === name || (f === '*.cjs' && /^[^/]+\.cjs$/.test(name)));

test('every .cjs that main.cjs reaches is in the installer', () => {
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    assert.ok(packaged(name), `${name} is not in desktop/package.json build.files`);
    const src = readFileSync(new URL(name, dir), 'utf8');
    for (const [, dep] of src.matchAll(/require\(['"]\.\/([^'"]+)['"]\)/g)) visit(dep.endsWith('.cjs') || dep.endsWith('.json') ? dep : `${dep}.cjs`);
  };
  visit(JSON.parse(readFileSync(new URL('package.json', dir), 'utf8')).main ?? 'main.cjs');
  assert.ok(seen.has('media.cjs'));
  assert.ok(readdirSync(dir).filter((f) => f.endsWith('.cjs')).every(packaged));
});
