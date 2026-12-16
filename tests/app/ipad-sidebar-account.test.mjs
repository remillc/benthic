// Task 2026-11-30-463: the iPad sidebar ends with the account row, Réglages and À propos (no Subsurface line); the row
// opens the account popover (the iPhone's content without Réglages and À propos); « Gérer le compte » opens a centred
// two-column sheet with « OK ». The iPhone's « Compte » sheet keeps its OK, Réglages and À propos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');
const fr = JSON.parse(read('i18n/fr.json'));
const en = JSON.parse(read('i18n/en.json'));

test('the iPad sidebar: the sections, then the account row, Réglages and À propos, and no sync line', () => {
  const rail = read('components/NavRail.svelte');
  const ipad = rail.slice(rail.indexOf('{:else}\n  <NavRailAccount />'));
  assert.match(ipad, /<NavRailAccount \/>[\s\S]*href="#settings"[\s\S]*href="#about"/);
  assert.doesNotMatch(rail, /SyncStatus/);
  assert.doesNotMatch(rail, /href="#account"/);
  // Profil's overdue count at the end of its row.
  assert.match(rail, /section === 'profile' && ios\}<NavBadge inline \/>/);
  // Réglages and À propos lit while they show.
  assert.match(rail, /current === 'settings'/);
  assert.match(rail, /current === 'about'/);
});

test('the account row opens the account popover and shows the e-mail and the sync state', () => {
  const row = read('components/NavRailAccount.svelte');
  assert.match(row, /onclick=\{\(\) => \(navigation\.accountOpen = true\)\}/);
  assert.match(row, /sync\.syncedAgo/);
  assert.doesNotMatch(row, /sync\.cloud/);
});

test('the account avatar toggles the menu: a second click closes it (the desktop sheet ignores pointerdowns on the avatar)', () => {
  assert.match(read('components/AccountAvatar.svelte'), /onclick=\{\(\) => \(navigation\.accountOpen = !navigation\.accountOpen\)\}/);
  assert.match(read('components/DesktopAccountSheet.svelte'), /!target\.closest\('\.bc-account-avatar'\)/);
});

test('iPad: the account content in a popover, without OK, Réglages and À propos; the iPhone keeps its sheet', () => {
  const sheet = read('components/AccountSheet.svelte');
  assert.match(sheet, /\{#if ios && layout\.rail\}\s*<!--[^>]*-->\s*<Popover[\s\S]*\{@render iosBody\(true\)\}/);
  assert.match(sheet, /\{#if ios\}\s*\{@render iosBody\(false\)\}/);
  assert.match(sheet, /\{#if !popover\}<button type="button" class="bc-account-sheet--ios-ok"/);
  assert.match(sheet, /\{#if !popover\}\s*<div class="bc-account-sheet--ios-group">\s*<button type="button" class="bc-account-sheet--ios-row" data-row="settings"/);
  // The popover and the iPhone sheet (ios-compte-abonne.dc.html, 5 December 2026) read « Cloud · N plongées » for a logbook
  // on the Benthic server.
  assert.ok(sheet.includes("logbook.email && logbook.mode === 'git' && logbook.benthicPlus ? t('menu.cloudDives'"));
  assert.ok(sheet.includes('<span class="bc-account-sheet--line">{iosLine}</span>'));
  const app = read('App.svelte');
  assert.match(app, /\{:else if bottomNav\(\) \|\| layout\.rail\}<AccountSheet \/>/);
});

test('« Gérer le compte » on iPad: a centred sheet with OK, in grouped lists', () => {
  const dialog = read('components/AccountManageDialog.svelte');
  assert.match(dialog, /bc-account-manage-dialog--ok/);
  assert.match(dialog, /<AccountManage columns grouped=\{ipad\}/);
  assert.match(read('components/AccountManage.svelte'), /account\.manage\.renewsBought/);
  for (const strings of [fr, en]) {
    assert.ok(strings.account.manage.renewsBought.includes('{date}') && strings.account.manage.renewsBought.includes('{store}'));
    assert.ok(strings.account.free.deviceIpad);
  }
});
