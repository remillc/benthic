// The account sync screens (task 2026-11-23-338): the pure rules (recovery key, countdown, « Équipement réuni »), and source
// checks that every text of the screens is in fr and en, that the screens import neither the engine nor the key
// modules, and that the locked state and the account-sheet row stay off until the wiring sets them.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import fr from '../../app/src/i18n/fr.json' with { type: 'json' };
import en from '../../app/src/i18n/en.json' with { type: 'json' };
import {
  codeTiles,
  deviceKindOf,
  minutesLeft,
  otherDeviceKinds,
  ownDeviceClass,
  joinedReport,
  normalizeRecoveryKey,
  recoveryKeyGroups,
  recoveryKeyProblem,
  recoveryKeyText,
  remainingMs,
  remainingText,
  PAIRING_LIFETIME_MS,
} from '../../app/src/lib/account-sync-screens.js';

const KEY = 'ABCDEFGHIJKLMNOPQRSTUV2345';

test('the recovery key is shown in groups of four', () => {
  assert.equal(KEY.length, 26);
  assert.deepEqual(recoveryKeyGroups(KEY), ['ABCD', 'EFGH', 'IJKL', 'MNOP', 'QRST', 'UV23', '45']);
  assert.equal(recoveryKeyText(KEY), 'ABCD EFGH IJKL MNOP QRST UV23 45');
});

test('what was typed is normalised: spaces, dashes and case do not matter', () => {
  assert.equal(normalizeRecoveryKey('abcd-efgh ijkl mnop_qrst uv23 45'), KEY);
  assert.equal(normalizeRecoveryKey(' ab–cd '), 'ABCD');
  assert.equal(normalizeRecoveryKey(recoveryKeyText(KEY)), KEY);
});

test('the key is checked while typing', () => {
  assert.equal(recoveryKeyProblem(''), 'empty');
  assert.equal(recoveryKeyProblem('abcd efgh'), 'length');
  assert.equal(recoveryKeyProblem(KEY + 'A'), 'length');
  assert.equal(recoveryKeyProblem('ABCDEFGHIJKLMNOPQRSTUV2341'), 'characters', '1 is not base32');
  assert.equal(recoveryKeyProblem('ABCDEFGHIJKLMNOPQRSTUV234!'), 'characters');
  assert.equal(recoveryKeyProblem(recoveryKeyText(KEY).toLowerCase()), '');
});

test('the pairing countdown reads « 9 min 42 s » and never « 0 s » while it works', () => {
  const nbsp = ' ';
  assert.equal(remainingText(9 * 60000 + 42000), `9${nbsp}min${nbsp}42${nbsp}s`);
  assert.equal(remainingText(PAIRING_LIFETIME_MS), `10${nbsp}min${nbsp}0${nbsp}s`);
  assert.equal(remainingText(59000), `59${nbsp}s`);
  assert.equal(remainingText(100), `1${nbsp}s`);
  assert.equal(remainingText(0), `0${nbsp}s`);
  assert.equal(remainingText(-5), `0${nbsp}s`);
  assert.equal(remainingMs(1000, 400), 600);
  assert.equal(remainingMs(1000, 4000), 0);
});

test('« Équipement réuni »: the counts, the similar pieces only when there are some, nothing when there is nothing to count', () => {
  const tr = (/** @type {string} */ key, /** @type {Record<string, unknown>} */ params = {}) => [key, ...Object.values(params)].join(' ');
  assert.deepEqual(joinedReport({ recognised: 12, added: 3, separate: 2 }, tr), [
    'accountSync.join.doneText accountSync.join.doneRecognised 12 accountSync.join.doneAdded 3',
    'accountSync.join.doneSeparate 2',
  ]);
  assert.equal(joinedReport({ recognised: 0, added: 1, separate: 0 }, tr).length, 1);
  assert.deepEqual(joinedReport({ recognised: 0, added: 0, separate: 0 }, tr), []);
  assert.deepEqual(joinedReport(null, tr), []);
});

