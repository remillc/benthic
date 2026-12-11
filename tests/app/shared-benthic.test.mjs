// A .benthic file (the full export) opened from another app: first launch's import, or, a logbook being open, the dialog
// « Importer un fichier Benthic » (add or replace, task 2026-12-11-572), and is never refused as « not a file Benthic can import » (app/src/lib/shared-file.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSharedFile } from '../../app/src/lib/deep-link.js';
import { openSharedFile } from '../../app/src/lib/shared-file.js';
import { fakeStagedCore } from './fake-staged-core.mjs';

const BYTES = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8]);
const INSPECTION = { counts: { dives: 3, sites: 1 }, files: [] };

function fake({ welcome = false, name = 'mon-carnet.benthic', openBenthic } = {}) {
  const log = { first: [], replaced: [], refused: [], problems: [], sources: [], confirms: [] };
  const staging = fakeStagedCore();
  const deps = {
    stage: async () => staging.put(name, BYTES),
    core: staging.core,
    check: checkSharedFile,
    welcome: () => welcome,
    openBenthic:
      openBenthic ??
      (async (source) => {
        log.sources.push({ size: source.size, head: Array.from(await source.read(0, 4)) });
        return INSPECTION;
      }),
    benthicProblem: (file, e, size) => log.problems.push({ file, e, size }),
    toFirstLaunchBenthic: (staged, inspection) => log.first.push({ staged, inspection }),
    replaceBenthic: async (file, inspection, discard) => log.replaced.push({ file, inspection, discard }),
    remembered: () => ({}),
    keep: () => {},
    listSites: async () => [],
    siteChange: async () => ({}),
    importData: async () => 0,
    toFirstLaunch: () => assert.fail('a .benthic file does not take the logbook file path'),
    confirm: (o) => log.confirms.push(o),
    refuse: (key, values) => log.refused.push({ key, values }),
    notify: () => {},
    imported: () => {},
    importFailed: () => {},
  };
  return { deps, log, staging };
}

test('first launch: the .benthic file goes to the first-launch import, its staged copy is kept', async () => {
  const { deps, log, staging } = fake({ welcome: true });
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'first-launch');
  assert.equal(log.refused.length, 0);
  assert.equal(log.first.length, 1);
  assert.equal(log.first[0].inspection, INSPECTION);
  assert.equal(log.first[0].staged.name, 'mon-carnet.benthic');
  assert.equal(staging.stats.discarded, 0, 'the import reads the archive from the staged copy');
  assert.deepEqual(log.sources[0], { size: BYTES.length, head: [0x50, 0x4b, 3, 4] });
});

test('a logbook is open: the add-or-replace dialog reads the staged copy, deleted when the dialog ends', async () => {
  const { deps, log, staging } = fake();
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'benthic-replace');
  assert.equal(log.refused.length, 0);
  assert.equal(log.confirms.length, 0, 'not the merge confirmation of a logbook file');
  assert.equal(log.replaced.length, 1);
  assert.equal(log.replaced[0].file.name, 'mon-carnet.benthic');
  assert.equal(log.replaced[0].file.size, BYTES.length);
  assert.equal(log.replaced[0].inspection, INSPECTION);
  assert.equal(staging.stats.discarded, 0, 'the import reads the archive from the staged copy');
  await log.replaced[0].discard();
  assert.equal(staging.stats.discarded, 1);
});

test('upper-case extension, and a file that cannot be read: the problem dialog, nothing started, copy deleted', async () => {
  const bad = new Error('INCOMPLETE');
  const { deps, log, staging } = fake({ name: 'CARNET.BENTHIC', openBenthic: async () => Promise.reject(bad) });
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'refused');
  assert.deepEqual(log.problems, [{ file: 'CARNET.BENTHIC', e: bad, size: BYTES.length }]);
  assert.equal(log.replaced.length + log.first.length + log.refused.length, 0);
  assert.equal(staging.stats.discarded, 1);
});

test('another file is not taken for a .benthic file', async () => {
  const { deps, log } = fake({ name: 'photo.png' });
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'refused');
  assert.equal(log.refused[0].key, 'link.fileNotLogbook');
  assert.equal(log.sources.length, 0);
});

