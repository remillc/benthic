// SPDX-License-Identifier: GPL-2.0
// Every link that opens outside the app carries the class « external »: without it, Framework7's router takes the click
// and nothing opens (the desktop's « Acheter Benthic Desktop » did nothing until 5 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = new URL('../../app/src/', import.meta.url);

/** @param {URL} dir @returns {string[]} */
function svelteFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
    return e.isDirectory() ? svelteFiles(p) : e.name.endsWith('.svelte') ? [p.pathname] : [];
  });
}

test('every <a target="_blank"> of the app has the class « external »', () => {
  const missing = [];
  for (const file of [...svelteFiles(new URL('components/', src)), ...svelteFiles(new URL('pages/', src))]) {
    const text = readFileSync(decodeURIComponent(file).replace(/^\/([A-Za-z]:)/, '$1'), 'utf8');
    for (const m of text.matchAll(/<a\b[^>]*>/gs)) {
      const tag = m[0];
      if (/target="_blank"/.test(tag) && !/class="[^"]*\bexternal\b/.test(tag)) missing.push(`${join(file).split(/[\\/]/).pop()}: ${tag.slice(0, 90)}`);
    }
  }
  assert.deepEqual(missing, []);
});
