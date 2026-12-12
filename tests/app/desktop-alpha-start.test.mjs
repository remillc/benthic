// The alpha first launch and the window without a logbook in the desktop app (task 2026-11-16-242; mock-ups
// docs/mockups/bureau-premier-lancement-alpha-*.dc.html, bureau-demarrage-actuel.dc.html): the « cet ordinateur »
// texts, what a drop does on the first launch, and the screens' structure. One logbook since 12 December 2026: the start
// screen offers the logbook of this computer and « Nouveau carnet… », nothing opens another one. The screens need
// Framework7 and Electron: their markup is read from the source, the logic runs. The main process side is tested in
// tests/desktop/windows.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { droppedFiles, startWithDrop } from '../../app/src/lib/desktop-first-launch.js';
import { FIRST_LAUNCH_SNACKBARS_DESKTOP, deviceKey, deviceSuffix } from '../../app/src/lib/first-launch.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

test('the texts of the screen, in French and English', () => {
  for (const lang of ['fr', 'en']) {
    const d = langs[lang].desktopLogbooks;
    for (const key of ['title', 'orElse', 'otherChoices']) assert.ok(d.recents[key], `${lang} recents.${key}`);
    for (const key of ['empty', 'newLogbook', 'newHint', 'drop', 'dropHere']) assert.ok(d.start[key], `${lang} start.${key}`);
    for (const key of ['open', 'openHint', 'recent', 'notALogbook', 'openFailed', 'forget']) assert.equal(d.start[key], undefined, `${lang} start.${key} is gone`);
  }
  const fr = langs.fr.desktopLogbooks;
  assert.equal(fr.recents.title, 'Votre carnet');
  assert.equal(fr.recents.orElse, 'Ou bien');
  assert.equal(fr.start.newLogbook, 'Nouveau carnet…');
  assert.equal(fr.start.newHint, 'Remplace le carnet de cet ordinateur.');
  assert.equal(fr.start.drop, 'Vous pouvez aussi déposer un fichier carnet sur cette fenêtre.');
});

