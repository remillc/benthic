// The open specification of the .benthic file (task 2026-12-06-519, docs/benthic-format.md): the README of every archive
// gives its address, the document names the format version the code writes, and the JSON Schemas are valid JSON with one
// definition per file the export writes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EXPORT_FORMAT, FORMAT_SPEC_URL } from '../../app/src/lib/full-export.js';
import { SUPPORTED_FORMAT } from '../../app/src/lib/benthic-import.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the specification URL is the file of this repository on main', () => {
  assert.equal(FORMAT_SPEC_URL, 'https://github.com/remillc/benthic/blob/main/docs/benthic-format.md');
});

test('the specification states the format version the export writes and the import reads', () => {
  assert.equal(SUPPORTED_FORMAT, EXPORT_FORMAT);
  const doc = read('docs/benthic-format.md');
  assert.ok(doc.includes('\nFormat version **' + EXPORT_FORMAT + '**'));
  assert.ok(doc.includes('`EXPORT_FORMAT` in `full-export.js` is **' + EXPORT_FORMAT + '**'));
});

test('the schemas define each JSON file of the archive', () => {
  const schema = JSON.parse(read('docs/benthic-format.schema.json'));
  for (const name of ['manifest', 'gear', 'kit', 'maintenance', 'diveEquipment', 'diver', 'certification', 'settings']) {
    assert.equal(typeof schema.definitions[name], 'object', name);
  }
});
