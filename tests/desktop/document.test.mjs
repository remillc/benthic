// SPDX-License-Identifier: GPL-2.0
// The logbook document of Benthic Bureau, from one end to the other (task 2026-12-14-596), in a file and on a WebDAV server: saved
// on one computer and opened on another with nothing lost, the conflicts, the failures, the forced stops. The git place is
// document-git.test.mjs. With the real core when BENTHIC_HOST is set (and the sample logbook of the Subsurface submodule), else with
// the small one of document-harness.mjs.
// Run: node --test tests/desktop/document.test.mjs
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, promises, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { codeOf, emptyMachine, listing, newMachine, openFile, sameLogbook, saveToFile, realHost, tempRoot } from './document-harness.mjs';

const require = createRequire(import.meta.url);
const { startFakeWebdav } = require('./fake-webdav.cjs');
const { GitRepo } = require('../../desktop/git-objects.cjs');
const root = tempRoot('document');
after(() => root.remove());

let count = 0;
const fresh = (name) => `${name}-${++count}`;
const other = (name = 'other') => emptyMachine(root.dir, fresh(name));

describe('the life of a document, in a file', () => {
  test('the logbook of before the documents is an unsaved document; nothing moves; the first save asks where', async () => {
    const m = await newMachine(root.dir, fresh('adopt'));
    const head = m.carnet().head('main');
    const s = await m.api.status();
    assert.equal(s.document.name, 'My logbook');
    assert.equal(s.document.saved, false);
    assert.equal(s.modified, true);
    assert.equal(m.carnet().head('main'), head);
    assert.equal(await codeOf(m.api.save()), 'NO_PLACE');
    // Started again: no question, it is still there, still unsaved.
    const again = await m.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
    assert.equal((await again.api.status()).modified, true);
  });

  test('a computer with no logbook gets an empty one, with nothing to save', async () => {
    const m = await other('empty');
    const s = await m.api.status();
    assert.equal(s.modified, false);
    assert.equal(s.document.saved, false);
    await m.store.write('gear/x.json', { format: 1, id: 'x' });
    assert.equal((await m.api.status()).modified, true);
  });

  test('an empty logbook leaves without a question, and nothing is set aside', async () => {
    const m = await other('empty');
    await m.api.close();
    assert.equal((await m.api.status()).document, null);
    assert.deepEqual(listing(path.join(m.userData, 'document', 'set-aside')), []);
  });

  test('the first file with personal data is asked about once; « Annuler » writes nothing; the second file is not asked about', async () => {
    const a = await newMachine(root.dir, fresh('personal'));
    let asked = 0;
    const save = async (name, answer) => {
      a.dialogs.push({ canceled: false, filePath: a.documentsFile(name) });
      const { choice } = await a.api.chooseSave();
      return a.api.save({ choice, confirmPersonal: async () => (asked++, answer) });
    };
    assert.equal(await codeOf(save('one.benthic', false)), 'CANCELLED');
    assert.equal(existsSync(a.documentsFile('one.benthic')), false);
    assert.equal((await a.api.status()).document.saved, false);
    await save('one.benthic', true);
    await save('two.benthic', true);
    assert.equal(asked, 2);
    const plain = await newMachine(root.dir, fresh('plain'), { data: false });
    plain.dialogs.push({ canceled: false, filePath: plain.documentsFile('p.benthic') });
    const { choice } = await plain.api.chooseSave();
    await plain.api.save({ choice, confirmPersonal: () => assert.fail('nothing personal') });
  });

  test('the logbook of another app: its dives in a logbook that was never saved; the file is not touched', async () => {
    const a = await newMachine(root.dir, fresh('a'));
    const file = a.documentsFile('From another app.ssrf');
    writeFileSync(file, await a.dives());
    const bytes = readFileSync(file);
    const b = await other();
    await openFile(b, file);
    const s = await b.api.status();
    assert.equal(s.document.name, 'From another app');
    assert.equal(s.document.saved, false);
    assert.equal(s.document.place, null);
    assert.equal(s.modified, true);
    assert.equal(await codeOf(b.api.save()), 'NO_PLACE');
    assert.equal(await codeOf(b.api.close()), 'UNSAVED');
    assert.equal(Buffer.compare(readFileSync(file), bytes), 0);
    const count = (text) => (realHost ? text.match(/<dive /g) : text.match(/Dive-\d+"/g)).length;
    assert.equal(count(await b.dives()), count(await a.dives()));
    // The window that starts again on it asks nothing; the app closed by force does.
    assert.equal((await b.api.start({ name: 'x' })).action, 'ready');
    assert.equal((await (await b.restart()).api.start({ name: 'x' })).action, 'recover');
  });

  test('a file the system opened is a choice like another', async () => {
    const a = await newMachine(root.dir, fresh('a'));
    const file = await saveToFile(a);
    const b = await other();
    await b.api.open({ choice: b.documents.offer(file) });
    await sameLogbook(a, b);
    assert.equal((await b.api.status()).document.saved, true);
  });

  test('saved, opened on another computer: dives, sites, equipment, photos, certifications, profile', async () => {
    const a = await newMachine(root.dir, fresh('a'));
    const file = await saveToFile(a);
    const s = await a.api.status();
    assert.equal(s.modified, false);
    assert.equal(s.document.saved, true);
    assert.deepEqual(s.document.place, { kind: 'file', fileName: 'logbook.benthic', folder: path.dirname(file) });
    assert.equal(s.recent.length, 1);

    const b = await other('b');
    await openFile(b, file);
    await sameLogbook(a, b);
    assert.deepEqual(listing(b.media), listing(a.media));
    assert.equal((await b.api.status()).modified, false);
    assert.deepEqual(b.windowLog.slice(-3), ['none', 'open', 'reload']);

    // And back, with a change made there.
    b.editDives('on b');
    assert.equal((await b.api.status()).modified, true);
    await b.api.save();
    const again = await a.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'restarting');
    await sameLogbook(b, again);
    assert.equal((await (await again.restart()).api.start({ name: 'x' })).action, 'ready');
    // No staged file stays behind, beside the document or in the temporary folder.
    assert.deepEqual(readdirSync(path.dirname(file)), ['logbook.benthic']);
    assert.deepEqual(listing(path.join(b.tempDir, 'import')), []);
    assert.deepEqual(listing(path.join(again.tempDir, 'import')), []);
  });

  test('what this computer cannot open is kept sealed in the file and comes back unchanged; a trip keeps its documents', async () => {
    const a = await newMachine(root.dir, fresh('sealed'));
    const card = await a.store.read((await a.store.list('certifications/'))[0]);
    const foreign = { ...card, id: 'foreign', enc: { ...card.enc, ct: `AAAA${card.enc.ct.slice(4)}` } };
    await a.store.write('certifications/foreign.json', foreign);
    const pdf = Buffer.from('%PDF-1.4 a boarding pass');
    await a.trips.save({ id: 'trip1', trip: { key: 0, location: 'Tobermory', autogen: false, start: '', end: '', dives: [] }, fields: {}, files: [{ bytes: new Uint8Array(pdf), mime: 'application/pdf', name: 'Pass' }] });
    const before = await a.store.read('trips/trip1.json');
    assert.equal(before.documents.length, 1);
    const file = await saveToFile(a);
    const b = await other();
    await openFile(b, file);
    assert.deepEqual(await b.store.read('certifications/foreign.json'), foreign);
    const trip = await b.store.read('trips/trip1.json');
    assert.equal(trip.documents.length, 1);
    assert.equal(Buffer.compare(Buffer.from(await b.trips.readDocument(trip.documents[0])), pdf), 0);
    assert.equal((await b.api.status()).modified, false);
  });

  test('an edit made while the save runs leaves the document modified, and the file holds the version of its start', async () => {
    const a = await newMachine(root.dir, fresh('during'));
    const file = await saveToFile(a);
    a.editDives('first');
    const first = await a.dives();
    let edited = false;
    await a.api.save({
      onProgress: () => {
        if (!edited) a.editDives('second');
        edited = true;
      },
    });
    assert.ok(edited);
    assert.equal((await a.api.status()).modified, true);
    assert.notEqual(await a.dives(), first);
    const b = await other();
    await openFile(b, file);
    assert.equal(await b.dives(), first);
  });

  test('a change undone is no change; the device’s own lists are none either', async () => {
    const a = await newMachine(root.dir, fresh('undo'));
    const file = await saveToFile(a);
    const gear = await a.store.read('gear/g1.json');
    await a.store.write('gear/g1.json', { ...gear, name: 'Other' });
    assert.equal((await a.api.status()).modified, true);
    await a.store.write('gear/g1.json', gear);
    assert.equal((await a.api.status()).modified, false);
    await a.store.write('cylinder-types/t1.json', { format: 1, id: 't1' });
    assert.equal((await a.api.status()).modified, false);
    // They are saved all the same, and added where the document opens.
    await a.api.save();
    const b = await other();
    await b.store.write('cylinder-types/t2.json', { format: 1, id: 't2' });
    await openFile(b, file);
    assert.ok(await b.store.read('cylinder-types/t1.json'));
    assert.ok(await b.store.read('cylinder-types/t2.json'));
  });

  test('a conflict: told with the other version’s date, nothing written; « replace anyway » writes', async () => {
    const a = await newMachine(root.dir, fresh('conflict'));
    const file = await saveToFile(a);
    const b = await other();
    await openFile(b, file);
    b.editDives('on b');
    await b.api.save();
    const theirs = readFileSync(file);
    a.editDives('on a');
    const error = await a.api.save().catch((e) => e);
    assert.equal(error.code, 'CONFLICT');
    assert.equal(error.reason, 'changed');
    assert.ok(Date.parse(error.modified));
    assert.equal(Buffer.compare(readFileSync(file), theirs), 0);
    assert.equal((await a.api.status()).modified, true);
    await a.api.save({ replace: true });
    await openFile(b, file);
    await sameLogbook(a, b);
  });

  test('a file that is gone is written again; a folder that is gone is said', async () => {
    const a = await newMachine(root.dir, fresh('gone'));
    const file = await saveToFile(a);
    rmSync(file);
    a.editDives('after');
    await a.api.save();
    assert.ok(existsSync(file));
    const again = await a.restart();
    rmSync(path.dirname(file), { recursive: true });
    const found = await again.api.start({ name: 'x' });
    assert.deepEqual([found.action, found.code], ['unreachable', 'NOT_FOUND']);
    assert.equal(found.state.recent.length, 1);
    // The working copy is whole all the same.
    again.editDives('kept');
    assert.equal(await codeOf(again.api.save()), 'NOT_FOUND');
    assert.equal((await again.api.status()).modified, true);
  });

  test('a full disk: the old file stays, the document stays modified, the next save works', async () => {
    let full = false;
    const io = {
      ...promises,
      async open(...args) {
        if (full) throw Object.assign(new Error('full'), { code: 'ENOSPC' });
        return promises.open(...args);
      },
    };
    const a = await newMachine(root.dir, fresh('full'), { io });
    const file = await saveToFile(a);
    const before = readFileSync(file);
    a.editDives('more');
    full = true;
    assert.equal(await codeOf(a.api.save()), 'DISK_FULL');
    assert.equal(Buffer.compare(readFileSync(file), before), 0);
    assert.equal((await a.api.status()).modified, true);
    full = false;
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
  });

  test('a cancelled save and a cancelled opening change nothing', async () => {
    const a = await newMachine(root.dir, fresh('cancel'));
    const file = await saveToFile(a);
    const before = readFileSync(file);
    a.editDives('more');
    const stop = new AbortController();
    stop.abort();
    assert.equal(await codeOf(a.api.save({ signal: stop.signal })), 'CANCELLED');
    assert.equal(Buffer.compare(readFileSync(file), before), 0);
    const dives = await a.dives();
    const data = await a.data();
    assert.equal(await codeOf(openFile(a, file, { signal: stop.signal, discard: true })), 'CANCELLED');
    assert.equal(await a.dives(), dives);
    assert.deepEqual(await a.data(), data);
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
  });

  test('a damaged file, a file that is no logbook: the open document stays as it is', async () => {
    const a = await newMachine(root.dir, fresh('damaged'));
    const file = await saveToFile(a);
    const whole = readFileSync(file);
    const dives = await a.dives();
    const data = await a.data();
    for (const [name, bytes] of [
      ['cut.benthic', whole.subarray(0, Math.floor(whole.length / 2))],
      ['flip.benthic', Buffer.concat([whole.subarray(0, 400), Buffer.from([whole[400] ^ 0xff]), whole.subarray(401)])],
      ['text.benthic', Buffer.from('not a logbook')],
      ['empty.benthic', Buffer.alloc(0)],
    ]) {
      const bad = a.documentsFile(name);
      writeFileSync(bad, bytes);
      assert.match(await codeOf(openFile(a, bad)), /^(NOT_BENTHIC|INCOMPLETE)$/, name);
      assert.equal(await a.dives(), dives);
      assert.deepEqual(await a.data(), data);
      assert.equal((await a.api.status()).modified, false);
    }
  });

  test('unsaved changes are never left without a word: open, new, close and quit ask', async () => {
    const a = await newMachine(root.dir, fresh('unsaved'));
    const file = await saveToFile(a);
    a.editDives('more');
    const dives = await a.dives();
    assert.equal(await codeOf(openFile(a, file)), 'UNSAVED');
    assert.equal(await codeOf(a.api.create({ name: 'New' })), 'UNSAVED');
    assert.equal(await codeOf(a.api.close()), 'UNSAVED');
    assert.equal(await codeOf(a.api.end()), 'UNSAVED');
    assert.equal(await a.dives(), dives);
    await a.api.close({ discard: true });
    const s = await a.api.status();
    assert.equal(s.document, null);
    assert.equal(s.modified, false);
    assert.equal(s.recent.length, 1);
    assert.ok(!existsSync(path.join(a.userData, 'carnet')));
    assert.equal(a.documents.startsClosed(), true);
    const again = await a.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'closed');
    await again.api.open({ id: s.recent[0].id });
    assert.equal((await again.api.status()).modified, false);
  });

  test('« Ne pas enregistrer » on the logbook of before the documents: set aside, whole, never deleted', async () => {
    const a = await newMachine(root.dir, fresh('aside'));
    const dives = await a.dives();
    assert.equal(await codeOf(a.api.create({ name: 'New' })), 'UNSAVED');
    const entries = (await a.store.entries()).filter(([p]) => !p.startsWith('meta/'));
    await a.api.create({ name: 'New', discard: true });
    const s = await a.api.status();
    assert.equal(s.document.name, 'New');
    assert.equal(s.modified, false);
    assert.notEqual(await a.dives(), dives);
    const shelf = path.join(a.userData, 'document', 'set-aside');
    const [aside] = listing(shelf);
    const kept = path.join(shelf, aside);
    assert.deepEqual(listing(kept), ['benthic-data.json', 'carnet']);
    assert.deepEqual(JSON.parse(readFileSync(path.join(kept, 'benthic-data.json'), 'utf8')), entries);
    // Later changes of logbook leave it there.
    await a.api.create({ name: 'Newer', discard: true });
    await a.api.close({ discard: true });
    assert.deepEqual(listing(kept), ['benthic-data.json', 'carnet']);
    assert.deepEqual(listing(shelf), [aside]);
  });

  test('« Enregistrer sous… » moves the document; the first file stays as it was', async () => {
    const a = await newMachine(root.dir, fresh('as'));
    const first = await saveToFile(a, 'one.benthic');
    const before = readFileSync(first);
    a.editDives('for two');
    await saveToFile(a, 'two.benthic');
    assert.equal(Buffer.compare(readFileSync(first), before), 0);
    const s = await a.api.status();
    assert.equal(s.document.place.fileName, 'two.benthic');
    assert.equal(s.document.name, 'two');
    assert.deepEqual(s.recent.map((d) => d.name), ['two', 'one']);
    // A name typed without its extension, of a file that exists: the dialog could not ask, the save does.
    a.dialogs.push({ canceled: false, filePath: a.documentsFile('one') });
    const chosen = await a.api.chooseSave();
    assert.equal(chosen.exists, true);
    assert.equal(await codeOf(a.api.save({ choice: chosen.choice })), 'CONFLICT/exists');
    assert.equal(Buffer.compare(readFileSync(first), before), 0);
    a.dialogs.push({ canceled: true });
    assert.deepEqual(await a.api.chooseSave(), { canceled: true });
  });
  test('« Renommer le carnet »: the file is renamed in its folder, the list follows, it is saved and opened again there; a name taken is refused (task 611)', async () => {
    const a = await newMachine(root.dir, fresh('rename'));
    const first = await saveToFile(a, 'one.benthic');
    const bytes = readFileSync(first);
    writeFileSync(a.documentsFile('Taken.benthic'), 'another logbook');
    assert.deepEqual(await a.api.rename({ name: 'Taken', check: true }), { taken: true, fileName: 'Taken.benthic' });
    assert.equal(await codeOf(a.api.rename({ name: 'Taken' })), 'EXISTS');
    assert.equal(readFileSync(a.documentsFile('Taken.benthic'), 'utf8'), 'another logbook');
    assert.deepEqual(await a.api.rename({ name: 'Carnet de Valérie', check: true }), { taken: false, fileName: 'Carnet de Valérie.benthic' });
    const s = await a.api.rename({ name: 'Carnet de Valérie' });
    const moved = a.documentsFile('Carnet de Valérie.benthic');
    assert.ok(!existsSync(first));
    assert.equal(Buffer.compare(readFileSync(moved), bytes), 0);
    assert.equal(s.document.name, 'Carnet de Valérie');
    assert.equal(s.document.place.fileName, 'Carnet de Valérie.benthic');
    assert.deepEqual(s.recent.map((d) => d.name), ['Carnet de Valérie']);
    assert.equal((await a.api.status()).modified, false);
    // Saved again: no conflict, written under the new name only.
    a.editDives('after the rename');
    await a.api.save();
    assert.ok(!existsSync(first));
    assert.notEqual(Buffer.compare(readFileSync(moved), bytes), 0);
    // Started again, then opened from the recent list.
    const again = await a.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
    const { recent } = await again.api.status();
    assert.deepEqual(recent.map((d) => d.name), ['Carnet de Valérie']);
    await again.api.open({ id: recent[0].id });
    assert.equal((await again.api.status()).document.name, 'Carnet de Valérie');
    const b = await other();
    await openFile(b, moved);
    assert.equal(await b.dives(), await again.dives());
  });

  test('« Renommer le carnet » of a logbook never saved: only its name', async () => {
    const a = await newMachine(root.dir, fresh('rename-new'));
    assert.deepEqual(await a.api.rename({ name: 'Mes plongées', check: true }), { taken: false, fileName: '' });
    const s = await a.api.rename({ name: 'Mes plongées' });
    assert.equal(s.document.name, 'Mes plongées');
    assert.equal(s.document.saved, false);
    assert.equal(await codeOf(a.api.rename({ name: '  ' })), 'BAD_ARGUMENT');
  });
});

