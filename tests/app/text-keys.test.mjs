// SPDX-License-Identifier: GPL-2.0
// Every text the app asks for by a whole key (t('a.b.c')) exists in French, English, German and Spanish. A missing one shows its
// key on the screen and warns « Missing text » (13 December 2026: the button of the iPhone's access request notification).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const src = new URL('../../app/src/', import.meta.url);
const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(svelte|js)$/.test(f) && !/i18n[\\/]/.test(f));
/** A count picks the form at run time: `key.one`, `key.other`. */
const has = (/** @type {any} */ texts, /** @type {string} */ key) => key.split('.').reduce((o, part) => o?.[part], texts) !== undefined;

test('every whole text key used in the app exists in each language', () => {
  const used = new Map();
  for (const file of files) {
    const text = readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8');
    for (const call of text.matchAll(/(?<![\w.$])t\(([^()]*)/g)) {
      // The key, or both keys of a condition: t(a ? 'x.y' : 'x.z').
      const first = call[1].split(/,(?![^{]*\})/)[0];
      for (const m of first.matchAll(/(?:^|[?:]\s*)'([a-z]\w*(?:\.\w+)+)'/g)) if (!used.has(m[1])) used.set(m[1], file);
    }
  }
  assert.ok(used.size > 1000, `only ${used.size} keys read`);
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const texts = JSON.parse(readFileSync(new URL(`i18n/${lang}.json`, src), 'utf8'));
    assert.deepEqual([...used].filter(([key]) => !has(texts, key)).map(([key, file]) => `${key} (${file})`), [], lang);
  }
});

test('every family read with tValue has its fallback in each language', () => {
  const used = new Map();
  for (const file of files) {
    const text = readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8');
    for (const m of text.matchAll(/(?<![\w.$])tValue\(\s*'([a-z]\w*(?:\.\w+)*)'\s*,[^,()]*(?:\([^()]*\))?[^,()]*(?:,\s*'([\w-]+)')?/g)) {
      used.set(m[2] ? `${m[1]}.${m[2]}` : m[1], file);
    }
  }
  assert.ok(used.size > 10, `only ${used.size} families read`);
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const texts = JSON.parse(readFileSync(new URL(`i18n/${lang}.json`, src), 'utf8'));
    assert.deepEqual([...used].filter(([key]) => !has(texts, key)).map(([key, file]) => `${key} (${file})`), [], lang);
  }
});

test('the planner names its water type from the first render', () => {
  for (const file of ['pages/Planner.svelte', 'components/DesktopPlanner.svelte']) {
    assert.match(readFileSync(new URL(file, src), 'utf8'), /let water = \$state\(waterTypeOfSalinity\(planner\.salinity\)\);/, file);
  }
});
