// The window without a logbook in the desktop app, and its first launch (tasks 2026-11-16-242 and 2026-12-12-589;
// mock-up docs/mockups/bureau-carnets-accueil.dc.html): the « cet ordinateur » texts and the « Carnet fermé » screen. One
// logbook since 12 December 2026: « Fermer le carnet » shows that screen, « Ouvrir » opens the same logbook again, nothing
// opens another one and a dropped file does nothing. The screens need Framework7 and Electron: their markup is read from
// the source. The main process side is tested in tests/desktop/windows.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_LAUNCH_SNACKBARS_DESKTOP, deviceKey, deviceSuffix } from '../../app/src/lib/first-launch.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

test('the texts of « Carnet fermé », in the four languages; the old start screen\'s are gone', () => {
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const d = langs[lang].desktopLogbooks;
    for (const key of ['title', 'open', 'import', 'note', 'dives', 'diveOne', 'sites', 'siteOne', 'here']) assert.ok(d.closed[key], `${lang} closed.${key}`);
    for (const key of ['start', 'recents', 'source', 'when']) assert.equal(d[key], undefined, `${lang} ${key} is gone`);
    assert.equal(d.ready.drop, undefined, `${lang} ready.drop is gone: a drop does nothing`);
  }
  const fr = langs.fr.desktopLogbooks;
  assert.equal(fr.closed.title, 'Carnet fermé');
  assert.equal(fr.closed.open, 'Ouvrir');
  assert.equal(fr.closed.import, 'Importer un carnet…');
  assert.equal(fr.menu.newLogbook, 'Nouveau carnet…');
  assert.equal(fr.closed.note, 'Importer un carnet ou en créer un nouveau remplace « {name} », après confirmation. Exportez-le d’abord pour le garder.');
});

