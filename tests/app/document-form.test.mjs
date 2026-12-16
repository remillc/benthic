// What the forms of the logbook document say while the diver types (task 2026-12-14-596, app/src/lib/document-form.js): the same answers
// as the main process, which checks again (desktop/document-git.cjs, desktop/document-webdav.cjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { addressError, branchError, joinRemote, remoteFileError, remoteFileName, splitRemote } from '../../app/src/lib/document-form.js';

const require = createRequire(import.meta.url);
const { cleanUrl, cleanBranch } = require('../../desktop/document-git.cjs');
const { parseServerAddress } = require('../../desktop/document-webdav.cjs');
const codeOf = (work) => {
  try {
    work();
    return '';
  } catch (e) {
    return e.code;
  }
};

test('an address of a repository or of a server: valid, or the main process says the same', () => {
  for (const url of ['https://github.com/vous/carnet.git', 'github.com/vous/carnet', 'https://nas:5001/git/log', 'http://github.com/vous/carnet.git', 'ssh://git@github.com/a/b', 'https://u:p@h.org/a', 'http://127.0.0.1:8080/log.git', 'https://'])
    assert.equal(addressError(url, 'git'), codeOf(() => cleanUrl(url, true)), url);
  for (const url of ['https://dav.exemple.com', 'cloud.example.org/nextcloud', 'https://nas:5006/', 'http://dav.exemple.com', 'ftp://dav.exemple.com', 'http://localhost:8080'])
    assert.equal(addressError(url, 'webdav'), codeOf(() => parseServerAddress(url)), url);
  // Told sooner than the server's silence would.
  assert.equal(addressError('carnet', 'webdav'), 'BAD_ADDRESS');
  assert.equal(addressError('https://github.com', 'git'), 'BAD_ADDRESS');
  assert.equal(addressError('https://dav exemple.com', 'webdav'), 'BAD_ADDRESS');
});

test('a branch name, as git and the main process take it', () => {
  for (const branch of ['main', 'sauvegarde-2025', 'a/b', 'benthic', 'a..b', '-a', 'a b', 'a.lock', 'a/', 'é', '']) assert.equal(branchError(branch), codeOf(() => cleanBranch(branch)), branch);
});

test('« Plongée/Mon carnet.benthic »: the folder and the file', () => {
  assert.deepEqual(splitRemote('Plongée/Mon carnet.benthic'), { folder: 'Plongée', fileName: 'Mon carnet.benthic' });
  assert.deepEqual(splitRemote(' /a/b//log '), { folder: 'a/b', fileName: 'log' });
  assert.deepEqual(splitRemote('log.benthic'), { folder: '', fileName: 'log.benthic' });
  assert.equal(joinRemote('a/b', 'c'), 'a/b/c');
  assert.equal(joinRemote('', 'c'), 'c');
  for (const good of ['log', 'a/b/log.benthic', 'Plongée/Mon carnet.benthic']) assert.equal(remoteFileError(good), '', good);
  for (const bad of ['a/', '', 'a/b?.benthic', '../log', 'a/../log', '..']) assert.equal(remoteFileError(bad), 'fileName', bad);
  assert.equal(remoteFileName('Mer : 2025/26'), 'Mer _ 2025_26.benthic');
  assert.equal(remoteFileName(' '), 'Benthic.benthic');
});
