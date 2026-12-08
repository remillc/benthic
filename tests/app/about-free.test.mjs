// About, task 2026-11-19-296 (mock-ups apropos-android, android-tablette-apropos-*, bureau-apropos): the new tagline, the
// block « Libre, et votre carnet aussi » with its two buttons and their icons, the desktop paragraph, and the GitHub mark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));
const about = read('pages/About.svelte');

test('the About texts are the ones of the task, and no text names the logbook file format', () => {
  const fr = langs.fr.about;
  assert.equal(fr.tagline, 'Carnet de plongée libre, bâti sur les bases solides et éprouvées de Subsurface.');
  assert.equal(fr.free.title, 'Libre, et votre carnet aussi');
  assert.equal(fr.free.code, 'L’offre de base reste toujours gratuite. Les apps et leur code sont sur GitHub : chacun peut toujours y télécharger les apps gratuitement, lire le code, le modifier et le partager.');
  assert.equal(fr.free.logbook, 'Exportable en tout temps, votre carnet vous appartient.');
  assert.equal(fr.desktopText, 'Carnet de plongée libre, bâti sur les bases solides et éprouvées de Subsurface. Le code de l’app est sur GitHub : chacun peut le lire, le modifier et le partager. Exportable en tout temps, votre carnet vous appartient.');
  assert.equal(fr.free.github, 'Voir sur GitHub');
  assert.equal(fr.free.website, 'Site Web');
  // Task 2026-12-01-471: the label no longer says where it opens; the external-link mark adds « Ouvre une autre app ».
  assert.equal(fr.free.websiteLabel, 'Site Web de Benthic');
  assert.equal(fr.free.export, undefined, 'the export button is gone (task 2026-11-23-370)');
  for (const lang of ['fr', 'en']) {
    const a = langs[lang].about;
    for (const text of [a.tagline, a.desktopText, a.free.code, a.free.logbook]) assert.doesNotMatch(text, /ssrf|xml|format|git\b(?!hub)/i, lang);
  }
  assert.doesNotMatch(fr.desktopText, /gratuit/, 'the desktop app is paid');
});

test('the two buttons carry a 20 dp icon 8 dp from the text; the GitHub mark is the supplied file, in the ink colour', () => {
  assert.match(about, /import githubMark from '\.\.\/assets\/brands\/github-invertocat\.svg\?raw'/);
  assert.match(about, /<Icon name="globe" size=\{20\}/);
  assert.match(about, /href=\{siteUrl\(currentLanguage\(\)\)\}[^>]*aria-label=\{`\$\{t\('about\.free\.websiteLabel'\)\}, \$\{t\('common\.opensAnotherApp'\)\}`\}/);
  // The address follows the app's language (task 559): checked in site-address.test.mjs.
  assert.match(about, /import \{ siteUrl \} from '\.\.\/lib\/site-address\.js'/);
  assert.match(about, /\.bc-about--free-actions \{[^}]*flex-direction: row;[^}]*flex-wrap: wrap;[^}]*justify-content: center;[^}]*gap: 12px;/s);
  assert.match(about, /height: 48px;[^}]*gap: 8px;/s);
  assert.match(about, /\.bc-about--free-desktop \.bc-about--free-actions \{[^}]*a \{\s*height: 40px;/s);
  assert.match(about, /\.bc-about--free-github :global\(path\) \{\s*fill: currentColor;/);
  const svg = read('assets/brands/github-invertocat.svg');
  assert.match(svg, /viewBox="0 0 98 96"/);
  assert.match(svg, /fill="#1F2124"/);
  assert.match(svg, /M41\.4395 69\.3848C28\.8066 67\.8535/);
  assert.match(read('assets/brands/README.md'), /## GitHub/);
});

test('« Tout ce qui est inclus » has its subtitle, 16/24 grey', () => {
  const plus = read('components/FirstLaunchBenthicPlus.svelte');
  assert.match(plus, /benthicPlus\.all\.subtitle/);
  assert.match(plus, /\.bc-plus-all--subtitle \{[^}]*font-size: 16px;\s*line-height: 24px;\s*color: var\(--bc-text-2\);/s);
  assert.equal(langs.fr.benthicPlus.all.subtitle, 'Tout ce qui est inclus dans l’offre Benthic+.');
});

test('the desktop dialog and the Android tablet in landscape use the card layout of bureau-maj-apropos-a-jour; the update card is the desktop’s', () => {
  assert.match(about, /const card = \$derived\(dialog \|\| \(!ios && !layout\.phone && layout\.rail && !layout\.portrait\)\);/);
  assert.match(about, /\{#if card\}\s*\{@render cards\(\)\}/);
  // The dialog: its own title with an « x » at its right, no bar, « Fermer » at the bottom right; 760 dp wide, as tall as its content.
  assert.match(about, /\{#if dialog\}\s*<!--[^]*?-->\s*<div class="bc-about-card--title-row">\s*<h2 class="bc-about-card--title">\{t\('desktopSettings\.about'\)\}<\/h2>\s*<button type="button" class="popup-close bc-about-card--x" aria-label=\{t\('nav\.close'\)\}>/);
  assert.match(about, /\{#if !dialog\}\s*<Navbar/);
  assert.match(about, /class="popup-close bc-about-card--close">\{t\('nav\.close'\)\}/);
  assert.match(about, /:global\(\.popup\.bc-about-dialog\) \{[^}]*width: 760px;[^}]*height: auto;/s);
  // The rows: two white cards side by side, one line each.
  assert.match(about, /\.bc-about-card--groups \{[^}]*grid-template-columns: 1fr 1fr;/s);
  assert.equal(langs.fr.desktopSettings.about, 'À propos de Benthic');
});
