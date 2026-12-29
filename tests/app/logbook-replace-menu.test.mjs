// SPDX-License-Identifier: GPL-2.0
// « Nouveau carnet » and « Importer un carnet… » of the logbook's menu (task 2026-12-07-535): the dialog « Remplacer le
// carnet ? » (app/src/lib/replace-logbook.js) and the replacement in place, run over a real git repository. The Benthic+
// logbook is a git repository in Subsurface's format where every save is a commit; the account's other data lives on its
// `benthic` branch. The core is played by a stand-in whose save writes the dives and sites as save-git.cpp names them and
// commits them on `main`, so that the replacement is checked against real commits: one more version over the previous one,
// the `benthic` branch untouched, « Sauvegarde et restauration » (app/src/lib/backup-history.js) listing the version before
// and bringing it back, and a second device receiving both at its next sync.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { confirmReplace, replaceDialog, replaceLogbookContents, replaceQuestion } from '../../app/src/lib/replace-logbook.js';
import { listVersions, restoreVersion } from '../../app/src/lib/backup-history.js';
import { GitLogbook } from './git-history-core.mjs';

const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../../app/src/i18n/en.json', import.meta.url), 'utf8'));
/** A small t() over a catalog: keys with dots, {params}, plural objects by `n`. */
const tOf = (catalog) => (key, params = {}) => {
  let v = key.split('.').reduce((o, k) => o?.[k], catalog);
  if (v && typeof v === 'object') v = params.n === 1 ? v.one : v.other;
  if (typeof v !== 'string') throw new Error(`missing ${key}`);
  return v.replace(/\{(\w+)\}/g, (_, k) => String(params[k]));
};
const NB = ' ';

// --- The dialog ------------------------------------------------------------------------------------------------------------

test('« Remplacer le carnet ? » only when the logbook has dives; the device text or the Benthic+ one', () => {
  assert.equal(replaceQuestion({ dives: 0 }), '');
  assert.equal(replaceQuestion({ benthicPlus: true, dives: 0 }), '', 'an empty logbook goes straight on');
  assert.equal(replaceQuestion({ dives: 9 }), 'device');
  assert.equal(replaceQuestion({ benthicPlus: true, email: 'a@b.c', dives: 9 }), 'plus');
});

test('a logbook of this device: lost unless exported; Remplacer the filled primary button, Exporter d’abord on a tablet and the desktop only', () => {
  const t = tOf(fr);
  const d = replaceDialog({ kind: 'device', name: 'Mon carnet', n: 9, device: 'phone', ios: false }, t);
  assert.equal(d.title, `Remplacer le carnet${NB}?`);
  assert.equal(d.text, `«${NB}Mon carnet${NB}» et ses 9 plongées ne sont gardés que sur ce téléphone. Le nouveau carnet les remplace, et ils seront perdus.\n\nExportez-les d’abord pour pouvoir les retrouver plus tard.`);
  // The Android phone (task 2026-12-29-689): no « Exporter d’abord », the text still says to export first.
  assert.deepEqual(d.buttons.map((b) => [b.text, b.value, !!b.primary, !!b.danger]), [['Annuler', 'cancel', false, false], ['Remplacer', 'replace', true, false]]);
  assert.equal(d.vertical, false);
  // A tablet and the desktop: « Exporter d’abord » alone at the start, then « Annuler » and « Remplacer ».
  for (const device of /** @type {const} */ (['tablet', 'desktop'])) {
    const wide = replaceDialog({ kind: 'device', name: 'Mon carnet', n: 9, device, ios: false }, t);
    assert.deepEqual(wide.buttons.map((b) => [b.value, !!b.start, !!b.primary]), [['export', true, false], ['cancel', false, false], ['replace', false, true]], device);
  }
  // Each device names itself.
  for (const [device, where] of [['tablet', 'cette tablette'], ['iphone', 'cet iPhone'], ['ipad', 'cet iPad']]) {
    assert.match(replaceDialog({ kind: 'device', name: 'X', n: 2, device, ios: false }, t).text, new RegExp(`que sur ${where}\\.`));
  }
  assert.match(replaceDialog({ kind: 'device', name: 'X', n: 1, device: 'phone', ios: false }, t).text, /et sa plongée ne sont gardés/);
  // iOS: an alert, its buttons stacked: Exporter d’abord, Remplacer (destructive), Annuler in bold.
  const ios = replaceDialog({ kind: 'device', name: 'Mon carnet', n: 14, device: 'ipad', ios: true }, t);
  assert.deepEqual(ios.buttons.map((b) => [b.value, !!b.danger, !!b.bold]), [['export', false, false], ['replace', true, false], ['cancel', false, true]]);
  assert.equal(ios.vertical, true);
  assert.match(tOf(en)('welcomeSteps.menuReplace.deviceIphone', { name: 'My logbook', n: 9 }), /^“My logbook” and its 9 dives are kept only on this iPhone\./);
});

