// Task 2026-12-01-471: every link or button that leaves Benthic carries the « open in new » mark (components/ExternalMark.svelte),
// after its text or in place of a row's chevron, with the spoken « Ouvre une autre app »; links that stay inside keep their chevron.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

test('the mark is the open-in-new icon with a hidden « Ouvre une autre app » after the link name', () => {
  const mark = read('components/ExternalMark.svelte');
  assert.match(mark, /<Icon name="openInNew" \{size\} \/>/);
  assert.match(mark, /<span class="bc-sr-only">, \{t\('common\.opensAnotherApp'\)\}<\/span>/);
  assert.match(mark, /\.bc-external-mark \{[^}]*margin-inline-start: 6px;[^}]*color: inherit;/s);
  assert.equal(langs.fr.common.opensAnotherApp, 'Ouvre une autre app');
  assert.equal(langs.en.common.opensAnotherApp, 'Opens another app');
});

/** Each link of the task: the file, and a piece of its markup that ends with the mark. */
const links = [
  ['pages/SiteSheet.svelte', /\{t\(ios \? 'sites\.openInPlans' : 'sites\.openInMaps'\)\}<ExternalMark size=\{18\} \/>/, '« Ouvrir dans Maps » (Android site sheet)'],
  ['pages/SiteSheet.svelte', /bc-site-sheet--ios-open[\s\S]*?<ExternalMark size=\{16\} row \/>/, '« Ouvrir dans Plans » (iPhone site sheet)'],
  ['components/DesktopDiveFields.svelte', /'desktopDetail\.openInMaps'\)\}<ExternalMark size=\{18\} \/>/, '« Ouvrir dans Maps / Plans » (dive Carte tab)'],
  ['pages/About.svelte', /\{t\('about\.free\.github'\)\}<ExternalMark /, '« Voir sur GitHub »'],
  ['pages/About.svelte', /\{t\('about\.free\.website'\)\}<ExternalMark /, '« Site Web »'],
  ['pages/About.svelte', /\{#if row\.external\}\s*<div class="item-after"><ExternalMark [^>]*row \/><\/div>/, 'About rows that leave the app'],
  ['pages/AboutLibraries.svelte', /<div class="item-after"><ExternalMark [^>]*row \/><\/div>/, 'each library'],
  ['pages/Download.svelte', /\{t\('download\.denied\.button'\)\}<ExternalMark /, '« Ouvrir les réglages » (Bluetooth refused)'],
  ['components/NotifyRefusedBanner.svelte', /\{t\('accountSync\.push\.openAndroid'\)\}<ExternalMark /, '« Ouvrir les réglages d’Android »'],
  ['components/NotifyRefusedBanner.svelte', /\{t\('accountSync\.push\.openIos'\)\}<ExternalMark /, 'the iOS notification settings link'],
  ['components/GitHelp.svelte', /bc-git-help--open[\s\S]*?<ExternalMark size=\{20\} row \/>/, 'the GitHub, GitLab and Codeberg pages'],
  ['components/DivelogsUploadDialog.svelte', /\{t\('divelogsUpload\.open'\)\}<ExternalMark /, '« Ouvrir divelogs.de »'],
  ['components/SharedSiteCard.svelte', /\{t\('sharedSites\.card\.directions'\)\}<ExternalMark \/><\/a>/, '« Itinéraire » (desktop shared site)'],
  ['components/SharedSiteCard.svelte', /\{t\('sharedSites\.card\.directions'\)\}<ExternalMark \/><\/button>/, '« Itinéraire » (phone shared site)'],
  ['components/DesktopSiteCard.svelte', /\{t\('sharedSites\.card\.directions'\)\}<ExternalMark \/>/, '« Itinéraire » (desktop site card)'],
  ['pages/SharedSiteSheet.svelte', /OpenDiving Commons<ExternalMark /, 'the OpenDiving Commons credit'],
  ['components/DesktopAccessBanner.svelte', /\{t\('desktopAccess\.readOnly\.renew'\)\}<ExternalMark /, 'renew Benthic+ (desktop)'],
  // Task 483: « Acheter Benthic Bureau » left the old sign-in screen for the read-only band, the sample's band and the activation rows.
  ['components/DesktopAccessBanner.svelte', /\{t\('desktopAccess\.readOnly\.buy'\)\}<ExternalMark /, 'buy Benthic Bureau (desktop, read only)'],
  ['components/DesktopAccessBanner.svelte', /\{t\('desktopPlan\.sample\.buy'\)\}<ExternalMark /, 'buy Benthic Bureau (desktop, sample)'],
  ['components/ReleaseChoiceRow.svelte', /\{#if href\}\s*<span class="bc-release-row--chevron"><ExternalMark /, 'an activation row that opens the site or a store (desktop)'],
  ['components/DesktopNewLogbook.svelte', /service: serviceName\(provider\) \}\)\}<ExternalMark /, 'the cloud sign-in (desktop)'],
  ['components/DesktopNewLogbook.svelte', /\{t\('desktopLogbooks\.new\.gitTokenLink'\)\}<ExternalMark /, 'the git token page (desktop)'],
  ['components/FirstLaunchSteps.svelte', /\{t\('welcomeSteps\.reopenPage'\)\}<ExternalMark /, 'reopen the sign-in page'],
  ['components/FirstLaunchSteps.svelte', /\{t\('welcomeSteps\.retry'\)\}<ExternalMark /, 'retry the sign-in'],
  ['components/FirstLaunchSteps.svelte', /\{t\('welcomeSteps\.connect', \{ service: serviceName \}\)\}<ExternalMark /, 'connect to the service'],
];

