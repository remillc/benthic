// The logbook document of a Benthic Desktop buyer goes to the Benthic+ account (task 2026-12-14-598): the order of the work, what the
// account already holds, and the failures. The disk side is tests/desktop/document-transfer.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { divesSent, placeWords, transferDocument, transferFailure } from '../../app/src/lib/document-transfer.js';
import { ServerLogbookError } from '../../app/src/lib/server-logbook.js';
import { forgetAccountSync } from '../../app/src/lib/desktop-document-data.js';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';

const READY = (dives, sites) => ({ state: 'ready', counts: { dives, sites } });

function setup(found, failing = {}) {
  const calls = [];
  const call = (name, value) => async (...args) => {
    calls.push([name, ...args].map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    if (failing[name]) throw failing[name];
    return value;
  };
  const history = async (action, args = []) => {
    calls.push(`history ${action}${args[0] ? ` ${args[0]}` : ''}`);
    return action === 'info' ? { head: 'account' } : action === 'adopt' ? { head: 'document' } : null;
  };
  return {
    calls,
    deps: {
      access: async () => ({ repositoryUrl: 'https://server.test/x.git', branch: 'main', username: 'u', token: 't' }),
      begin: call('begin'),
      open: async () => (await call('open')(), found),
      create: async () => call('create')(),
      history,
      push: call('push'),
      remember: (url) => void calls.push(`remember ${url}`),
      forget: () => void calls.push('forget'),
      leave: call('leave'),
    },
  };
}

test('« Conserver »: the answer is on the disk first, the logbook is sent, and only then the document is left', async () => {
  for (const found of [{ state: 'none' }, READY(0, 0)]) {
    const { calls, deps } = setup(found);
    const stages = [];
    assert.deepEqual(await transferDocument({ keep: true }, deps, { onStage: (s) => stages.push(s) }), { state: 'done' });
    assert.deepEqual(calls, [
      'begin {"keep":true,"replace":false}',
      'open',
      'begin {"keep":true,"replace":true}',
      ...(found.state === 'none' ? ['create'] : []),
      'history info',
      'history adopt',
      'history restore document',
      'push',
      'remember https://server.test/x.git',
      'leave {"keep":true}',
    ]);
    assert.deepEqual(stages, ['connect', 'send']);
  }
});

test('« Conserver » on an account that holds a logbook: nothing is sent before the diver agreed', async () => {
  for (const found of [READY(12, 0), READY(0, 1)]) {
    const { calls, deps } = setup(found);
    assert.equal((await transferDocument({ keep: true }, deps)).state, 'taken');
    assert.deepEqual(calls, ['begin {"keep":true,"replace":false}', 'open']);
  }
  const { calls, deps } = setup(READY(12, 3));
  assert.deepEqual(await transferDocument({ keep: true, replace: true }, deps), { state: 'done' });
  // A new version on top of the account's, never a new repository.
  assert.ok(calls.includes('push') && !calls.includes('create'));
});

test('« Ne pas conserver »: the account’s logbook, or a new empty one; nothing of the document is sent', async () => {
  const full = setup(READY(12, 3));
  assert.deepEqual(await transferDocument({ keep: false }, full.deps), { state: 'done' });
  assert.deepEqual(full.calls, ['begin {"keep":false,"replace":false}', 'open', 'forget', 'leave {"keep":false}']);
  const none = setup({ state: 'none' });
  await transferDocument({ keep: false }, none.deps);
  assert.deepEqual(none.calls, ['begin {"keep":false,"replace":false}', 'open', 'create', 'forget', 'leave {"keep":false}']);
});

test('a failure at any step: the document is never left', async () => {
  for (const name of ['begin', 'open', 'create', 'push']) {
    for (const keep of [true, false]) {
      if (name === 'push' && !keep) continue;
      const { calls, deps } = setup({ state: 'none' }, { [name]: new ServerLogbookError('UNREACHABLE') });
      await assert.rejects(transferDocument({ keep }, deps), { code: 'UNREACHABLE' });
      assert.ok(!calls.some((c) => c.startsWith('leave') || c.startsWith('remember')), name);
    }
  }
  // The push failed: this copy goes back to the account's version, so that the next try starts from it.
  const { calls, deps } = setup(READY(0, 0), { push: new ServerLogbookError('UNREACHABLE') });
  await assert.rejects(transferDocument({ keep: true }, deps));
  assert.equal(calls.at(-1), 'history restore account');
});

test('the failure in words, the dives sent, the place in words', () => {
  assert.equal(transferFailure(new ServerLogbookError('UNREACHABLE')), 'UNREACHABLE');
  assert.equal(transferFailure(new ServerLogbookError('REFUSED')), 'REFUSED');
  assert.equal(transferFailure(new ServerLogbookError('NOT_EMPTY')), 'SERVER');
  assert.equal(transferFailure(new Error('disk')), 'FAILED');
  assert.equal(divesSent('Transfer to storage (30/60)', 17, 0), 8);
  assert.equal(divesSent('Transfer to storage (10/60)', 17, 8), 8); // never back
  assert.equal(divesSent('Transfer to storage (60/60)', 17, 8), 17);
  assert.equal(divesSent('Something else', 17, 3), 3);
  assert.deepEqual(placeWords(null).kind, 'none');
  assert.equal(placeWords({ kind: 'file', fileName: 'My.benthic' }).file, 'My.benthic');
  assert.deepEqual(placeWords({ kind: 'webdav', host: 'dav.test', path: 'Dives/My.benthic' }), { kind: 'webdav', file: 'My.benthic', host: 'dav.test', repository: '' });
  assert.equal(placeWords({ kind: 'git', url: 'https://git.test/me/log.git' }).repository, 'git.test/me/log');
});

test('the first sync with the account joins both sides: the state of an earlier sync and what waited go, the rest stays', async () => {
  const store = createFileStore(memoryBackend());
  await store.write('gear/a.json', { format: 1, id: 'a' });
  await store.batch({ writes: [['meta/sync.json', { format: 1, base: 'x' }], ['meta/pending.json', { format: 1, paths: ['gear/a.json', 'something/else.txt'] }], ['meta/other.json', { format: 1 }]], removes: [] });
  await forgetAccountSync(store);
  assert.equal(await store.read('meta/sync.json'), null);
  assert.deepEqual((await store.read('meta/pending.json')).paths, ['something/else.txt']);
  assert.ok(await store.read('gear/a.json'));
  assert.ok(await store.read('meta/other.json'));
});

test('the dialogs cannot be left without an answer: no « Annuler », no close button, no cancel handler', () => {
  const source = readFileSync(new URL('../../app/src/components/DocumentTransfer.svelte', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /oncancel|onclose|dialog\.cancel/);
  assert.equal(source.match(/<DocumentDialog /g).length, 6);
});