test('« Carnet fermé »: the logo, the card with « Ouvrir », « Importer un carnet… », « Nouveau carnet… », the sentence', () => {
  const closed = read('components/DesktopLogbookClosed.svelte');
  assert.match(closed, /<h1 id="bc-logbook-closed-title" class="bc-logbook-closed--title">\{t\('desktopLogbooks\.closed\.title'\)\}<\/h1>/);
  assert.match(closed, /class="bc-logbook-closed--open"[^>]*onclick=\{\(\) => open\(''\)\}>\{t\('desktopLogbooks\.closed\.open'\)\}/);
  assert.match(closed, /onclick=\{\(\) => open\('import'\)\}>\{t\('desktopLogbooks\.closed\.import'\)\}/);
  assert.match(closed, /onclick=\{\(\) => open\('newLogbook'\)\}>\{t\('desktopLogbooks\.menu\.newLogbook'\)\}/);
  assert.match(closed, /t\('desktopLogbooks\.closed\.note', \{ name \}\)/);
  assert.match(closed, /await openRecent\(then\)/, 'every button opens the logbook first; import and new then ask before replacing');
  assert.doesNotMatch(closed, /dataTransfer|openLogbookDialog/, 'nothing opens another logbook');
  assert.doesNotMatch(closed, /#[0-9a-fA-F]{3,8}\b/, 'colours are tokens');
  assert.match(closed, /prefers-reduced-motion/);
  // The app shows it in place of the first launch whenever the logbook is closed.
  assert.match(read('App.svelte'), /\{#if desktopApp && noLogbook[^}]*\}<DesktopLogbookClosed \/>/);
});

test('the rail stays, its sections dimmed and inert; Réglages steps in front of the screen', () => {
  const closed = read('components/DesktopLogbookClosed.svelte');
  assert.match(closed, /document\.documentElement\.classList\.add\('bc-no-logbook'\)/);
  assert.match(closed, /html\.bc-no-logbook \.bc-nav-rail--item:not\(\.bc-nav-rail--settings\)\) \{\s*opacity: 0\.38;\s*pointer-events: none;/);
  assert.match(closed, /const visible = \$derived\(navigation\.section !== 'account'\)/);
});

test('« Ouvrir » opens the logbook again; the main process answers only the single logbook\'s messages', () => {
  const store = read('lib/desktop-logbooks.svelte.js');
  assert.match(store, /export async function openRecent\(then = ''\)/);
  const preload = readFileSync(new URL('../../desktop/preload.cjs', import.meta.url), 'utf8');
  for (const op of ['recent', 'open', 'close', 'rename', 'transition', 'transitionStage', 'transitionDone', 'create']) assert.match(preload, new RegExp(`'bc:logbooks', '${op}'`), op);
  for (const op of ['startup', 'setStartup', 'exists', 'relocate', 'forget', 'clearRecent', 'saveCopy']) assert.doesNotMatch(preload, new RegExp(`'bc:logbooks', '${op}'`), op);
});

test('the old start screen\'s colours are gone with it', () => {
  const theme = read('theme.css');
  for (const name of ['--bc-start-fill', '--bc-on-start-fill', '--bc-start-hover']) assert.doesNotMatch(theme, new RegExp(`${name}:`), name);
});

test('the desktop says « cet ordinateur »: a Desktop twin of every Tablet text of the first launch and of the account', () => {
  assert.equal(deviceKey('a.b', 'desktop'), 'a.bDesktop');
  assert.equal(deviceSuffix('desktop'), 'Desktop');
  const pairs = [
    'welcome.noAccountNote',
    'logbook.emptyLocal',
    'firstLaunch.signIn.intro',
    'firstLaunch.signIn.passwordText',
    'firstLaunch.download.copy',
    'firstLaunch.local.phoneOnly',
    'firstLaunch.local.noBackupText',
    'firstLaunch.snackbar.downloaded',
    'firstLaunch.snackbar.local',
    'account.signOutKeeps',
    'account.deleteKeeps',
    'deleteAccount.keepText',
    'deleteAccount.kept',
    'deleteAccount.keptNothing',
    'deleteAccount.next',
    'deleteAccount.question',
  ];
  for (const base of pairs) {
    for (const lang of ['fr', 'en']) {
      const desktop = get(langs[lang], `${base}Desktop`);
      assert.ok(desktop, `${lang} ${base}Desktop`);
      assert.doesNotMatch(desktop, /tablet|tablette|phone|téléphone/i, `${lang} ${base}Desktop names the wrong device`);
    }
  }
  const fr = langs.fr;
  assert.equal(fr.firstLaunch.local.phoneOnlyDesktop, 'Sur cet ordinateur seulement');
  assert.equal(fr.firstLaunch.local.noBackupTextDesktop, 'Si vous perdez ou changez d’ordinateur, le carnet est perdu.');
  assert.equal(fr.welcome.noAccountNoteDesktop, 'Le carnet reste sur cet ordinateur. Vous pourrez le sauvegarder plus tard');
  assert.equal(fr.firstLaunch.snackbar.downloadedDesktop, 'Carnet téléchargé. Il reste sur cet ordinateur, même sans réseau.');
  assert.equal(fr.firstLaunch.snackbar.localDesktop, 'Carnet créé sur cet ordinateur.');
  assert.deepEqual(Object.keys(FIRST_LAUNCH_SNACKBARS_DESKTOP).sort(), ['created', 'downloaded', 'gitDownloaded', 'local']);
  for (const key of Object.values(FIRST_LAUNCH_SNACKBARS_DESKTOP)) assert.ok(get(fr, key) && get(langs.en, key), key);
  assert.equal(get(fr, FIRST_LAUNCH_SNACKBARS_DESKTOP.created), 'Compte créé. Votre carnet est prêt.');
  // The snackbar is centred, as everywhere (24 December 2026); the icon of « Sur cet ordinateur seulement » is a computer screen.
  const account = read('lib/account.js');
  assert.match(account, /desktopApp \? FIRST_LAUNCH_SNACKBARS_DESKTOP : layout\.narrow \? FIRST_LAUNCH_SNACKBARS : FIRST_LAUNCH_SNACKBARS_TABLET/);
  assert.match(account, /showSnackbar\(t\(keys\[kind\]\)\)/);
  assert.match(read('pages/WithoutAccount.svelte'), /desktop: 'desktop'/);
  assert.match(read('components/Icon.svelte'), /desktop: 'M4 5h16v10H4zM2 19h20'/);
});

test('the first launch in the desktop app: the tablet screen, a row in any window shape, no drop hint', () => {
  const welcome = read('pages/WelcomeStart.svelte');
  assert.doesNotMatch(welcome, /bc-welcome-start--drop|dataTransfer/);
  assert.match(welcome, /html\.bc-desktop-app\) & \{\s*flex-direction: row;/);
  assert.match(read('components/FirstLaunchPanel.svelte'), /html\.bc-desktop-app\) \.bc-first-launch-panel \{\s*width: min\(700px, 48\.6%\);/);
  assert.match(read('components/EditorialPage.svelte'), /html\.bc-desktop-app \.bc-editorial-page--panelled \.page-content\) \{\s*flex-direction: row;/);
  assert.match(read('lib/layout.svelte.js'), /if \(desktopApp\) document\.documentElement\.classList\.add\('bc-desktop-app'\)/);
});
