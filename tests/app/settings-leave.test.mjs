// Christian's report of 9 December 2026 (Android tablet): Réglages › Unités, a unit changed, then Réglages' back arrow left
// the right column empty and the app froze. Back from Réglages returns to where the diver was before opening it
// (lib/navigation.svelte.js, leaveSettings; tests/e2e/navigation.mjs --settings-leave-only plays it).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');
const nav = read('lib/navigation.svelte.js');
const body = (name) => {
  const start = nav.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, name);
  return nav.slice(start, nav.indexOf('\n}\n', start));
};

test("Réglages' overview arrow goes through leaveSettings, not the router's own Back", () => {
  const settings = read('pages/Settings.svelte');
  assert.match(settings, /<Link iconOnly onClick=\{\(\) => void leaveSettings\(f7router\)\}>/);
  // A plain back link on the overview: Framework7's Back from the Account view's list removed the list and its subpage.
  assert.doesNotMatch(settings, /<Link back iconOnly>/);
});

test('leaveSettings closes Réglages in the Account view before it shows the section it was opened over', () => {
  const leave = body('leaveSettings');
  // Elsewhere (a phone) Réglages is a page over the section: one page back through the guard.
  assert.match(leave, /if \(!settingsInPane\(view\)\) \{\s*router\?\.back\(\);\s*return;\s*\}/);
  // The view must not be hidden in the middle of its page change (report 33): closeOverPages is awaited first.
  const close = leave.indexOf('await closeOverPages(view)');
  const show = leave.indexOf('showSection(section)');
  assert.ok(close > 0 && show > close, 'closeOverPages, then showSection');
});

test('the section Réglages was opened over is kept by openOver and dropped when another section is chosen', () => {
  assert.match(nav, /if \(path === '\/settings\/'\) settingsFrom = from !== 'account' \? from : null;/);
  assert.match(nav, /if \(settingsFrom && section !== 'account'\) settingsFrom = null;/);
});

test('the Back key leaving Réglages on a tablet shows the section it was opened over', () => {
  const dispatcher = read('lib/back-button.js');
  assert.match(dispatcher, /const from = settingsReturn\(view\);\s*f7\.tab\.show\(`#view-\$\{from \?\? 'logbook'\}`\);/);
});
