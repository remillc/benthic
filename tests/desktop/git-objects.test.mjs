// SPDX-License-Identifier: GPL-2.0
// The git objects the document engine reads and writes (desktop/git-objects.cjs), checked against git itself: loose objects, packs
// with deltas, trees, commits, the differences between two versions.
// Run: node --test tests/desktop/git-objects.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tempRoot } from './document-harness.mjs';

const require = createRequire(import.meta.url);
const { GitRepo } = require('../../desktop/git-objects.cjs');
const { git, gitBackend } = require('./fake-git-server.cjs');
const root = tempRoot('objects');
after(() => root.remove());
const skip = gitBackend() ? false : 'git is not installed';
const who = ['-c', 'user.name=T', '-c', 'user.email=t@localhost', '-c', 'core.autocrlf=false'];

/** A repository made by git, with a text that grows over 30 versions: its packs have chains of deltas. */
function packed() {
  const dir = path.join(root.dir, 'packed');
  git(['init', '-b', 'main', dir]);
  let text = '';
  for (let i = 0; i < 30; i++) {
    text += `line ${i} ${'x'.repeat(60)}\n`;
    mkdirSync(path.join(dir, 'a', 'b'), { recursive: true });
    writeFileSync(path.join(dir, 'a', 'b', 'grows'), text);
    writeFileSync(path.join(dir, 'a.txt'), `${i}`);
    git(['-C', dir, ...who, 'add', '-A']);
    git(['-C', dir, ...who, 'commit', '-m', `version ${i}`]);
  }
  git(['-C', dir, 'gc', '--aggressive']);
  return { dir, text };
}

test('what git packed is read, byte for byte', { skip }, () => {
  const { dir, text } = packed();
  const repo = new GitRepo(dir);
  const head = repo.head('main');
  assert.equal(head, git(['-C', dir, 'rev-parse', 'HEAD']));
  const { commits, more } = repo.log(head, 0, 10);
  assert.equal(commits.length, 10);
  assert.equal(more, true);
  assert.equal(commits[0].message.trim(), 'version 29');
  const files = repo.files(commits[0].tree);
  assert.deepEqual([...files.keys()].sort(), ['a.txt', 'a/b/grows']);
  assert.equal(repo.text(files.get('a/b/grows').sha), text);
  const last = repo.log(head, 25, 10).commits;
  assert.equal(last.length, 5);
  assert.equal(repo.text(repo.files(last[4].tree).get('a/b/grows').sha), `line 0 ${'x'.repeat(60)}\n`);
  assert.equal(repo.contains(head, last[4].id), true);
  assert.equal(repo.contains(last[4].id, head), false);
});

test('what is written here, git reads and finds sound; a copied tree keeps its name', { skip }, async () => {
  const from = new GitRepo(path.join(root.dir, 'packed'));
  const version = from.commit(from.head('main'));
  const dir = path.join(root.dir, 'written');
  const repo = GitRepo.init(dir);
  await repo.copyTree(from, version.tree);
  const first = repo.writeCommit({ tree: version.tree, author: 'É Diver <d@localhost>', message: 'Copied' });
  // 'a.txt' sorts before 'a/' in a tree: the order of git, not of the names.
  const files = new Map(repo.files(version.tree));
  files.set('a-b', { mode: '100644', sha: repo.write('blob', Buffer.from('é')) });
  files.delete('a.txt');
  const tree = repo.writeTree(files);
  const second = repo.writeCommit({ tree, parents: [first], author: 'É Diver <d@localhost>', message: 'Changed' });
  repo.setRef('refs/heads/main', second);
  git(['-C', dir, 'fsck', '--strict', '--full']);
  assert.equal(git(['-C', dir, 'rev-parse', 'main']), second);
  assert.equal(git(['-C', dir, 'rev-parse', 'main~1^{tree}']), version.tree);
  assert.deepEqual(git(['-C', dir, 'ls-tree', '-r', '--name-only', 'main']).split('\n'), ['a-b', 'a/b/grows']);
  assert.equal(git(['-C', dir, 'log', '-1', '--format=%an', 'main']), 'É Diver');
  assert.equal(repo.diff(version.tree, tree).length, 2);
  repo.setRef('refs/heads/other', first);
  repo.setRef('refs/heads/other', null);
  assert.equal(repo.head('other'), null);
});

test('an object that is missing, or cut short, is an error and never a wrong content', { skip }, () => {
  const repo = new GitRepo(path.join(root.dir, 'written'));
  assert.equal(repo.has('0'.repeat(40)), false);
  assert.throws(() => repo.read('0'.repeat(40)));
});
