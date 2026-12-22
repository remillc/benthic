// SPDX-License-Identifier: GPL-2.0
// The logbook document of a Benthic Desktop buyer who subscribed to Benthic+ (task 2026-12-14-598), on the disk: it is the logbook of
// this computer until the account has its own, its file is never touched, and a stop at any step loses nothing. The order of the
// calls to the account is tests/app/document-transfer.test.mjs.
// Run: node --import ./tests/app/register.mjs --test tests/desktop/document-transfer.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { codeOf, emptyMachine, listing, newMachine, saveToFile, tempRoot } from './document-harness.mjs';

const root = tempRoot('document-transfer');
after(() => root.remove());
let count = 0;
const fresh = (name) => `${name}-${++count}`;
const shelf = (m) => path.join(m.userData, 'document', 'set-aside');
const entries = async (m) => (await m.store.entries()).filter(([p]) => !p.startsWith('meta/'));

/** A document in a file, changed since. */
async function changed() {
  const m = await newMachine(root.dir, fresh('m'));
  const file = await saveToFile(m, 'mine.benthic');
  m.editDives('after the save');
  await m.store.write('gear/later.json', { format: 1, id: 'later' });
  await m.store.batch({ writes: [['meta/sync.json', { format: 1 }]], removes: [] });
  return { m, file, bytes: readFileSync(file), dives: await m.dives(), data: await entries(m) };
}
const same = async (m, { file, bytes, dives, data }) => {
  assert.equal(Buffer.compare(readFileSync(file.replace(/^.*(?=Documents)/, `${m.dir}${path.sep}`)), bytes), 0, 'the file');
  assert.ok((await m.dives()) === dives, 'the dives');
  assert.deepEqual(await entries(m), data);
};

test('kept: the window goes to the account with the unsaved changes; the file is not written; no document is left', async () => {
  const was = await changed();
  const { m } = was;
  await m.api.transferBegin({ keep: true });
  assert.deepEqual((await m.api.status()).transfer, { keep: true, replace: false });
  m.connectAccount();
  m.windowLog.length = 0;
  await m.api.leave({ keep: true });
  assert.deepEqual(m.windowLog, ['reload']);
  await same(m, was);
  const s = await m.main('state');
  assert.deepEqual([s.active, s.document, s.transfer, s.account], [false, null, null, true]);
  assert.equal(await m.store.read('meta/sync.json'), null);
  assert.deepEqual(listing(shelf(m)), []);
  assert.equal(existsSync(path.join(m.userData, 'document', 'access')), false);
  // The next starts know nothing of a document, and never make one again.
  const again = await m.restart();
  assert.equal(again.documents.active(), false);
  assert.equal((await again.main('start', {})).action, 'none');
  assert.equal(again.accountConnected(), true);
  await same(again, was);
});

test('not kept: the Benthic data goes, the unsaved changes are set aside, the file is not touched', async () => {
  const was = await changed();
  const { m } = was;
  await m.api.transferBegin({ keep: false });
  m.connectAccount();
  await m.api.leave({ keep: false });
  assert.deepEqual(await entries(m), []);
  assert.equal(m.documents.active(), false);
  assert.equal(m.accountConnected(), true);
  assert.equal(Buffer.compare(readFileSync(was.file), was.bytes), 0);
  const [aside] = listing(shelf(m));
  assert.deepEqual(listing(path.join(shelf(m), aside)), ['benthic-data.json', 'carnet']);
  assert.deepEqual(JSON.parse(readFileSync(path.join(shelf(m), aside, 'benthic-data.json'), 'utf8')), was.data);
});

test('not kept, with everything in its file: nothing to set aside', async () => {
  const m = await newMachine(root.dir, fresh('m'));
  await saveToFile(m, 'mine.benthic');
  await m.api.transferBegin({ keep: false });
  m.connectAccount();
  await m.api.leave({ keep: false });
  assert.deepEqual(listing(shelf(m)), []);
});

test('put off: the document is back, with its changes, and the account’s access is forgotten', async () => {
  const was = await changed();
  const { m } = was;
  await m.api.transferBegin({ keep: true, replace: true });
  m.connectAccount();
  await m.api.transferStop();
  assert.equal(m.accountConnected(), false);
  const s = await m.api.status();
  assert.deepEqual([s.active, s.transfer, s.modified, s.document.name], [true, null, true, 'mine']);
  await same(m, was);
  // It is still a document: it saves as before.
  await m.api.save({});
  assert.equal((await m.api.status()).modified, false);
});

test('the app stops while the logbook is sent: the document whole, the answer remembered, the account forgotten until it is asked again', async () => {
  for (const keep of [true, false]) {
    const was = await changed();
    await was.m.api.transferBegin({ keep });
    was.m.connectAccount();
    const again = await was.m.restart();
    assert.equal(again.accountConnected(), false);
    const s = await again.main('state');
    assert.deepEqual([s.active, s.transfer], [true, { keep, replace: false }]);
    await same(again, was);
  }
});

test('the page alone starts again in the middle: the window goes back to the document', async () => {
  const { m } = await changed();
  await m.api.transferBegin({ keep: true });
  m.connectAccount();
  m.windowLog.length = 0;
  assert.notEqual((await m.api.start({ name: 'x' })).action, 'none');
  assert.equal(m.accountConnected(), false);
  assert.deepEqual(m.windowLog.slice(0, 2), ['none', 'open']);
});

test('the power is cut at each step of the leaving: the document whole, or the account', async () => {
  const kept = await changed();
  await kept.m.api.transferBegin({ keep: true });
  kept.m.connectAccount();
  kept.m.stopAt('leaving');
  assert.notEqual(await codeOf(kept.m.api.leave({ keep: true })), 'none');
  const back = kept.m.after();
  await back.ready;
  assert.equal(back.documents.active(), true);
  assert.equal(back.accountConnected(), false);
  await same(back, kept);

  for (const point of ['before the journal', 'journal written', 'folders exchanged']) {
    const was = await changed();
    await was.m.api.transferBegin({ keep: false });
    was.m.connectAccount();
    was.m.stopAt(point);
    await was.m.api.leave({ keep: false }).catch(() => {});
    const next = was.m.after();
    await next.ready;
    if (point === 'before the journal') {
      assert.equal(next.documents.active(), true);
      await same(next, was);
      continue;
    }
    await next.api.start({ name: 'x' });
    assert.equal(next.documents.active(), false, point);
    assert.equal(next.accountConnected(), true, point);
    assert.deepEqual(await entries(next), [], point);
    const [aside, more] = listing(shelf(next));
    assert.deepEqual(listing(path.join(shelf(next), aside)), ['benthic-data.json', 'carnet'], point);
    assert.equal(more, undefined);
  }
});

test('a closed window has nothing to keep: the account opens; and no transfer without its answer', async () => {
  const m = await emptyMachine(root.dir, fresh('closed'));
  assert.equal(await codeOf(m.api.leave({ keep: false })), 'BAD_ARGUMENT');
  await m.api.close();
  assert.equal(await codeOf(m.api.transferBegin({ keep: true })), 'NO_DOCUMENT');
  m.windowLog.length = 0;
  await m.api.transferBegin({ keep: false });
  assert.deepEqual(m.windowLog, ['open']);
  m.connectAccount();
  await m.api.leave({ keep: false });
  assert.equal(m.documents.active(), false);
});