test('the encrypted-data step names the devices: kinds read back from their names, the most recent first', () => {
  const tables = [fr.accountSync.device, en.accountSync.device];
  assert.equal(deviceKindOf('Téléphone Android', tables), 'androidPhone');
  assert.equal(deviceKindOf('  windows   computer ', tables), 'windows');
  assert.equal(deviceKindOf('iPad', tables), 'ipad');
  assert.equal(deviceKindOf('Pixel 8', tables), 'unknown');
  assert.equal(deviceKindOf('', tables), 'unknown');
  const devices = [
    { name: 'Ordinateur Windows', lastSeenAt: 100 },
    { name: 'iPad', lastSeenAt: 300 },
    { name: 'Android tablet', lastSeenAt: 200 },
    { name: 'iPad', lastSeenAt: 50 },
  ];
  assert.deepEqual(otherDeviceKinds(devices, tables), ['ipad', 'androidTablet', 'windows']);
  assert.deepEqual(otherDeviceKinds([], tables), []);
});

test('the encrypted-data step: this device, the minutes left and the code tiles', () => {
  assert.equal(ownDeviceClass({ phone: true }), 'phone');
  assert.equal(ownDeviceClass({ phone: false }), 'tablet');
  assert.equal(ownDeviceClass({ phone: true, ios: true }), 'iphone');
  assert.equal(ownDeviceClass({ phone: false, ios: true }), 'ipad');
  assert.equal(ownDeviceClass({ phone: false, desktop: true }), 'computer');
  assert.equal(minutesLeft(PAIRING_LIFETIME_MS), 10);
  assert.equal(minutesLeft(9 * 60000 + 1), 10);
  assert.equal(minutesLeft(9 * 60000), 9);
  assert.equal(minutesLeft(1), 1);
  assert.equal(minutesLeft(0), 0);
  assert.equal(minutesLeft(-5), 0);
  assert.deepEqual(codeTiles('482913'), [['4', '8', '2'], ['9', '1', '3']]);
  assert.deepEqual(codeTiles(''), [[], []]);
});

const app = new URL('../../app/src/', import.meta.url);
const screens = [
  'EncryptedDataStep',
  'PairRequestDialog',
  'PairMismatchDialog',
  'OrphanedDataDialog',
  'PairConfirmDialog',
  'PairedDialog',
  'RecoveryKeyOffer',
  'RecoveryKeyShow',
  'JoinedDialog',
  'LockedDataCard',
  'LockedLine',
  'LockedProfile',
  'StartOverDialog',
  'AccountOtherDataDialog',
  'RecoveryKeyRenewDialog',
  'NotifyAskDialog',
].map((n) => [`components/${n}.svelte`, readFileSync(new URL(`components/${n}.svelte`, app), 'utf8')]);
const libs = ['lib/two-device-notice.js', 'lib/device-name.js', 'lib/access-request-notify.js', 'lib/account-sync-screens.js'].map((f) => [f, readFileSync(new URL(f, app), 'utf8')]);
// The wiring: the host picks the screen, the flows hold the texts of the snackbars and the names of the items.
const wiring = ['components/AccountSyncHost.svelte', 'lib/account-sync-flows.svelte.js'].map((f) => [f, readFileSync(new URL(f, app), 'utf8')]);
const everything = [...screens, ...libs, ...wiring];

/** @param {any} root @param {string} path */
const lookup = (root, path) => path.split('.').reduce((node, k) => node?.[k], root);

