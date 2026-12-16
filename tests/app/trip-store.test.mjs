// The trip files in the device's store (task 2026-12-06-523): saving, sealed documents, the reconcile pass that applies the
// split, merge, follow and clean-up rules (photos and documents included), the account sync keeping trip documents, and the
// `.benthic` export and import (never the `.ssrf`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox } from '../../app/src/lib/secret-box.js';
import { createProfile } from '../../app/src/lib/profile.js';
import { createTripStore } from '../../app/src/lib/trip-store.js';
import { tripsOf, tripPath } from '../../app/src/lib/trips.js';
import { mediaPathOf, itemsOf } from '../../app/src/lib/dive-media.js';
import { SYNCED_PREFIXES, isSyncedPath } from '../../app/src/lib/account-sync.js';
import { buildExport } from '../../app/src/lib/full-export.js';
import { importBenthic, inspectBenthic } from '../../app/src/lib/benthic-import.js';
import { blobSource } from '../../app/src/lib/zip-read.js';
import { fakeStagedCore } from './fake-staged-core.mjs';

const FIXED = new Date('2026-12-06T10:00:00Z');
const bytes = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * 5 + seed) & 255);
const dive = (id, bid, date, trip) => ({ id, benthicId: bid, date, trip: trip ? { id: trip, location: '' } : null });

function device(seed = 'a') {
  const store = createFileStore(memoryBackend());
  let key = '';
  const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
  let n = 0;
  const trips = createTripStore(store, box, { now: () => FIXED, newId: () => `${seed}trip${++n}`.padEnd(10, '0').slice(0, 10) });
  return { store, box, trips, profile: createProfile(store, box, { now: () => FIXED }) };
}

test('trips are synced account data', () => {
  assert.ok(SYNCED_PREFIXES.includes('trips/'));
  assert.ok(isSyncedPath('trips/abc.json'));
});

test('save writes a tracked file with the trip’s dives and seals its documents under the trip’s id', async () => {
  const { store, trips } = device();
  const [trip] = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7), dive(2, 'b', '2026-03-13T09:00:00', 7)]);
  const pdf = bytes(500, 1);
  const file = await trips.save({ trip, fields: { region: 'Quintana Roo', country: 'MX', wildlife: ['Tortue verte'] }, files: [{ bytes: pdf, mime: 'application/pdf', name: 'Réservation' }] });
  assert.deepEqual(file.dives, ['a', 'b']);
  assert.equal(file.documents.length, 1);
  assert.equal(file.documents[0].sealId, file.id);
  const pending = (await store.snapshotPending()).map(([p]) => p).sort();
  assert.deepEqual(pending, [`documents/${file.documents[0].hash}.json`, tripPath(file.id)].sort());
  assert.deepEqual(await trips.readDocument(file.documents[0]), pdf);
  // A document taken off the list goes from the store.
  const again = await trips.save({ id: file.id, trip, fields: { ...file, documents: [] } });
  assert.equal(again.documents, undefined);
  assert.equal(await store.read(`documents/${file.documents[0].hash}.json`), null);
});

