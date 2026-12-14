// SPDX-License-Identifier: GPL-2.0
// A git server over http on this computer, for the tests of the logbook document: bare repositories served by git's own
// `http-backend`, with Basic authentication. `access.mode` says who reads without an account: 'private' (nobody, 401), 'hidden' (404,
// as GitHub answers for a private repository), 'public' (everyone) or 'broken' (500). `access.down` cuts every connection;
// `access.readOnly` refuses the pushes; `access.tooLong` answers 413 to what a push sends; `access.cutPush` cuts the pushes after that many.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const git = (/** @type {string[]} */ args, options = {}) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options }).trim();

/** Whether this computer can run it. */
function gitBackend() {
  try {
    const file = path.join(git(['--exec-path']), process.platform === 'win32' ? 'git-http-backend.exe' : 'git-http-backend');
    return fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
}

/** @param {string} root the folder of the bare repositories */
function startGitServer(root, { user = 'diver', token = 'git-token-123' } = {}) {
  const backend = /** @type {string} */ (gitBackend());
  const access = { mode: 'private', down: false, readOnly: false, cutPush: Infinity, tooLong: false };
  const expected = `Basic ${Buffer.from(`${user}:${token}`).toString('base64')}`;
  /** @type {any[]} */
  const requests = [];
  let pushes = 0;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://x');
    const signed = request.headers.authorization === expected;
    requests.push({ method: request.method, path: url.pathname, authorization: request.headers.authorization ?? null, cookie: request.headers.cookie ?? null });
    if (access.down) return void request.socket.destroy();
    const refuse = (/** @type {number} */ status) => response.writeHead(status, status === 401 ? { 'WWW-Authenticate': 'Basic realm="git"' } : {}).end();
    const push = /receive-pack/.test(url.pathname + url.search);
    if (!signed) {
      if (request.headers.authorization) return refuse(401);
      if (access.mode === 'broken') return refuse(500);
      if (access.mode === 'hidden') return refuse(404);
      if (access.mode === 'private' || push) return refuse(401);
    }
    if (push && access.readOnly) return refuse(403);
    if (push && request.method === 'POST' && access.tooLong) return void request.resume().on('end', () => refuse(413));
    if (push && request.method === 'POST' && ++pushes > access.cutPush) return void request.socket.destroy();
    const child = spawn(backend, [], {
      windowsHide: true,
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: '1',
        REQUEST_METHOD: request.method,
        PATH_INFO: decodeURIComponent(url.pathname),
        QUERY_STRING: url.search.slice(1),
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        REMOTE_USER: signed ? user : '',
        REMOTE_ADDR: '127.0.0.1',
        ...(request.headers['content-encoding'] ? { HTTP_CONTENT_ENCODING: String(request.headers['content-encoding']) } : {}),
        ...(request.headers['content-length'] ? { CONTENT_LENGTH: String(request.headers['content-length']) } : {}),
      },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    /** @type {Buffer[]} */
    const out = [];
    child.stdin.on('error', () => {});
    request.pipe(child.stdin);
    child.stdout.on('data', (c) => out.push(c));
    child.on('close', () => {
      const all = Buffer.concat(out);
      const end = all.indexOf('\r\n\r\n');
      const headers = /** @type {Record<string, string>} */ ({});
      let status = 200;
      for (const line of all.toString('latin1', 0, end).split('\r\n')) {
        const [name, ...value] = line.split(': ');
        if (name === 'Status') status = Number(value.join(': ').split(' ')[0]);
        else headers[name] = value.join(': ');
      }
      response.writeHead(status, headers).end(all.subarray(end + 4));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      resolve({
        user,
        token,
        access,
        requests,
        url: (/** @type {string} */ name) => `http://127.0.0.1:${port}/${name}`,
        /** A new empty repository; its folder. @param {string} name */
        create(name) {
          const dir = path.join(root, name);
          git(['init', '--bare', '-b', 'main', dir]);
          git(['-C', dir, 'config', 'http.receivepack', 'true']);
          return dir;
        },
        /** Refuses a push that brings a file over this size, as GitHub does: a hook. @param {string} name @param {number} bytes 0: no limit */
        limit(name, bytes) {
          const hook = path.join(root, name, 'hooks', 'pre-receive');
          const script = `#!/bin/sh\nwhile read old new ref; do\n  big=$(git rev-list --objects $new --not --all | cut -d' ' -f1 | git cat-file --batch-check='%(objecttype) %(objectsize)' | awk '$1=="blob" && $2>${bytes}')\n  [ -n "$big" ] && echo 'GH001: Large files detected.' >&2 && exit 1\ndone\nexit 0\n`;
          if (bytes) fs.writeFileSync(hook, script, { mode: 0o755 });
          else fs.rmSync(hook, { force: true });
        },
        /** A commit made by someone else on a branch. @param {string} name @param {string} branch @param {Record<string, string>} files */
        commit(name, branch, files) {
          const dir = path.join(root, name);
          const work = `${dir}.work-${requests.length}-${Object.keys(files).length}-${Date.now()}`;
          const who = ['-c', 'user.name=Other', '-c', 'user.email=other@localhost', '-c', 'core.autocrlf=false'];
          git(['init', '-b', branch, work]);
          git(['-C', work, 'remote', 'add', 'origin', dir]);
          const exists = git(['-C', dir, 'branch', '--list', branch]) !== '';
          if (exists) git(['-C', work, '-c', 'core.autocrlf=false', 'pull', 'origin', branch]);
          for (const [file, text] of Object.entries(files)) {
            fs.mkdirSync(path.dirname(path.join(work, file)), { recursive: true });
            fs.writeFileSync(path.join(work, file), text);
          }
          git(['-C', work, '-c', 'core.autocrlf=false', 'add', '-A']);
          git(['-C', work, ...who, 'commit', '-m', 'Another computer']);
          git(['-C', work, 'push', 'origin', branch]);
          return git(['-C', work, 'rev-parse', 'HEAD']);
        },
        close: () =>
          new Promise((done) => {
            server.closeAllConnections?.();
            server.close(() => done(undefined));
          }),
      });
    });
  });
}

module.exports = { startGitServer, gitBackend, git };
