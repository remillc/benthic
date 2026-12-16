// First launch of the release edition, the rest (task 2026-11-16-224, parts 1 to 6): the steps added (WebDAV,
// « Créer un carnet ici », the link of the git error), the connection to a cloud service (idle, in progress,
// refused), the errors of the git step, the WebDAV form and divelogs.de, and the download that resumes. The screens
// are read from their source; the logic runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { back, backToStep, forward, hasBack, hasLogbookTitle, menuEntry, nextStep } from '../../app/src/lib/first-launch-steps.js';
import { CLOUD_CONNECTION_AVAILABLE, connectWebdav, connectionNext, webdavProblem } from '../../app/src/lib/cloud-connection.js';
import { gitProblem, gitProblemFromCode } from '../../app/src/lib/first-launch-git.js';
import {
  DOWNLOAD_BATCH,
  canResume,
  readFraction,
  READ_COUNT_SHARE,
  READ_IMPORT_END,
  discardParts,
  downloadDivelogsResumable,
  failureKind,
  newDownloadProgress,
} from '../../app/src/lib/first-launch-import.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

function play(choices, from = ['start']) {
  let stack = from;
  for (const c of choices) stack = c === 'back' ? back(stack) : forward(stack, c);
  return stack;
}

test('step machine: WebDAV has its own step on both paths', () => {
  assert.deepEqual(play(['create', 'cloud', 'webdav']), ['start', 'new', 'cloudService', 'webdav']);
  assert.deepEqual(play(['open', 'cloud', 'webdav']), ['start', 'open', 'openCloudService', 'openWebdav']);
  assert.deepEqual(play(['create', 'cloud', 'webdav', 'back']), ['start', 'new', 'cloudService']);
  assert.ok(hasLogbookTitle('webdav'));
  assert.ok(!hasLogbookTitle('openWebdav'));
  assert.ok(hasBack('webdav') && hasBack('openWebdav'));
});

test('step machine: the links of the git error go to the other path, « Retour » comes back', () => {
  assert.deepEqual(play(['open', 'git', 'createLink']), ['start', 'open', 'openGit', 'new']);
  assert.deepEqual(play(['open', 'git', 'createLink', 'back']), ['start', 'open', 'openGit']);
  assert.deepEqual(play(['create', 'git', 'openLink']), ['start', 'new', 'git', 'open']);
});

test('step machine: « Aucun carnet dans ce compte » offers « Créer un carnet ici » and « Changer de compte »', () => {
  const none = ['start', 'open', 'openCloudService', 'openCloudConnect', 'openCloudConnected', 'openChoose'];
  assert.equal(nextStep('openChoose', 'createHere'), 'cloudConnected');
  assert.equal(forward(none, 'createHere').at(-1), 'cloudConnected');
  assert.deepEqual(backToStep(none, 'openCloudService'), ['start', 'open', 'openCloudService']);
  // A step that is not in the stack changes nothing.
  assert.deepEqual(backToStep(['start', 'open'], 'openCloudService'), ['start', 'open']);
});

test('the connection to a service: start, wait, cancel, refuse, retry, connect', () => {
  assert.equal(connectionNext('idle', 'start'), 'waiting');
  assert.equal(connectionNext('waiting', 'start'), 'waiting');
  assert.equal(connectionNext('waiting', 'cancel'), 'idle');
  assert.equal(connectionNext('waiting', 'refused'), 'refused');
  assert.equal(connectionNext('refused', 'start'), 'waiting');
  assert.equal(connectionNext('waiting', 'connected'), 'idle');
  // An answer that arrives when nothing is awaited changes nothing.
  assert.equal(connectionNext('idle', 'refused'), 'idle');
  assert.equal(connectionNext('refused', 'cancel'), 'refused');
});

