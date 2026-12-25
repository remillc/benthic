// Dive photos and videos (task 2026-11-23-359): the references and their merge, the download policy, and the transfers with a
// fake plugin and a fake server (lib/dive-media.js, lib/media-sync.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createMediaSync, PENDING_KEY } from '../../app/src/lib/media-sync.js';
import { countsOf, deletedObjectsOf, durationText, emptyFile, itemsOf, kindOf, mediaPathOf, mergeMediaFile, objectsOf, wantsOriginal, withDeletion, withItems, withoutItems } from '../../app/src/lib/dive-media.js';

const h = (c) => c.repeat(64);
const item = (hash, extra = {}) => ({ hash, mime: 'image/jpeg', size: 10, takenAt: '2026-05-01T10:00:00.000Z', caption: '', thumb: '', ...extra });

test('the reference path is made of the dive start, safe for a file name', () => {
  assert.equal(mediaPathOf('2026-05-01T10:30:00'), 'media/2026-05-01T10-30-00.json');
});

test('items merge by hash: a union, the same item once', () => {
  const base = withItems(null, 'd', [item(h('a'))], '2026-05-01T00:00:00Z');
  const ours = withItems(base, 'd', [item(h('b'))], '2026-05-02T00:00:00Z');
  const theirs = withItems(base, 'd', [item(h('c')), item(h('a'))], '2026-05-03T00:00:00Z');
  const merged = mergeMediaFile(base, ours, theirs);
  assert.deepEqual(itemsOf(merged).map((i) => i.hash).sort(), [h('a'), h('b'), h('c')]);
  assert.equal(merged.updatedAt, '2026-05-03T00:00:00Z');
});

test('a caption changed on one side wins over the unchanged side', () => {
  const base = withItems(null, 'd', [item(h('a'))], 't');
  const ours = { ...base, items: [item(h('a'), { caption: 'reef' })] };
  assert.equal(itemsOf(mergeMediaFile(base, ours, base))[0].caption, 'reef');
  assert.equal(itemsOf(mergeMediaFile(base, base, ours))[0].caption, 'reef');
});

test('a file missing on one side does not delete the other', () => {
  const f = withItems(null, 'd', [item(h('a'))], 't');
  assert.deepEqual(mergeMediaFile(f, null, f), f);
  assert.deepEqual(mergeMediaFile(f, f, null), f);
});

test('adding an item already there leaves it as it was; malformed items stay out of the screens', () => {
  const f = withItems(null, 'd', [item(h('a'), { caption: 'x' })], 't');
  assert.equal(itemsOf(withItems(f, 'd', [item(h('a'))], 't2')).length, 1);
  assert.equal(itemsOf(withItems(f, 'd', [item(h('a'))], 't2'))[0].caption, 'x');
  assert.deepEqual(itemsOf({ items: [{ hash: 'nope', mime: 'image/png' }, null, item(h('b'))] }).map((i) => i.hash), [h('b')]);
});

test('the objects of a file are each original and its thumbnail', () => {
  assert.deepEqual(objectsOf(withItems(null, 'd', [item(h('a'), { thumb: h('e') }), item(h('b'))], 't')), [h('a'), h('e'), h('b')]);
});

test('counts and lengths', () => {
  const items = [item(h('a')), item(h('b'), { mime: 'video/mp4' })];
  assert.deepEqual(countsOf(items), { photos: 1, videos: 1 });
  assert.equal(kindOf('video/quicktime'), 'video');
  assert.equal(durationText(42000), '0:42');
  assert.equal(durationText(3723000), '1:02:03');
  assert.equal(emptyFile('d').items.length, 0);
});

