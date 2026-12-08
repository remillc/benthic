// Task 2026-12-08-553: the dive share sheet has three options (no « Lien ») and its icons use the tertiary tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the dive share sheet offers no link', () => {
  const sheet = read('app/src/components/ShareSheet.svelte');
  assert.doesNotMatch(sheet, /onlink|linkText|name="link"/);
  assert.doesNotMatch(read('app/src/pages/DiveDetail.svelte'), /onlink=|share\('link'\)/);
  for (const l of ['fr', 'en', 'de', 'es']) assert.equal(JSON.parse(read(`app/src/i18n/${l}.json`)).share.linkText, undefined, l);
});

test('a site is still shared by its link', () => {
  assert.match(read('app/src/pages/SiteSheet.svelte'), /shareLink\(siteLink\(site\.uuid\)/);
});

test('the icon circles use the tertiary container and text, in light and dark', () => {
  const css = read('app/src/theme.css');
  assert.equal((css.match(/--bc-share-circle: var\(--bc-tertiary-container\);/g) ?? []).length, 2);
  assert.equal((css.match(/--bc-share-icon: var\(--bc-tertiary-text\);/g) ?? []).length, 2);
});
