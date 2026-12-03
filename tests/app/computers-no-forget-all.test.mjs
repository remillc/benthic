// Task 2026-12-03-480: Réglages › Ordinateurs et téléchargement has no « Oublier l’ordinateur mémorisé » button (the ⋮
// menu of each computer still forgets it) and no « Renommer »: the menu keeps « Oublier cet ordinateur » only, and the
// « Ordinateurs du carnet » row reads « Retirer les doublons ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

test('no forget-all button or row; the ⋮ menu forgets one computer only', () => {
  const settings = read('pages/Settings.svelte');
  assert.ok(!settings.includes('forgetAll'));
  assert.ok(!settings.includes('forget(0)'));
  assert.match(settings, /\$\{item\('forget', t\('settings\.computers\.forgetOne'\)\)\}<\/ul>/);
  assert.ok(!/item\('rename'/.test(settings));
});

test('the subtitle says « Retirer les doublons », nothing about renaming', () => {
  for (const [lang, text] of [['fr', 'Retirer les doublons'], ['en', 'Remove duplicates']]) {
    const j = JSON.parse(read(`i18n/${lang}.json`));
    assert.equal(j.settings.logbookComputers.rowText, text);
    assert.equal('forgetAll' in j.settings.computers, false);
  }
});
