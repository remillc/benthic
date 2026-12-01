import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../app/src/pages/Plans.svelte', import.meta.url), 'utf8');

// 1 December 2026: a plan saved on another device reached the phone through the sync, but the open list of planned dives
// showed it only after being left and reopened. The list now reads the plans again when a sync replaces the logbook.
test('the list of planned dives reloads when a sync replaces the logbook', () => {
  assert.match(src, /\$effect\(\(\) => \{\s*const dives = logbook\.dives;/);
  assert.match(src, /seenDives !== dives && plans !== null\) void load\(\)/);
  assert.match(src, /onPageBeforeIn=\{load\}/, 'opening the page still reads the plans');
});
