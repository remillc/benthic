// SPDX-License-Identifier: GPL-2.0
// « Partager › Fichier » of one dive (task 2026-12-08-556) with the real core (benthic-host over stdio): the .ssrf, the UDDF
// and the .benthic file of one dive of the sample logbook, each imported on a fresh host, give that one dive back: same date,
// duration, depths, site, gases and profile. The pure parts (the sheet, the CSV, what the .benthic holds) are
// tests/app/dive-file-share.test.mjs. Skipped without the host:
//
//   BENTHIC_HOST=<host binary>  [BENTHIC_HOST_ARGS='["-d","Ubuntu","-e","/home/me/benthic-host"]']
//   [BENTHIC_SAMPLE=<a .ssrf, as the host sees it>]  [BENTHIC_XSLT=<Subsurface's xslt folder, for the UDDF import>]
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox } from '../../app/src/lib/secret-box.js';
import { buildExport } from '../../app/src/lib/full-export.js';
import { importBenthic, importDiveFile, inspectBenthic, isDiveFile } from '../../app/src/lib/benthic-import.js';
import { blobSource } from '../../app/src/lib/zip-read.js';
import { readChunks } from '../../app/src/lib/staged-file.js';
import { diveExportDeps } from '../../app/src/lib/dive-file.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const hostCommand = process.env.BENTHIC_HOST || '';
const hostArgs = process.env.BENTHIC_HOST_ARGS ? JSON.parse(process.env.BENTHIC_HOST_ARGS) : [];
const sample = process.env.BENTHIC_SAMPLE || path.join(root, 'third_party/subsurface/dives/SampleDivesV2.ssrf');
const xslt = path.resolve(process.env.BENTHIC_XSLT || path.join(root, 'third_party/subsurface/xslt'));
const skip = !hostCommand ? 'BENTHIC_HOST is not set' : !hostArgs.length && !existsSync(hostCommand) ? `no host binary at ${hostCommand}` : !process.env.BENTHIC_SAMPLE && !existsSync(sample) ? `no sample log at ${sample}` : false;
const FIXED = new Date('2026-12-08T10:30:00Z');

function startHost() {
  const child = spawn(hostCommand, hostArgs, { stdio: ['pipe', 'pipe', 'inherit'] });
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on('line', (line) => {
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (m.event) return;
    const waiting = pending.get(m.id);
    if (!waiting) return;
    pending.delete(m.id);
    if ('error' in m) waiting.reject(new Error(m.error));
    else waiting.resolve(m.result);
  });
  const exited = new Promise((resolve) => child.on('close', resolve));
  return {
    call(method, args) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject: (e) => reject(new Error(`${method}: ${e.message}`)) });
        child.stdin.write(`${JSON.stringify({ id, method, args })}\n`);
      });
    },
    close() {
      child.stdin.end();
      return exited;
    },
  };
}

/** What makes the dive the same dive: its facts, its site, its gases and its profile. */
const essence = (d) => ({
  date: d.date,
  durationSeconds: d.durationSeconds,
  maxDepthMm: d.maxDepthMm,
  meanDepthMm: d.meanDepthMm,
  waterTempMk: d.waterTempMk,
  site: d.site,
  siteCoordinates: d.siteCoordinates,
  divemode: d.divemode,
  gases: d.cylinders.filter((c) => c.used).map((c) => [c.o2Permille, c.hePermille]),
  times: d.samples.timeSeconds,
  depths: d.samples.depthMm,
});