test('until idea #74 nothing opens the browser: the buttons say « coming », the state is cleared when the step changes', async () => {
  assert.equal(CLOUD_CONNECTION_AVAILABLE, false);
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /function signIn\(\) \{\s*(?:if \(realCloud\) return void desktopSignIn\(step === 'cloudConnected'\);\s*)?if \(!CLOUD_CONNECTION_AVAILABLE\) return cloud\(\);/);
  assert.match(steps, /function reopenPage\(\) \{\s*(?:if \(realCloud\) return void [^\n]*;\s*)?if \(!CLOUD_CONNECTION_AVAILABLE\) return cloud\(\);/);
  await assert.rejects(connectWebdav({ url: '', user: '', password: '' }), /COMING/);
  const state = read('lib/first-launch.svelte.js');
  for (const fn of ['go', 'goBack', 'goBackTo', 'editName']) {
    assert.match(state, new RegExp(`export function ${fn}\\([^)]*\\) \\{[^}]*flow\\.connection = 'idle'`), fn);
  }
});

test('the connect screens: the hint under the button, in progress with « Annuler » and « Rouvrir la page », refused with « Réessayer »', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /welcomeSteps\.connectHint/);
  assert.doesNotMatch(steps, /notConnectedHelp/);
  for (const key of ['connecting', 'connectingHelp', 'reopenPage', 'refusedTitle', 'refusedHelp', 'retry']) {
    assert.match(steps, new RegExp(`welcomeSteps\\.${key}`), key);
  }
  // The same screen in the create and the open paths.
  assert.equal(steps.match(/\{@render connecting\(\)\}/g).length, 2);
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.connecting, 'Connexion en cours…');
  assert.equal(fr.connectingHelp, 'Terminez la connexion dans la page qui s’est ouverte. Vous reviendrez ici ensuite.');
  assert.equal(fr.reopenPage, 'Rouvrir la page');
  assert.equal(fr.refusedTitle, 'Connexion non établie');
  assert.equal(fr.refusedHelp, 'La connexion a été annulée ou refusée dans le navigateur.');
  assert.equal(fr.retry, 'Réessayer');
  // Task 2026-11-16-230: two lines, no mention of a browser.
  assert.equal(fr.connectHint, 'La page de connexion du service s’ouvre.\nVous revenez ici ensuite.');
});

test('the spinner stops under reduced motion', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /animation: bc-first-launch-spin 0\.9s linear infinite;\s*@media \(prefers-reduced-motion: reduce\) \{\s*animation: none;/);
});

test('WebDAV: the codes tell the address or the password; the texts are the mock-ups’', () => {
  assert.equal(webdavProblem('UNREACHABLE'), 'unreachable');
  assert.equal(webdavProblem('BAD_ADDRESS'), 'unreachable');
  assert.equal(webdavProblem('NETWORK'), 'unreachable');
  assert.equal(webdavProblem('LOGIN_FAILED'), 'denied');
  assert.equal(webdavProblem('DENIED'), 'denied');
  assert.equal(webdavProblem('COMING'), '');
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.webdavUnreachable, 'Impossible de joindre ce serveur. Vérifiez l’adresse.');
  assert.equal(fr.webdavHelp, 'Dans Nextcloud, créez un mot de passe d’application dans Réglages › Sécurité. Il reste sur cette tablette.');
  assert.equal(fr.webdavTitle, 'Connexion à votre serveur WebDAV ou Nextcloud');
  const form = read('components/FirstLaunchWebdav.svelte');
  assert.match(form, /welcomeSteps\.createLogbook/);
  assert.match(form, /welcomeSteps\.seeLogbooks/);
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /<FirstLaunchWebdav create oncoming=\{cloud\} \/>/);
  assert.match(steps, /<FirstLaunchWebdav create=\{false\} oncoming=\{cloud\} \/>/);
  assert.match(steps, /go\(key === 'webdav' \? 'webdav' : key === 'icloud' \? 'icloud' : 'service'\)/);
});