test('every accountSync text a screen uses is in fr and en, and every text is used', () => {
  const used = new Set();
  for (const [file, source] of everything) {
    // `t('accountSync.x.y')` and the two conditional forms `t(cond ? 'accountSync.a' : 'accountSync.b')`.
    for (const [, key] of source.matchAll(/'(accountSync\.[A-Za-z.]+)'/g)) used.add(key);
    if (source.includes('`accountSync.device.${currentDeviceKind()}`')) for (const id of ['androidPhone', 'androidTablet', 'iphone', 'ipad', 'windows', 'mac', 'linux', 'unknown']) used.add(`accountSync.device.${id}`);
    // The encrypted-data step: `${k}.x` with k = 'accountSync.encrypted', and the device phrases by kind and by class.
    if (source.includes("const k = 'accountSync.encrypted'")) {
      used.delete('accountSync.encrypted');
      for (const [, key] of source.matchAll(/`\$\{k\}\.([A-Za-z]+)`/g)) used.add(`accountSync.encrypted.${key}`);
      for (const id of ['androidPhone', 'androidTablet', 'iphone', 'ipad', 'windows', 'mac', 'linux', 'unknown']) for (const g of ['your', 'the']) used.add(`accountSync.encrypted.${g}.${id}`);
      for (const id of ['phone', 'tablet', 'iphone', 'ipad', 'computer']) for (const g of ['this', 'thisStart']) used.add(`accountSync.encrypted.${g}.${id}`);
    }
    for (const [, key] of source.matchAll(/`(accountSync\.join)\.\$\{counter\.id\}`/g)) for (const id of ['recognised', 'added', 'toConfirm']) used.add(`${key}.${id}`);
    assert.ok(source.length, file);
  }
  for (const file of ['components/AccountSheet.svelte', 'components/DesktopAccountSheet.svelte', 'components/FirstLaunchBenthicPlus.svelte', 'pages/Settings.svelte', 'components/NotifyRefusedBanner.svelte', 'components/SyncStatus.svelte', 'components/NavRailAccount.svelte', 'lib/push-notifications.svelte.js']) {
    const extra = readFileSync(new URL(file, app), 'utf8');
    for (const [, key] of extra.matchAll(/'(accountSync\.[A-Za-z.]+)'/g)) used.add(key);
  }
  /** A text, or its plural forms. @param {any} v */
  const isText = (v) => typeof v === 'string' || (typeof v === 'object' && v !== null && typeof v.other === 'string');
  for (const key of used) {
    assert.ok(isText(lookup(fr, key)), `${key} missing in fr.json`);
    assert.ok(isText(lookup(en, key)), `${key} missing in en.json`);
  }
  /** @param {any} node @param {string} prefix @param {string[]} out */
  const leaves = (node, prefix, out = []) => {
    for (const [k, v] of Object.entries(node)) isText(v) ? out.push(`${prefix}.${k}`) : leaves(v, `${prefix}.${k}`, out);
    return out;
  };
  for (const key of leaves(fr.accountSync, 'accountSync')) assert.ok(used.has(key), `${key} is in fr.json but no screen uses it`);
  assert.deepEqual(leaves(en.accountSync, 'accountSync'), leaves(fr.accountSync, 'accountSync'), 'fr and en have the same keys, in the same order');
});