describe('a forced stop', () => {
  test('with unsaved changes: « Récupérer » keeps them, « Ignorer » goes back to the last saved version', async () => {
    const a = await newMachine(root.dir, fresh('stop'));
    await saveToFile(a);
    const saved = await a.dives();
    const savedData = await a.data();
    a.editDives('not saved');
    await a.store.remove('gear/g1.json');
    const edited = await a.dives();

    const again = await a.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'recover');
    await again.api.recover();
    assert.equal(await again.dives(), edited);
    assert.equal((await again.api.status()).modified, true);

    const third = await again.restart();
    assert.equal((await third.api.start({ name: 'x' })).action, 'recover');
    await third.api.ignore();
    assert.equal(await third.dives(), saved);
    assert.deepEqual(await third.data(), savedData);
    assert.equal((await third.api.status()).modified, false);
  });

  test('at each step of a save: the file is the old one or the new one, and no edit is lost', async () => {
    for (const point of ['save begun', 'saving', 'written', 'save recorded']) {
      const a = await newMachine(root.dir, fresh('save'));
      const file = await saveToFile(a);
      const old = readFileSync(file);
      a.editDives(`at ${point}`);
      await a.store.write('gear/g2.json', { format: 1, id: 'g2', name: point });
      const dives = await a.dives();
      a.stopAt(point);
      assert.notEqual(await codeOf(a.api.save()), 'none');
      const done = ['written', 'save recorded'].includes(point);
      assert.equal(Buffer.compare(readFileSync(file), old) === 0, !done, point);
      const b = a.after();
      await b.ready;
      assert.equal(await b.dives(), dives, point);
      assert.ok(await b.store.read('gear/g2.json'), point);
      const found = await b.api.start({ name: 'x' });
      // Cut after the file was in place: recognised as saved. Before: the changes are offered back.
      assert.equal(found.action, done ? 'ready' : 'recover', point);
      if (!done) await b.api.recover();
      assert.equal((await b.api.status()).modified, !done, point);
      await b.api.save();
      assert.equal((await b.api.status()).modified, false, point);
    }
  });

  test('at each step of an opening: the old document or the new one, whole', async () => {
    const target = await newMachine(root.dir, fresh('target'));
    target.editDives('the other logbook');
    const file = await saveToFile(target);
    const newDives = await target.dives();
    for (const point of ['before the journal', 'journal written', 'folders exchanged']) {
      const a = await newMachine(root.dir, fresh('open'), { data: false });
      await a.store.write('gear/mine.json', { format: 1, id: 'mine' });
      await saveToFile(a, 'mine.benthic');
      const oldDives = await a.dives();
      a.stopAt(point);
      assert.notEqual(await codeOf(openFile(a, file)), 'none');
      const b = a.after();
      await b.ready;
      const found = await b.api.start({ name: 'x' });
      if (point === 'before the journal') {
        assert.equal(await b.dives(), oldDives);
        assert.ok(await b.store.read('gear/mine.json'));
        assert.equal(found.action, 'ready');
      } else {
        assert.equal(found.action, 'restarting', point);
        assert.equal(await b.dives(), newDives, point);
        assert.equal(await b.store.read('gear/mine.json'), null, point);
        assert.ok(await b.store.read('gear/g1.json'), point);
        assert.equal((await (await b.restart()).api.start({ name: 'x' })).action, 'ready', point);
      }
      assert.equal((await b.api.status()).modified, false, point);
    }
  });

  test('at each step of « Ignorer » and « Fermer »: finished at the next start', async () => {
    for (const action of ['ignore', 'close']) {
      for (const point of ['journal written', 'folders exchanged']) {
        const a = await newMachine(root.dir, fresh('finish'));
        await saveToFile(a);
        const saved = await a.dives();
        a.editDives('given up');
        a.stopAt(point);
        assert.notEqual(await codeOf(a.api[action]({ discard: true })), 'none');
        const b = a.after();
        await b.ready;
        assert.equal((await b.api.start({ name: 'x' })).action, 'restarting');
        const s = await b.api.status();
        assert.equal(s.modified, false);
        if (action === 'ignore') assert.equal(await b.dives(), saved);
        else assert.equal(s.document, null);
      }
    }
  });

  test('while the logbook of before the documents is set aside: it is there, once, and the new one opens', async () => {
    for (const late of [false, true]) {
      const a = await newMachine(root.dir, fresh('asidestop'));
      const head = a.carnet().head('main');
      let b;
      if (late) {
        // The folder was set aside, the journal could not be closed.
        const { store } = a.documents;
        const update = store.update.bind(store);
        store.update = (changes) => {
          if (changes.apply === null) throw Object.assign(new Error(), { code: 'STOPPED' });
          return update(changes);
        };
        assert.notEqual(await codeOf(a.api.create({ name: 'New', discard: true })), 'none');
        b = await a.restart();
      } else {
        a.stopAt('folders exchanged');
        assert.notEqual(await codeOf(a.api.create({ name: 'New', discard: true })), 'none');
        b = a.after();
        await b.ready;
      }
      assert.equal((await b.api.start({ name: 'x' })).action, 'restarting');
      const s = await b.api.status();
      assert.equal(s.document.name, 'New');
      assert.equal(s.modified, false);
      const shelf = path.join(b.userData, 'document', 'set-aside');
      assert.equal(listing(shelf).length, 1);
      assert.equal(new GitRepo(path.join(shelf, listing(shelf)[0], 'carnet')).head('main'), head);
      assert.notEqual(b.carnet().head('main'), head);
    }
  });
});