describe('one dive shared as a file, imported again by the real core', { skip }, () => {
  const dir = skip ? '' : mkdtempSync(path.join(tmpdir(), 'bc-dive-file-'));
  let source;
  /** @type {any} */
  let original;
  const repo = (name) => `${path.join(dir, name).replace(/\\/g, '/')}/carnet[main]`;
  const loaded = async (host) => JSON.parse(await host.call('listLoadedDives', {}));
  const detail = async (host, id) => JSON.parse(await host.call('getDive', { id }));

  /** A fresh host with the file imported: its one dive. */
  async function importedOn(name, file) {
    const host = startHost();
    try {
      await host.call('init', { home: path.join(dir, name) });
      if (existsSync(xslt)) await host.call('setXsltDir', { dir: xslt });
      await host.call('importFile', { source: file, repo: repo(name) });
      const dives = await loaded(host);
      assert.equal(dives.length, 1, `${name}: one dive`);
      return await detail(host, dives[0].id);
    } finally {
      await host.close();
    }
  }

  before(async () => {
    source = startHost();
    await source.call('init', { home: path.join(dir, 'source') });
    if (existsSync(xslt)) await source.call('setXsltDir', { dir: xslt });
    await source.call('importFile', { source: sample, repo: repo('source') });
    const dives = await loaded(source);
    // A dive with a site and a profile.
    for (const d of dives) {
      const full = await detail(source, d.id);
      if (full.site && full.samples.timeSeconds.length > 10 && full.cylinders.some((c) => c.used)) {
        original = full;
        break;
      }
    }
    assert.ok(original, 'a dive with a site and a profile in the sample');
  });

  after(async () => {
    await source?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  for (const format of ['ssrf', 'uddf']) {
    test(`.${format}: the file holds the one dive, and imports as the same dive`, async () => {
      const file = path.join(dir, `Benthic-plongee.${format}`);
      await source.call('exportDives', { ids: [original.id], format, anonymize: false, path: file });
      const text = readFileSync(file, 'utf8');
      assert.equal((text.match(/<dive /g) ?? []).length, 1);
      if (format === 'ssrf') assert.equal((text.match(/<site /g) ?? []).length, 1, 'the dive’s site only');
      const expected = essence(original);
      if (format === 'uddf') {
        // UDDF loses the dive's water temperature, in Subsurface's own code (never modified).
        // save-xml.cpp writes it as <divecomputer><temperature water=…>, and <divetemperature
        // water=…> only when it differs from the computer's. uddf-export.xslt (line 720) reads
        // only temperature/@water|divetemperature/@water at the <dive> level, so it finds
        // nothing and writes no <lowesttemperature> (the air temperature, line 342, does look
        // under divecomputer/). On import, dive.cpp (fixup_dc_temp) then takes the lowest
        // sample temperature as the water temperature. So the expected value is that lowest
        // sample temperature, and the file must indeed have no <lowesttemperature>.
        assert.doesNotMatch(text, /<lowesttemperature>/);
        const temps = (original.samples.temperatureMk ?? []).filter((t) => t > 0);
        expected.waterTempMk = temps.length ? Math.min(...temps) : 0;
      }
      assert.deepEqual(essence(await importedOn(`target-${format}`, file)), expected);
    });
  }

  test('.benthic: the archive of the one dive imports as the same dive', async () => {
    const store = createFileStore(memoryBackend());
    const core = {
      async readFileChunk({ path: at, offset, length }) {
        const all = readFileSync(at);
        return { data: all.subarray(offset, offset + Math.min(length, 4 * 1024 * 1024)).toString('base64'), size: all.length };
      },
      async discardImport({ path: at }) {
        rmSync(at, { force: true });
      },
    };
    const openFile = async (name) => {
      const file = path.join(dir, name);
      writeFileSync(file, '');
      return { write: async (b) => appendFileSync(file, b), close: async () => ({ name, path: file, size: statSync(file).size }), abort: async () => rmSync(file, { force: true }) };
    };
    const deps = await diveExportDeps({ store, appVersion: '0.3.0', now: () => FIXED, openFile }, original, async () => {
      const file = path.join(dir, 'dive-logbook.ssrf');
      await source.call('exportDives', { ids: [original.id], format: 'ssrf', anonymize: false, path: file });
      const size = statSync(file).size;
      return { size, chunks: () => readChunks(core, file, size), dispose: async () => rmSync(file, { force: true }) };
    });
    const { file } = await buildExport({ fileName: 'Benthic-plongee.benthic', scope: 'dive' }, deps);
    const inspection = await inspectBenthic(blobSource(new Blob([readFileSync(file.path)])));
    assert.equal(inspection.counts.dives, 1);

    // The import stages the logbook through the plugin's calls; here, files of the test.
    let n = 0;
    const fresh = createFileStore(memoryBackend());
    let key = '';
    const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
    let staged = '';
    await importBenthic(inspection, {
      core: {
        ...core,
        async stageImport({ name, data, path: at, append }) {
          const bytes = Buffer.from(data, 'base64');
          if (append) {
            appendFileSync(at, bytes);
            return { path: at };
          }
          const f = path.join(dir, `import-${++n}-${name}`);
          writeFileSync(f, bytes);
          return { path: f };
        },
        importCount: async () => ({ dives: 1 }),
      },
      store: fresh,
      box,
      now: () => FIXED,
      applyLogbook: async (l) => {
        staged = path.join(dir, 'received.ssrf');
        writeFileSync(staged, readFileSync(l.path));
      },
    });
    assert.deepEqual(essence(await importedOn('target-benthic', staged)), essence(original));
  });

  test('.benthic, opened on a logbook that already has dives: those dives stay and the one dive is added, once', async () => {
    const all = await loaded(source);
    const others = all.filter((d) => d.id !== original.id);
    // The receiving logbook: every other dive of the sample.
    const host = startHost();
    try {
      await host.call('init', { home: path.join(dir, 'receiver') });
      if (existsSync(xslt)) await host.call('setXsltDir', { dir: xslt });
      const othersFile = path.join(dir, 'others.ssrf');
      await source.call('exportDives', { ids: others.map((d) => d.id), format: 'ssrf', anonymize: false, path: othersFile });
      await host.call('importFile', { source: othersFile, repo: repo('receiver') });
      const before = await loaded(host);
      assert.equal(before.length, others.length);

      // The dive's file, as the share writes it.
      const store = createFileStore(memoryBackend());
      const reader = {
        async readFileChunk({ path: at, offset, length }) {
          const bytes = readFileSync(at);
          return { data: bytes.subarray(offset, offset + Math.min(length, 4 * 1024 * 1024)).toString('base64'), size: bytes.length };
        },
      };
      const openFile = async (name) => {
        const file = path.join(dir, name);
        writeFileSync(file, '');
        return { write: async (b) => appendFileSync(file, b), close: async () => ({ name, path: file, size: statSync(file).size }), abort: async () => rmSync(file, { force: true }) };
      };
      const deps = await diveExportDeps({ store, appVersion: '0.3.0', now: () => FIXED, openFile }, original, async () => {
        const file = path.join(dir, 'one-dive.ssrf');
        await source.call('exportDives', { ids: [original.id], format: 'ssrf', anonymize: false, path: file });
        const size = statSync(file).size;
        return { size, chunks: () => readChunks(reader, file, size), dispose: async () => rmSync(file, { force: true }) };
      });
      const { file } = await buildExport({ fileName: 'Benthic-plongee-add.benthic', scope: 'dive' }, deps);
      const bytes = readFileSync(file.path);

      const receiver = createFileStore(memoryBackend());
      let key = '';
      const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
      let n = 0;
      // The app's path: the dive's logbook through the existing dive import of the open logbook.
      const importLogbook = async (ssrf) => {
        const at = path.join(dir, `received-${++n}.ssrf`);
        writeFileSync(at, ssrf);
        const count = (await loaded(host)).length;
        await host.call('importDives', { file: at, source: 'Benthic-plongee-add.ssrf' });
        return (await loaded(host)).length - count;
      };
      const inspection = await inspectBenthic(blobSource(new Blob([bytes])));
      assert.ok(isDiveFile(inspection));
      await importDiveFile(inspection, { store: receiver, box, now: () => FIXED, importLogbook });
      const after = await loaded(host);
      assert.equal(after.length, before.length + 1);
      const dateOf = (d) => d.date;
      for (const d of before) assert.ok(after.some((x) => dateOf(x) === dateOf(d)), `kept ${d.date}`);
      const added = after.find((x) => !before.some((d) => dateOf(d) === dateOf(x)));
      assert.deepEqual(essence(await detail(host, added.id)), essence(original));

      // Opened again: the core's merge does not add it twice; the import says so as for any file (NO_NEW_DIVES).
      await assert.rejects(importDiveFile(await inspectBenthic(blobSource(new Blob([bytes]))), { store: receiver, box, now: () => FIXED, importLogbook }), /NO_NEW_DIVES/);
      assert.equal((await loaded(host)).length, before.length + 1);
    } finally {
      await host.close();
    }
  });
});