test('the texts keep the task’s words', () => {
  // Inbox task 2026-12-01-466 replaced « jumeler / appareil jumelé » by « donner son accord / approuver » and the unlock dialog by the
  // full-screen encrypted-data step. Task 2026-12-07-534: the join runs by itself and says so in « Équipement réuni »; the account
  // sheet's row of a locked device reads « Ouvrir vos informations chiffrées ».
  assert.equal(fr.accountSync.join.doneTitle, 'Équipement réuni');
  assert.equal(fr.accountSync.join.doneText, 'L’équipement de cet appareil est maintenant dans votre compte et se synchronise avec vos autres appareils : {recognised}, {added}.');
  assert.equal(fr.accountSync.join.doneSeparate.other, '{n} pièces semblables sont gardées séparément. Si c’est la même pièce, fusionnez-les depuis leur fiche dans Équipement.');
  assert.equal(fr.accountSync.pair.lockedEntry, 'Ouvrir vos informations chiffrées');
  assert.equal(fr.accountSync.pair.lockedLine, 'À approuver sur un autre de vos appareils');
  assert.equal(fr.accountSync.startOver.confirm, 'Effacer et repartir');
  assert.equal(fr.accountSync.encrypted.welcomeTitle, 'Votre carnet est là. Il reste vos informations chiffrées.');
  assert.equal(fr.accountSync.encrypted.approveTitle, 'Approuver sur un autre appareil');
  assert.equal(fr.accountSync.encrypted.approveLine, 'Sur {devices} : le plus simple.');
  assert.equal(fr.accountSync.encrypted.ask, 'Demander l’accord');
  assert.equal(fr.accountSync.encrypted.keyTitle, 'Saisir ma clé de secours');
  assert.equal(fr.accountSync.encrypted.keyLine, 'Les 26 caractères notés quand vous l’avez créée');
  assert.equal(fr.accountSync.encrypted.noDevice, 'Je n’ai plus aucun de ces appareils');
  assert.equal(fr.accountSync.encrypted.laterTitle, 'Continuer sans vos informations chiffrées ?');
  assert.equal(fr.accountSync.encrypted.laterText, 'Votre carnet, vos sites et votre équipement marchent déjà. Vous retrouverez cette étape dans le Profil et dans Compte.');
  assert.equal(fr.accountSync.encrypted.waitTitle, 'Ouvrez Benthic sur {device}');
  assert.equal(fr.accountSync.encrypted.doneTitle, 'Vos informations chiffrées sont arrivées');
  assert.equal(fr.accountSync.encrypted.lostTitle, 'Sans appareil ni clé de secours, personne ne peut ouvrir ces informations');
  assert.equal(fr.accountSync.encrypted.searchAgain, 'Chercher encore');
  assert.equal(fr.accountSync.encrypted.erase, 'Effacer et repartir');
  assert.equal(fr.accountSync.pair.again, 'Nouvelle demande');
  // Task 2026-12-01-467 reworded the approving device's prompt, the recovery key screen and the locked Profil.
  assert.equal(fr.accountSync.pair.approveText, 'Si c’est bien vous, vérifiez qu’il montre ce code, puis autorisez. Il pourra lire vos brevets, vos documents et votre fiche d’urgence.');
  assert.equal(fr.accountSync.pair.mismatch, 'Les codes sont différents');
  assert.equal(fr.accountSync.pair.approved, '« {name} » a maintenant accès aux données chiffrées.');
  assert.equal(fr.accountSync.pair.approveTitle, '{Device} demande vos informations chiffrées');
  assert.equal(fr.accountSync.pair.approveTitleNamed, '« {name} » demande vos informations chiffrées');
  assert.equal(fr.accountSync.encrypted.keyScreenTitle, 'Saisir votre clé de secours');
  assert.equal(fr.accountSync.encrypted.keyHelp, 'Les lettres A à Z et les chiffres 2 à 7. Les espaces ne comptent pas. {n} sur 26 caractères.');
  assert.equal(fr.accountSync.encrypted.keyOpen, 'Ouvrir mes informations');
  // Task 2026-12-05-500 redrew the locked « Mon profil »: the card says the device lacks the key, its button receives it.
  assert.equal(fr.accountSync.locked.title, '{Device} n’a pas encore la clé de vos informations chiffrées');
  assert.equal(fr.accountSync.locked.open, 'Recevoir la clé sur {device}');
  assert.equal(fr.accountSync.locked.rest, 'Le reste de votre profil s’affiche normalement.');
  assert.equal(en.accountSync.locked.title, '{Device} doesn’t have the key to your encrypted information yet');
  assert.equal(en.accountSync.locked.open, 'Receive the key on {device}');
  assert.equal(en.accountSync.locked.rest, 'The rest of your profile shows as usual.');
  assert.equal(en.accountSync.locked.encrypted, 'Encrypted');
  assert.equal(fr.accountSync.locked.encrypted, 'Chiffré');
  assert.equal(fr.accountSync.pair.refuse, 'Refuser');
  assert.equal(fr.accountSync.pair.allow, 'Autoriser');
  assert.equal(fr.accountSync.orphans.erase, 'Effacer');
  assert.equal(fr.accountSync.key.done, 'Je l’ai notée');
});

