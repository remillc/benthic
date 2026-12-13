// SPDX-License-Identifier: GPL-2.0
// Removing a git working copy through benthic-host. git marks the files of .git/objects read-only, and Windows refuses to
// delete a read-only file: « Garder seulement les données de mon compte » then failed, and left a folder that no later
// clone could use (13 December 2026).
//
//   BENTHIC_HOST=build/desktop/win-x64/bin/benthic-host.exe node --test tests/desktop/folder-removal.test.mjs
//
// Skipped when the host binary is not there. The clone part needs git and runs against a small local HTTP server.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

const hostPath = process.env.BENTHIC_HOST ? path.resolve(process.env.BENTHIC_HOST) : '';
const skip = !hostPath ? 'BENTHIC_HOST is not set' : !existsSync(hostPath) ? `no host binary at ${hostPath}` : false;

function startHost() {
  const child = spawn(hostPath, [], { stdio: ['pipe', 'pipe', 'inherit'] });
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line);
    const waiting = pending.get(message.id);
    if (!waiting) return;
    pending.delete(message.id);
    if ('error' in message) waiting.reject(new Error(message.error));
    else waiting.resolve(message.result);
  });
  const exited = new Promise((resolve) => child.on('close', resolve));
  return {
    call(method, args) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        child.stdin.write(`${JSON.stringify({ id, method, args })}\n`);
      });
    },
    close() {
      child.stdin.end();
      return exited;
    },
  };
}

describe('removing a working copy with read-only files', { skip }, () => {
  let host;
  let dir;
  let server;
  let url;

  /** A folder with one read-only pack file, as git leaves them. */
  function readOnlyPack(copy) {
    const pack = path.join(copy, '.git', 'objects', 'pack');
    mkdirSync(pack, { recursive: true });
    writeFileSync(path.join(pack, 'pack-1.pack'), 'PACK');
    chmodSync(path.join(pack, 'pack-1.pack'), 0o444);
    writeFileSync(path.join(copy, 'settings.json'), '{}');
  }

  before(async () => {
    host = startHost();
    dir = mkdtempSync(path.join(tmpdir(), 'bc-remove-'));
    const work = path.join(dir, 'work');
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-C', work, ...args], { stdio: 'pipe' });
    mkdirSync(path.join(work, 'settings'), { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'benthic', work]);
    writeFileSync(path.join(work, 'settings', 'settings.json'), '{"a":1}');
    git('add', '.');
    git('commit', '-q', '-m', 'first');
    // Git's smart HTTP protocol, read only: what `git http-backend` would answer.
    server = createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const head = { 'Cache-Control': 'no-cache' };
        if (req.method === 'GET' && req.url.startsWith('/log.git/info/refs')) {
          const refs = execFileSync('git', ['upload-pack', '--stateless-rpc', '--advertise-refs', work]);
          res.writeHead(200, { ...head, 'Content-Type': 'application/x-git-upload-pack-advertisement' });
          res.end(Buffer.concat([Buffer.from('001e# service=git-upload-pack\n0000'), refs]));
        } else if (req.method === 'POST' && req.url === '/log.git/git-upload-pack') {
          const answer = execFileSync('git', ['upload-pack', '--stateless-rpc', work], { input: Buffer.concat(chunks) });
          res.writeHead(200, { ...head, 'Content-Type': 'application/x-git-upload-pack-result' });
          res.end(answer);
        } else {
          res.writeHead(404);
          res.end();
        }
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}/log.git`;
  });

  after(async () => {
    await host?.close();
    server?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('bgitRemove deletes the whole folder', async () => {
    const copy = path.join(dir, 'copy');
    readOnlyPack(copy);
    await host.call('bgitRemove', { dir: copy });
    assert.equal(existsSync(copy), false);
  });

  test('bgitRemove accepts a folder that is not there', async () => {
    await host.call('bgitRemove', { dir: path.join(dir, 'nothing') });
  });

  test('bgitClone replaces what an interrupted removal left', async () => {
    const copy = path.join(dir, 'half');
    readOnlyPack(copy);
    const access = { dir: copy, username: 'u', token: 't', branch: 'benthic', allowHttp: true };
    await host.call('bgitClone', { ...access, url });
    assert.equal(readFileSync(path.join(copy, 'settings', 'settings.json'), 'utf8'), '{"a":1}');
    assert.equal(existsSync(path.join(copy, 'settings.json')), false);
    // The real copy just cloned, with its own read-only pack, goes too.
    await host.call('bgitRemove', { dir: copy });
    assert.equal(existsSync(copy), false);
  });

  test('bgitClone leaves a folder that never was a working copy alone', async () => {
    const other = path.join(dir, 'other');
    mkdirSync(other);
    writeFileSync(path.join(other, 'keep.txt'), 'mine');
    await assert.rejects(host.call('bgitClone', { dir: other, username: 'u', token: 't', branch: 'benthic', allowHttp: true, url }));
    assert.equal(readFileSync(path.join(other, 'keep.txt'), 'utf8'), 'mine');
  });
});
