// Inbox task 2026-12-15-603: after a sign-in to Benthic+, phones and tablets ask before sending the device's logbook
// (« Conserver votre carnet ? »), « Quel carnet gardez-vous ? » writes no file by itself any more, and each card exports its
// logbook through the system's save dialog (« Exporter ce carnet »). The desktop app keeps its behaviour. The rules are driven
// with fakes, the screens read from their sources, the texts checked in every language.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { accountChanged, keepAccount, localIsoOf } from '../../app/src/lib/two-logbooks.js';
import { exportFileName, exportLogbook } from '../../app/src/lib/two-logbooks-file.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const repo = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es'];
const langs = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));
const KINDS = ['phone', 'tablet', 'iphone', 'ipad', 'desktop'];

// --- Keeping the account's logbook writes no file on phones and tablets -------------------------------------

test('keeping the account’s without a file: the account’s logbook copied, then the device’s removed, nothing written', async () => {
  const done = [];
  const stages = [];
  const file = await keepAccount(
    {
      writeDeviceFile: null,
      downloadAccount: async () => done.push('downloadAccount'),
      removeDeviceLogbook: async () => done.push('removeDeviceLogbook'),
      forgetDeviceAccount: () => done.push('forgetDeviceAccount'),
    },
    { onStage: (s, f) => stages.push([s, f?.name ?? '']) },
  );
  assert.equal(file, null);
  assert.deepEqual(done, ['downloadAccount', 'removeDeviceLogbook', 'forgetDeviceAccount']);
  assert.deepEqual(stages, [
    ['download', ''],
    ['removing', ''],
  ]);
  // A failed download removes nothing.
  const failed = [];
  await assert.rejects(
    keepAccount({
      downloadAccount: async () => {
        throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      },
      removeDeviceLogbook: async () => failed.push('removeDeviceLogbook'),
      forgetDeviceAccount: () => failed.push('forgetDeviceAccount'),
    }),
  );
  assert.deepEqual(failed, []);
});

// --- « Exporter ce carnet » ---------------------------------------------------------------------------------