test('the Benthic+ logbook: replaced on every device, back from Sauvegarde et restauration; no « Exporter d’abord »', () => {
  const t = tOf(fr);
  const d = replaceDialog({ kind: 'plus', name: 'Mon carnet', n: 9, device: 'phone', ios: false }, t);
  assert.equal(d.text, `«${NB}Mon carnet${NB}» est celui de votre compte Benthic+${NB}: il sera remplacé sur tous vos appareils. Votre équipement, vos brevets et votre profil ne changent pas.\n\nVous pourrez revenir à l’ancien carnet depuis Sauvegarde et restauration.`);
  assert.deepEqual(d.buttons.map((b) => [b.value, !!b.primary]), [['cancel', false], ['replace', true]]);
  assert.deepEqual(replaceDialog({ kind: 'plus', name: 'X', n: 9, device: 'tablet', ios: false }, t).buttons.map((b) => b.value), ['cancel', 'replace']);
  assert.deepEqual(replaceDialog({ kind: 'plus', name: 'X', n: 9, device: 'iphone', ios: true }, t).buttons.map((b) => b.value), ['replace', 'cancel']);
});

test('« Exporter d’abord » exports, then asks again; an empty logbook is never asked', async () => {
  const answers = ['export', 'export', 'replace'];
  let exports = 0;
  let asked = 0;
  assert.equal(await confirmReplace({ kind: 'device', ask: async () => (asked++, answers.shift()), exportFirst: async () => void exports++ }), true);
  assert.deepEqual([asked, exports], [3, 2]);
  assert.equal(await confirmReplace({ kind: 'plus', ask: async () => 'cancel', exportFirst: async () => assert.fail() }), false);
  assert.equal(await confirmReplace({ kind: '', ask: async () => assert.fail(), exportFirst: async () => assert.fail() }), true);
});

// --- The replacement over real git ------------------------------------------------------------------------------------------

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The core's calls over a GitLogbook: the dives and sites in memory, `saveLocal` writes them as save-git.cpp names them and
 * commits on `main`. A staged « file » is JSON in a temporary folder.
 */
class FakeCore {
  /** @param {GitLogbook} lb */
  constructor(lb) {
    this.lb = lb;
    this.dives = [];
    this.sites = [];
    this.next = 1;
    this.tmp = mkdtempSync(join(tmpdir(), 'bc-replace-'));
  }

  /** @param {{ when: string, number: number, site?: string }[]} dives @param {string[]} sites */
  add(dives, sites) {
    for (const d of dives) this.dives.push({ id: this.next++, ...d });
    for (const s of sites) if (!this.sites.some((x) => x.hex === s)) this.sites.push({ uuid: parseInt(s, 16), hex: s });
  }

  async listLoadedDives() {
    return this.dives.map((d) => ({ id: d.id }));
  }

  async exportDives({ ids, name }) {
    const path = join(this.tmp, name);
    writeFileSync(path, JSON.stringify({ dives: this.dives.filter((d) => ids.includes(d.id)).map(({ id, ...d }) => d), sites: this.sites.map((s) => s.hex) }));
    return { path };
  }

  async deleteDive({ ids }) {
    this.dives = this.dives.filter((d) => !ids.includes(d.id));
  }

  async siteQuery() {
    return this.sites.map((s) => ({ uuid: s.uuid }));
  }

  async siteAction({ uuids }) {
    this.sites = this.sites.filter((s) => !uuids.includes(s.uuid));
  }

  async importDives({ path }) {
    const file = JSON.parse(readFileSync(path, 'utf8'));
    if (file.broken) throw new Error('IMPORT_FAILED');
    this.add(file.dives, file.sites);
  }

