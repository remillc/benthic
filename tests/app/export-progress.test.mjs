// The progress of the .benthic export (to-do #323): its two phases, « Annuler », and the archive built under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, appendFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createExportProgress, idleExportState, isAbort, withExportProgress } from '../../app/src/lib/export-progress.js';
import { buildExport } from '../../app/src/lib/full-export.js';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';

/** @param {string} dir */
function folderSink(dir) {
  return async (name) => {
    const file = path.join(dir, name);
    writeFileSync(file, '');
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
  };
}

const p = (phase, doneBytes = 0, totalBytes = 0) => ({ phase, file: '', doneBytes, totalBytes, doneFiles: 0, totalFiles: 0 });

test('an export starts in « prepare », indeterminate, then « write » counts the bytes and never goes back', () => {
  const seen = [];
  const progress = createExportProgress((s) => seen.push(s));
  assert.deepEqual(progress.state, idleExportState());
  const signal = progress.begin();
  assert.ok(signal && !signal.aborted);
  assert.equal(progress.begin(), null, 'one export at a time');
  assert.deepEqual({ ...progress.state, segment: 0 }, { ...idleExportState(), active: true, phase: 'prepare', indeterminate: true });
  progress.report(p('prepare'));
  assert.equal(progress.state.phase, 'prepare');
  progress.report(p('logbook', 0, 4000));
  assert.deepEqual([progress.state.phase, progress.state.indeterminate, progress.state.fraction], ['write', false, 0]);
  progress.report(p('data', 1000, 4000));
  assert.equal(progress.state.fraction, 0.25);
  assert.equal(progress.state.done, 1000);
  assert.equal(progress.state.total, 4000);
  progress.report(p('prepare'));
  assert.equal(progress.state.phase, 'write', 'never back to prepare');
  progress.report(p('media', 500, 4000));
  assert.equal(progress.state.fraction, 0.25, 'the bar never goes back');
  progress.report(p('finish', 4000, 4000));
  assert.equal(progress.state.fraction, 1);
  progress.end();
  assert.equal(progress.state.active, false);
  assert.ok(seen.length > 3);
});

test('« Annuler » aborts the signal once, and the progress ignores what comes after', () => {
  const progress = createExportProgress(() => {});
  const signal = /** @type {AbortSignal} */ (progress.begin());
  progress.report(p('data', 10, 100));
  progress.cancel();
  assert.equal(signal.aborted, true);
  assert.equal(progress.state.cancelling, true);
  progress.report(p('data', 90, 100));
  assert.equal(progress.state.done, 10);
  progress.cancel();
  progress.end();
  assert.equal(progress.state.cancelling, false);
  // Nothing to cancel when no export runs.
  progress.cancel();
  assert.equal(progress.state.active, false);
});

test('isAbort tells a cancel from a failure', () => {
  assert.equal(isAbort(new DOMException('x', 'AbortError')), true);
  assert.equal(isAbort(new Error('no room')), false);
  assert.equal(isAbort(undefined), false);
});

/** A small logbook, the Benthic data of one piece, and photos that make the archive big enough to cancel in the middle. */
function deps(dir, { onChunk } = {}) {
  const store = createFileStore(memoryBackend());
  return {
    store,
    ready: store.write('gear/g1.json', { format: 1, id: 'g1', name: 'Regulator' }),
    deps: {
      store,
      profile: null,
      appVersion: '0.9.2',
      logbook: { diveCount: async () => 1, read: async () => new TextEncoder().encode('<divelog><dives><dive number="1"/></dives></divelog>') },
      settings: null,
      media: async () => [
        {
          name: 'clip.mp4',
          size: 8 * 1024 * 1024,
          onDevice: true,
          open: async function* () {
            for (let i = 0; i < 8; i++) {
              onChunk?.(i);
              yield new Uint8Array(1024 * 1024);
            }
          },
        },
      ],
      openFile: folderSink(dir),
    },
  };
}

test('an export built under the progress reports prepare then write up to 100 %, and ends', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-export-progress-'));
  try {
    const states = [];
    const progress = createExportProgress((s) => states.push(s));
    const { ready, deps: d } = deps(dir);
    await ready;
    const run = await withExportProgress(progress, (o) => buildExport({ withMedia: true, logbookName: 'Mon carnet', ...o }, d));
    assert.ok(run.result);
    assert.equal(readdirSync(dir).length, 1);
    const phases = [...new Set(states.filter((s) => s.active).map((s) => s.phase))];
    assert.deepEqual(phases, ['prepare', 'write']);
    assert.equal(states.filter((s) => s.active).at(-1).fraction, 1);
    assert.equal(progress.state.active, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('« Annuler » in the middle of the file: no partial file is left, the run says cancelled and the progress ends', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-export-progress-'));
  try {
    const progress = createExportProgress(() => {});
    const { ready, deps: d } = deps(dir, { onChunk: (i) => i === 4 && progress.cancel() });
    await ready;
    const run = await withExportProgress(progress, (o) => buildExport({ withMedia: true, ...o }, d));
    assert.deepEqual(run, { cancelled: true });
    assert.deepEqual(readdirSync(dir), []);
    assert.equal(progress.state.active, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a failure that is not a cancel is thrown, and the progress still ends; a second export waits for none', async () => {
  const progress = createExportProgress(() => {});
  await assert.rejects(
    withExportProgress(progress, async () => {
      throw new Error('no room');
    }),
    /no room/,
  );
  assert.equal(progress.state.active, false);
  progress.begin();
  assert.deepEqual(await withExportProgress(progress, async () => 1), { busy: true });
});
