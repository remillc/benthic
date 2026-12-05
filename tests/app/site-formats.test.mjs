// The public site's « Formats de fichiers » (task 2026-12-05-510): the import list of the compatibility page and its
// count are the app's own list (app/src/lib/import-formats.js), and the Help, Benthic Bureau and comparison pages
// say the same number. Builds the site (site/build.mjs) into build/site, then reads the pages.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FORMAT_COLUMNS, IMPORT_FORMAT_COUNT, formatsOf } from '../../app/src/lib/import-formats.js';

const root = new URL('../../', import.meta.url);
execFileSync(process.execPath, [fileURLToPath(new URL('site/build.mjs', root))], {
  cwd: fileURLToPath(root),
  // Test values of the sandbox, not secrets: without them the build leaves the purchase out.
  env: { ...process.env, PADDLE_CLIENT_TOKEN: 'test_67f7c8cbae886fe5e3a4e36079c', PADDLE_PRICE_ID: 'pri_01m8ya7yvm30f7rm74h6gz6z87' },
  stdio: 'pipe',
});
const page = (/** @type {string} */ p) => readFileSync(new URL(`build/site/${p}`, root), 'utf8');
const text = (/** @type {string} */ html) =>
  html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

const PAGES = {
  en: { compatible: 'compatible-dive-computers.html', help: 'help.html', desktop: 'desktop.html', compare: 'compare.html' },
  fr: { compatible: 'fr/ordinateurs-compatibles.html', help: 'fr/aide.html', desktop: 'fr/bureau.html', compare: 'fr/comparer.html' },
};

for (const [lang, p] of Object.entries(PAGES)) {
  test(`${lang}: the import list of the compatibility page is import-formats.js, column by column`, () => {
    const html = page(p.compatible);
    const card = html.match(/<div class="bc-fmt-card bc-fmt-card--import">([\s\S]*?)<\/div><\/div><\/div>/)?.[1];
    assert.ok(card, 'the import card');
    const columns = [...card.matchAll(/<div class="bc-fmt-col">([\s\S]*?)<\/ul>/g)].map((m) =>
      [...m[1].matchAll(/<li><span>([\s\S]*?)<\/span><span class="bc-fmt-ext">([\s\S]*?)<\/span><\/li>/g)].map((r) => [text(r[1]), text(r[2])]),
    );
    assert.deepEqual(
      columns,
      FORMAT_COLUMNS.map((c) => formatsOf(c).map((f) => [f.name, f.extensions.join(', ')])),
    );
    assert.equal(columns.flat().length, IMPORT_FORMAT_COUNT);
  });

  test(`${lang}: the compatibility page shows the count of import-formats.js`, () => {
    const html = page(p.compatible);
    const heading = html.match(/<div class="bc-fmt-card bc-fmt-card--import"><h3>[\s\S]*?<span>([\s\S]*?)<\/span><\/h3>/)?.[1];
    assert.equal(text(heading ?? ''), `${IMPORT_FORMAT_COUNT} formats`);
    const jump = html.match(/<nav class="bc-compat-jump"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';
    const badges = [...jump.matchAll(/<span>(\d+)<\/span>/g)].map((m) => Number(m[1]));
    assert.equal(badges[1], IMPORT_FORMAT_COUNT, 'the « Formats de fichiers » link');
  });

  test(`${lang}: Help, Benthic Bureau and the comparison say the same number of formats`, () => {
    const count = new RegExp(`\\b${IMPORT_FORMAT_COUNT}\\s(logbook\\s)?formats\\b`);
    for (const key of /** @type {const} */ (['help', 'desktop', 'compare'])) {
      assert.match(text(page(p[key])).replace(/ /g, ' '), count, key);
    }
    assert.match(page(p.help), new RegExp(`href="[^"]*${p === PAGES.fr ? 'ordinateurs-compatibles' : 'compatible-dive-computers'}#formats"`));
  });
}