test('git: a repository that does not fit the path is told under the address, with the link to the other path', () => {
  assert.equal(gitProblem(true, { empty: false }), 'notEmpty');
  assert.equal(gitProblem(true, { empty: true }), '');
  assert.equal(gitProblem(false, { empty: true }), 'noLogbook');
  assert.equal(gitProblem(false, { empty: false }), '');
  assert.equal(gitProblemFromCode(true, 'NOT_EMPTY'), 'notEmpty');
  assert.equal(gitProblemFromCode(true, 'LOG_EXISTS'), 'notEmpty');
  assert.equal(gitProblemFromCode(false, 'NO_LOG'), 'noLogbook');
  assert.equal(gitProblemFromCode(false, 'NETWORK'), '');
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.gitNotEmpty, 'Ce dépôt contient déjà un carnet.');
  assert.equal(fr.gitNotEmptyHint, 'Pour l’utiliser, passez par {link}.');
  assert.equal(fr.gitEmptyOpen, 'Ce dépôt ne contient pas de carnet Benthic.');
  assert.equal(fr.gitEmptyOpenHint, 'Pour commencer un carnet dans ce dépôt, passez par {link}.');
  const git = read('components/FirstLaunchGit.svelte');
  assert.match(git, /error=\{addressLive\.error \|\| problemText\}/);
  assert.match(git, /onswitch\?\.\(\)/);
});

test('« Aucun carnet dans ce compte »: the card and its two buttons', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /chooseOutcome\(flow\.found\) === 'none'/);
  assert.match(steps, /go\('createHere'\)/);
  assert.match(steps, /goBackTo\('openCloudService'\)/);
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.noLogbookTitle, 'Aucun carnet dans ce compte');
  assert.equal(fr.noLogbookText, 'Le dossier Benthic de ce compte est vide, ou il n’existe pas encore.');
  assert.equal(fr.createHere, 'Créer un carnet ici');
});