// Christian asked on 7 December 2026: a trip's documents are encrypted. Everything the store writes (and so everything the
// account sync sends) holds the document only as AES-GCM ciphertext: never its bytes, never a recognisable piece of them;
// it opens only with the data key, only under the trip's id.
test('a trip document is stored encrypted: no plaintext in the store, opens only with the key and under its trip', async () => {
  const { store, trips } = device();
  const [trip] = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7)]);
  const secret = 'PASSPORT-NUMBER-X1234567';
  const pdf = new TextEncoder().encode(`%PDF-1.4
${secret}
${'lorem '.repeat(200)}`);
  const file = await trips.save({ trip, fields: {}, files: [{ bytes: pdf, mime: 'application/pdf', name: 'Passeport' }] });
  const doc = file.documents[0];
  const stored = await store.read(`documents/${doc.hash}.json`);
  assert.deepEqual(Object.keys(stored).sort(), ['enc', 'format']);
  assert.ok(stored.enc.ct && stored.enc.nonce, 'a ciphertext and its nonce');
  // No written file, pending for the sync, carries the document's content: not as text, not as base64.
  const plainB64 = Buffer.from(pdf).toString('base64');
  for (const [p, text] of await store.snapshotPending()) {
    const raw = String(text ?? '');
    assert.ok(!raw.includes(secret), `${p}: the plaintext`);
    assert.ok(!raw.includes('%PDF'), `${p}: the PDF header`);
    assert.ok(!raw.includes(plainB64.slice(0, 40)), `${p}: the plaintext as base64`);
  }
  const ct = Buffer.from(stored.enc.ct, 'base64');
  assert.ok(ct.length >= pdf.length + 16, 'AES-GCM: the bytes plus a 16-byte tag');
  assert.ok(!ct.includes(Buffer.from(secret)), 'the ciphertext does not hold the plaintext');
  // The same bytes sealed twice give two different ciphertexts (a new nonce each time).
  const twice = await trips.save({ id: file.id, trip, fields: file, files: [{ bytes: pdf, mime: 'application/pdf', name: 'Passeport 2' }] });
  assert.equal(twice.documents.length, 2);
  assert.notEqual(twice.documents[1].hash, doc.hash);
  // It opens with the data key under its trip, and not with another key or under another trip.
  assert.deepEqual(await trips.readDocument(doc), pdf);
  const other = device('b');
  await other.store.write(`documents/${doc.hash}.json`, stored);
  await other.box.sealBytes(new Uint8Array(1), { id: 'x', format: 1 }); // the other device makes its own key
  assert.equal(await other.trips.readDocument(doc), null, 'another key cannot open it');
  assert.equal(await trips.readDocument({ ...doc, sealId: 'another-trip' }), null, 'nor can another trip');
});

test('reconcile: a merge combines the files, the photos and the documents; a trip that is gone takes its file away', async () => {
  const { store, trips } = device();
  const [t1] = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 1)]);
  const [t2] = tripsOf([dive(2, 'b', '2026-03-14T09:00:00', 2)]);
  const older = await trips.save({ trip: t1, fields: { wildlife: ['A'] }, files: [{ bytes: bytes(10, 2), mime: 'image/jpeg', name: 'Billet' }] });
  const newer = await trips.save({ trip: t2, fields: { wildlife: ['B'] }, files: [{ bytes: bytes(10, 3), mime: 'application/pdf', name: 'Reçu' }] });
  const photo = (h) => ({ hash: h.repeat(64), mime: 'image/jpeg', size: 1, takenAt: '2026-03-14T10:00:00Z', caption: '', thumb: '' });
  await store.write(mediaPathOf(`trip:${newer.id}`), { format: 1, diveId: `trip:${newer.id}`, updatedAt: '2026-03-15T00:00:00Z', items: [photo('c')] });
  // Merged in Subsurface: one trip holds both dives.
  const merged = tripsOf([dive(10, 'a', '2026-03-10T09:00:00', 5), dive(11, 'b', '2026-03-14T09:00:00', 5)]);
  assert.ok((await trips.reconcile(merged)) > 0);
  const list = await trips.list();
  assert.deepEqual(list.map((f) => f.id), [older.id]);
  assert.deepEqual(list[0].dives, ['a', 'b']);
  assert.deepEqual(list[0].wildlife, ['A', 'B']);
  assert.deepEqual(list[0].documents.map((d) => d.name), ['Billet', 'Reçu']);
  assert.deepEqual(await trips.readDocument(list[0].documents[1]), bytes(10, 3), 'the other trip’s document opens under its seal');
  assert.deepEqual(itemsOf(await store.read(mediaPathOf(`trip:${older.id}`))).map((i) => i.hash), ['c'.repeat(64)]);
  assert.equal(await store.read(mediaPathOf(`trip:${newer.id}`)), null);
  assert.equal(await trips.reconcile(merged), 0, 'a second pass finds nothing to do');
  // Ungrouped: no trip any more, the file and its documents go.
  await trips.reconcile(tripsOf([dive(10, 'a', '2026-03-10T09:00:00', 0), dive(11, 'b', '2026-03-14T09:00:00', 0)]), new Set(['a', 'b']));
  assert.deepEqual(await trips.list(), []);
  assert.deepEqual(await store.list('documents/'), []);
});