// iOS (« Open in », a file dropped on the simulator) hands over a file:// address whose last component is the name the
// plugin returns (stageSharedFile: url.lastPathComponent); a copy made on the way (Safari's download, the Inbox, a
// provider) need not end in « .benthic ». The archive is a .benthic by its contents: a ZIP with Benthic's manifest.json.
async function zipOf(entries) {
  const { createZipWriter } = await import('../../app/src/lib/zip-stream.js');
  const parts = [];
  const zip = createZipWriter(async (b) => void parts.push(Uint8Array.from(b)));
  for (const [name, text] of entries) {
    const bytes = new TextEncoder().encode(text);
    await zip.add(name, bytes, { size: bytes.length });
  }
  await zip.finish();
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}

const MANIFEST = JSON.stringify({ app: 'Benthic', format: 1, files: [] });

for (const name of ['mon-carnet', 'mon-carnet.benthic.zip', 'mon-carnet.zip', 'mon-carnet.benthic ', 'download']) {
  test(`a .benthic archive named « ${name} » is still recognised by its manifest`, async () => {
    const bytes = await zipOf([['manifest.json', MANIFEST], ['logbook/logbook.ssrf', '<divelog/>']]);
    const { deps, log, staging } = fake({ welcome: true, name });
    deps.stage = async () => staging.put(name, bytes);
    assert.equal(await openSharedFile(deps, 'file:///private/var/mobile/Containers/Data/Application/X/Documents/Inbox/x'), 'first-launch');
    assert.deepEqual(log.refused, []);
    assert.equal(log.first.length, 1);
    assert.equal(log.first[0].staged.name, name);
  });
}

test('a ZIP without the manifest is not taken for a .benthic file', async () => {
  const bytes = await zipOf([['logbook.ssrf', '<divelog><dives/></divelog>']]);
  const { deps, log, staging } = fake({ welcome: true, name: 'carnets.zip' });
  deps.stage = async () => staging.put('carnets.zip', bytes);
  deps.toFirstLaunch = () => {};
  await openSharedFile(deps, 'file:///x/carnets.zip');
  assert.equal(log.sources.length, 0);
  assert.equal(log.first.length, 0);
});


// Task 2026-12-08-556: one dive shared as a .benthic file (`scope: "dive"`) is ADDED to the open logbook: the merge question of a
// dives file, then the dive's import and its records; never « Remplacer ce carnet ? ».
test('a dive file is added to the open logbook, never offered as a replacement', async () => {
  const DIVE = { counts: { dives: 1, sites: 1 }, files: [], manifest: { scope: 'dive' } };
  const ssrf = new TextEncoder().encode('<divelog><dives><dive number="5"/></dives></divelog>');
  const { deps, log, staging } = fake({ name: 'Benthic-plongee-5-2014-04-02.benthic', openBenthic: async () => DIVE });
  const calls = [];
  deps.readDiveFile = async (inspection) => {
    assert.equal(inspection, DIVE);
    return { logbook: ssrf, commit: async () => void calls.push('commit') };
  };
  deps.importData = async (name, payload) => {
    calls.push(['import', name, staging.text(payload.path)]);
    return 1;
  };
  deps.imported = (n) => calls.push(['imported', n]);
  /** @type {(() => Promise<void>)|null} */
  let run = null;
  deps.confirm = (o, onRun) => {
    log.confirms.push(o);
    run = onRun;
  };
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'confirm-dives');
  assert.equal(log.replaced.length, 0);
  assert.equal(log.confirms[0].textKey, 'link.fileText');
  await run?.();
  assert.deepEqual(calls, [['import', 'Benthic-plongee-5-2014-04-02.ssrf', new TextDecoder().decode(ssrf)], 'commit', ['imported', 1]]);
});

test('before the first launch, a dive file still goes to the first-launch import', async () => {
  const DIVE = { counts: { dives: 1, sites: 1 }, files: [], manifest: { scope: 'dive' } };
  const { deps, log } = fake({ welcome: true, openBenthic: async () => DIVE });
  deps.readDiveFile = async () => assert.fail('not read here');
  assert.equal(await openSharedFile(deps, 'content://x/1'), 'first-launch');
  assert.equal(log.first.length, 1);
});
