// « Correction du lest suggéré » (task 2026-12-18-625): the setting's values, conversions and typed entries.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { correctionAmount, correctionGrams, defaultAmount, parseCorrection, presets } from '../../app/src/lib/weight-correction.js';

const LB = 453.59237;

test('the presets and the default follow the weight unit', () => {
  assert.deepEqual(presets('lbs'), [1, 2, 3, 4]);
  assert.deepEqual(presets('kg'), [0.5, 1, 1.5, 2]);
  assert.equal(defaultAmount('lbs'), 2);
  assert.equal(defaultAmount('kg'), 1);
  // 0, absent or invalid: the default (today's behaviour, 2 lb or 1 kg).
  for (const v of [0, undefined, null, -5, NaN]) {
    assert.equal(correctionAmount(v, 'lbs'), 2);
    assert.equal(correctionAmount(v, 'kg'), 1);
  }
  assert.equal(correctionGrams(0, 'kg'), 1000);
  assert.ok(Math.abs(correctionGrams(0, 'lbs') - 2 * LB) < 1e-9);
});

test('switching lb and kg converts the amount, rounded to 0.5, and keeps what is stored', () => {
  assert.equal(correctionAmount(3 * LB, 'kg'), 1.5);
  assert.equal(correctionAmount(4 * LB, 'kg'), 2);
  assert.equal(correctionAmount(1000, 'lbs'), 2);
  assert.equal(correctionAmount(1500, 'lbs'), 3.5);
  assert.equal(correctionAmount(2.5 * LB, 'lbs'), 2.5);
  // Back in pounds, the same 3 lb: the stored grams never change by being shown.
  assert.equal(correctionAmount(3 * LB, 'lbs'), 3);
  // A small amount never shows as 0.
  assert.equal(correctionAmount(100, 'kg'), 0.5);
});

test('a typed value: greater than 0, a comma or a point, rounded to 0.5; otherwise null (the field reverts)', () => {
  assert.ok(Math.abs(parseCorrection('2.5', 'lbs') - 2.5 * LB) < 1e-9);
  assert.ok(Math.abs(parseCorrection('2,5', 'lbs') - 2.5 * LB) < 1e-9);
  assert.equal(parseCorrection(' 1,5 ', 'kg'), 1500);
  assert.equal(parseCorrection('3', 'kg'), 3000);
  assert.equal(parseCorrection('2.3', 'kg'), 2500);
  for (const bad of ['', ' ', '0', '0.0', '0.2', '-1', 'abc', '2 lb', '1.2.3', '1e3', '500']) assert.equal(parseCorrection(bad, 'lbs'), null, bad);
});

test('the row follows « Types de lest » on every app, for Benthic+ only; the field is a named combobox with its options', async () => {
  const { readFileSync } = await import('node:fs');
  const settings = readFileSync(new URL('../../app/src/pages/Settings.svelte', import.meta.url), 'utf8');
  const weights = settings.indexOf("id: 'weightTypes', label: t('settings.weightTypes.label')");
  const row = settings.indexOf("kind: 'weightCorrection', id: 'weightCorrection'");
  assert.ok(weights > 0 && row > weights && row < settings.indexOf("id: 'defaultCylinder'"), 'right after « Types de lest »');
  // Benthic+ only (Christian, 18 December 2026): the free app never shows the row.
  assert.match(settings.slice(row - 200, row), /\.\.\.\(isSubscriber\(\)\s*\?\s*\[\{\s*$/);
  assert.match(settings, /look=\{ios \? 'ios' : 'android'\}/);
  assert.match(settings, /look="desktop"/);
  assert.match(settings, /setAppSetting\('weightCorrectionGrams', grams\)/);
  const field = readFileSync(new URL('../../app/src/components/WeightCorrectionField.svelte', import.meta.url), 'utf8');
  for (const attr of ['role="combobox"', 'aria-expanded={open}', 'aria-haspopup="listbox"', 'role="listbox"', 'role="option"', 'aria-selected=', 'inputmode="decimal"', 'enterkeyhint="done"'])
    assert.ok(field.includes(attr), attr);
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8')).settings.weightCorrection;
  assert.equal(fr.label, 'Correction du lest suggéré');
  assert.equal(fr.text, 'Après « trop lourd » ou « trop léger »');
  assert.equal(fr.fieldLb, 'Correction du lest suggéré, en livres');
  assert.equal(fr.fieldKg, 'Correction du lest suggéré, en kilogrammes');
});
