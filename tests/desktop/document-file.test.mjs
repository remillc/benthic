// SPDX-License-Identifier: GPL-2.0
// The file place of the logbook document (desktop/document-file.cjs): the old content or the new one, never half of it.
// Run: node --test tests/desktop/document-file.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chmodSync, existsSync, mkdirSync, promises, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tempRoot, codeOf } from './document-harness.mjs';

const { createFilePlace } = createRequire(import.meta.url)('../../desktop/document-file.cjs');
const root = tempRoot('file');
after(() => root.remove());
const error = (code) => Object.assign(new Error(code), { code });

let n = 0;
/** A folder with a file « old » and a new content to write. */
function scene() {
  const dir = path.join(root.dir, `s${++n}`);
  mkdirSync(dir);
  const file = path.join(dir, 'log.benthic');
  const source = path.join(root.dir, `new${n}`);
  writeFileSync(file, 'old');
  writeFileSync(source, 'new content');
  return { dir, file, source, backup: path.join(root.dir, `backup${n}`, 'b') };
}

test('a file is replaced in one step, with nothing left beside it', async () => {
  const { dir, file, source, backup } = scene();
  const seen = await createFilePlace().replace(source, file, { backup });
  assert.equal(readFileSync(file, 'utf8'), 'new content');
  assert.deepEqual(readdirSync(dir), ['log.benthic']);
  assert.deepEqual(await createFilePlace().compare(file, seen), { changed: false, missing: false, modified: new Date(seen.mtimeMs).toISOString() });
});

test('a full disk, at the write or at the flush, leaves the old file', async () => {
  for (const step of ['write', 'sync']) {
    const { dir, file, source, backup } = scene();
    const io = {
      ...promises,
      async open(...args) {
        const handle = await promises.open(...args);
        handle[step] = async () => {
          throw error('ENOSPC');
        };
        return handle;
      },
    };
    assert.equal(await codeOf(createFilePlace({ io }).replace(source, file, { backup })), 'DISK_FULL');
    assert.equal(readFileSync(file, 'utf8'), 'old');
    assert.deepEqual(readdirSync(dir), ['log.benthic']);
  }
});

test('a file another program holds is tried again, then said to be busy', async () => {
  const { dir, file, source, backup } = scene();
  let tries = 0;
  const io = { ...promises, rename: async (...a) => (++tries < 4 ? Promise.reject(error('EPERM')) : promises.rename(...a)) };
  await createFilePlace({ io }).replace(source, file, { backup });
  assert.equal(readFileSync(file, 'utf8'), 'new content');
  const held = scene();
  const always = { ...promises, rename: async () => Promise.reject(error('EPERM')) };
  assert.equal(await codeOf(createFilePlace({ io: always }).replace(held.source, held.file, { backup })), 'BUSY');
  assert.equal(readFileSync(held.file, 'utf8'), 'old');
  assert.deepEqual(readdirSync(held.dir), ['log.benthic']);
  assert.ok(dir);
});

test('a read-only file is not replaced', { skip: process.getuid?.() === 0 }, async () => {
  const { file, source, backup } = scene();
  chmodSync(file, 0o444);
  assert.equal(await codeOf(createFilePlace().replace(source, file, { backup })), 'NOT_WRITABLE');
  assert.equal(readFileSync(file, 'utf8'), 'old');
  chmodSync(file, 0o644);
});

/** A folder this app may not write in: the chosen file only, nothing beside it. */
const sandbox = (file, more = {}) => ({
  ...promises,
  async open(target, flags, mode) {
    if (path.dirname(target) === path.dirname(file) && target !== file) throw error('EPERM');
    return promises.open(target, flags, mode);
  },
  ...more,
});

test('where nothing can be added beside the file it is written in place, and the old content comes back on a failure', async () => {
  const { file, source, backup } = scene();
  await createFilePlace({ io: sandbox(file) }).replace(source, file, { backup });
  assert.equal(readFileSync(file, 'utf8'), 'new content');
  assert.ok(!existsSync(backup));

  const full = scene();
  let opened = 0;
  const io = sandbox(full.file, {
    async open(target, flags, mode) {
      if (path.dirname(target) === path.dirname(full.file) && target !== full.file) throw error('EPERM');
      const handle = await promises.open(target, flags, mode);
      if (target === full.file && ++opened === 1) {
        const write = handle.write.bind(handle);
        handle.write = async (...a) => {
          await write(Buffer.from('ne'), 0, 2, 0);
          throw error('ENOSPC');
        };
      }
      return handle;
    },
  });
  assert.equal(await codeOf(createFilePlace({ io }).replace(full.source, full.file, { backup: full.backup })), 'DISK_FULL');
  assert.equal(readFileSync(full.file, 'utf8'), 'old');
});

test('a conflict: size and date first, then the content', async () => {
  const place = createFilePlace();
  const { file } = scene();
  const seen = await place.look(file);
  // The same content with another date (a copy, a synchronised folder) is not a change.
  utimesSync(file, new Date(), new Date(Date.now() - 100000));
  assert.equal((await place.compare(file, seen)).changed, false);
  // Written within the same millisecond, the same size and date would hide it: a date of its own.
  writeFileSync(file, 'els');
  utimesSync(file, new Date(), new Date(Date.now() - 50000));
  const now = await place.compare(file, seen);
  assert.equal(now.changed, true);
  assert.ok(now.modified);
  assert.equal((await place.compare(file, seen, (await place.look(file)).sha256)).changed, false);
  assert.equal((await place.compare(path.join(path.dirname(file), 'gone'), seen)).missing, true);
  assert.equal(await codeOf(place.compare(path.join(root.dir, 'no-such-drive', 'x'), seen)), 'NOT_FOUND');
});

test('a change made while the new content was written is seen before the last step', async () => {
  const { file, source, backup } = scene();
  const guard = async () => Promise.reject(error('CONFLICT'));
  assert.equal(await codeOf(createFilePlace().replace(source, file, { backup, guard })), 'CONFLICT');
  assert.equal(readFileSync(file, 'utf8'), 'old');
});