test('reconcile does nothing while the account data is read only', async () => {
  const { store, trips } = device();
  await store.write(tripPath('x'), { format: 1, id: 'x', dives: ['gone'], createdAt: '', updatedAt: '' });
  await store.write('meta/state.json', { readOnlyFrom: '2026-01-01' });
  assert.equal(await trips.reconcile([]), 0);
  assert.equal((await trips.list()).length, 1);
});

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

test('the .benthic export holds the trips with their documents opened, the .ssrf does not change; the import seals them again', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-trips-'));
  try {
    const src = device('s');
    const [trip] = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7)]);
    const pdf = bytes(700, 4);
    const saved = await src.trips.save({ trip, fields: { region: 'Côte-Nord', country: 'CA', emergencyNumber: '911' }, files: [{ bytes: pdf, mime: 'application/pdf', name: 'Assurance voyage' }] });
    const ssrfText = '<divelog program="subsurface"><settings/><divesites/><dives><dive number="1"/></dives></divelog>';
    const ssrf = new TextEncoder().encode(ssrfText);
    const { file } = await buildExport({ logbookName: 'Carnet' }, {
      store: src.store, profile: src.profile, trips: src.trips, appVersion: '0.3.0', now: () => FIXED,
      logbook: { diveCount: async () => 1, siteCount: async () => 0, read: async () => ssrf },
      settings: async () => ({}), openFile: folderSink(dir),
    });
    const insp = await inspectBenthic(blobSource(new Blob([readFileSync(file.path)])));
    const names = insp.files.map((f) => f.path);
    assert.ok(names.includes(`benthic/trips/${saved.id}.json`));
    assert.ok(names.includes(`benthic/trips/documents/${saved.id}-1.pdf`));
    assert.equal(names.filter((n) => n.startsWith('benthic/documents/')).length, 0, 'no sealed file in the archive');

    const dst = device('d');
    const staging = fakeStagedCore();
    let ssrfIn = '';
    await importBenthic(insp, {
      core: { ...staging.core, importCount: async () => ({ dives: 1 }) }, store: dst.store, box: dst.box, now: () => FIXED,
      applyLogbook: async (l) => void (ssrfIn = staging.text(l.path)),
    });
    assert.equal(ssrfIn, ssrfText, 'the logbook is the .ssrf as it was: the trips are not in it');
    const [back] = await dst.trips.list();
    assert.equal(back.id, saved.id);
    assert.deepEqual(back.dives, ['a']);
    assert.equal(back.region, 'Côte-Nord');
    assert.equal(back.documents[0].name, 'Assurance voyage');
    assert.deepEqual(await dst.trips.readDocument(back.documents[0]), pdf);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a trip with no dive yet (task 610) is kept by the reconcile pass and can be deleted with its documents', async () => {
  const { store, trips } = device();
  const saved = await trips.save({ trip: { dives: [] }, fields: { location: 'Roatán', arrivesOn: '2027-04-12', leavesOn: '2027-04-19' }, files: [{ bytes: bytes(10, 3), mime: 'application/pdf', name: 'Billet' }] });
  assert.deepEqual(saved.dives, []);
  assert.equal(saved.location, 'Roatán');
  assert.equal(await trips.reconcile(tripsOf([dive(1, 'a', '2027-01-01T09:00:00', 7)])), 0);
  assert.ok(await store.read(tripPath(saved.id)));
  await trips.removeEmpty(saved.id);
  assert.equal(await store.read(tripPath(saved.id)), null);
  assert.equal(await store.read(`documents/${saved.documents?.[0].hash}.json`), null);
});
