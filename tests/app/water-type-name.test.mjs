// Feedback #19: an empty or unknown water type asks for no missing text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waterTypeName, WATER_TYPES } from '../../app/src/lib/tools.js';

test('waterTypeName names the four water types and nothing else', () => {
  for (const w of WATER_TYPES) assert.ok(waterTypeName(w.id).length > 0, w.id);
  assert.equal(waterTypeName(''), '');
  assert.equal(waterTypeName('lake'), '');
});
