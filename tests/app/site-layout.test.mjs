// SPDX-License-Identifier: GPL-2.0
// Every page of the public site has the same width (14 December 2026: the download page was 880 px wide, the others 1280): the
// sides come from .bc-site-section alone, for the header, the footer and each block of a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../site/site.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const build = readFileSync(new URL('../../site/build.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('only .bc-site-section sets the sides of a page (and the full-width feature carousel, task 624)', () => {
  const padded = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => /padding[\w-]*:[^;]*--bc-site-gutter/.test(body)).map(([, selector]) => selector.replace(/\/\*[\s\S]*?\*\//g, '').trim());
  // Task 2026-12-19-624: the carousel is a full-width band whose padding puts its arrows at the page's gutter.
  assert.deepEqual(padded, ['.bc-site-section', '.bc-feature-carousel']);
});

test('<main> has no width of its own', () => {
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/(^|[\s,])main(?![\w-])[^\s,]*\s*(,|$)/.test(selector.trim())) assert.doesNotMatch(body, /max-width|padding/, selector.trim());
});

test('the header, the footer and the blocks of the pages are sections of the layout', () => {
  const blocks = ['site-header', 'site-footer', 'site-plain-header', 'home-hero', 'home-plans', 'bureau-hero', 'bureau-offer', 'compare-hero', 'help-intro', 'help-answers', 'help-contact', 'compat-head', 'compat-list', 'download-systems', 'download-after', 'news', 'fmt', 'legal-head', 'legal-body', 'site-simple'];
  for (const block of blocks) {
    const uses = [...build.matchAll(new RegExp(`class="([^"]*\\bbc-${block})"`, 'g'))];
    assert.ok(uses.length, block);
    for (const [, classes] of uses) assert.match(classes, /^bc-site-section /, block);
  }
});