test('the file offered is named after the logbook, « Mon carnet.benthic », safe for every file system', () => {
  assert.equal(exportFileName('Mon carnet', 'Carnet'), 'Mon carnet.benthic');
  assert.equal(exportFileName('Carnet', 'Carnet'), 'Carnet.benthic');
  assert.equal(exportFileName('Plongées 2025/2026', 'Carnet'), 'Plongées 2025-2026.benthic');
  assert.equal(exportFileName('  ', 'Logbook'), 'Logbook.benthic');
  assert.equal(exportFileName('', ''), 'Benthic.benthic');
  assert.doesNotMatch(exportFileName('a:b*c?"d<e>f|g\\h', 'x'), /[\\/:*?"<>|]/);
});

/** A core that stages the logbook it is asked for, and a save dialog whose answer the test gives. */
function fakeCore({ saved = true, keptName = '' } = {}) {
  const calls = [];
  const staged = new Map();
  return {
    calls,
    core: {
      async listDives() {
        calls.push('listDives');
        return { exists: true, dives: [{ id: 1 }, { id: 2 }] };
      },
      async listCloudDives(options) {
        calls.push(`listCloudDives ${JSON.stringify(options)}`);
        return { available: true, dives: [{ id: 7 }, { id: 8 }, { id: 9 }] };
      },
      async siteQuery() {
        return [{}, {}];
      },
      async exportDives({ ids }) {
        calls.push(`exportDives ${ids.join(',')}`);
        const bytes = Buffer.from(`<divelog><dives>${ids.map((i) => `<dive number="${i}"/>`).join('')}</dives></divelog>`);
        const p = `staged-${staged.size}`;
        staged.set(p, bytes);
        return { path: p, size: bytes.length };
      },
      async readFileChunk({ path: p, offset, length }) {
        const bytes = staged.get(p).subarray(offset, offset + length);
        return { data: bytes.toString('base64'), size: staged.get(p).length };
      },
      async discardImport({ path: p }) {
        staged.delete(p);
      },
      async saveFileAs(options) {
        calls.push(`saveFileAs ${options.name}`);
        return saved ? { saved: true, name: keptName || options.name } : { saved: false };
      },
    },
  };
}

/** The export's deps: this device's Benthic data (a piece of gear), its settings, a sink writing to a folder. */
function fakeDeps(dir, written) {
  const files = { 'gear/g1.json': { format: 1, id: 'g1', name: 'Regulator' } };
  return async () => ({
    store: { list: async (prefix) => Object.keys(files).filter((k) => k.startsWith(prefix)), read: async (k) => files[k] ?? null, readAll: async () => [] },
    profile: null,
    appVersion: '0.12.0',
    settings: async () => ({ app: { 'bc.theme': 'dark' } }),
    logbook: null,
    openFile: async (name) => {
      const file = path.join(dir, name);
      writeFileSync(file, '');
      written.push(file);
      return {
        async write(b) {
          appendFileSync(file, b);
        },
        async close() {
          return { name, path: file, size: statSync(file).size };
        },
        async abort() {
          rmSync(file, { force: true });
        },
      };
    },
  });
}

/** The names of the entries of a ZIP file (its central directory). */
function zipNames(file) {
  const buf = readFileSync(file);
  const names = [];
  for (let i = 0; i + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(i) !== 0x02014b50) continue;
    const n = buf.readUInt16LE(i + 28);
    names.push(buf.subarray(i + 46, i + 46 + n).toString('utf8'));
  }
  return names;
}

test('the device’s card exports the device’s logbook with this device’s data, through the save dialog', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-603-'));
  try {
    const written = [];
    const { core, calls } = fakeCore();
    const result = await exportLogbook(core, 'device', 'Mon carnet.benthic', { deps: fakeDeps(dir, written) });
    assert.deepEqual(result, { saved: true, name: 'Mon carnet.benthic' });
    assert.deepEqual(calls, ['listDives', 'exportDives 1,2', 'saveFileAs Mon carnet.benthic']);
    const names = zipNames(written[0]);
    assert.ok(names.includes('logbook/logbook.ssrf'), names.join());
    assert.ok(names.includes('benthic/gear/g1.json'), names.join());
    assert.ok(names.includes('benthic/settings.json'), names.join());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the account’s card exports the account’s logbook from its copy on the device, without this device’s data', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-603-'));
  try {
    const written = [];
    const { core, calls } = fakeCore({ keptName: 'Carnet (1).benthic' });
    const result = await exportLogbook(core, 'account', 'Carnet.benthic', { deps: fakeDeps(dir, written) });
    // The name the person kept in the dialog is the one the message says.
    assert.deepEqual(result, { saved: true, name: 'Carnet (1).benthic' });
    // Read from the copy the download made, without the network; never the device's own logbook.
    assert.deepEqual(calls, ['listCloudDives {"cached":true}', 'exportDives 7,8,9', 'saveFileAs Carnet.benthic']);
    const names = zipNames(written[0]);
    assert.ok(names.includes('logbook/logbook.ssrf'), names.join());
    assert.ok(!names.some((n) => n.startsWith('benthic/')), names.join());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a closed save dialog changes nothing and says nothing', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-603-'));
  try {
    const { core } = fakeCore({ saved: false });
    const result = await exportLogbook(core, 'device', 'Mon carnet.benthic', { deps: fakeDeps(dir, []) });
    assert.deepEqual(result, { saved: false, name: 'Mon carnet.benthic' });
    const screen = read('components/FirstLaunchServer.svelte');
    assert.match(screen, /if \(result\.saved\) showSnackbar\(t\('twoLogbooks\.exported', \{ file: result\.name \}\), \{ placement: 'column' \}\);/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- « Dernière modification » ------------------------------------------------------------------------------

test('« Dernière modification » is the logbook’s last change: the account’s newest version, the device’s as its platform says', async () => {
  assert.equal(localIsoOf(new Date(2026, 6, 4, 8, 5, 9).getTime()), '2026-07-04T08:05:09');
  assert.equal(localIsoOf(0), '');
  assert.equal(localIsoOf(undefined), '');
  const time = Math.floor(new Date(2026, 2, 15, 12, 0).getTime() / 1000);
  assert.equal(await accountChanged({ history: async (action, args) => (action === 'log' && args[0] === '0' && args[1] === '1' ? { commits: [{ time }] } : null) }), '2026-03-15T12:00:00');
  assert.equal(await accountChanged({ history: async () => ({ commits: [] }) }), '');
  assert.equal(
    await accountChanged({
      history: async () => {
        throw new Error('NO_REPOSITORY');
      },
    }),
    '',
  );
  // The device's: the newest of its branch's files (every save is a commit), on Android and iOS.
  const kotlin = repo('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(kotlin, /"exists" -> call\.resolve\(JSObject\(\)\.put\("exists", exists\)\.put\("changed", if \(exists\) deviceLogChanged\(\) else 0L\)\)/);
  const swift = repo('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /call\.resolve\(\["exists": exists, "changed": exists \? deviceLogChanged\(\) : 0\]\)/);
  // ... and the plugin's JavaScript side passes it on (it once kept only « exists »).
  assert.match(repo('plugins/benthic-core/core-api.js'), /if \(options\.action === 'exists'\) return \{ exists: result\.exists, changed: Number\(result\.changed\) \|\| 0 \};/);
  // The card falls back on its latest dive when the change is not known.
  assert.match(read('components/FirstLaunchServer.svelte'), /\{@const when = log\.changed \|\| log\.last\}/);
});

// --- The screens --------------------------------------------------------------------------------------------

test('case 2: phones and tablets ask « Conserver votre carnet ? » before sending; the desktop sends at once', () => {
  const screen = read('components/FirstLaunchServer.svelte');
  assert.match(screen, /if \(!desktopApp && device && device\.dives > 0\) \{\s*flow\.two = \{\s*\.\.\.newTwoLogbooks\(\),\s*single: true,/);
  // « Conserver »: the existing upload; « Ne pas conserver »: an empty logbook that replaces the device's.
  assert.match(screen, /function keepOne\(\) \{[\s\S]*?goServerLogbook\(\{ name: two\.device\.name, dives: two\.device\.dives \}\);/);
  assert.match(screen, /function dropOne\(\) \{[\s\S]*?goServerLogbook\(\{ name: two\.device\.name, dives: two\.device\.dives \}, \{ drop: true \}\);/);
  assert.match(screen, /onclick=\{keepOne\}>\{t\('twoLogbooks\.oneKeep'\)\}/);
  assert.match(screen, /onclick=\{dropOne\}>\{t\('twoLogbooks\.oneDrop'\)\}/);
  const flow = read('lib/first-launch.svelte.js');
  assert.match(flow, /const send = !drop && afterServerLookup/);
  assert.match(flow, /dropDevice: drop && !!device,/);
  // The empty logbook is on the server first; only then is the device's removed (never after « Ne pas attendre »).
  const create = read('components/FirstLaunchServerCreate.svelte');
  assert.match(create, /await createServerLogbook\(BenthicCore, access, \{ source: 'blank' \}\);\s*\/\/[^\n]*\n[^\n]*\n\s*if \(c\.dropDevice && !cancelled\) \{\s*try \{\s*await BenthicCore\.deviceLog\(\{ action: 'remove' \}\);\s*forgetDeviceAccount\(\);/);
});

test('case 4: the footer is outside the radio, the main button says what it does, no automatic file on phones and tablets', () => {
  const screen = read('components/FirstLaunchServer.svelte');
  const card = screen.slice(screen.indexOf('{#snippet card('), screen.indexOf('{#snippet bar('));
  // The radio button closes before the footer: a tap on « Exporter ce carnet » never picks the card.
  const radio = card.indexOf('role="radio"');
  const radioEnd = card.indexOf('</button>', radio);
  const foot = card.indexOf('class="bc-two-logbooks--foot"');
  assert.ok(radio > 0 && radioEnd > radio && foot > radioEnd, 'the footer comes after the radio button closes');
  assert.match(card, /onclick=\{\(\) => exportCard\(which\)\}/);
  assert.match(screen, /\{@render card\('account'\)\}\s*\{@render card\('device'\)\}/);
  assert.match(screen, /t\(two\.pick === 'account' \? 'twoLogbooks\.accountKeep' : two\.pick === 'device' \? dk\('keepDevice'\) : 'twoLogbooks\.keep'\)/);
  assert.match(screen, /disabled=\{!two\.pick \|\| twoBusy \|\| !!two\.exporting\}/);
  // The icons: a cloud for the account, a phone for the device; the consequence boxes.
  assert.match(card, /<Icon name=\{which === 'account' \? 'cloudLine' : 'phoneLine'\}/);
  assert.match(card, /<Icon name=\{warn \? 'warningLine' : 'historyLine'\}/);
  // No « Enregistrement du carnet de … » on phones and tablets; the end says the device's logbook was removed.
  assert.match(screen, /const saving = desktopApp && \(two\.stage === 'saving' \|\| two\.stage === ''\)/);
  assert.match(screen, /desktopApp \? t\(dk\('accountDone'\), \{ place, file: fileShown \}\) : t\(dk\('removed'\)\)/);
  // The desktop keeps its cards and its file (point 5).
  assert.match(screen, /\{:else if two\.phase === 'choose'\}[\s\S]*?\{#each \/\*\* @type \{const\} \*\/ \(\['account', 'device'\]\) as which/);
});

test('the save dialog on every platform: Android’s file picker, iOS’s document picker, the desktop’s dialog', () => {
  const kotlin = repo('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(kotlin, /fun saveFileAs\(call: PluginCall\)/);
  assert.match(kotlin, /Intent\(Intent\.ACTION_CREATE_DOCUMENT\)/);
  assert.match(kotlin, /putExtra\(Intent\.EXTRA_TITLE, name\)/);
  assert.match(kotlin, /startActivityForResult\(call, intent, "saveFileAsResult"\)/);
  assert.match(kotlin, /call\.resolve\(JSObject\(\)\.put\("saved", false\)\)/);
  const swift = repo('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /CAPPluginMethod\(name: "saveFileAs"/);
  assert.match(swift, /@objc func saveFileAs\(_ call: CAPPluginCall\)/);
  assert.match(repo('plugins/benthic-core/ios/Plugin/SaveFileController.swift'), /UIDocumentPickerViewController\(forExporting: \[file\], asCopy: true\)/);
  assert.match(repo('plugins/benthic-core/desktop.js'), /async saveFileAs\(options\) \{[\s\S]*?this\.bridge\.saveAs\(/);
  assert.match(repo('plugins/benthic-core/core-api.js'), /saveFileAs: \(options\) => native\.saveFileAs\(options\)/);
});

test('the sign-out dialog: with « Effacer aussi la copie de cet appareil » checked, the text says the copy is erased', () => {
  const account = read('pages/Account.svelte');
  assert.match(account, /const erasedText = t\(server \? 'signOut\.textNoneServerErased' : git \? 'signOut\.textNoneGitErased' : 'signOut\.textNoneErased'\);/);
  assert.match(account, /copyBox\?\.addEventListener\('change', \(\) => \{\s*if \(paragraph\) paragraph\.textContent = copyBox\.checked \? erasedText : text;/);
  for (const lang of LANGS) {
    for (const key of ['textNoneErased', 'textNoneGitErased', 'textNoneServerErased']) {
      const text = langs[lang].signOut[key];
      assert.ok(text, `${lang} ${key}`);
      // It never says the device keeps a copy.
      assert.doesNotMatch(text, /garde|keeps|behält|guarda/i, `${lang} ${key}`);
    }
  }
  assert.equal(langs.fr.signOut.textNoneServerErased, 'Le carnet reste sur le serveur. Sa copie est effacée de cet appareil.');
});

// --- The texts ---------------------------------------------------------------------------------------------

test('the new texts exist in French, English, German and Spanish, for every kind of device', () => {
  for (const lang of LANGS) {
    const block = langs[lang].twoLogbooks;
    for (const key of ['changed', 'accountKeep', 'deviceKeepNote', 'export', 'exported', 'exportFailed', 'oneTitle', 'oneNote', 'oneKeep', 'oneDrop']) assert.ok(block[key], `${lang} ${key}`);
    assert.match(block.changed, /\{ago\}/, lang);
    assert.match(block.exported, /\{file\}/, lang);
    for (const kind of KINDS) for (const key of ['keepNote', 'keepDevice', 'removed', 'oneLead']) assert.ok(block.device[kind][key], `${lang} ${kind} ${key}`);
  }
  // French, as the mock-ups write it.
  const fr = langs.fr.twoLogbooks;
  assert.equal(fr.oneTitle, 'Conserver votre carnet ?');
  assert.equal(fr.device.phone.oneLead, 'Votre compte n’a pas encore de carnet. Conservez celui de ce téléphone pour l’y envoyer.');
  assert.equal(fr.device.iphone.oneLead, 'Votre compte n’a pas encore de carnet. Conservez celui de cet iPhone pour l’y envoyer.');
  assert.equal(fr.oneNote, 'Si vous ne le conservez pas, un carnet vide le remplace et celui-ci est retiré de l’app.');
  assert.equal(fr.oneKeep, 'Conserver');
  assert.equal(fr.oneDrop, 'Ne pas conserver');
  assert.equal(fr.export, 'Exporter ce carnet');
  assert.equal(fr.exported.replace('{file}', 'Mon carnet.benthic'), 'Carnet exporté : « Mon carnet.benthic »');
  assert.equal(fr.device.phone.keepNote, 'Si vous gardez ce carnet, celui de ce téléphone est retiré de l’app.');
  assert.equal(fr.device.ipad.keepNote, 'Si vous gardez ce carnet, celui de cet iPad est retiré de l’app.');
  assert.equal(fr.deviceKeepNote, 'Si vous gardez ce carnet, il remplace celui du compte. L’ancien reste dans Sauvegarde et restauration.');
  assert.equal(fr.accountKeep, 'Garder le carnet du compte');
  assert.equal(fr.device.phone.keepDevice, 'Garder le carnet de ce téléphone');
  assert.equal(fr.device.phone.removed, 'Le carnet du compte est ouvert sur ce téléphone. Celui qui s’y trouvait a été retiré de l’app.');
  assert.equal(fr.device.tablet.removed, 'Le carnet du compte est ouvert sur cette tablette. Celui qui s’y trouvait a été retiré de l’app.');
  assert.equal(fr.changed.replace('{ago}', 'il y a 2 semaines'), 'Dernière modification il y a 2 semaines');
});