test('the download policy: all, the last 12 months, on demand, per kind', () => {
  const now = new Date('2026-11-23T12:00:00Z');
  const recent = item(h('a'), { takenAt: '2026-06-01T00:00:00Z' });
  const old = item(h('b'), { takenAt: '2025-01-01T00:00:00Z' });
  const video = item(h('c'), { mime: 'video/mp4', takenAt: '2026-06-01T00:00:00Z' });
  const defaults = { photos: 'recent', videos: 'onDemand' };
  assert.equal(wantsOriginal(defaults, recent, now), true);
  assert.equal(wantsOriginal(defaults, old, now), false);
  assert.equal(wantsOriginal(defaults, video, now), false);
  assert.equal(wantsOriginal({ photos: 'all', videos: 'all' }, old, now), true);
  assert.equal(wantsOriginal({ photos: 'onDemand', videos: 'recent' }, video, now), true);
  assert.equal(wantsOriginal(defaults, item(h('d'), { takenAt: '' }), now), true);
});

/** A device: a plugin that keeps objects in a map and a server that holds some. */
function device(server, { wifi = true, policy = { photos: 'recent', videos: 'onDemand' }, local = new Map(), store = createFileStore(memoryBackend()), keep } = {}) {
  const log = [];
  const core = {
    mediaStat: async ({ hash }) => ({ exists: local.has(hash), size: local.get(hash) ?? 0, path: local.has(hash) ? `/m/${hash}` : '' }),
    mediaUpload: async ({ hash }) => {
      log.push(`up ${hash[0]}`);
      if (server.down) throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      server.objects.set(hash, local.get(hash));
      return { status: 200 };
    },
    mediaDownload: async ({ hash }) => {
      log.push(`down ${hash[0]}`);
      if (server.down) throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      local.set(hash, server.objects.get(hash));
      return { size: server.objects.get(hash) };
    },
    mediaDelete: async ({ hash }) => {
      log.push(`delete ${hash[0]}`);
      local.delete(hash);
    },
  };
  const api = {
    uploadUrl: async (hash, size) => {
      if (server.down) throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      if (server.objects.has(hash)) return { exists: true };
      const used = [...server.objects.values()].reduce((n, s) => n + s, 0);
      if (used + size > server.quota) throw Object.assign(new Error('QUOTA_EXCEEDED'), { code: 'QUOTA_EXCEEDED' });
      return { exists: false, url: `http://x/${hash}`, headers: {} };
    },
    downloadUrl: async (hash) => {
      if (server.down) throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      if (!server.objects.has(hash)) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
      return { url: `http://x/${hash}`, size: server.objects.get(hash) };
    },
    trash: async (hash) => {
      if (server.down) throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' });
      if (!server.objects.has(hash)) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
      server.objects.delete(hash);
      server.trash.add(hash);
    },
  };
  const sync = createMediaSync({ core, api, store, policy: () => policy, wifi: () => wifi, now: () => new Date('2026-11-23T12:00:00Z'), ...(keep ? { keep } : {}) });
  return { local, log, store, sync, keep };
}

const server = (extra = {}) => ({ objects: new Map(), trash: new Set(), quota: 1e9, down: false, ...extra });

test('uploads leave when the network returns, and nothing is sent twice', async () => {
  const s = server({ down: true });
  const a = device(s);
  a.local.set(h('a'), 100);
  a.local.set(h('e'), 5);
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('a'), { thumb: h('e') })], 't'));
  const offline = await a.sync.run();
  assert.equal(offline.uploaded, 0);
  assert.equal(offline.offline, true);
  assert.equal(await a.sync.pendingUploads(), 2);
  s.down = false;
  const online = await a.sync.run();
  assert.equal(online.uploaded, 2);
  assert.deepEqual([...s.objects.keys()].sort(), [h('a'), h('e')]);
  const again = await a.sync.run();
  assert.equal(again.uploaded, 0);
  assert.equal(await a.sync.pendingUploads(), 0);
});

test('an object the server already holds is not sent again (the same photo from two devices)', async () => {
  const s = server();
  s.objects.set(h('a'), 100);
  const a = device(s);
  a.local.set(h('a'), 100);
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('a'))], 't'));
  const r = await a.sync.run();
  assert.equal(r.uploaded, 0);
  assert.equal(a.log.length, 0);
});