test('every link that leaves the app ends with the mark', () => {
  for (const [file, pattern, what] of links) assert.match(read(file), pattern, `${what} (${file})`);
  // Christian's decision of 4 December 2026: « Gérer l’abonnement » in the desktop « Votre forfait » sheet has no mark,
  // as in its mock-ups (bureau-forfait*-btplus.dc.html).
  assert.match(read('components/DesktopPlanSheet.svelte'), /\{t\('desktopPlan\.sheet\.manage'\)\}<\/a>/);
  assert.doesNotMatch(read('components/DesktopPlanSheet.svelte'), /ExternalMark/);
  // « Gérer dans Google Play / l’App Store » keeps the stroke icon of its own mock-ups, and says « Ouvre une autre app ».
  assert.match(read('components/AccountManage.svelte'), /<path d=\{OPEN_IN_NEW\} \/><\/svg><span class="bc-sr-only">, \{t\('common\.opensAnotherApp'\)\}<\/span>/);
});

test('no bare open-in-new icon is left without its spoken text', () => {
  for (const file of ['pages/About.svelte', 'pages/AboutLibraries.svelte', 'pages/SiteSheet.svelte', 'components/DesktopDiveFields.svelte', 'components/GitHelp.svelte', 'components/DivelogsUploadDialog.svelte', 'components/FirstLaunchSteps.svelte', 'components/DesktopNewLogbook.svelte']) {
    assert.doesNotMatch(read(file), /<Icon name="openInNew"/, file);
  }
});

test('About rows that stay inside Benthic keep their chevron; only external rows get the mark', () => {
  const about = read('pages/About.svelte');
  for (const key of ['notes', 'licence', 'libraries', 'privacy']) {
    const row = new RegExp(`\\{ key: '${key}'[^}]*\\}`).exec(about)?.[0] ?? '';
    assert.ok(row, key);
    assert.doesNotMatch(row, /external: true/, `${key} opens a page inside Benthic`);
  }
  // The external rows: no Framework7 chevron (no-chevron), the mark in its place.
  assert.match(about, /row\.external \|\| row\.mail \? 'external no-chevron' : ''/);
});
