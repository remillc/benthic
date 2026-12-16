// SPDX-License-Identifier: GPL-2.0
// A small WebDAV server for the tests of the logbook document: Basic authentication, PROPFIND (Depth 0 and 1), MKCOL, MOVE, PUT (If-Match,
// If-None-Match), GET. `root` is the path it serves WebDAV under: a Nextcloud is '/remote.php/dav/files/<user>/', any other
// server '/dav/'; everything else answers 404 like a web server. `trouble` makes the next requests of a method fail.
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');

const newEtag = () => `"${crypto.randomBytes(8).toString('hex')}"`;

/** @param {{ root?: string, user?: string, password?: string }} [options] */
function startFakeWebdav({ root = '/remote.php/dav/files/alice/', user = 'alice', password = 'app-password-123' } = {}) {
  /** @type {Map<string, { bytes: Buffer, etag: string, modified: Date }>} path under the root -> file */
  const files = new Map();
  /** @type {Set<string>} folders under the root, with their trailing slash */
  const folders = new Set(['']);
  /** Every request, for the tests: { method, path, headers }. @type {any[]} */
  const requests = [];
  /**
   * What goes wrong, by method: a status; 'cut' (the connection falls before anything is done); 'lost' (the work is done, the answer
   * never comes); 'stall' (the request is never answered). @type {Record<string, number|'cut'|'lost'|'stall'>}
   */
  const trouble = {};
  const expected = `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

  const server = http.createServer((request, response) => {
    /** @type {Buffer[]} */
    const chunks = [];
    const wrong = trouble[String(request.method)];
    if (wrong === 'cut') return void request.socket.destroy();
    // The body is taken and no answer ever comes: what a transfer that is too long looks like.
    if (wrong === 'stall') return void request.resume().on('error', () => {});
    request.on('error', () => {});
    request.on('data', (c) => chunks.push(c));
    request.on('end', () => {
      const body = Buffer.concat(chunks);
      const pathname = decodeURIComponent(new URL(request.url || '/', 'http://x').pathname);
      requests.push({ method: request.method, path: pathname, headers: { ...request.headers } });
      const done = (/** @type {number} */ status, headers = {}, /** @type {any} */ text = '') => {
        if (wrong === 'lost') return void request.socket.destroy();
        response.writeHead(status, headers).end(text);
      };
      if (typeof wrong === 'number') return done(wrong);
      const mine = pathname.startsWith(root) || `${pathname}/` === root;
      // A Nextcloud asks for the account on any of its /remote.php/dav/ paths, even one of another user.
      if (!mine && !(root.startsWith('/remote.php/dav/') && pathname.startsWith('/remote.php/dav/'))) return done(request.method === 'PROPFIND' ? 404 : 405, { 'Content-Type': 'text/html' }, 'not here');
      if (request.headers.authorization !== expected) return done(401, { 'WWW-Authenticate': 'Basic realm="dav"' });
      if (!mine) return done(404);
      const key = pathname.slice(root.length).replace(/\/$/, '');
      const parent = key.includes('/') ? `${key.slice(0, key.lastIndexOf('/'))}/` : '';
      switch (request.method) {
        case 'PROPFIND': {
          const isFolder = folders.has(key ? `${key}/` : '');
          if (!files.has(key) && !isFolder) return done(404);
          const href = (/** @type {string} */ p) => (root + p).split('/').map(encodeURIComponent).join('/');
          const one = (/** @type {string} */ p, /** @type {any} */ file) =>
            `<d:response><d:href>${href(p)}</d:href><d:propstat><d:prop>${
              file
                ? `<d:resourcetype/><d:getetag>${file.etag.replace(/"/g, '&quot;')}</d:getetag><d:getlastmodified>${file.modified.toUTCString()}</d:getlastmodified><d:getcontentlength>${file.bytes.length}</d:getcontentlength>`
                : '<d:resourcetype><d:collection/></d:resourcetype>'
            }</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
          let all = files.has(key) ? one(key, files.get(key)) : one(key ? `${key}/` : '', null);
          if (request.headers.depth === '1' && isFolder) {
            const base = key ? `${key}/` : '';
            for (const [p, f] of files) if (p.startsWith(base) && !p.slice(base.length).includes('/')) all += one(p, f);
            for (const p of folders) if (p !== base && p.startsWith(base) && !p.slice(base.length, -1).includes('/')) all += one(p, null);
          }
          return done(207, { 'Content-Type': 'application/xml; charset=utf-8' }, `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${all}</d:multistatus>`);
        }
        case 'MKCOL':
          if (folders.has(`${key}/`)) return done(405);
          if (!folders.has(parent)) return done(409);
          folders.add(`${key}/`);
          return done(201);
        case 'PUT': {
          if (!folders.has(parent)) return done(409);
          const current = files.get(key);
          const ifMatch = request.headers['if-match'];
          if ((ifMatch && current?.etag !== ifMatch) || (request.headers['if-none-match'] === '*' && current)) return done(412);
          const etag = newEtag();
          files.set(key, { bytes: body, etag, modified: new Date(Math.floor(Date.now() / 1000) * 1000) });
          return done(current ? 204 : 201, { ETag: etag });
        }
        case 'MOVE': {
          // A file renamed (« Renommer le carnet »): Destination is a whole address under the root; Overwrite: F keeps the one there.
          const file = files.get(key);
          if (!file) return done(404);
          let to = '';
          try {
            to = decodeURIComponent(new URL(String(request.headers.destination)).pathname);
          } catch {
            return done(400);
          }
          if (!to.startsWith(root)) return done(502);
          const target = to.slice(root.length);
          const targetParent = target.includes('/') ? `${target.slice(0, target.lastIndexOf('/'))}/` : '';
          if (!folders.has(targetParent)) return done(409);
          if (files.has(target) && request.headers.overwrite === 'F') return done(412);
          const existed = files.has(target);
          files.delete(key);
          files.set(target, file);
          return done(existed ? 204 : 201);
        }
        case 'GET': {
          const file = files.get(key);
          return file ? done(200, { 'Content-Type': 'application/octet-stream', ETag: file.etag }, file.bytes) : done(404);
        }
        default:
          return done(405);
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      resolve({
        /** The bare server address, as a diver types it. */
        address: `http://127.0.0.1:${port}`,
        root,
        user,
        password,
        files,
        folders,
        requests,
        trouble,
        /** Changes a file behind the app's back (another computer, the server's web page). @param {string} file @param {Buffer|string} bytes */
        touch(file, bytes) {
          files.set(file, { bytes: Buffer.from(bytes), etag: newEtag(), modified: new Date() });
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

module.exports = { startFakeWebdav };