describe('a WebDAV server', () => {
  let server;
  before(async () => (server = await startFakeWebdav()));
  after(() => server.close());
  beforeEach(() => {
    for (const key of Object.keys(server.trouble)) delete server.trouble[key];
  });
  const connect = async (m, fileName) => {
    const { choice } = await m.api.checkWebdav({ server: server.address, username: server.user, password: server.password });
    return m.api.target({ choice, folder: 'Dives', fileName });
  };
  const save = async (m, fileName) => m.api.save({ choice: (await connect(m, fileName)).choice });
  const open = async (m, fileName, more = {}) => m.api.open({ choice: (await connect(m, fileName)).choice, ...more });

  test('saved, opened on another computer with nothing lost, then saved again without the password', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    const s = await save(a, 'log');
    assert.equal(s.accessKept, true);
    assert.equal(s.document.place.path, 'Dives/log.benthic');
    const b = await other();
    await open(b, 'log');
    await sameLogbook(a, b);
    assert.deepEqual(listing(b.media), listing(a.media));
    const again = await b.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
    again.editDives('on b');
    await again.api.save();
    const back = await a.restart();
    assert.equal((await back.api.start({ name: 'x' })).action, 'restarting');
    await sameLogbook(again, back);
  });

  test('« Renommer le carnet »: the file is renamed on the server (MOVE), never over another one, then saved and opened there (task 611)', async () => {
    const a = await newMachine(root.dir, fresh('dav-rename'));
    await save(a, 'before');
    server.touch('Dives/Taken.benthic', 'another logbook');
    assert.equal((await a.api.rename({ name: 'Taken', check: true })).taken, true);
    assert.equal(await codeOf(a.api.rename({ name: 'Taken' })), 'EXISTS');
    assert.equal(server.files.get('Dives/Taken.benthic').bytes.toString(), 'another logbook');
    const s = await a.api.rename({ name: 'Renamed' });
    assert.equal(s.document.name, 'Renamed');
    assert.equal(s.document.place.path, 'Dives/Renamed.benthic');
    assert.ok(!server.files.has('Dives/before.benthic') && server.files.has('Dives/Renamed.benthic'));
    assert.equal((await a.api.status()).modified, false);
    a.editDives('after the rename');
    await a.api.save();
    // The password follows the new name: asked for nothing after a restart.
    const again = await a.restart();
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
    const b = await other();
    await open(b, 'Renamed');
    assert.equal(await b.dives(), await again.dives());
    // Changed there by another computer: not renamed until it is opened again.
    b.editDives('on b');
    await b.api.save();
    assert.equal(await codeOf(again.api.rename({ name: 'Third' })), 'CONFLICT/changed');
    assert.ok(server.files.has('Dives/Renamed.benthic'));
  });

  test('a long transfer says how far it is, and « Annuler » stops it: nothing changed here nor there, and the next one works', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    await save(a, 'cancel');
    const first = server.files.get('Dives/cancel.benthic').bytes;
    a.editDives('more');
    const seen = [];
    const stop = new AbortController();
    const onProgress = (p) => {
      seen.push(p.phase);
      if (p.phase === 'send' && p.done) stop.abort();
    };
    server.trouble.PUT = 'stall';
    assert.equal(await codeOf(a.api.save({ signal: stop.signal, onProgress })), 'CANCELLED');
    assert.ok(seen.includes('prepare') && seen.includes('send'), seen.join());
    assert.equal(Buffer.compare(server.files.get('Dives/cancel.benthic').bytes, first), 0);
    assert.equal((await a.api.status()).modified, true);
    delete server.trouble.PUT;
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);

    const b = await other();
    const before = await b.dives();
    const stopOpen = new AbortController();
    server.trouble.GET = 'stall';
    setTimeout(() => stopOpen.abort(), 600);
    assert.equal(await codeOf(open(b, 'cancel', { signal: stopOpen.signal })), 'CANCELLED');
    assert.equal(await b.dives(), before);
    delete server.trouble.GET;
    const steps = [];
    await open(b, 'cancel', { onProgress: (p) => steps.push(p) });
    assert.ok(steps.some((p) => p.phase === 'fetch' && p.done > 0 && p.done === p.total), JSON.stringify(steps.slice(0, 4)));
    await sameLogbook(a, b);
  });

  test('a conflict is refused, « replace anyway » replaces, and each save names the version it replaces', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    await save(a, 'conflict');
    const key = 'Dives/conflict.benthic';
    server.touch(key, 'from elsewhere');
    a.editDives('mine');
    const error = await a.api.save().catch((e) => e);
    assert.equal(`${error.code}/${error.reason}`, 'CONFLICT/changed');
    assert.ok(Date.parse(error.modified));
    assert.equal(server.files.get(key).bytes.toString(), 'from elsewhere');
    await a.api.save({ replace: true });
    assert.ok(server.files.get(key).bytes.length > 1000);
    const lastPut = () => server.requests.filter((r) => r.method === 'PUT').at(-1).headers;
    assert.equal(lastPut()['if-match'], undefined);
    a.editDives('again');
    await a.api.save();
    assert.ok(lastPut()['if-match']);
    // A new place whose file exists is asked about.
    const b = await newMachine(root.dir, fresh('dav'));
    assert.equal(await codeOf(save(b, 'conflict')), 'CONFLICT/exists');
  });

  test('a lost network: nothing changes here nor there, and the same save works later', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    await save(a, 'network');
    const key = 'Dives/network.benthic';
    const before = server.files.get(key).bytes;
    a.editDives('offline');
    for (const [method, trouble, code] of [['PROPFIND', 'cut', 'NETWORK'], ['PUT', 'cut', 'NETWORK'], ['PUT', 507, 'DISK_FULL'], ['PUT', 500, 'SERVER'], ['PUT', 401, 'BAD_CREDENTIALS']]) {
      server.trouble[method] = trouble;
      assert.equal(await codeOf(a.api.save()), code, `${method} ${trouble}`);
      delete server.trouble[method];
      assert.equal(Buffer.compare(server.files.get(key).bytes, before), 0);
      assert.equal((await a.api.status()).modified, true);
    }
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
  });

  test('an upload whose answer was lost is known as saved, with no false conflict', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    await save(a, 'lost');
    a.editDives('lost answer');
    server.trouble.PUT = 'lost';
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
    delete server.trouble.PUT;
    a.editDives('next');
    await a.api.save();
  });

  test('the start without the server, and a password the server no longer takes', async () => {
    const a = await newMachine(root.dir, fresh('dav'));
    await save(a, 'start');
    const again = await a.restart();
    server.trouble.PROPFIND = 'cut';
    const found = await again.api.start({ name: 'x' });
    assert.deepEqual([found.action, found.code], ['unreachable', 'NETWORK']);
    server.trouble.PROPFIND = 401;
    const { id } = found.state.document;
    assert.equal((await again.api.start({ name: 'x' })).code, 'BAD_CREDENTIALS');
    delete server.trouble.PROPFIND;
    assert.equal(await codeOf(again.api.credentials({ id, secret: 'wrong' })), 'BAD_CREDENTIALS');
    assert.deepEqual(await again.api.credentials({ id, secret: server.password }), { kept: true });
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
  });

  test('a system that keeps no password: it is asked again after a restart, never written', async () => {
    const a = await newMachine(root.dir, fresh('dav'), { vault: false });
    assert.equal((await save(a, 'novault')).accessKept, false);
    a.editDives('same session');
    await a.api.save();
    const again = await a.restart();
    const found = await again.api.start({ name: 'x' });
    assert.deepEqual([found.action, found.code], ['unreachable', 'CREDENTIALS_NEEDED']);
    assert.deepEqual(listing(path.join(a.userData, 'document', 'access')), []);
  });

  test('a cut while the file leaves: the next start knows whether it arrived', async () => {
    for (const point of ['saving', 'written']) {
      const a = await newMachine(root.dir, fresh('dav'));
      await save(a, `cut-${point}`);
      a.editDives('cut');
      a.stopAt(point);
      assert.notEqual(await codeOf(a.api.save()), 'none');
      const b = a.after();
      await b.ready;
      assert.equal((await b.api.start({ name: 'x' })).action, point === 'written' ? 'ready' : 'recover');
      if (point === 'saving') await b.api.recover();
      await b.api.save();
      assert.equal((await b.api.status()).modified, false);
    }
  });
});

