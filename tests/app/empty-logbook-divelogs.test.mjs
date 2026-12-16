// « Télécharger depuis divelogs.de » of the empty logbook in the beta (12 December 2026): it opened the alpha's account flow
// (BringLogbook, then ImportProgress « Nouveau compte · étape 2 sur 2 »), whose last step needs a Subsurface-cloud account
// the beta never has, so every import failed after the download. It now opens the first launch's divelogs.de form and
// progress over the logbook, and the dives read go into the open logbook. The screens are read from their source; the
// logic runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { back, forward, hasBack, leavesFirstLaunch, menuEntry, systemBack } from '../../app/src/lib/first-launch-steps.js';
import { addDownloadToLogbook } from '../../app/src/lib/first-launch-import.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const code = (e) => String(e?.message ?? '').split(':')[0].trim();

test('beta: the empty logbook opens the first launch on the divelogs.de form, never the account flow', () => {
  const logbook = read('pages/Logbook.svelte');
  const choose = logbook.match(/function choose\(key\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
  assert.match(choose, /else if \(key === 'divelogs' && isRelease\) openDivelogs\(\);\s*else f7router\.navigate\(routes\[key\]\);/);
  const open = logbook.match(/function openDivelogs\(\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
  assert.match(open, /enterFromMenu\('divelogs', \{ intoOpen: true \}\);/);
  assert.match(open, /logbook\.welcome = true;/);
  // No address in the beta: Framework7 follows a link's href even when the click is prevented.
  assert.match(logbook, /\.\.\.\(isRelease \? \{\} : \{ divelogs: '\/welcome\/import' \}\),/);
  assert.match(logbook, /<a href=\{routes\[c\.key\] \?\? '#'\} class="bc-logbook--empty-option"/);
  // The release first launch shows that step with the form of FirstLaunchDivelogs.
  assert.match(read('components/FirstLaunchSteps.svelte'), /\{:else if step === 'importDivelogs' \|\| step === 'importProgress'\}\s*<FirstLaunchDivelogs \{step\} onread=\{divelogsRead\} \/>/);
});

test('beta: no other way leads to BringLogbook or ImportProgress (the pages that reach them are alpha routes)', () => {
  const app = read('App.svelte');
  const alphaBlocks = [...app.matchAll(/\.\.\.\(isRelease\s*\?\s*\[\]\s*:\s*\[([\s\S]*?)\]\),/g)].map((m) => m[1]).join('\n');
  // The pages that navigate to /welcome/import or /account/import: sign-in, account creation, the e-mail code.
  for (const page of ['SignIn', 'CreateAccount', 'ConfirmCode']) {
    const lines = app.split('\n').filter((l) => l.includes(`./pages/${page}.svelte`));
    assert.ok(lines.length, page);
    for (const line of lines) assert.ok(alphaBlocks.includes(line.trim()), `${page} is an alpha route: ${line.trim()}`);
  }
});

test('step machine: the divelogs.de form entered from the empty logbook, « Retour » and the system Back leave', () => {
  const stack = menuEntry('divelogs');
  assert.deepEqual(stack, ['start', 'importDivelogs']);
  assert.ok(hasBack('importDivelogs', true));
  assert.ok(leavesFirstLaunch(stack, true));
  assert.deepEqual(systemBack(stack, true), { kind: 'leave' });
  // « Importer » opens the progress; « Annuler » or a failure come back to the form, still leavable.
  const progress = forward(stack, 'submit');
  assert.deepEqual(progress, ['start', 'importDivelogs', 'importProgress']);
  assert.ok(!leavesFirstLaunch(progress, true));
  assert.equal(systemBack(progress, true).kind, 'cancel');
  assert.deepEqual(back(progress), stack);
  // The usual first launch is unchanged: its divelogs.de form goes back to « Importer un carnet ».
  assert.ok(!leavesFirstLaunch(['start', 'import', 'importDivelogs'], true));
  assert.ok(!leavesFirstLaunch(stack, false));
});

test('the dives read go into the open logbook, never to « Nouveau carnet » or an account', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  const onread = steps.match(/function divelogsRead\(read\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
  assert.match(onread, /if \(flow\.intoOpen\) void divelogsIntoOpen\(read\);\s*else importIsRead\(/);
  const into = steps.match(/async function divelogsIntoOpen\(read\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
  // The files are imported without the import line (FileImportProgress): the read step's bar shows it, and the logbook is
  // saved once after the last file, failure or not.
  assert.match(into, /const importer = quietImporter\('divelogs\.dld'\);/);
  assert.match(into, /addDownloadToLogbook\(\s*\{ import: \(path\) => importer\.import\(path\)/);
  assert.match(into, /\(done, total\) => \(flow\.divelogs\.read = readFraction\('import', done \/ total, true\)\)/);
  assert.match(into, /\} finally \{\s*await importer\.finish\(\);/);
  assert.doesNotMatch(into, /importData|importProgress\.(begin|session|phase)/);
  const lb = read('lib/logbook.svelte.js');
  const quiet = lb.match(/export function quietImporter\(name\) \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.match(quiet, /BenthicCore\.importDives\(\{ name, path \}\)/);
  assert.doesNotMatch(quiet, /importProgress/);
  assert.equal(quiet.match(/persistChanges\(\)/g)?.length, 1);
  assert.match(into, /leave\(\);/);
  assert.match(into, /offerUndo\(t\('logbook\.imported', \{ n: added \}\), undefined, 6000, steps\)/);
  assert.doesNotMatch(into, /createLog|importIsRead|replaceOpenLogbook/);
  // The progress does not say « vous choisirez ensuite où garder le carnet »: the dives go into this logbook.
  assert.match(read('components/FirstLaunchDivelogs.svelte'), /t\(desktopApp \|\| flow\.intoOpen \? 'welcomeSteps\.progressHelpDesktop' : 'welcomeSteps\.progressHelp'\)/);
  const state = read('lib/first-launch.svelte.js');
  assert.match(state, /flow\.intoOpen = intoOpen;/);
  assert.match(state, /flow\.replace = false;\s*flow\.intoOpen = false;/);
});

test('addDownloadToLogbook: each file imported in turn, one undoable step each', async () => {
  const imported = [];
  const discarded = [];
  const calls = {
    import: async (path) => (imported.push(path), path === 'b' ? 40 : 10),
    discard: async ({ path }) => discarded.push(path),
  };
  assert.deepEqual(await addDownloadToLogbook(calls, { path: 'a', paths: ['a', 'b', 'c'] }, code), { added: 60, steps: 3 });
  assert.deepEqual(imported, ['a', 'b', 'c']);
  assert.deepEqual(discarded, []);
  // One file (the download that does not resume).
  assert.deepEqual(await addDownloadToLogbook(calls, { path: 'x' }, code), { added: 10, steps: 1 });
});

test('addDownloadToLogbook: the progress counts every file, a skipped one too', async () => {
  const seen = [];
  const calls = {
    import: async (path) => {
      if (path === 'b') throw new Error('NO_NEW_DIVES: nothing');
      return 5;
    },
    discard: async () => {},
  };
  await addDownloadToLogbook(calls, { path: 'a', paths: ['a', 'b', 'c', 'd'] }, code, (done, total) => seen.push(`${done}/${total}`));
  assert.deepEqual(seen, ['1/4', '2/4', '3/4', '4/4']);
});

test('addDownloadToLogbook: nothing new is skipped; a failure discards the files left and goes on', async () => {
  const discarded = [];
  const failing = (bad) => ({
    import: async (path) => {
      if (path === 'b') throw new Error(bad);
      return 5;
    },
    discard: async ({ path }) => discarded.push(path),
  });
  assert.deepEqual(await addDownloadToLogbook(failing('NO_NEW_DIVES: nothing'), { path: 'a', paths: ['a', 'b', 'c'] }, code), { added: 10, steps: 2 });
  assert.deepEqual(discarded, []);
  await assert.rejects(addDownloadToLogbook(failing('IMPORT_FAILED'), { path: 'a', paths: ['a', 'b', 'c', 'd'] }, code), /IMPORT_FAILED/);
  assert.deepEqual(discarded, ['c', 'd']);
});
