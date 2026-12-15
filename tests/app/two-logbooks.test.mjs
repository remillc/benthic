// « Quel carnet gardez-vous ? » (inbox task 2026-12-10-567, to-do #347): when a sign-in to Benthic+ asks which logbook to
// keep, the order of each way (the device's logbook written to a file before it is removed; nothing removed on a failure;
// the account's logbook replaced by a new version, never a forced push), the texts in every language, and the screen,
// read from its source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterServerLookup } from '../../app/src/lib/server-create.js';
import {
  DEVICE_ACCOUNT_KEY,
  backupFileName,
  deviceLogbookAccount,
  forgetDeviceAccount,
  keepAccount,
  keepDevice,
  logbookSummary,
  placeKey,
  rememberDeviceAccount,
  sameAccount,
} from '../../app/src/lib/two-logbooks.js';
import { nextStep, systemBack } from '../../app/src/lib/first-launch-steps.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const repo = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es'];
const langs = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

/** A device store in memory. */
function memoryStore() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

// --- When the question is asked -----------------------------------------------------------------------------

test('the question comes only when the account and this device each hold a different logbook', () => {
  // A device with 3 dives, an account with another logbook: the question.
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 3 }), 'choose');
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 3, sameAccount: false }), 'choose');
  // The same account signed in again on the same device: no question, the account's logbook is synced as before.
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 3, sameAccount: true }), 'download');
  // No dives on the device: nothing to lose, the account's logbook is downloaded.
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 0 }), 'download');
  // No logbook on the server: unchanged (send or blank).
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 3 }), 'send');
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 3, sameAccount: true }), 'send');
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 0 }), 'blank');
});

test('a logbook last synced with this same account is recognised by its repository, whatever the address’s form', () => {
  const store = memoryStore();
  assert.equal(deviceLogbookAccount(store), null);
  assert.equal(sameAccount(deviceLogbookAccount(store), 'https://git.benthicdivelog.app/u/abc.git'), false);
  rememberDeviceAccount('https://git.benthicdivelog.app/u/abc.git', store);
  assert.equal(store.m.get(DEVICE_ACCOUNT_KEY), 'git.benthicdivelog.app/u/abc');
  assert.equal(sameAccount(deviceLogbookAccount(store), 'https://GIT.benthicdivelog.app/u/abc'), true);
  assert.equal(sameAccount(deviceLogbookAccount(store), 'https://git.benthicdivelog.app/u/other.git'), false);
  assert.equal(sameAccount(deviceLogbookAccount(store), ''), false);
  forgetDeviceAccount(store);
  assert.equal(deviceLogbookAccount(store), null);
  // A key of the device store (one place for the device's remembered values), named bc.<name>.
  assert.match(DEVICE_ACCOUNT_KEY, /^bc\./);
});