test('the quota stops the uploads and is reported; the file stays on the device', async () => {
  const s = server({ quota: 150 });
  const a = device(s);
  a.local.set(h('a'), 100);
  a.local.set(h('b'), 100);
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('a')), item(h('b'), { takenAt: '2026-05-02T00:00:00Z' })], 't'));
  const r = await a.sync.run();
  assert.equal(r.uploaded, 1);
  assert.equal(r.quotaFull, true);
  assert.equal(r.waiting, 1);
  assert.equal(a.local.has(h('b')), true);
  assert.equal((await a.sync.readState()).quotaFull, true);
});

test('another device gets thumbnails always, originals on Wi-Fi by its choice, and the rest on demand', async () => {
  const s = server();
  s.objects.set(h('a'), 100); // a recent photo
  s.objects.set(h('e'), 5);
  s.objects.set(h('f'), 900); // a video
  s.objects.set(h('1'), 5);
  const refs = withItems(null, 'd', [item(h('a'), { thumb: h('e'), takenAt: '2026-06-01T00:00:00Z' }), item(h('f'), { mime: 'video/mp4', thumb: h('1'), takenAt: '2026-06-01T00:00:00Z' })], 't');

  const onWifi = device(s);
  await onWifi.store.write('media/d.json', refs);
  const r = await onWifi.sync.run();
  assert.equal(r.downloaded, 3); // two thumbnails and the recent photo
  assert.equal(onWifi.local.has(h('a')), true);
  assert.equal(onWifi.local.has(h('f')), false);

  const cellular = device(s, { wifi: false });
  await cellular.store.write('media/d.json', refs);
  await cellular.sync.run();
  assert.deepEqual([...cellular.local.keys()].sort(), [h('e'), h('1')].sort(), 'only thumbnails off Wi-Fi');

  const path = await cellular.sync.ensureLocal(h('f'));
  assert.equal(path, `/m/${h('f')}`, 'the video opens on demand');
  s.down = true;
  await assert.rejects(device(s).sync.ensureLocal(h('a')), /OFFLINE/);
  s.down = false;
  await assert.rejects(device(s).sync.ensureLocal(h('2')), /NOT_ON_SERVER/);
});

test('a photo deleted from the logbook: its copies leave the device, then the server (to its trash), never one still in use (task 645)', async () => {
  const s = server();
  const a = device(s);
  for (const k of ['a', 'e', 'b', 'f']) a.local.set(h(k), 10);
  const trip = withItems(null, 'trip:t', [item(h('a'), { thumb: h('e') }), item(h('b'), { thumb: h('f'), takenAt: '2026-05-02T00:00:00Z' })], 't');
  await a.store.write('media/trip-t.json', trip);
  // The same photo b is also in a dive: deleting it from the trip keeps its file.
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('b'), { thumb: h('f') })], 't'));
  await a.sync.run();
  assert.equal(s.objects.size, 4);

  s.down = true;
  await a.store.write('media/trip-t.json', withoutItems(trip, 'trip:t', [h('a'), h('b')], 't2'));
  const gone = await a.sync.forget([item(h('a'), { thumb: h('e') }), item(h('b'), { thumb: h('f') })]);
  assert.deepEqual(gone.sort(), [h('a'), h('e')].sort(), 'only the objects nothing names any more');
  assert.equal(a.local.has(h('a')) || a.local.has(h('e')), false, 'Benthic’s copies leave the media folder');
  assert.equal(a.local.has(h('b')), true, 'the photo still in a dive stays');
  assert.deepEqual((await a.sync.readState()).trash.sort(), [h('a'), h('e')].sort(), 'queued while the server is down');

  s.down = false;
  await a.sync.run();
  assert.deepEqual([...s.trash].sort(), [h('a'), h('e')].sort(), 'the server keeps them in its trash');
  assert.equal(s.objects.has(h('b')), true);
  assert.equal((await a.sync.readState()).trash, undefined);
});

