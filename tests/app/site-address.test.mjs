// The public site's address in the app's language (task 2026-12-08-559).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteUrl } from '../../app/src/lib/site-address.js';
import { purchaseUrl } from '../../app/src/lib/desktop-access.js';

test('the home page follows the language, English for a language the site does not have', () => {
  assert.equal(siteUrl('fr'), 'https://benthicdivelog.app/fr/');
  assert.equal(siteUrl('fr-CA'), 'https://benthicdivelog.app/fr/');
  assert.equal(siteUrl('en'), 'https://benthicdivelog.app/');
  assert.equal(siteUrl('de'), 'https://benthicdivelog.app/de/');
  assert.equal(siteUrl('es'), 'https://benthicdivelog.app/es/');
  assert.equal(siteUrl('ja'), 'https://benthicdivelog.app/ja/');
  assert.equal(siteUrl('it'), 'https://benthicdivelog.app/it/');
  assert.equal(siteUrl('ko'), 'https://benthicdivelog.app/ko/');
  assert.equal(siteUrl('zh'), 'https://benthicdivelog.app/zh/');
  assert.equal(siteUrl('zh-CN', 'help'), 'https://benthicdivelog.app/zh/help');
  assert.equal(siteUrl('pt-BR'), 'https://benthicdivelog.app/');
});

test('the Benthic Desktop page follows the language', () => {
  assert.equal(purchaseUrl(undefined, 'fr'), 'https://benthicdivelog.app/fr/bureau');
  assert.equal(purchaseUrl(undefined, 'fr-CA'), 'https://benthicdivelog.app/fr/bureau');
  assert.equal(purchaseUrl(undefined, 'en'), 'https://benthicdivelog.app/desktop');
  assert.equal(purchaseUrl(undefined, 'de'), 'https://benthicdivelog.app/de/desktop');
  assert.equal(purchaseUrl(undefined, 'es'), 'https://benthicdivelog.app/es/escritorio');
  assert.equal(purchaseUrl(undefined, 'it'), 'https://benthicdivelog.app/it/desktop');
  assert.equal(purchaseUrl(undefined, 'ja'), 'https://benthicdivelog.app/ja/desktop');
  assert.equal(purchaseUrl('https://pay.example/x', 'fr'), 'https://pay.example/x');
});
