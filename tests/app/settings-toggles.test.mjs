// Christian, 30 November 2026: the switches of Settings are blue when on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the settings pages give their switches the ocean-night blue', () => {
  const css = readFileSync(new URL('../../app/src/theme.css', import.meta.url), 'utf8');
  const rule = css.slice(css.indexOf('.bc-settings,\n.bc-desktop-settings,\n.bc-planner-settings {'));
  assert.match(rule, /--f7-toggle-active-bg-color: var\(--bc-secondary\);/);
  assert.match(rule, /--f7-toggle-active-border-color: var\(--bc-secondary\);/);
  assert.match(rule, /--f7-toggle-active-knob-bg-color: var\(--bc-on-secondary\);/);
});
