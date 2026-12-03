// The iPhone back capsule shows the chevron alone when the title would be cut (task 2026-12-02-479).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { backLabelCompact } from '../../app/src/lib/back-label-fit.js';

test('the label gives way when the title is cut, and comes back only with room for it', () => {
  assert.equal(backLabelCompact({ compact: false, titleCut: false, free: 0, labelWidth: 120 }), false);
  assert.equal(backLabelCompact({ compact: false, titleCut: true, free: -30, labelWidth: 120 }), true);
  // Chevron alone: the label returns once the bar has its width and a little more to spare.
  assert.equal(backLabelCompact({ compact: true, titleCut: false, free: 100, labelWidth: 120 }), true);
  assert.equal(backLabelCompact({ compact: true, titleCut: false, free: 123, labelWidth: 120 }), true);
  assert.equal(backLabelCompact({ compact: true, titleCut: false, free: 124, labelWidth: 120 }), false);
});

test('every labelled back capsule measures its room', () => {
  const source = readFileSync(new URL('../../app/src/components/BackLink.svelte', import.meta.url), 'utf8');
  assert.equal(source.match(/class="bc-back-link--label" use:fitBackLabel/g)?.length, 2);
});