test('the window without a logbook: the blue panel with a still profile, the logbook, « Ou bien », « Nouveau carnet… », the help link', () => {
  const start = read('components/DesktopLogbookStart.svelte');
  assert.match(start, /<FirstLaunchPanel still \/>/);
  assert.match(start, /\{#if logbooks\.recent\.length\}\s*<RecentLogbooks \/>\s*<h2 class="bc-logbook-start--or">\{t\('desktopLogbooks\.recents\.orElse'\)\}<\/h2>/);
  assert.match(start, /onclick=\{newLogbook\}/);
  assert.match(start, /benthicDesktop\.logbooks\.create\(\{ where: 'computer', name: t\('desktopLogbooks\.mainName'\) \}\)/, '« Nouveau carnet… » replaces the logbook of this computer (the main process asks first)');
  assert.equal((start.match(/class="bc-logbook-start--choice"/g) ?? []).length, 1, 'one neutral row, no filled one');
  assert.doesNotMatch(start, /openLogbookDialog|desktopLogbooks\.start\.open|dataTransfer/, 'nothing opens another logbook, no drop of a logbook file');
  assert.match(start, /<WelcomeHelpLink onopen=\{openAbout\} \/>/);
  assert.match(start, /void refreshRecent\(\)/);
  assert.match(start, /cursor: pointer/);
  assert.match(start, /prefers-reduced-motion/);
});

test('the rail is out of sight on that window, back (dimmed) when Réglages steps in front of it', () => {
  const start = read('components/DesktopLogbookStart.svelte');
  assert.match(start, /classList\.toggle\('bc-start-screen', visible\)/);
  assert.match(start, /const visible = \$derived\(navigation\.section !== 'account'\)/);
  assert.match(start, /html\.bc-start-screen \.bc-nav-rail--rail\) \{\s*visibility: hidden;/);
  // Task 240 still applies where the rail shows: the sections dimmed, Réglages and the account active.
  assert.match(start, /html\.bc-no-logbook \.bc-nav-rail--item:not\(\.bc-nav-rail--settings\)\) \{\s*opacity: 0\.38;\s*pointer-events: none;/);
  assert.match(start, /z-index: 6100;/, 'above the rail (6000)');
});

test('the row opens the logbook again; the main process answers only the single logbook\'s messages', () => {
  assert.match(read('components/RecentLogbooks.svelte'), /onclick=\{\(\) => void openRecent\(\)\}/);
  const preload = readFileSync(new URL('../../desktop/preload.cjs', import.meta.url), 'utf8');
  for (const op of ['recent', 'open', 'close', 'rename', 'startup', 'setStartup', 'create']) assert.match(preload, new RegExp(`'bc:logbooks', '${op}'`), op);
  for (const op of ['exists', 'relocate', 'forget', 'clearRecent', 'saveCopy']) assert.doesNotMatch(preload, new RegExp(`'bc:logbooks', '${op}'`), op);
});

test('the colours of the new screens are tokens, in light and dark', () => {
  const theme = read('theme.css');
  for (const name of ['--bc-start-fill', '--bc-on-start-fill', '--bc-start-hover']) assert.equal((theme.match(new RegExp(`${name}:`, 'g')) ?? []).length, 2, name);
  for (const file of ['components/DesktopLogbookStart.svelte', 'components/RecentLogbooks.svelte']) assert.doesNotMatch(read(file), /#[0-9a-fA-F]{3,8}\b/, `${file} hard-codes a colour`);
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
  // The snackbar sits bottom-left after the rail, as on a tablet; the icon of « Sur cet ordinateur seulement » is a computer screen.
  const account = read('lib/account.js');
  assert.match(account, /desktopApp \? FIRST_LAUNCH_SNACKBARS_DESKTOP : layout\.narrow \? FIRST_LAUNCH_SNACKBARS : FIRST_LAUNCH_SNACKBARS_TABLET/);
  assert.match(account, /\{ placement: 'start' \}/);
  assert.match(read('pages/WithoutAccount.svelte'), /desktop: 'desktop'/);
  assert.match(read('components/Icon.svelte'), /desktop: 'M4 5h16v10H4zM2 19h20'/);
});

test('the first launch in the desktop app: the tablet screen, a row in any window shape, the drop hint', () => {
  const welcome = read('pages/WelcomeStart.svelte');
  assert.match(welcome, /<p class="bc-welcome-start--drop"[^>]*>\{dragging \? t\('desktopLogbooks\.start\.dropHere'\) : t\('desktopLogbooks\.start\.drop'\)\}<\/p>/);
  assert.match(welcome, /\{#if desktopApp\}\s*<p class="bc-welcome-start--drop"/);
  assert.match(welcome, /html\.bc-desktop-app\) & \{\s*flex-direction: row;/);
  assert.match(read('components/FirstLaunchPanel.svelte'), /html\.bc-desktop-app\) \.bc-first-launch-panel \{\s*width: min\(700px, 48\.6%\);/);
  assert.match(read('components/EditorialPage.svelte'), /html\.bc-desktop-app \.bc-editorial-page--panelled \.page-content\) \{\s*flex-direction: row;/);
  assert.match(read('lib/layout.svelte.js'), /if \(desktopApp\) document\.documentElement\.classList\.add\('bc-desktop-app'\)/);
});

test('a drop on the first launch takes files only, starts the logbook of this computer and imports them', async () => {
  const a = { name: 'a.ssrf' };
  const b = { name: 'b.xml' };
  assert.deepEqual(droppedFiles({ types: ['Files'], files: [a, b] }), [a, b]);
  assert.deepEqual(droppedFiles({ types: ['text/plain'], files: [] }), []);
  assert.deepEqual(droppedFiles(null), []);
  const order = [];
  const result = await startWithDrop([a, b], {
    start: async () => order.push('start'),
    importFile: async (f) => {
      order.push(f.name);
      return f === a ? 3 : 2;
    },
  });
  assert.deepEqual(order, ['start', 'a.ssrf', 'b.xml']);
  assert.deepEqual(result, { added: 5, error: '' });
  // A file that fails is reported, the others still go in.
  const failed = await startWithDrop([a, b], {
    start: async () => {},
    importFile: async (f) => {
      if (f === a) throw new Error('NO_DIVES');
      return 2;
    },
  });
  assert.deepEqual(failed, { added: 2, error: 'NO_DIVES' });
  // The page takes the drop first (capture phase) and keeps the logbook's own drop handler from taking it too.
  const welcome = read('pages/WelcomeStart.svelte');
  assert.match(welcome, /addEventListener\('drop', drop, true\)/);
  assert.match(welcome, /e\.stopImmediatePropagation\(\)/);
  assert.match(welcome, /if \(!shown \|\| !logbook\.welcome\) return;/);
});
