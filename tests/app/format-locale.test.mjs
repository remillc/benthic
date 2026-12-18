// Formats follow the locale: fr-CA times read "10 h 44", the unit labels come from the catalogs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLocale } from '../../app/src/lib/i18n.js';

const at = (locale) => new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 12, 10, 44)));

test('the interface fr-CA forces the fr-CA locale, else the device tag is kept', () => {
  assert.equal(formatLocale('fr-CA', 'fr-FR'), 'fr-CA');
  assert.equal(formatLocale('fr-CA', undefined), 'fr-CA');
  assert.equal(formatLocale('fr', 'fr-FR'), 'fr-FR');
  assert.equal(formatLocale('en', 'en-US'), 'en-US');
  assert.equal(formatLocale('en', undefined), 'en');
});

test('a language other than the device one keeps the region, with the words of the interface language', () => {
  assert.equal(formatLocale('en', 'fr-CA'), 'en-CA');
  assert.equal(formatLocale('en', 'fr-FR'), 'en-FR');
  assert.equal(formatLocale('fr', 'en-US'), 'fr-US');
  assert.equal(formatLocale('en', 'fr'), 'en');
  assert.equal(new Intl.RelativeTimeFormat(formatLocale('en', 'fr-CA'), { numeric: 'auto' }).format(-6, 'day'), '6 days ago');
});

test('a fr-CA time reads "10 h 44", fr-FR "10:44"', () => {
  assert.equal(at(formatLocale('fr-CA', 'fr-FR')).replace(/\s/g, ' '), '10 h 44');
  assert.equal(at('fr-FR'), '10:44');
});

test('the dive detail info grid has no entry, exit or mean depth cell', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../../app/src/pages/DiveDetail.svelte', import.meta.url), 'utf8');
  for (const key of ['detail.entry', 'detail.exit', 'detail.meanDepth']) assert.ok(!source.includes(`t('${key}')`), key);
});

test('Chinese is Simplified, for mainland China, unless the device region says otherwise', () => {
  assert.equal(formatLocale('zh', undefined), 'zh-CN');
  assert.equal(formatLocale('zh', 'zh-CN'), 'zh-CN');
  assert.equal(formatLocale('zh', 'zh-Hans-SG'), 'zh-Hans-SG');
  assert.equal(formatLocale('zh', 'zh-TW'), 'zh-CN');
  assert.equal(formatLocale('zh', 'zh-Hant-HK'), 'zh-CN');
  assert.equal(formatLocale('ja', 'ja-JP'), 'ja-JP');
});
