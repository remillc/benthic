// SPDX-License-Identifier: GPL-2.0
// Gear merged on one device must stay merged after a sync with a device that did not touch those pieces (report of
// 29 November 2026: the merge into « Perdix AI » was undone and the phone announced « modifié sur deux appareils »).
// Run: node --import ./tests/app/register.mjs --test tests/app/gear-merge-sync.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createInventory } from '../../app/src/lib/inventory.js';
import { createAccountSync, isSyncedPath } from '../../app/src/lib/account-sync.js';
import { planComputerPieces } from '../../app/src/lib/computer-pieces.js';
import { FakeBgit, FakeRemote } from './git-history-core.mjs';

let tick = Date.UTC(2026, 10, 23, 8, 0, 0);
/** @param {number} [day] a fixed day of November 2026, so that two devices read different dates */
const clock = (day) => () => new Date(day ? Date.UTC(2026, 10, day, 8, 0, (tick += 1) % 60) : (tick += 1000));

function device(remote, name, now = clock()) {
  const core = new FakeBgit({ remote, name });
  const store = createFileStore(memoryBackend());
  const key = toBase64(new Uint8Array(32).fill(7));
  const box = createSecretBox({ read: async () => key, write: async () => { throw new Error('unexpected key write'); }, hadKey: async () => false });
  const inventory = createInventory(store, { now });
  const sync = createAccountSync({ core, store, box, now });
  return { core, store, inventory, sync };
}

/** What the app does at the start of a device without any user action: the logbook's computers become pieces (inventory.svelte.js `syncComputerPieces`). */
const COMPUTERS = [{ model: 'Shearwater Perdix AI', serial: '1234', dives: 50 }, { model: 'Shearwater Perdix', serial: '', dives: 3 }];
async function start(d) {
  const plan = planComputerPieces(COMPUTERS, await d.inventory.listGear(), await d.inventory.dismissedComputers());
  await d.inventory.applyComputerPlan(plan);
}

const done = (devices, remote) => {
  for (const d of devices) d.core.dispose();
  remote.dispose();
};

test('the computers a merge or a deletion dismissed are synced', () => {
  assert.ok(isSyncedPath('dismissed-computers/abc.json'));
  assert.ok(isSyncedPath('dismissed-suits/abc.json'));
});

test('a merge survives a sync with a device that did not touch the pieces, however often the devices start and sync', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b');
  try {
    await start(a);
    const keep = await a.inventory.saveGear({ name: 'Perdix AI', type: 'computer', brand: 'Shearwater', model: 'Perdix AI' });
    await a.sync.run();
    await b.sync.run();
    await start(b);
    await b.sync.run();
    const others = (await a.inventory.listGear()).filter((g) => g.id !== keep.id).map((g) => g.id);
    assert.equal(others.length, 2);
    await a.inventory.mergeGear(keep.id, others);
    for (const d of [a, b, a, b, a]) {
      await start(d);
      const result = await d.sync.run();
      assert.equal(result.status, 'synced');
      assert.deepEqual(result.conflicts, [], 'nothing was edited on two devices');
    }
    for (const d of [a, b]) assert.deepEqual((await d.inventory.listGear()).map((g) => g.id), [keep.id], 'the merged pieces stay gone');
  } finally {
    done([a, b], remote);
  }
});

test('a deleted computer piece stays deleted on the other device', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b');
  try {
    await start(a);
    await a.sync.run();
    await b.sync.run();
    const [first] = await a.inventory.listGear();
    await a.inventory.deleteGear(first.id);
    await a.sync.run();
    await b.sync.run();
    await start(b);
    await b.sync.run();
    await a.sync.run();
    for (const d of [a, b]) assert.ok(!(await d.inventory.listGear()).some((g) => g.id === first.id));
  } finally {
    done([a, b], remote);
  }
});

test('a firmware refresh on a piece another device merged away does not bring the piece back', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a', clock(24));
  const b = device(remote, 'b', clock(25));
  try {
    await start(a);
    const keep = await a.inventory.saveGear({ name: 'Perdix AI', type: 'computer', brand: 'Shearwater', model: 'Perdix AI' });
    await a.sync.run();
    await b.sync.run();
    const [auto] = (await a.inventory.listGear()).filter((g) => g.computerModel === 'Shearwater Perdix AI');
    await a.inventory.mergeGear(keep.id, [auto.id]);
    // b downloads from the computer: the piece's firmware and its read date are refreshed, nothing the diver typed.
    await b.inventory.recordDownloadedComputer({ model: 'Shearwater Perdix AI', serial: '1234', firmware: '93' }, { add: false });
    await a.sync.run();
    const rb = await b.sync.run();
    await a.sync.run();
    assert.deepEqual(rb.conflicts, []);
    for (const d of [a, b]) assert.ok(!(await d.inventory.listGear()).some((g) => g.id === auto.id), 'the merged piece stays gone');
  } finally {
    done([a, b], remote);
  }
});

test('two downloads from one computer on two devices are not a conflict to announce', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a', clock(24));
  const b = device(remote, 'b', clock(25));
  try {
    await start(a);
    await a.sync.run();
    await b.sync.run();
    const computer = { model: 'Shearwater Perdix AI', serial: '1234', firmware: '93' };
    await a.inventory.recordDownloadedComputer(computer, { add: false });
    await b.inventory.recordDownloadedComputer(computer, { add: false });
    await a.sync.run();
    const rb = await b.sync.run();
    await a.sync.run();
    assert.deepEqual(rb.conflicts, [], 'a refreshed read date is not an edit');
    const [pa] = (await a.inventory.listGear()).filter((g) => g.computerModel === computer.model);
    const [pb] = (await b.inventory.listGear()).filter((g) => g.computerModel === computer.model);
    assert.equal(pa.firmwareReadAt, '2026-11-25', 'the later read date wins');
    assert.deepEqual(pa, pb);
  } finally {
    done([a, b], remote);
  }
});

test('a piece the diver edited on one device still beats the merge on the other', async () => {
  const remote = new FakeRemote();
  const a = device(remote, 'a');
  const b = device(remote, 'b');
  try {
    await start(a);
    const keep = await a.inventory.saveGear({ name: 'Perdix AI', type: 'computer' });
    await a.sync.run();
    await b.sync.run();
    const [auto] = (await a.inventory.listGear()).filter((g) => g.computerModel === 'Shearwater Perdix AI');
    await a.inventory.mergeGear(keep.id, [auto.id]);
    await b.inventory.saveGear({ ...(await b.inventory.getGear(auto.id)), note: 'Spare, in the red case' });
    await a.sync.run();
    await b.sync.run();
    await a.sync.run();
    for (const d of [a, b]) assert.equal((await d.inventory.getGear(auto.id))?.note, 'Spare, in the red case');
  } finally {
    done([a, b], remote);
  }
});