test('the device’s logbook is marked as the account’s when it is sent to it at a sign-in', () => {
  const create = read('components/FirstLaunchServerCreate.svelte');
  assert.match(create, /if \(next === 'sending'\) \{[\s\S]*?if \(c\.source === 'device'\) rememberDeviceAccount\(access\.repositoryUrl\)/);
  const server = read('components/FirstLaunchServer.svelte');
  assert.match(server, /sameAccount\(deviceLogbookAccount\(\), access\.repositoryUrl\)/);
  assert.match(server, /afterServerLookup\(\{ serverHasLogbook: true, deviceDives: device\.dives, sameAccount: same \}\) === 'choose'/);
});

// --- What the cards say -------------------------------------------------------------------------------------

test('each card counts its dives, its sites and the date of its latest dive', () => {
  assert.deepEqual(
    logbookSummary([
      { site: 'Bonne Anse', date: '2026-11-20T10:00:00' },
      { site: 'Bonne Anse', date: '2026-11-28T09:30:00' },
      { site: 'Les Escoumins', date: '2025-07-01T11:00:00' },
      { site: '', date: '2026-01-02T08:00:00' },
    ]),
    { dives: 4, sites: 2, last: '2026-11-28T09:30:00' },
  );
  assert.deepEqual(logbookSummary([]), { dives: 0, sites: 0, last: '' });
});

test('the file is named « Carnet du 10 déc. 2026.benthic », in the language shown', () => {
  const tOf = (lang) => (key, values) => langs[lang].twoLogbooks.fileName.replace('{date}', values.date);
  const day = new Date(2026, 11, 10, 15, 0);
  assert.equal(backupFileName(tOf('fr'), 'fr-FR', day), 'Carnet du 10 déc. 2026.benthic');
  assert.equal(backupFileName(tOf('en'), 'en-US', day), 'Logbook of Dec 10, 2026.benthic');
  assert.match(backupFileName(tOf('de'), 'de-DE', day), /^Logbuch vom 10\. Dez\. 2026\.benthic$/);
  // A date written with slashes never makes folders.
  assert.doesNotMatch(backupFileName(() => 'Carnet du 10/12/2026', 'fr', day), /\//);
  assert.equal(placeKey('files'), 'twoLogbooks.placeFiles');
  assert.equal(placeKey('downloads'), 'twoLogbooks.placeDownloads');
  assert.equal(langs.fr.twoLogbooks.placeFiles, 'Fichiers › Benthic');
  assert.equal(langs.fr.twoLogbooks.placeDownloads, 'Téléchargements');
});

// --- Keeping the account's logbook --------------------------------------------------------------------------

/** The account's way with every step recorded; `fail` names the step that throws. */
function accountWay(fail = '') {
  const done = [];
  const step = (name, value) => async () => {
    done.push(name);
    if (fail === name) throw Object.assign(new Error(name), { code: name === 'downloadAccount' ? 'UNREACHABLE' : 'FAILED' });
    return value;
  };
  return {
    done,
    deps: {
      writeDeviceFile: step('writeDeviceFile', { name: 'Carnet du 10 déc. 2026.benthic', place: 'downloads' }),
      downloadAccount: step('downloadAccount'),
      removeDeviceLogbook: step('removeDeviceLogbook'),
      forgetDeviceAccount: () => done.push('forgetDeviceAccount'),
    },
  };
}

test('keeping the account’s: the file is written first, the account’s logbook copied, and only then the device’s removed', async () => {
  const way = accountWay();
  const stages = [];
  const file = await keepAccount(way.deps, { onStage: (s, f) => stages.push([s, f?.name ?? '']) });
  assert.deepEqual(way.done, ['writeDeviceFile', 'downloadAccount', 'removeDeviceLogbook', 'forgetDeviceAccount']);
  assert.deepEqual(file, { name: 'Carnet du 10 déc. 2026.benthic', place: 'downloads' });
  assert.deepEqual(stages, [
    ['saving', ''],
    ['download', 'Carnet du 10 déc. 2026.benthic'],
    ['removing', 'Carnet du 10 déc. 2026.benthic'],
  ]);
});

test('keeping the account’s: a failure at any step removes nothing', async () => {
  for (const fail of ['writeDeviceFile', 'downloadAccount']) {
    const way = accountWay(fail);
    await assert.rejects(keepAccount(way.deps), (e) => e.message === fail);
    assert.ok(!way.done.includes('removeDeviceLogbook'), fail);
    assert.ok(!way.done.includes('forgetDeviceAccount'), fail);
  }
  // A file the platform could not name is no file: nothing goes on.
  const way = accountWay();
  way.deps.writeDeviceFile = async () => ({ name: '', place: 'downloads' });
  await assert.rejects(keepAccount(way.deps));
  assert.deepEqual(way.done, []);
});

test('keeping the account’s: « Réessayer » does not write the file twice', async () => {
  const way = accountWay();
  const kept = { name: 'Carnet du 10 déc. 2026.benthic', place: 'files' };
  const file = await keepAccount(way.deps, { file: kept });
  assert.deepEqual(way.done, ['downloadAccount', 'removeDeviceLogbook', 'forgetDeviceAccount']);
  assert.equal(file, kept);
});

// --- Keeping the device's logbook ---------------------------------------------------------------------------

/** The device's way with every call recorded; `fail` names the call that throws. */
function deviceWay(fail = '') {
  const done = [];
  return {
    done,
    deps: {
      connectAccount: async () => {
        done.push('connectAccount');
        if (fail === 'connectAccount') throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      },
      history: async (action, args = []) => {
        done.push(`${action}${args.length ? ` ${args[0]}` : ''}`);
        if (action === 'info') return { head: 'account-head' };
        if (action === 'adopt') return fail === 'adopt' ? { result: 'none', head: null } : { result: 'adopted', head: 'device-head' };
        if (action === 'restore') return { commit: 'new' };
        return {};
      },
      push: async () => {
        done.push('push');
        if (fail === 'push') throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      },
      rememberDeviceAccount: () => done.push('rememberDeviceAccount'),
    },
  };
}

test('keeping the device’s: a new version on top of the account’s logbook, then a push (its history stays)', async () => {
  const way = deviceWay();
  const stages = [];
  await keepDevice(way.deps, { onStage: (s) => stages.push(s) });
  assert.deepEqual(way.done, ['connectAccount', 'info', 'adopt', 'restore device-head', 'push', 'rememberDeviceAccount']);
  assert.deepEqual(stages, ['connect', 'send']);
  // The code never rewrites the server's history: the push is the sync's (pushToServer), no force anywhere.
  const lib = read('lib/two-logbooks.js');
  assert.doesNotMatch(lib, /forcePush|--force|force:\s*true/);
});

test('keeping the device’s: a failure leaves the account’s logbook as it was', async () => {
  // The server cannot be reached: nothing is made.
  let way = deviceWay('connectAccount');
  await assert.rejects(keepDevice(way.deps));
  assert.deepEqual(way.done, ['connectAccount']);
  // The device's logbook has no history to bring: nothing is made.
  way = deviceWay('adopt');
  await assert.rejects(keepDevice(way.deps));
  assert.ok(!way.done.some((d) => d.startsWith('restore')));
  // The push fails: the account's content is put back as a version of its own, so no later sync sends the device's
  // logbook without the diver's choice; the device is not marked as the account's.
  way = deviceWay('push');
  await assert.rejects(keepDevice(way.deps));
  assert.deepEqual(way.done, ['connectAccount', 'info', 'adopt', 'restore device-head', 'push', 'restore account-head']);
});

// --- The steps and the screen ------------------------------------------------------------------------------

test('the question is one step without « Retour »; the system Back does nothing there', () => {
  assert.equal(nextStep('serverTwoLogbooks', 'pair'), 'benthicPlusPair');
  assert.deepEqual(systemBack(['start', 'benthicPlusConnect', 'server', 'serverCode', 'serverTwoLogbooks'], false), { kind: 'ignore' });
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /step === 'serverDownload' \|\| step === 'serverTwoLogbooks'\}\s*<FirstLaunchServer/);
  assert.match(steps, /const OWN_HEADING = \[[^\]]*'serverTwoLogbooks'/);
});

