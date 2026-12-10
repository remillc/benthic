// A browser's added extension (Safari: « carnet-exemple.uddf.xml ») is dropped with the format's own (10 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameFromFile } from '../../app/src/lib/logbook-name.js';

test('the logbook name drops every data extension at the end', () => {
  assert.equal(nameFromFile('carnet-exemple.uddf.xml', 'Carnet'), 'carnet-exemple');
  assert.equal(nameFromFile('Mon carnet.ssrf', 'Carnet'), 'Mon carnet');
  assert.equal(nameFromFile('plongées 2024.v2.ssrf', 'Carnet'), 'plongées 2024.v2');
  assert.equal(nameFromFile('.xml', 'Carnet'), 'Carnet');
});