test('no « jumeler / jumelé » nor « clé de récupération » in the account texts, the join included (task 2026-12-07-534)', () => {
  /** The texts only, not their keys (`accountSync.pair` is a key). @param {any} node @param {string[]} out */
  const texts = (node, out = []) => {
    for (const value of Object.values(node)) {
      if (typeof value === 'string') out.push(value);
      else texts(value, out);
    }
    return out;
  };
  for (const line of texts(fr.accountSync)) assert.doesNotMatch(line, /jumel|clé de récupération/i, line);
  for (const line of texts(en.accountSync)) assert.doesNotMatch(line, /\bpair(ed|ing)?\b/i, line);
});

test('the screens are driven by props: no engine, key or core import', () => {
  for (const [file, source] of screens) {
    assert.doesNotMatch(source, /from '\.\.\/lib\/(account-sync(?!-screens)|account-join|account-keys|secret-box|core-api|file-store)/, file);
    assert.doesNotMatch(source, /benthic-core/, file);
    assert.doesNotMatch(source, /#[0-9A-Fa-f]{6}\b/, `${file}: a colour is a --bc-* variable`);
  }
  for (const [file, source] of libs) assert.doesNotMatch(source, /from '\.\/(account-sync\.|account-join|account-keys|secret-box)/, file);
});

test('every class of a screen starts with bc-', () => {
  for (const [file, source] of screens) {
    const template = source.split('<style>')[0];
    for (const [, classes] of template.matchAll(/class="([^"{}]+)"/g)) for (const name of classes.split(/\s+/).filter(Boolean)) assert.match(name, /^bc-/, `${file}: ${name}`);
  }
});

test('the locked state and the account-sheet row are off by default; the host turns them on', () => {
  const state = readFileSync(new URL('lib/locked-data.svelte.js', app), 'utf8');
  assert.match(state, /locked: false,\s*onpair/);
  assert.doesNotMatch(state, /canPair|onpairnew/, 'the paired device has no row any more (task 349): requests come as a dialog');
  for (const file of ['components/AccountSheet.svelte', 'components/DesktopAccountSheet.svelte']) assert.match(readFileSync(new URL(file, app), 'utf8'), /\{#if accountLock\.locked\}/, file);
  for (const file of ['pages/ProfileDiver.svelte', 'pages/ProfileInfo.svelte', 'pages/ProfileCerts.svelte', 'components/ProfileNav.svelte'])
    assert.match(readFileSync(new URL(file, app), 'utf8'), /accountLock\.locked/, file);
});

test('the screens are reached through one host, mounted in App.svelte for Benthic+ builds only', () => {
  const host = readFileSync(new URL('components/AccountSyncHost.svelte', app), 'utf8');
  for (const [file] of screens) {
    const name = file.split('/').pop();
    if (name === 'LockedDataCard.svelte' || name === 'LockedLine.svelte' || name === 'LockedProfile.svelte') continue;
    assert.ok(host.includes(`./${name}'`), `${name} is not shown by the host`);
  }
  const root = readFileSync(new URL('App.svelte', app), 'utf8');
  assert.match(root, /\{#if isRelease\}<AccountSyncHost \/>\{\/if\}/);
  // Dialogs own no route: the host never calls a router.
  assert.doesNotMatch(host + readFileSync(new URL('lib/account-sync-flows.svelte.js', app), 'utf8'), /\.navigate\(|routeTo|f7\.views/);
});

test('the encrypted-data step is a full-screen page of the flows, on every device, right after sign-in (task 2026-12-01-466)', () => {
  const flows = readFileSync(new URL('lib/account-sync-flows.svelte.js', app), 'utf8');
  const body = (/** @type {string} */ name) => flows.slice(flows.indexOf(`function ${name}(`), flows.indexOf('\n}\n', flows.indexOf(`function ${name}(`)));
  assert.match(body('askUnlock'), /openPage\('welcome'\)/);
  assert.match(body('askForAccess'), /openPage\('waiting'\)/);
  assert.match(body('afterUnlocked'), /if \(accountFlow\.page\) openPage\('done'\)/);
  assert.match(body('showNoDevice'), /openPage\('lost'\)/);
  assert.match(body('searchAgain'), /openPage\('welcome'\)/);
  assert.match(body('cancelAccessRequest'), /openPage\('welcome'\)/);
  assert.match(body('openStartOver'), /open\('startOver'\)/, '« Effacer et repartir » keeps its confirmation');
  assert.match(body('wireLockActions'), /onpair = \(\) => askUnlock\(\)/, 'the locked card and Compte open the step again');
  const server = readFileSync(new URL('components/FirstLaunchServer.svelte', app), 'utf8');
  assert.match(server, /if \(probe\.pairNeeded\) \{\n(\s*\/\/.*\n)*\s*if \(flow\.plus\.email\) setBenthicPlusAccount\(\{ signedIn: true, email: flow\.plus\.email, subscribed: true \}\);\n\s*askUnlock\(\);\n\s*go\('pair'\);/);
  const host = readFileSync(new URL('components/AccountSyncHost.svelte', app), 'utf8');
  assert.match(host, /\{#if flow\.page\}\s*<EncryptedDataStep/);
});

test('the encrypted-data step opens only at the first launch and when the diver asks; the first launch then goes on to « Votre carnet est prêt »', () => {
  // Decisions of 1 December 2026 on task 466: no automatic opening on a later run, a resume or a sync.
  const callers = [];
  const walk = (/** @type {URL} */ dir) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      if (name.isDirectory()) walk(new URL(`${name.name}/`, dir));
      else if (/\.(svelte|js)$/.test(name.name)) {
        const source = readFileSync(new URL(name.name, dir), 'utf8');
        if (/\baskUnlock\(\)/.test(source)) callers.push(new URL(name.name, dir).pathname.split('/app/src/')[1]);
      }
    }
  };
  walk(app);
  assert.deepEqual(callers.sort(), ['components/FirstLaunchServer.svelte', 'lib/account-sync-flows.svelte.js', 'lib/document-ui.svelte.js']); // The last: a document moved to the account (task 2026-12-14-598), its first time on this computer.
  const flows = readFileSync(new URL('lib/account-sync-flows.svelte.js', app), 'utf8');
  // In the flows, askUnlock is only defined and handed to the locked card and Compte (`accountLock.onpair`).
  assert.deepEqual([...flows.matchAll(/askUnlock\(\)/g)].length, 2);
  assert.match(flows, /accountLock\.onpair = \(\) => askUnlock\(\);/);
  assert.doesNotMatch(flows, /unlockDue|asked\.unlock/);
  const host = readFileSync(new URL('components/AccountSyncHost.svelte', app), 'utf8');
  assert.match(host, /unlock: false,/, 'the host never makes the missing key due');
  assert.doesNotMatch(host, /askUnlock/);
  const plus = readFileSync(new URL('components/FirstLaunchBenthicPlus.svelte', app), 'utf8');
  assert.match(plus, /if \(step === 'benthicPlusPair' && !accountFlow\.page\) go\('ready'\);/, 'the step closed: « Votre carnet est prêt »');
  const steps = readFileSync(new URL('lib/first-launch-steps.js', app), 'utf8');
  assert.match(steps, /'benthicPlusPair:ready': 'benthicPlusReady'/);
});
