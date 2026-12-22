// SPDX-License-Identifier: GPL-2.0
// What a logbook document of Benthic Desktop holds besides the dives (app/src/lib/desktop-document-data.js, task 2026-12-14-596), and who
// has a document at all (lib/desktop-access.js `documentMode`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox } from '../../app/src/lib/secret-box.js';
import { createProfile } from '../../app/src/lib/profile.js';
import { documentMode } from '../../app/src/lib/desktop-access.js';
import { fromGit, snapshotOf, toGit, writeSnapshot } from '../../app/src/lib/desktop-document-data.js';

function device() {
  let key = '';
  const store = createFileStore(memoryBackend());
  const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
  return { store, box, profile: createProfile(store, box) };
}

const card = { kind: 'certification', agency: 'padi', level: 'Advanced', number: 'CARD-A1', issuedOn: '2019-06-01' };
const front = Uint8Array.from({ length: 900 }, (_, i) => i & 255);

async function filled() {
  const d = device();
  await d.store.write('gear/g1.json', { format: 1, id: 'g1', future: { kept: true } });
  await d.store.write('settings/app.json', { theme: 'dark' });
  await d.store.write('meta/consent.json', { ok: 1 });
  await d.store.write('cylinder-types/t.json', { format: 1, id: 't' });
  await d.profile.saveInfo({ fullName: 'Sam Diver', dateOfBirth: '1980-05-17', emergency: { name: 'Alex Emergency', relation: '', phone: { country: 'CA', number: '5145551234' } }, bloodGroup: 'O+' });
  await d.profile.saveDocument({ ...card, photos: { front } });
  await d.profile.saveDocument({ kind: 'insurance', insurer: 'DAN', policyNumber: 'POLICY-9', expiresOn: '2031-01-01' });
  return d;
}

test('the print follows the diver’s data, and nothing of the device', async () => {
  const { store } = await filled();
  const { data, print } = await snapshotOf(store);
  assert.ok(!data.some(([p]) => /^(settings|meta)\//.test(p)));
  assert.ok(data.some(([p]) => p === 'cylinder-types/t.json'));
  await store.write('settings/app.json', { theme: 'light' });
  await store.write('cylinder-types/u.json', { format: 1, id: 'u' });
  assert.equal((await snapshotOf(store)).print, print);
  await store.write('gear/g1.json', { format: 1, id: 'g1', name: 'x' });
  assert.notEqual((await snapshotOf(store)).print, print);
});

test('opening replaces the diver’s data, adds to the device’s lists, and leaves the rest', async () => {
  const { store } = await filled();
  const data = /** @type {[string, string][]} */ ([['cylinder-types/new.json', '{"id":"new"}'], ['cylinder-types/t.json', '{"id":"other"}'], ['gear/g2.json', '{"id":"g2"}']]);
  await writeSnapshot(store, data);
  assert.equal(await store.read('gear/g1.json'), null);
  assert.deepEqual(await store.list('certifications/'), []);
  assert.deepEqual(await store.read('gear/g2.json'), { id: 'g2' });
  assert.ok(await store.read('cylinder-types/new.json'));
  assert.equal((await store.read('cylinder-types/t.json')).id, 't');
  assert.ok(await store.read('settings/app.json'));
  // Done again after a stop: the same.
  const once = await store.entries();
  await writeSnapshot(store, data);
  assert.deepEqual(await store.entries(), once);
});

test('the git files: the certification, its card and the insurance in clear, the profile never; all of it comes back on this computer', async () => {
  const a = await filled();
  const { data } = await snapshotOf(a.store);
  const { files, residue } = await toGit(data, a.box);
  const text = files.map((f) => f.join('\n')).join('\n');
  assert.ok(text.includes('CARD-A1'));
  // Every document goes there since the decision of 14 December 2026 on the insurance and the other documents.
  assert.ok(text.includes('POLICY-9'));
  assert.ok(files.some(([p]) => p.startsWith('certifications/photos/')));
  for (const secret of ['Alex Emergency', '5145551234', '1980-05-17', 'O+', 'Sam Diver']) assert.ok(!text.includes(secret), secret);
  assert.ok(!files.some(([p]) => /^(profile|documents)\//.test(p)));
  assert.ok(residue.some(([p]) => p === 'profile/diver.json'));
  // The same data gives the same files: no commit when nothing changed.
  assert.deepEqual(await toGit(data, a.box), { files, residue });

  // Another computer: the certification sealed with its own key.
  const b = device();
  await writeSnapshot(b.store, await fromGit(files, [], b.box));
  const [c] = (await b.profile.listCertifications()).filter((x) => x.kind === 'certification');
  assert.equal(c.number, 'CARD-A1');
  assert.equal(Buffer.compare(Buffer.from(await b.profile.readPhoto(c.id, c.documents[0].hash)), Buffer.from(front)), 0);
  assert.ok(!JSON.stringify(await b.store.entries()).includes('CARD-A1'));
  assert.deepEqual(await b.store.read('gear/g1.json'), { format: 1, id: 'g1', future: { kept: true } });

  // This computer: with what it kept.
  const again = device();
  again.box = a.box;
  again.profile = createProfile(again.store, a.box);
  await writeSnapshot(again.store, await fromGit(files, residue, a.box));
  assert.equal((await again.profile.readInfo()).emergency.name, 'Alex Emergency');
  assert.deepEqual((await again.profile.listCertifications()).map((x) => x.policyNumber || x.number).sort(), ['CARD-A1', 'POLICY-9']);
});

test('a certification sealed with another key goes as it is and comes back unchanged', async () => {
  const a = await filled();
  const foreign = device();
  await foreign.profile.saveDocument({ ...card, number: 'FOREIGN', photos: { front } });
  for (const [p, text] of await foreign.store.entries()) if (/^(certifications|documents)\//.test(p)) await a.store.replaceTexts([[p, text]], []);
  const { data } = await snapshotOf(a.store);
  const { files, residue } = await toGit(data, a.box);
  const [path] = await foreign.store.list('certifications/');
  const sealed = data.find(([p]) => p === path)[1];
  assert.equal(files.find(([p]) => p === path)[1], sealed);
  const back = await fromGit(files, residue, a.box);
  assert.equal(back.find(([p]) => p === path)[1], sealed);
  for (const p of await foreign.store.list('documents/')) assert.ok(back.some(([q]) => q === p));
});

test('only a Benthic Desktop buyer, on the desktop, has a document', () => {
  const buyer = { enforced: true, sample: false, plan: /** @type {const} */ ('bureau'), account: false, hasDocument: false };
  assert.equal(documentMode(buyer), true);
  assert.equal(documentMode({ ...buyer, plan: 'plus' }), false);
  // A buyer who subscribed to Benthic+: the document stays one until it is moved to the account (task 2026-12-14-598).
  assert.equal(documentMode({ ...buyer, plan: 'plus', hasDocument: true }), true);
  assert.equal(documentMode({ ...buyer, enforced: false }), false); // phones, tablets, the alpha
  assert.equal(documentMode({ ...buyer, sample: true }), false);
  assert.equal(documentMode({ ...buyer, account: true }), false);
  // The right is not known, or lost: the document that is open stays one.
  assert.equal(documentMode({ ...buyer, plan: '' }), false);
  assert.equal(documentMode({ ...buyer, plan: '', hasDocument: true }), true);
});
