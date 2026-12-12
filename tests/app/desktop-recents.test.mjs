// The logbook on the desktop start screen, release edition (task 2026-11-16-241; mock-ups
// docs/mockups/bureau-premier-lancement-production-recents*.dc.html). One logbook since 12 December 2026: the card holds
// the logbook of this computer alone, under « Votre carnet ». Which screen shows, what the row says, and the computer
// icon. The screens need Framework7 and Electron: their markup is read from the source, the logic runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startMode, recentRows } from '../../app/src/lib/desktop-recents.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en', 'de', 'es'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

const texts = {
  'desktopLogbooks.mainName': 'Mon carnet',
  'desktopLogbooks.source.device': 'Cet ordinateur',
  'desktopLogbooks.when.openNow': 'ouvert maintenant',
  'desktopLogbooks.when.closedNow': 'fermé à l’instant',
  'desktopLogbooks.when.closedMinutes': 'fermé il y a {n} min',
  'desktopLogbooks.when.closedHours': 'fermé il y a {n} h',
  'desktopLogbooks.when.openedOn': 'ouvert le {date}',
};
const t = (key, params = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => params[k]);
const date = () => '2 nov.';
const NOW = 1_800_000_000_000;
const main = (name, openedAt) => ({ id: 'main', kind: 'main', name, location: '', openedAt });

test('first launch while the logbook was never opened, the logbook card after; nothing decided until the list is read', () => {
  assert.equal(startMode(null), null);
  assert.equal(startMode([]), 'first');
  assert.equal(startMode([main('', 1)]), 'recents');
});

test('the card has one row: the logbook of this computer, its name and when it was last closed or opened', () => {
  assert.deepEqual(recentRows([main('', NOW - 20 * 24 * 3_600_000)], NOW, t, date).map((r) => [r.kind, r.name, r.detail]), [['device', 'Mon carnet', 'Cet ordinateur · ouvert le 2 nov.']]);
  assert.deepEqual(recentRows([main('Club 2024', NOW - 2 * 60_000)], NOW, t, date).map((r) => [r.name, r.detail]), [['Club 2024', 'Cet ordinateur · fermé il y a 2 min']]);
  // An older list from the main process never shows more than the one logbook.
  assert.equal(recentRows([main('a', NOW - 1000), main('b', NOW - 2000)], NOW, t, date).length, 1);
});

test('the texts of the card are in the four languages', () => {
  for (const lang of ['fr', 'en', 'de', 'es']) {
    const r = langs[lang].desktopLogbooks.recents;
    for (const key of ['title', 'orElse', 'otherChoices']) assert.ok(r[key], `${lang} ${key}`);
    for (const gone of ['missingIn', 'missingTitle', 'missingText', 'remove', 'search']) assert.equal(r[gone], undefined, `${lang} ${gone}`);
  }
  assert.equal(langs.fr.desktopLogbooks.recents.title, 'Votre carnet');
  assert.equal(langs.fr.desktopLogbooks.recents.orElse, 'Ou bien');
});

test('the window picks its screen from the list, and the profile is still on the logbook screen', () => {
  const window = read('components/DesktopFirstLaunch.svelte');
  assert.match(window, /startMode\(logbooks\.recentLoaded \? logbooks\.recent : null\)/);
  assert.match(window, /void refreshRecent\(\)/);
  // The activation screen (an access code) plays the opening too, since 5 December 2026.
  assert.match(window, /<ReleaseProfile still=\{mode === 'recents' && !accessMode\}[^>]*\/>/);
  // Task 483: an activation screen (no plan, or nobody signed in) takes the place of the logbook card.
  assert.match(window, /\{#if mode \|\| accessMode\}<FirstLaunchSteps f7router=\{router\} recents=\{mode === 'recents' && !accessMode\} \/>\{\/if\}/);
  assert.match(read('components/ReleaseProfile.svelte'), /bc-release-profile--still/);
});

test('the logbook screen: the card, « Ou bien », three compact neutral choices, the drop line (an import), no demo link', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  const block = steps.slice(steps.indexOf("{#if step === 'start' && recents}"), steps.indexOf("{:else if step === 'start'}"));
  assert.match(block, /bc-first-launch--or/);
  assert.equal((block.match(/<ReleaseChoiceRow compact /g) ?? []).length, 3);
  assert.ok(!/<ReleaseChoiceRow[^>]*\bmain\b/.test(block), 'no filled primary choice');
  assert.match(block, /dropLine/);
  assert.ok(!/demo/i.test(block), 'no demo link');
  assert.match(steps, /\{:else if step === 'start' && recents\}\s*<RecentLogbooks \/>/);
  const row = read('components/ReleaseChoiceRow.svelte');
  assert.match(row, /bc-release-row--compact[\s\S]*padding-block: 10px[\s\S]*width: 40px/);
});

test('the row opens the logbook again in this window; no missing-file dialog is left', () => {
  const list = read('components/RecentLogbooks.svelte');
  assert.match(list, /onclick=\{\(\) => void openRecent\(\)\}/);
  assert.match(list, /<Icon name="desktop"/);
  assert.ok(!/missing|forgetRecent|relocateRecent/.test(list));
  assert.match(list, /cursor: pointer/);
  assert.match(list, /prefers-reduced-motion/);
  const state = read('lib/desktop-logbooks.svelte.js');
  assert.match(state, /bridge\(\)\.logbooks\.open\(\)/);
  assert.ok(!/logbooks\.(exists|forget|relocate)\(/.test(state));
});

test('« Seulement sur cet ordinateur » has the computer-screen icon on the desktop, the phone with a plus on a phone, the tablet icon elsewhere', () => {
  assert.match(read('components/FirstLaunchSteps.svelte'), /const deviceIcon = \$derived\(kind === 'desktop' \? 'desktop' : layout\.narrow \? 'handsetPlus' : 'tablet'\)/);
  assert.match(read('components/Icon.svelte'), /desktop: 'M4 5h16v10H4zM2 19h20'/);
});