  async discardImport({ path }) {
    rmSync(path, { force: true });
  }

  /** The logbook as save-git.cpp writes it: one folder per dive, one file per site; one commit on `main`. */
  async saveLocal() {
    /** @type {Record<string, string|null>} */
    const files = {};
    let saved = [];
    try {
      saved = this.lb.files();
    } catch {
      // The first save: no commit yet.
    }
    for (const f of saved) if (/^\d{4}\//.test(f) || f.startsWith('01-Divesites/')) files[f] = null;
    for (const d of this.dives) {
      const [date, time] = d.when.split('T');
      const [y, m, day] = date.split('-');
      const dow = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
      files[`${y}/${m}/${day}-${dow}-${time.replaceAll(':', '=')}/Dive-${d.number}`] = `duration 45:00 min\n${d.site ? `divesiteid ${d.site}\n` : ''}`;
      files[`${y}/${m}/${day}-${dow}-${time.replaceAll(':', '=')}/Divecomputer`] = 'model "Test"\n';
    }
    for (const s of this.sites) files[`01-Divesites/Site-${s.hex}`] = `name Site ${s.hex}\n`;
    files['00-Subsurface'] = 'version 3\n';
    this.lb.commit(files, 'Changes made:');
  }

  /** A logbook file staged in the app's cache. @param {{ dives: any[], sites: string[] }|{ broken: true }} contents */
  stage(contents, name = 'Autre.ssrf') {
    const path = join(this.tmp, name);
    writeFileSync(path, JSON.stringify(contents));
    return path;
  }

  dispose() {
    rmSync(this.tmp, { recursive: true, force: true });
  }
}

/** The account's other data, on its own `benthic` branch (equipment, certifications, profile), made with git's plumbing. */
function benthicBranch(lb) {
  const blob = lb.git('hash-object', '-w', '--stdin', { input: '{"pieces":[{"id":"r1","name":"Détendeur"}]}\n' }).trim();
  const tree = lb.git('mktree', { input: `100644 blob ${blob}\tgear.json\n` }).trim();
  const commit = lb.git('commit-tree', tree, '-m', 'Account data').trim();
  lb.git('update-ref', 'refs/heads/benthic', commit);
  return commit;
}

const OLD = [
  { when: '2022-04-24T10:30:00', number: 1, site: '0000aaaa' },
  { when: '2022-05-01T09:00:00', number: 2, site: '0000aaaa' },
  { when: '2022-05-08T09:00:00', number: 3, site: '0000bbbb' },
];
const NEW = [
  { when: '2025-09-27T11:55:00', number: 1, site: '0000cccc' },
  { when: '2026-02-07T09:09:00', number: 2, site: '0000cccc' },
];

/** The account's logbook with three dives and its `benthic` branch, a bare « server », and a second device. */
async function account() {
  const lb = new GitLogbook();
  const core = new FakeCore(lb);
  core.add(OLD, ['0000aaaa', '0000bbbb']);
  await core.saveLocal();
  const benthic = benthicBranch(lb);
  const server = mkdtempSync(join(tmpdir(), 'bc-replace-server-'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', server]);
  lb.git('remote', 'add', 'origin', server);
  lb.git('push', '-q', 'origin', 'main', 'benthic');
  const other = mkdtempSync(join(tmpdir(), 'bc-replace-device-'));
  execFileSync('git', ['clone', '-q', '-b', 'main', server, other]);
  const otherGit = (...args) => execFileSync('git', args, { cwd: other, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  const dispose = () => {
    core.dispose();
    lb.dispose();
    rmSync(server, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
  };
  return { lb, core, benthic, server, otherGit, dispose };
}

const divesOf = (files) => files.filter((f) => /\/Dive-\d+$/.test(f)).sort();

test('Benthic+: « Importer un carnet… » is one more commit over the previous version; the benthic branch is untouched', async () => {
  const { lb, core, benthic, otherGit, dispose } = await account();
  try {
    const before = lb.head();
    const oldFiles = lb.files();
    const path = core.stage({ dives: NEW, sites: ['0000cccc'] });
    // `bring` is the app's import, which saves (importData → persistChanges): the removal and the new dives are one commit.
    const n = await replaceLogbookContents({
      core,
      bring: async () => {
        await core.importDives({ name: 'Autre.ssrf', path });
        await core.saveLocal();
      },
      save: () => core.saveLocal(),
    });
    assert.equal(n, 2);
    assert.equal(lb.git('rev-list', '--count', `${before}..HEAD`).trim(), '1', 'one commit');
    assert.equal(lb.git('rev-parse', 'HEAD^').trim(), before, 'over the previous version, not a new repository');
    assert.deepEqual(divesOf(lb.files()), ['2025/09/27-Sat-11=55=00/Dive-1', '2026/02/07-Sat-09=09=00/Dive-2']);
    assert.deepEqual(lb.files().filter((f) => f.startsWith('01-Divesites/')), ['01-Divesites/Site-0000cccc']);
    assert.equal(lb.git('rev-parse', 'benthic').trim(), benthic, 'the account’s other data is not touched');
    // The copy taken first is gone from the cache.
    assert.throws(() => readFileSync(join(core.tmp, 'replaced-logbook.ssrf')));

    // « Sauvegarde et restauration » lists the version before, with the three dives the replacement removed.
    const { versions, head } = await listVersions(lb, { limit: 10 });
    assert.equal(head, lb.head());
    assert.equal(versions[1].id, before);
    assert.equal(versions[1].counts.dives, 3);
    assert.deepEqual(versions[1].since, { added: 2, removed: 3, modified: 0, sites: 3 });

    // The other devices receive the new logbook at their next sync.
    lb.git('push', '-q', 'origin', 'main');
    otherGit('pull', '-q', '--ff-only');
    assert.deepEqual(divesOf(otherGit('ls-tree', '-r', '--name-only', 'HEAD').split('\n').filter(Boolean)), divesOf(lb.files()));

    // Restoring it brings the old logbook back, here and on the other device; the benthic branch still has not moved.
    const restored = await restoreVersion(lb, before, '7 décembre');
    assert.ok(restored.commit);
    assert.deepEqual(lb.files().sort(), [...oldFiles].sort());
    lb.git('push', '-q', 'origin', 'main');
    otherGit('pull', '-q', '--ff-only');
    assert.deepEqual(otherGit('ls-tree', '-r', '--name-only', 'HEAD').split('\n').filter(Boolean).sort(), [...oldFiles].sort());
    assert.equal(lb.git('rev-parse', 'benthic').trim(), benthic);
    assert.equal(lb.git('ls-remote', 'origin', 'refs/heads/benthic').split('\t')[0], benthic);
  } finally {
    dispose();
  }
});

test('Benthic+: « Nouveau carnet » is one commit with no dive and no site, and can be undone the same way', async () => {
  const { lb, core, benthic, dispose } = await account();
  try {
    const before = lb.head();
    const oldFiles = lb.files();
    assert.equal(await replaceLogbookContents({ core, bring: null, save: () => core.saveLocal() }), 0);
    assert.equal(lb.git('rev-parse', 'HEAD^').trim(), before);
    assert.deepEqual(lb.files(), ['00-Subsurface']);
    assert.equal(lb.git('rev-parse', 'benthic').trim(), benthic);
    await restoreVersion(lb, before);
    assert.deepEqual(lb.files().sort(), [...oldFiles].sort());
  } finally {
    dispose();
  }
});

test('a file that cannot be read leaves the logbook as it was', async () => {
  const { lb, core, dispose } = await account();
  try {
    const oldTree = lb.git('rev-parse', 'HEAD^{tree}').trim();
    const path = core.stage({ broken: true });
    await assert.rejects(
      replaceLogbookContents({ core, bring: () => core.importDives({ name: 'Autre.ssrf', path }), save: () => core.saveLocal() }),
      /IMPORT_FAILED/,
    );
    assert.equal(core.dives.length, 3);
    assert.equal(lb.git('rev-parse', 'HEAD^{tree}').trim(), oldTree, 'the saved logbook is the old one');
    // A file without a dive is refused the same way.
    const empty = core.stage({ dives: [], sites: [] }, 'Vide.ssrf');
    await assert.rejects(replaceLogbookContents({ core, bring: () => core.importDives({ name: 'Vide.ssrf', path: empty }), save: () => core.saveLocal() }), /NO_DIVES/);
    assert.equal(core.dives.length, 3);
    assert.equal(lb.git('rev-parse', 'HEAD^{tree}').trim(), oldTree);
  } finally {
    dispose();
  }
});