test('a deleted photo added again before the server heard of it is not sent to the trash, and is sent again', async () => {
  const s = server();
  const a = device(s);
  a.local.set(h('a'), 10);
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('a'))], 't'));
  await a.sync.run();
  s.down = true;
  await a.store.write('media/d.json', withoutItems(await a.store.read('media/d.json'), 'd', [h('a')], 't2'));
  await a.sync.forget([item(h('a'))]);
  a.local.set(h('a'), 10); // the same file chosen again
  await a.store.write('media/d.json', withItems(await a.store.read('media/d.json'), 'd', [item(h('a'))], 't3'));
  s.down = false;
  await a.sync.run();
  assert.equal(s.trash.size, 0);
  assert.equal(s.objects.has(h('a')), true);
  assert.equal((await a.sync.readState()).trash, undefined);
});

test('a server that is down never throws and leaves the work for the next run', async () => {
  const s = server({ down: true });
  const a = device(s);
  a.local.set(h('a'), 1);
  await a.store.write('media/d.json', withItems(null, 'd', [item(h('a'), { thumb: h('e') })], 't'));
  const r = await a.sync.run();
  assert.equal(r.offline, true);
  assert.equal(r.uploaded + r.downloaded, 0);
});

test('the Photos et vidéos section is with the notes only: the Notes tab on a tablet or the desktop, the end of the Notes panel on a phone (tasks 2026-11-27-413 and 674)', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../../app/src/pages/DiveDetail.svelte', import.meta.url), 'utf8');
  assert.match(page, /\{#snippet media\(\)\}\s*\{#if dive && diveMediaEnabled\(\) && !preview\}\s*<DiveMediaSection/);
  assert.match(page, /<DesktopDiveFields \{\.\.\.fieldProps\} \{tab\} hint=\{false\} \/>\s*\{#if tab === 'notes'\}\{@render media\(\)\}\{\/if\}/);
  assert.match(page, /\{#if !layout\.phone && tab === 'notes'\}\{@render media\(\)\}\{\/if\}/);
  assert.equal(page.match(/<DiveMediaSection/g)?.length, 1, 'one place draws it');
});

// ---- A photo deleted from a trip is deleted on every device (Christian, 22 December 2026) ----

/** The device-store of a device (lib/device-store.js): text by key. */
function keeper() {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

/** The account sync of one reference file: `to` merges what `from` holds (lib/account-sync.js, mergeMediaFile). */
async function carry(from, to, path) {
  await to.store.write(path, mergeMediaFile(null, await to.store.read(path), await from.store.read(path)));
}

/** Two devices holding a trip with photos a (thumb e) and b (thumb f); b is also in a dive. */
async function twoDevices() {
  const s = server();
  const a = device(s, { keep: keeper() });
  const b = device(s, { keep: keeper() });
  const trip = withItems(null, 'trip:t', [item(h('a'), { thumb: h('e') }), item(h('b'), { thumb: h('f'), takenAt: '2026-05-02T00:00:00Z' })], '2026-11-01T00:00:00.000Z');
  const dive = withItems(null, 'd', [item(h('b'), { thumb: h('f') })], '2026-11-01T00:00:00.000Z');
  for (const d of [a, b]) {
    for (const k of ['a', 'e', 'b', 'f']) d.local.set(h(k), 10);
    await d.store.write('media/trip-t.json', trip);
    await d.store.write('media/d.json', dive);
  }
  await a.sync.run();
  return { s, a, b };
}

/** « Supprimer la photo » on a device: the items leave the file and the deletion is noted (lib/trips.svelte.js). */
async function deleteFromTrip(d, hashes, stamp = '2026-11-20T00:00:00.000Z') {
  const file = await d.store.read('media/trip-t.json');
  const items = itemsOf(file).filter((i) => hashes.includes(i.hash));
  await d.store.write('media/trip-t.json', withoutItems(file, 'trip:t', hashes, stamp));
  return { items, id: d.sync.noteDeletion('media/trip-t.json', items) };
}

test('a deletion reaches another device: its copies go, one still in a dive stays, and only the deleting device asks the server', async () => {
  const { s, a, b } = await twoDevices();
  const { id } = await deleteFromTrip(a, [h('a'), h('b')]);
  const done = await a.sync.finishDeletion(id);
  assert.deepEqual(done, { marked: true, done: true });
  const marked = await a.store.read('media/trip-t.json');
  assert.deepEqual(deletedObjectsOf(marked).sort(), [h('a'), h('b'), h('e'), h('f')].sort(), 'the tombstones say deleted, with the thumbnails');
  assert.equal(a.local.has(h('a')) || a.local.has(h('e')), false);
  assert.equal(a.keep.m.has(PENDING_KEY), false, 'nothing left to finish');

  await carry(a, b, 'media/trip-t.json');
  const r = await b.sync.run();
  assert.equal(r.purged, 2);
  assert.equal(b.local.has(h('a')) || b.local.has(h('e')), false, 'the other device deletes its copies');
  assert.equal(b.local.has(h('b')) && b.local.has(h('f')), true, 'the same photo still in a dive stays');
  assert.equal((await b.sync.readState()).trash, undefined, 'the other device does not ask the server again');

  await a.sync.run();
  assert.deepEqual([...s.trash].sort(), [h('a'), h('e')].sort(), 'the server’s trash, once, from the deleting device');
  assert.equal((await b.sync.run()).purged, 0, 'nothing more to do');
});

test('a removal not yet final (« Annuler » still showing) deletes nothing, here or on another device', async () => {
  const { a, b } = await twoDevices();
  await deleteFromTrip(a, [h('a')]);
  assert.equal((await a.sync.run()).purged, 0);
  assert.equal(a.local.has(h('a')), true, 'a run during « Annuler » does not finish the deletion');
  await carry(a, b, 'media/trip-t.json');
  await b.sync.run();
  assert.equal(b.local.has(h('a')) && b.local.has(h('e')), true, 'a tombstone without « deleted » takes nothing');
});

test('« Annuler » before the sync: nothing deleted anywhere, nothing left to finish', async () => {
  const { s, a, b } = await twoDevices();
  const { items, id } = await deleteFromTrip(a, [h('a')]);
  await a.store.write('media/trip-t.json', withItems(await a.store.read('media/trip-t.json'), 'trip:t', items, '2026-11-20T00:00:01.000Z'));
  a.sync.cancelDeletion(id);
  await a.sync.run();
  await carry(a, b, 'media/trip-t.json');
  await b.sync.run();
  for (const d of [a, b]) assert.equal(d.local.has(h('a')) && d.local.has(h('e')), true);
  assert.equal(itemsOf(await b.store.read('media/trip-t.json')).some((i) => i.hash === h('a')), true);
  assert.equal(a.keep.m.has(PENDING_KEY), false);
  assert.equal(s.trash.size, 0);
});

test('a reference file that does not read: nothing is deleted until every file reads', async () => {
  const { a, b } = await twoDevices();
  const { id } = await deleteFromTrip(a, [h('a')]);
  await a.sync.finishDeletion(id);
  await carry(a, b, 'media/trip-t.json');
  await b.store.replaceTexts([['media/broken.json', '{"format":1,"items":[{"hash"']], []);
  assert.equal((await b.sync.run()).purged, 0);
  assert.equal(b.local.has(h('a')) && b.local.has(h('e')), true, 'a list read in part deletes nothing');
  await b.store.replaceTexts([['media/broken.json', JSON.stringify(withItems(null, 'x', [item(h('a'), { thumb: h('e') })], '2026-11-21T00:00:00.000Z'))]], []);
  assert.equal((await b.sync.run()).purged, 0, 'the file read at last still names the photo: kept');
  assert.equal(b.local.has(h('a')), true);
  await b.store.remove('media/broken.json');
  assert.equal((await b.sync.run()).purged, 2);
});

test('the deleting device with a file that does not read keeps its copies and the deletion, and finishes it later', async () => {
  const { a } = await twoDevices();
  const { id } = await deleteFromTrip(a, [h('a')]);
  await a.store.replaceTexts([['media/broken.json', 'not json']], []);
  const first = await a.sync.finishDeletion(id);
  assert.equal(first.done, false);
  assert.equal(a.local.has(h('a')), true);
  assert.equal(a.keep.m.has(PENDING_KEY), true);
  await a.store.remove('media/broken.json');
  const r = await a.sync.run();
  assert.equal(r.marked, false, 'the mark was written the first time');
  assert.equal(a.local.has(h('a')) || a.local.has(h('e')), false);
  assert.equal(a.keep.m.has(PENDING_KEY), false);
});

test('the app closed while « Annuler » showed: the deletion is finished at the next start, unless the photo came back', async () => {
  const { s, a } = await twoDevices();
  await deleteFromTrip(a, [h('a')]);
  // The app is killed: a new engine over the same files, the same media folder and the same device-store.
  const again = device(s, { local: a.local, store: a.store, keep: a.keep });
  const r = await again.sync.run();
  assert.equal(r.marked, true, 'the trip’s file now says deleted (the account sync sends it)');
  assert.deepEqual(deletedObjectsOf(await a.store.read('media/trip-t.json')).sort(), [h('a'), h('e')].sort());
  assert.equal(a.local.has(h('a')) || a.local.has(h('e')), false);
  assert.deepEqual([...s.trash].sort(), [h('a'), h('e')].sort());
  assert.equal(a.keep.m.has(PENDING_KEY), false);

  // Killed, then the same photo added to the trip again before the next start: nothing is deleted.
  const c = await twoDevices();
  const { items } = await deleteFromTrip(c.a, [h('a')]);
  await c.a.store.write('media/trip-t.json', withItems(await c.a.store.read('media/trip-t.json'), 'trip:t', items, '2026-11-22T00:00:00.000Z'));
  const back = device(c.s, { local: c.a.local, store: c.a.store, keep: c.a.keep });
  const r2 = await back.sync.run();
  assert.equal(r2.marked, false);
  assert.equal(c.a.local.has(h('a')) && c.a.local.has(h('e')), true);
  assert.equal(c.a.keep.m.has(PENDING_KEY), false, 'the deletion is dropped');
  assert.equal(c.s.trash.size, 0);
});

test('the « deleted » mark survives merges and later removals of other items; a removal again clears it', () => {
  const t0 = '2026-11-20T00:00:00.000Z';
  const removed = withoutItems(withItems(null, 'x', [item(h('a'), { thumb: h('e') }), item(h('b'))], '2026-11-01T00:00:00.000Z'), 'x', [h('a')], t0);
  const marked = withDeletion(removed, [item(h('a'), { thumb: h('e') })], '2026-11-20T00:00:10.000Z').file;
  assert.deepEqual(marked.removed, [{ hash: h('a'), removedAt: t0, deleted: true, thumb: h('e') }]);
  assert.deepEqual(mergeMediaFile(null, removed, marked).removed, marked.removed, 'the same removal: the mark joins');
  assert.deepEqual(mergeMediaFile(null, marked, removed).removed, marked.removed);
  const other = withoutItems(marked, 'x', [h('b')], '2026-11-21T00:00:00.000Z');
  assert.deepEqual(deletedObjectsOf(other), [h('a'), h('e')], 'removing another item keeps the mark');
  // Added again, then only taken off: the newer removal is not a deletion.
  const back = withItems(marked, 'x', [item(h('a'), { thumb: h('e') })], '2026-11-22T00:00:00.000Z');
  assert.deepEqual(deletedObjectsOf(back), [], 'shown again: nothing to delete');
  const off = withoutItems(back, 'x', [h('a')], '2026-11-23T00:00:00.000Z');
  assert.deepEqual(deletedObjectsOf(off), []);
  assert.deepEqual(deletedObjectsOf(mergeMediaFile(null, off, marked)), [], 'the later removal wins over the older deletion');
  assert.equal(withDeletion(back, [item(h('a'))], 't').changed, false, 'a photo shown again is not marked');
});