describe('what the renderer may ask and see', () => {
  test('no password, no path to choose, and nothing secret on the disk in clear', async () => {
    const server = await startFakeWebdav();
    try {
      const a = await newMachine(root.dir, fresh('secret'));
      const { choice } = await a.api.checkWebdav({ server: server.address, username: server.user, password: server.password });
      await a.api.save({ choice: (await a.api.target({ choice, folder: '', fileName: 'log' })).choice });
      await a.api.status();
      assert.ok(!a.answers.join('\n').includes(server.password));
      const all = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(dir, e.name)) : [path.join(dir, e.name)]));
      for (const file of all(a.userData)) assert.ok(!readFileSync(file).includes(server.password), file);
      assert.deepEqual(a.logs, []);

      const bad = a.documentsFile('chosen-by-the-page.benthic');
      writeFileSync(bad, 'x');
      assert.equal(await codeOf(a.main('saveBegin', { choice: bad })), 'BAD_ARGUMENT');
      assert.equal(await codeOf(a.main('openBegin', { id: bad })), 'BAD_ARGUMENT');
      const { token } = await a.main('saveBegin', {});
      assert.equal(await codeOf(a.main('saveCommit', { token, file: bad, data: [], print: 'f'.repeat(64) })), 'BAD_ARGUMENT');
      assert.equal(await codeOf(a.main('constructor')), 'BAD_ARGUMENT');
      assert.equal(statSync(bad).size, 1);
    } finally {
      await server.close();
    }
  });

  test('a logbook with the access of an account is never made a document, and nothing is written', async () => {
    const { createDocuments } = require('../../desktop/document.cjs');
    const dir = path.join(root.dir, fresh('account'));
    const documents = createDocuments({ userData: dir, tempDir: dir, newHelper: () => assert.fail(), setWindow: async () => {}, vault: {}, electron: () => ({}), documentsFolder: () => dir, mas: { ids: () => [] }, accountLogbook: () => true });
    documents.boot();
    assert.equal(documents.startsClosed(), false);
    assert.equal(await codeOf(documents.handle({ sender: { id: 1 } }, 'adopt', { name: 'x' })), 'NOT_AVAILABLE');
    assert.equal(existsSync(dir), false);
  });
});