test('the screen: the account’s card first, « Garder ce carnet » disabled until a card is picked', () => {
  const screen = read('components/FirstLaunchServer.svelte');
  assert.match(screen, /\{#each \/\*\* @type \{const\} \*\/ \(\['account', 'device'\]\) as which/);
  assert.match(screen, /role="radio" aria-checked=\{picked\}/);
  assert.match(screen, /class="bc-first-launch-server--action bc-two-logbooks--keep" disabled=\{!two\.pick \|\| twoBusy\}/);
  // « Annuler la connexion » and « Revenir au carnet de … » sign out (the server's session too) and open the device's logbook.
  assert.match(screen, /async function twoSignOut\(\) \{[\s\S]*?await signOut\(\{ deleteCopy: false \}\);[\s\S]*?await startWithoutAccount\(\);/);
  assert.match(screen, /onclick=\{twoSignOut\}>\{t\('twoLogbooks\.cancel'\)\}/);
  assert.match(screen, /onclick=\{twoSignOut\}>\{t\(dk\('back'\)\)\}/);
  // « Réessayer » goes back to the choice, the way that failed picked.
  assert.match(screen, /function twoAgain\(\) \{\s*two\.pick = two\.way;[\s\S]*?two\.phase = 'choose';/);
  // The keep-the-account's way writes the .benthic file through the platform's visible folder on the desktop only (phones and
  // tablets write none since inbox task 2026-12-15-603), and removes the device's logbook through the core.
  assert.match(screen, /writeDeviceFile: desktopApp \? \(\) => writeDeviceBackup\(BenthicCore, two\.fileName\) : null/);
  assert.match(screen, /removeDeviceLogbook: \(\) => BenthicCore\.deviceLog\(\{ action: 'remove' \}\)/);
  // Android draws the wavy bar, iOS and the desktop the flat one.
  assert.match(screen, /const wavy = !ios && !desktopApp;/);
  const file = read('lib/two-logbooks-file.js');
  assert.match(file, /core\.saveVisibleFile\(\{ uri: file\.uri \?\? file\.path, name \}\)/);
  assert.match(file, /finally \{\s*await discardExport\(file\);/);
});

test('every platform can write the file where it is seen and remove the device’s logbook', () => {
  const kotlin = repo('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(kotlin, /fun saveVisibleFile\(call: PluginCall\)/);
  assert.match(kotlin, /MediaStore\.Downloads\.EXTERNAL_CONTENT_URI/);
  assert.match(kotlin, /"remove" -> \{[\s\S]*?repoDir\.deleteRecursively\(\)/);
  const swift = repo('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /CAPPluginMethod\(name: "saveVisibleFile"/);
  assert.match(swift, /@objc func saveVisibleFile\(_ call: CAPPluginCall\)/);
  assert.match(swift, /case "remove":[\s\S]*?removeItem\(at: repoDir\)/);
  const plist = repo('app/ios/App/App/Info.plist');
  assert.match(plist, /<key>UIFileSharingEnabled<\/key>\s*<true\/>/);
  assert.match(plist, /<key>LSSupportsOpeningDocumentsInPlace<\/key>\s*<true\/>/);
  const desktop = repo('plugins/benthic-core/desktop.js');
  assert.match(desktop, /async saveVisibleFile\(options\)/);
  assert.match(desktop, /options\?\.action === 'remove'/);
  const bridge = repo('desktop/bridge.cjs');
  assert.match(bridge, /ipcMain\.handle\('bc:saveVisible'/);
  assert.match(bridge, /app\.getPath\('downloads'\)/);
  assert.match(bridge, /COPYFILE_EXCL/);
  assert.match(repo('desktop/preload.cjs'), /saveVisible: \(options\) => invoke\('bc:saveVisible', options\)/);
  const api = repo('plugins/benthic-core/core-api.js');
  assert.match(api, /saveVisibleFile: \(options\) => native\.saveVisibleFile\(options\)/);
});

// --- The texts ---------------------------------------------------------------------------------------------

test('the texts exist in French, English, German and Spanish, for every kind of device', () => {
  const common = ['title', 'accountLabel', 'accountName', 'last', 'deviceNote', 'keep', 'cancel', 'fileName', 'placeDownloads', 'placeFiles', 'filePath', 'downloadStep', 'keepOpen', 'accountDoneTitle', 'deviceDoneTitle', 'open'];
  const perDevice = ['label', 'accountNote', 'saving', 'copy', 'sending', 'accountDone', 'deviceDone', 'failed', 'check', 'back'];
  for (const lang of LANGS) {
    const block = langs[lang].twoLogbooks;
    for (const key of common) assert.ok(typeof block[key] === 'string' && block[key], `${lang} ${key}`);
    for (const key of ['dives', 'sites']) assert.ok(block[key].one && block[key].other, `${lang} ${key}`);
    for (const kind of ['phone', 'tablet', 'iphone', 'ipad', 'desktop']) {
      for (const key of perDevice) assert.ok(block.device[kind][key], `${lang} ${kind} ${key}`);
      for (const key of ['accountNote', 'accountDone']) assert.match(block.device[kind][key], /\{place\}[\s\S]*\{file\}/, `${lang} ${kind} ${key}`);
    }
  }
  const fr = langs.fr.twoLogbooks;
  assert.equal(fr.title, 'Quel carnet gardez-vous ?');
  assert.equal(fr.keep, 'Garder ce carnet');
  assert.equal(fr.cancel, 'Annuler la connexion');
  assert.equal(fr.device.phone.label, 'Sur ce téléphone');
  assert.equal(fr.device.ipad.label, 'Sur cet iPad');
  assert.equal(fr.device.phone.accountNote, 'Le carnet de ce téléphone est enregistré dans {place}, sous « {file} », puis retiré de l’app. Vous pourrez le réimporter.');
  assert.equal(fr.deviceNote, 'Il remplace le carnet du compte. L’ancien reste dans l’historique du compte, et Sauvegarde et restauration permet d’y revenir.');
  assert.equal(fr.device.desktop.deviceDone, 'Le carnet de cet ordinateur est maintenant celui du compte. L’ancien est dans Sauvegarde et restauration.');
  assert.equal(fr.device.iphone.failed, 'Rien n’a été effacé. Le carnet de cet iPhone est toujours ouvert dans l’app.');
  assert.equal(fr.device.phone.back, 'Revenir au carnet de ce téléphone');
});
