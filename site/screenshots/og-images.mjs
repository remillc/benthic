// SPDX-License-Identifier: GPL-2.0
// The pictures shown when a page of the site is shared (Open Graph, Twitter card): 1200 × 630, one per site language,
// made from the site's own pieces: the hero's blue, the logo, the home page's heading in that language and the
// tablet picture of the app in that language (site/images/tablet-<language>-1400.webp, made by capture.mjs).
//
//   node site/build.mjs                        # first: the heading is read from build/site/<language>/index.html
//   node site/screenshots/og-images.mjs [--lang en,fr,de,es,ja,it,ko,zh]
//   node site/build.mjs                        # again: it copies the pictures
//
// Chrome (CHROME, else its usual place on Windows) draws a page of 1200 × 630 in a taller window (headless Chrome's
// viewport is shorter than its window) and the screenshot is cropped to it; ImageMagick 7
// (`magick`) writes site/images/og-<language>.png, under 300 KB (printed). Commit the pictures; build.mjs copies them to
// /assets/images/ and names them in og:image.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const argv = process.argv.slice(2);
const i = argv.indexOf('--lang');
const langs = (i >= 0 ? argv[i + 1] : 'en,fr,de,es').split(',');
const MAX_BYTES = 300 * 1024;
/** The system's CJK fonts of a language, after the Latin ones (Windows, macOS, Linux), so the heading is never tofu. */
const CJK_FONTS = {
  ja: "'Yu Gothic UI', 'Yu Gothic', Meiryo, 'Hiragino Sans', 'Noto Sans CJK JP', ",
  ko: "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans CJK KR', ",
  zh: "'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', ",
};

const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
  (p) => p && existsSync(p),
);
if (!chrome) {
  console.error('No Chrome: set CHROME to its path.');
  process.exit(2);
}

const file = (/** @type {string} */ p) => pathToFileURL(p).href;
const work = mkdtempSync(path.join(tmpdir(), 'benthic-og-'));
try {
  for (const lang of langs) {
    const built = path.join(root, 'build', 'site', lang === 'en' ? '' : lang, 'index.html');
    if (!existsSync(built)) throw new Error(`${built} is missing: run node site/build.mjs first`);
    const heading = readFileSync(built, 'utf8').match(/<section class="[^"]*\bbc-home-hero">[\s\S]*?<h1>([\s\S]*?)<\/h1>/)?.[1];
    if (!heading) throw new Error(`no heading in ${built}`);
    const html = `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : lang}">
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body {
    position: relative;
    background: linear-gradient(180deg, #2A6FB0 0%, #1F5C99 30%, #0C3866 100%);
    color: #fff;
    font-family: system-ui, -apple-system, 'Segoe UI', ${CJK_FONTS[/** @type {keyof typeof CJK_FONTS} */ (lang)] ?? ''}Roboto, sans-serif;
  }
  .brand { position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 700; }
  .brand img { width: 64px; height: 64px; }
  h1 { position: absolute; left: 72px; top: 190px; width: 470px; margin: 0; font-size: 56px; line-height: 64px; font-weight: 800; }
  h1:lang(ja) { word-break: auto-phrase; }
  h1:lang(ko) { word-break: keep-all; }
  .address { position: absolute; left: 72px; bottom: 64px; font-size: 26px; opacity: 0.8; }
  .tablet {
    position: absolute; left: 600px; top: 110px; width: 760px; padding: 14px; border-radius: 28px;
    background: #1B1D20; box-shadow: 0 24px 48px rgba(6, 24, 48, 0.45);
  }
  .tablet img { display: block; width: 100%; border-radius: 12px; }
</style>
</head>
<body>
<div class="brand"><img src="${file(path.join(root, 'app', 'public', 'logo-light.svg'))}" alt="">Benthic</div>
<h1>${heading}</h1>
<div class="address">benthicdivelog.app</div>
<div class="tablet"><img src="${file(path.join(root, 'site', 'images', `tablet-${lang}-1400.webp`))}" alt=""></div>
</body>
</html>
`;
    const page = path.join(work, `og-${lang}.html`);
    const shot = path.join(work, `og-${lang}.png`);
    writeFileSync(page, html);
    const r = spawnSync(
      chrome,
      ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--window-size=1200,900', `--user-data-dir=${path.join(work, 'profile')}`, `--screenshot=${shot}`, file(page)],
      { stdio: 'inherit' },
    );
    if (r.status !== 0 || !existsSync(shot)) throw new Error(`Chrome failed for ${lang}`);
    const out = path.join(root, 'site', 'images', `og-${lang}.png`);
    const m = spawnSync('magick', [shot, '-crop', '1200x630+0+0', '+repage', '-strip', '-define', 'png:compression-level=9', `PNG24:${out}`], { stdio: 'inherit' });
    if (m.status !== 0) throw new Error(`magick failed for ${lang}`);
    const size = statSync(out).size;
    console.log(`${path.relative(root, out)}: ${Math.round(size / 1024)} KB`);
    if (size > MAX_BYTES) throw new Error(`${out} is over 300 KB`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