test('divelogs.de: wrong credentials are told under the password, with the note kept below', () => {
  const divelogs = read('components/FirstLaunchDivelogs.svelte');
  assert.match(divelogs, /code === 'LOGIN_FAILED' \? t\('welcomeSteps\.divelogsDenied'\)/);
  assert.equal(langs.fr.welcomeSteps.divelogsDenied, 'Nom d’utilisateur ou mot de passe incorrect.');
  // The field shows the error and the help together.
  const field = read('components/ReleaseField.svelte');
  assert.match(field, /\{#if error\}[\s\S]*\{\/if\}\s*\{#if help\}/);
});

test('divelogs.de (task 2026-12-12-583): the labels sit inside the empty fields, and the reading step has its own bar', () => {
  const all = Object.fromEntries(['fr', 'en', 'de', 'es'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`)).welcomeSteps]));
  assert.equal(all.fr.divelogsUser, 'Nom d’utilisateur divelogs.de');
  assert.equal(all.fr.divelogsPassword, 'Mot de passe divelogs.de');
  assert.deepEqual(all.fr.progressDives, { one: '{n} plongée', other: '{n} plongées' });
  for (const l of ['en', 'de', 'es']) {
    assert.match(all[l].divelogsUser, /divelogs\.de/, l);
    assert.match(all[l].divelogsPassword, /divelogs\.de/, l);
    assert.ok(all[l].progressDives.one && all[l].progressDives.other, l);
  }
  const divelogs = read('components/FirstLaunchDivelogs.svelte');
  // Both fields carry their label inside while empty and not focused.
  assert.equal(divelogs.match(/<ReleaseField (class="[^"]*" )?label=\{t\('welcomeSteps\.divelogs(User|Password)'\)\} inset /g)?.length, 2);
  // 12 dp under the title before the first field, as the mock-ups draw it (14 + 12), except in the iPhone list.
  assert.match(divelogs, /:global\(\.bc-release-field\.bc-first-launch-divelogs--user:not\(\.bc-release-field--ios\)\) \{\s+margin-top: 26px;/);
  const field = read('components/ReleaseField.svelte');
  // On an iPhone the label is the row's real placeholder (one line, gone once typing starts), kept for screen readers.
  assert.match(field, /placeholder=\{inset \? \(iphone \? label : ' '\) : undefined\}/);
  assert.match(field, /\{#if inset && iphone\}\s*<!--[^>]*-->\s*<label class="bc-sr-only" for=\{id\}>\{label\}<\/label>/);
  assert.match(field, /\.bc-release-field--input:placeholder-shown:not\(:focus\) \+ \.bc-release-field--label \{\s+top: 0;/);
  // Reading: the download shows the number of dives and no bar; the read step has its own determinate bar (the files
  // read one after the other, 16 December 2026: it was indeterminate and did not move on a big account).
  assert.match(divelogs, /\{#if d\.phase === 'read'\}[\s\S]*?t\('welcomeSteps\.progressDives', \{ n: d\.done \}\)/);
  assert.match(divelogs, /\{#if d\.phase !== 'read'\}\s*<div class="bc-first-launch-divelogs--bar">\s*<LinearWavyProgress value=/);
  assert.match(divelogs, /\{#if d\.phase === 'read' && !d\.interrupted\}[\s\S]*?<LinearWavyProgress value=\{d\.read\} label=\{t\('welcomeSteps\.progressRead'\)\}/);
  assert.doesNotMatch(divelogs, /LinearWavyProgress indeterminate/);
});

// --- The download that resumes -----------------------------------------------------------------------------

function fakeDivelogs({ ids, failAt = -1 }) {
  const log = { lists: 0, batches: [], discarded: [] };
  let call = 0;
  return {
    log,
    calls: {
      list: async () => {
        log.lists += 1;
        return { ids };
      },
      downloadIds: async ({ ids: batch }) => {
        if (call++ === failAt) throw new Error('NETWORK');
        log.batches.push(batch);
        return { path: `part${log.batches.length}.dld`, dives: batch.length };
      },
      count: async ({ path }) => ({ dives: path === 'part1.dld' ? DOWNLOAD_BATCH : 1 }),
      discard: async ({ path }) => log.discarded.push(path),
    },
  };
}

test('« Reprendre » downloads only the dives still missing', async () => {
  const ids = Array.from({ length: DOWNLOAD_BATCH * 3 }, (_, i) => `id${i}`);
  const { calls, log } = fakeDivelogs({ ids, failAt: 2 });
  const progress = newDownloadProgress();
  const seen = [];
  const report = (s) => seen.push(`${s.phase}:${s.done}/${s.total}`);
  const credentials = { user: 'u', password: 'p' };
  await assert.rejects(downloadDivelogsResumable(calls, credentials, progress, report, () => false), /NETWORK/);
  // Two batches came in and are kept; the third is still to do.
  assert.equal(progress.done, DOWNLOAD_BATCH * 2);
  assert.equal(progress.total, DOWNLOAD_BATCH * 3);
  assert.equal(progress.parts.length, 2);
  assert.equal(progress.pending.length, DOWNLOAD_BATCH);
  assert.equal(failureKind('NETWORK', progress.done), 'interrupted');
  // « Reprendre »: the same progress, no new list, only the missing ids.
  const read = await downloadDivelogsResumable(calls, credentials, progress, report, () => false);
  assert.equal(log.lists, 1);
  assert.deepEqual([...log.batches.flat()].sort(), [...ids].sort());
  assert.equal(new Set(log.batches.flat()).size, ids.length, 'no dive downloaded twice');
  assert.equal(read.paths.length, 3);
  assert.equal(read.path, 'part1.dld');
  assert.equal(read.dives, DOWNLOAD_BATCH + 2);
  assert.ok(seen.includes(`download:${DOWNLOAD_BATCH * 2}/${DOWNLOAD_BATCH * 3}`));
  assert.equal(seen.at(-1), `read:${DOWNLOAD_BATCH * 3}/${DOWNLOAD_BATCH * 3}`);
  assert.ok(seen.includes(`download:${DOWNLOAD_BATCH}/${DOWNLOAD_BATCH * 3}`), 'the download step moves batch by batch');
  assert.deepEqual(log.discarded, []);
});

test('« Annuler » during or after an interruption deletes what was received', async () => {
  const ids = Array.from({ length: DOWNLOAD_BATCH * 2 }, (_, i) => `id${i}`);
  const { calls, log } = fakeDivelogs({ ids, failAt: 1 });
  const progress = newDownloadProgress();
  await assert.rejects(downloadDivelogsResumable(calls, { user: 'u', password: 'p' }, progress, () => {}, () => false));
  assert.equal(progress.parts.length, 1);
  assert.equal(await discardParts(calls, progress), null);
  assert.deepEqual(log.discarded, ['part1.dld']);
  assert.deepEqual(progress, newDownloadProgress());
  // Cancelled between two batches: nothing more is asked.
  const again = fakeDivelogs({ ids });
  const p2 = newDownloadProgress();
  let cancelled = false;
  const out = await downloadDivelogsResumable(again.calls, { user: 'u', password: 'p' }, p2, (s) => (cancelled = s.done > 0), () => cancelled);
  assert.equal(out, null);
  assert.equal(again.log.batches.length, 1);
  assert.deepEqual(again.log.discarded, ['part1.dld']);
});

test('an interruption needs dives already received; a loss before the first one goes back to the form', () => {
  assert.equal(failureKind('NETWORK', 184), 'interrupted');
  assert.equal(failureKind('NETWORK_LOST', 1), 'interrupted');
  assert.equal(failureKind('NETWORK', 0), 'form');
  assert.equal(failureKind('LOGIN_FAILED', 184), 'form');
  assert.equal(failureKind('INVALID_ARCHIVE', 184), 'form');
});

test('the download goes by batches of ids: the list from divelogsCheck, the batches through divelogsDownload', () => {
  assert.equal(canResume({}), false);
  assert.equal(canResume({ list() {}, downloadIds() {} }), true);
  const divelogs = read('components/FirstLaunchDivelogs.svelte');
  assert.match(divelogs, /list: async \(\/\*\* @type \{any\} \*\/ o\) => \(\{ ids: \(await BenthicCore\.divelogsCheck\(o\)\)\.ids \?\? \[\] \}\)/);
  assert.match(divelogs, /downloadIds: \(\/\*\* @type \{any\} \*\/ o\) => BenthicCore\.divelogsDownload\(o\)/);
  // Every platform passes the ids on to the core.
  const plugin = (p) => readFileSync(new URL(`../../plugins/benthic-core/${p}`, import.meta.url), 'utf8');
  assert.match(plugin('core-api.js'), /divelogsDownload\n \*   Import step 1[\s\S]*?`ids`/);
  assert.match(plugin('desktop.js'), /'divelogsDownload', \{ user: [^}]*ids, outPath: target \}/);
  assert.match(plugin('android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt'), /val ids = call\.paths\("ids"\)\.joinToString\(","\)/);
  assert.match(plugin('ios/Plugin/BenthicCorePlugin.swift'), /BenthicNative\.divelogsDownload\(user: user, password: password, ids: ids, outPath: target\.path\)/);
});

test('the read step\'s bar: the count fills it, or its first part when the import into the open logbook follows', () => {
  assert.equal(readFraction('count', 0.5, false), 0.5);
  assert.equal(readFraction('count', 1, false), 1);
  assert.equal(readFraction('count', 1, true), READ_COUNT_SHARE);
  assert.equal(readFraction('import', 0, true), READ_COUNT_SHARE);
  assert.equal(readFraction('import', 1, true), READ_IMPORT_END);
  assert.ok(readFraction('import', 0.5, true) > READ_COUNT_SHARE && readFraction('import', 0.5, true) < READ_IMPORT_END);
  assert.equal(readFraction('count', 2, false), 1);
  assert.equal(readFraction('count', -1, false), 0);
});

test('the read step reports each file counted', async () => {
  const ids = Array.from({ length: DOWNLOAD_BATCH * 4 }, (_, i) => `id${i}`);
  const { calls } = fakeDivelogs({ ids });
  const reads = [];
  await downloadDivelogsResumable(calls, { user: 'u', password: 'p' }, newDownloadProgress(), (s) => s.phase === 'read' && reads.push(s.read), () => false);
  assert.deepEqual(reads, [0, 0.25, 0.5, 0.75, 1]);
});

test('the interrupted screen: the mock-up’s texts, « Annuler » and « Reprendre »', () => {
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.interrupted, 'Téléchargement interrompu');
  assert.equal(fr.interruptedDetail, '{done} sur {total} · la connexion à Internet a été perdue.');
  assert.equal(fr.interruptedHelp.other, 'Les {n} plongées déjà téléchargées sont gardées. « Reprendre » télécharge seulement les autres.');
  assert.equal(fr.resume, 'Reprendre');
  const divelogs = read('components/FirstLaunchDivelogs.svelte');
  assert.match(divelogs, /welcomeSteps\.resume/);
  assert.match(divelogs, /\{#if d\.interrupted\}/);
  // On mount, an interrupted download is not started again by itself.
  assert.match(divelogs, /shown === 'importProgress' && !d\.interrupted/);
  // The step the instance was made for, not the reactive one: the leaving step of the slide gets the new `step` and must
  // not end the download (16 December 2026: its clean-up deleted the batches the new step was downloading).
  assert.match(divelogs, /const shown = step;/);
  assert.doesNotMatch(divelogs.slice(divelogs.indexOf('onMount(')), /\bif \(step ===/);
});

test('portrait: from the second step the blue panel is a 540 dp hero, the first step keeps 640 dp', () => {
  const page = read('pages/WelcomeStartRelease.svelte');
  assert.match(page, /class:bc-welcome-release--compact=\{flow\.stack\.length > 1\}/);
  assert.match(page, /height: 640px/);
  assert.match(page, /\.bc-welcome-release--compact \{\s*height: 540px;/);
});

test('every new action has the hand pointer and a hover state; no colour is written in the components', () => {
  for (const file of ['components/FirstLaunchWebdav.svelte', 'components/FirstLaunchSteps.svelte', 'components/FirstLaunchDivelogs.svelte', 'components/FirstLaunchGit.svelte']) {
    const src = read(file);
    assert.match(src, /cursor: pointer/, file);
    assert.match(src, /@media \(hover: hover\)/, file);
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{3,8}\b|rgb\(/, file);
  }
});

test('the new texts exist in French and English', () => {
  const keys = ['connectHint', 'connecting', 'connectingHelp', 'reopenPage', 'refusedTitle', 'refusedHelp', 'retry', 'webdavTitle', 'webdavAddress', 'webdavUser', 'webdavPassword', 'webdavHelp', 'webdavUnreachable', 'webdavDenied', 'gitNotEmptyHint', 'gitEmptyOpenHint', 'noLogbookTitle', 'noLogbookText', 'createHere', 'divelogsDenied', 'interrupted', 'interruptedDetail', 'interruptedHelp', 'resume'];
  for (const lang of ['fr', 'en']) for (const k of keys) assert.ok(langs[lang].welcomeSteps[k], `${lang}: ${k}`);
});

// --- The empty logbook of a tablet (part 6) ------------------------------------------------------------------

test('the logbook menu opens the first launch at its step, and its first screen can be left', () => {
  assert.deepEqual(menuEntry('open'), ['start', 'open']);
  assert.deepEqual(menuEntry('new'), ['start', 'new']);
  assert.deepEqual(menuEntry('import'), ['start', 'import']);
  assert.deepEqual(forward(menuEntry('import'), 'file'), ['start', 'import', 'importNew']);
  assert.ok(!hasBack('start'));
  assert.ok(hasBack('start', true));
  assert.ok(!hasBack('importProgress', true));
  assert.deepEqual(back(menuEntry('open')), ['start']);
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /hasBack\(step, flow\.origin === 'menu'\)/);
  // The leaving itself is lib/open-offer.svelte.js's (shared with « S’abonner » of the account sheet, 10 December 2026).
  assert.match(steps, /function leave\(\) \{[^}]*leaveFirstLaunch\(\);/);
  const offerEntry = read('lib/open-offer.svelte.js');
  assert.match(offerEntry, /export function leaveFirstLaunch\(\) \{[^}]*logbook\.welcome = false;\s*resetFlow\(\);/);
  // Opened from the account sheet, leaving shows the sheet again.
  assert.match(offerEntry, /resetFlow\(\);\s*if \(toAccount\) navigation\.accountOpen = true;/);
  const state = read('lib/first-launch.svelte.js');
  assert.match(state, /export function enterFromMenu\(first, \{ replace = false, file = null, intoOpen = false \} = \{\}\) \{\s*resetFlow\(\);\s*flow\.origin = 'menu';/);
  assert.match(state, /export function resetFlow\(\) \{\s*flow\.origin = '';\s*flow\.replace = false;\s*flow\.intoOpen = false;\s*flow\.menuFile = null;/);
});

test('« Nouveau carnet » and « Importer un carnet… » replace the open logbook at the end of the first launch (task 2026-12-07-535)', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  // « Créer le carnet » and « Importer le carnet » replace in place; a .benthic file too, without the account's data on Benthic+.
  assert.match(steps, /if \(flow\.replace && !windowTakes\) return void replaceFromMenu\(\);/);
  assert.match(steps, /async function replaceFromMenu\(\) \{[\s\S]*?const imports = importer\(\);\s*await replaceOpenLogbook\(imports\);\s*rememberName\(\);/);
  // « Importer un carnet… » says when it is done (10 December 2026); « Nouveau carnet » has nothing to import.
  assert.match(steps, /if \(imports\) showSnackbar\(t\(logbook\.dives\.length \? 'benthicImport\.done' : 'benthicImport\.doneNoDives'/);
  assert.match(steps, /logbookOnly: replacing && logbook\.benthicPlus,/);
  assert.match(steps, /if \(staged\) await replaceOpenLogbook\(\(\) => importData\('logbook\.ssrf', \{ path: staged\.path \}\)\);/);
  // The file picked in the menu is read as on the import step.
  assert.match(steps, /const file = flow\.menuFile;\s*if \(!file \|\| busy\) return;\s*untrack\(\(\) => \{\s*flow\.menuFile = null;\s*void bring\(\[file\]\);/);
  const page = read('pages/Logbook.svelte');
  assert.match(page, /async function importLogbook\(\) \{\s*if \(!\(await replaceAsked\(\)\)\) return;\s*logbookFileInput\?\.click\(\);/);
  assert.match(page, /enterFromMenu\('import', \{ replace: true, file \}\);\s*logbook\.welcome = true;/);
  assert.match(page, /accept=\{logbookAccept\(Capacitor\.getPlatform\(\)\)\}/);
});

test('the full logbook menu: the same block on tablets, iPhone and the Android phone, then Filtrer, Renuméroter, Ordinateurs (tasks 2026-12-07-535 and 2026-12-16-611)', () => {
  const page = read('pages/Logbook.svelte');
  const menu = page.slice(page.indexOf('<Popover class="bc-menu bc-logbook-menu"'), page.indexOf('{#if exporting}'));
  const order = ["welcomeSteps.menuRename'", "welcomeSteps.menuNew'", "welcomeSteps.menuImport'", "welcomeSteps.menuExport'", 'logbook.menuFilter', "logbook.menuRenumber'", "settings.logbookComputers.title'"].map((k) => menu.indexOf(k));
  assert.ok(order.every((i) => i > 0) && [...order].sort((a, b) => a - b).join() === order.join(), 'rename, new, import, export, then filter, renumber, computers');
  assert.match(page, /const logbookBlock = \$derived\(!desktopApp\);/);
  assert.match(page, /const androidPhoneMenu = \$derived\(!desktopApp && layout\.phone && !theme\.ios\);/);
  // The Android phone: its label (android-carnet-menu, android-carnet-menu-gratuit) and the two-line items of the tablet's menu.
  assert.match(menu, /\{:else if androidPhoneMenu && !selecting\}\s*<li class="bc-menu-label bc-logbook-menu--label">\{phoneMenuLabel\}<\/li>/);
  assert.match(menu, /<List noChevron mediaList=\{tabletMenu \|\| androidPhoneMenu\}>/);
  assert.doesNotMatch(page, /to-do #335|iphoneMenu/);
  // « Remplace « Mon carnet » » under both, when the logbook has dives (twoLines).
  assert.equal((menu.match(/supporting=\{replacesLine\} twoLines/g) ?? []).length, 2);
  assert.match(page, /const replacesLine = \$derived\(replaceKind \? t\('welcomeSteps\.menuReplaces'/);
  assert.equal(langs.fr.welcomeSteps.menuReplaces, 'Remplace « {name} »');
  assert.equal(langs.en.welcomeSteps.menuReplaces, 'Replaces “{name}”');
  assert.equal(langs.fr.logbook.place.phone, 'sur ce téléphone');
  assert.equal(langs.fr.logbook.place.plus, 'Benthic+');
});

test('the empty logbook menu: rename, new and import enter the first launch, export is off (task 2026-12-07-535)', () => {
  const page = read('pages/Logbook.svelte');
  const menu = page.slice(page.indexOf('bc-logbook-empty-menu" backdrop'), page.indexOf('Overflow menu: Filter'));
  const order = ['menuRename', 'menuNew', 'menuImport', 'menuExport'];
  const at = order.map((k) => menu.indexOf(`welcomeSteps.${k}'`));
  assert.ok(at.every((i) => i > 0) && [...at].sort((a, b) => a - b).join() === at.join(), 'the four items, in the mock-up’s order');
  assert.doesNotMatch(menu, /menuMove/, 'no « Changer d’endroit » (task 298)');
  assert.match(menu, /welcomeSteps\.menuExportNone'\)\} disabled/);
  assert.match(menu, /welcomeSteps\.menuNew'\)\} onclick=\{newLogbook\}/);
  assert.match(menu, /welcomeSteps\.menuImport'\)\} onclick=\{importLogbook\}/);
  assert.doesNotMatch(page, /menuOpenOther|openFirstLaunch/, '« Ouvrir un autre carnet » is gone');
  assert.doesNotMatch(menu, /logbookSettings|menuSettings|Réglages du carnet/);
  assert.match(page, /async function newLogbook\(\) \{\s*if \(!\(await replaceAsked\(\)\)\) return;\s*enterFromMenu\('new', \{ replace: true \}\);\s*logbook\.welcome = true;/);
  // Only the release tablet's empty logbook has it.
  assert.match(page, /\{#if releaseEmpty\}\s*<!-- The empty logbook of the release edition/);
  const fr = langs.fr.welcomeSteps;
  assert.equal(fr.menuRename, 'Renommer le carnet');
  assert.equal(fr.menuOpenOther, undefined);
  assert.equal(fr.menuNew, 'Nouveau carnet');
  assert.equal(fr.menuImport, 'Importer un carnet…');
  assert.equal(fr.menuExport, 'Exporter le carnet');
  assert.equal(fr.menuExportNone, 'Aucune plongée à exporter');
  for (const lang of ['fr', 'en']) for (const k of ['menuRename', 'menuNew', 'menuImport', 'menuReplaces', 'menuExport', 'menuExportNone']) assert.ok(langs[lang].welcomeSteps[k], `${lang}: ${k}`);
});

test('the tablet empty logbook has no profile drawing (task 2026-12-07-546) and its column fills the pane in portrait', () => {
  const empty = read('components/ReleaseEmptyLogbook.svelte');
  assert.doesNotMatch(empty, /DecorativeProfile|bc-release-empty--profile/);
  assert.match(empty, /@media \(orientation: portrait\)/);
  // The list pane takes the whole width in portrait while the column is alone.
  assert.match(read('App.svelte'), /:has\(\.bc-release-empty\)\) \{\s*--f7-page-master-width: 100%;/);
});

test('the first launch\'s import lands on the logbook and says when it is done, whatever section is under it (10 December 2026)', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /import \{ goToSection \} from '\.\.\/lib\/navigation\.svelte\.js';/);
  // « Seulement sur cet appareil » / « Importer le carnet »: the logbook section, then « Carnet « … » importé: n plongées. ».
  assert.match(steps, /const imports = importer\(\);\s*await createDeviceLogbook\([\s\S]*?imports,\s*\);\s*const name = sanitiseLogbookName\(flow\.name\);\s*resetFlow\(\);[\s\S]*?await goToSection\('logbook'\);\s*if \(imports\) showSnackbar\(t\(logbook\.dives\.length \? 'benthicImport\.done' : 'benthicImport\.doneNoDives', \{ name, n: logbook\.dives\.length \}\)\);/);
  // A .benthic file creating the device's logbook lands there too.
  assert.match(steps, /dropStaged\(source\);\s*if \(!replacing\) await goToSection\('logbook'\);/);
});
