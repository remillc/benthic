// SPDX-License-Identifier: GPL-2.0
// Google Analytics is on the public site only, behind the visitor's choice (task 2026-12-14-602). What the script does in a
// browser is checked by tests/visual/site-consent.mjs; here, what must never be lost in the sources.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(new URL(path, root), 'utf8');
const GOOGLE = /googletagmanager|google-analytics|gtag\(|G-YLDTTJQ5FG/;

test('nothing of Google Analytics is in the app', () => {
  for (const folder of ['app/src', 'app/public', 'desktop']) {
    const files = readdirSync(new URL(`${folder}/`, root), { recursive: true }).map(String).filter((f) => /\.(js|cjs|mjs|svelte|html)$/.test(f) && !/node_modules|[\\/]?(dist|www|host)[\\/]/.test(f));
    assert.ok(files.length, folder);
    for (const f of files) assert.doesNotMatch(read(`${folder}/${f.replace(/\\/g, '/')}`), GOOGLE, f);
  }
});

test('the site loads it from site/analytics.js alone, which knows ?no-analytics', () => {
  assert.doesNotMatch(read('site/build.mjs'), GOOGLE);
  const script = read('site/analytics.js');
  assert.match(script, /has\('no-analytics'\)/);
  assert.match(script, /if \(off \|\| !measured \|\| location\.hostname !== HOST\) return;/);
});

test('the privacy policy says it is on the website only', () => {
  assert.match(read('app/public/privacy/fr.html'), /seulement le site benthicdivelog\.app, pas l'application/);
  assert.match(read('app/public/privacy/en.html'), /the website benthicdivelog\.app only, not the app/);
});

test('a link of the app opened without the app keeps its address: Cloudflare Pages redirects an address in .html', () => {
  assert.match(read('site/build.mjs'), /`\$\{p\} \/open 200`/);
});
