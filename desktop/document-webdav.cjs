// SPDX-License-Identifier: GPL-2.0
// A logbook document on a WebDAV server, Nextcloud included (task 2026-12-14-596): a server address, a user name and a password,
// given by the main process for each call and never kept here. The connection check tries the Nextcloud path for a bare
// address. A file is replaced with If-Match on the ETag last seen, so that a change made elsewhere is refused by the server
// itself. The errors are codes the interface knows: BAD_ADDRESS, INSECURE_ADDRESS, BAD_CREDENTIALS, DENIED, NETWORK, SERVER,
// DISK_FULL, BUSY, NOT_FOUND, CONFLICT. Never logged: an address, a user, a password.
// Run: node --test tests/desktop/document-webdav.test.mjs
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const { pipeline } = require('node:stream/promises');
const { coded } = require('./document-store.cjs');

const REQUEST_TIMEOUT_MS = 60 * 1000;
const TRANSFER_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_LISTING = 16 * 1024 * 1024;
const PROPS = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/><d:getlastmodified/><d:getcontentlength/></d:prop></d:propfind>';

/** @typedef {{ baseUrl: string, username: string, password: string }} WebdavAccess `baseUrl`: the WebDAV root, with its trailing slash */
/** @typedef {{ etag: string, modified: string, size: number }} SeenRemote */

const local = (/** @type {URL} */ url) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/** The server address as typed: https, or http for this computer only; a trailing slash; nothing after the path. @param {unknown} input */
function parseServerAddress(input) {
  let text = String(input ?? '').trim();
  if (!text) throw coded('BAD_ADDRESS');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw coded('BAD_ADDRESS');
  }
  if (url.username || url.password || !url.hostname) throw coded('BAD_ADDRESS');
  if (url.protocol === 'http:' ? !local(url) : url.protocol !== 'https:') throw coded(url.protocol === 'http:' ? 'INSECURE_ADDRESS' : 'BAD_ADDRESS');
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

const encodePath = (/** @type {string} */ p) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');

/** A path under the root: no empty part, nothing that climbs. @param {unknown} value */
function cleanPath(value) {
  const parts = String(value ?? '').split('/').filter(Boolean);
  // eslint-disable-next-line no-control-regex
  if (parts.some((p) => p === '.' || p === '..' || /[\u0000-\u001f\\]/.test(p))) throw coded('BAD_ARGUMENT', 'path');
  return parts.join('/');
}

const unescapeXml = (/** @type {string} */ s) =>
  s.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0] === 'x' || n[0] === 'X' ? parseInt(n.slice(1), 16) : Number(n))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const xmlText = (/** @type {string} */ xml, /** @type {string} */ name) => {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i').exec(xml);
  return m ? unescapeXml(m[1]).trim() : '';
};

/** Whether a tag can be sent in If-Match: a weak one never matches there (RFC 9110). @param {string} etag */
const strong = (etag) => /^".*"$/.test(etag);

/** Weak and strong forms of one tag are the same version here (a proxy may weaken it when it compresses). @param {string} tag */
const bare = (tag) => tag.replace(/^W\//, '');

/** @param {SeenRemote} a @param {SeenRemote} b */
const sameVersion = (a, b) => (a.etag && b.etag ? bare(a.etag) === bare(b.etag) : a.modified === b.modified && a.size === b.size);

/**
 * One request. A body is a file, sent as a stream with its length, or a text.
 * @param {WebdavAccess} access @param {string} method @param {string} url
 * @param {{ headers?: Record<string, string>, text?: string, file?: string, timeoutMs?: number, signal?: AbortSignal, onBytes?: (n: number) => void }} [options]
 * @returns {Promise<import('node:http').IncomingMessage>}
 */
function send(access, method, url, { headers = {}, text, file, timeoutMs = REQUEST_TIMEOUT_MS, signal, onBytes } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return void reject(coded('CANCELLED'));
    const target = new URL(url);
    if (target.protocol !== 'https:' && !local(target)) return void reject(coded('INSECURE_ADDRESS'));
    const all = { 'User-Agent': 'Benthic', Authorization: `Basic ${Buffer.from(`${access.username}:${access.password}`, 'utf8').toString('base64')}`, ...headers };
    if (text !== undefined) all['Content-Length'] = String(Buffer.byteLength(text));
    if (file !== undefined) all['Content-Length'] = String(fs.statSync(file).size);
    const request = (target.protocol === 'https:' ? https : http).request(target, { method, headers: all }, (response) => {
      response.setTimeout(REQUEST_TIMEOUT_MS, () => response.destroy(coded('NETWORK')));
      resolve(response);
    });
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(coded('NETWORK')));
    const whole = setTimeout(() => request.destroy(coded('NETWORK')), timeoutMs);
    const abort = () => request.destroy(coded('CANCELLED'));
    signal?.addEventListener('abort', abort, { once: true });
    request.on('close', () => {
      clearTimeout(whole);
      signal?.removeEventListener('abort', abort);
    });
    request.on('error', (e) => reject(signal?.aborted ? coded('CANCELLED') : coded('NETWORK', /** @type {any} */ (e).code ?? '')));
    if (file !== undefined)
      fs.createReadStream(file)
        .on('error', () => request.destroy(coded('NETWORK')))
        .on('data', (chunk) => onBytes?.(chunk.length))
        .pipe(request);
    else request.end(text);
  });
}

/** @param {import('node:http').IncomingMessage} response */
async function bodyOf(response) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response) {
      size += chunk.length;
      if (size > MAX_LISTING) throw coded('SERVER', 'too long');
      chunks.push(chunk);
    }
  } catch (e) {
    throw /** @type {any} */ (e).code === 'SERVER' ? e : coded('NETWORK');
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** The code of an answer that is not the one hoped for. @param {number} status */
function refused(status) {
  if (status === 401) return coded('BAD_CREDENTIALS');
  if (status === 403) return coded('DENIED');
  if (status === 404 || status === 409 || status === 410) return coded('NOT_FOUND');
  if (status === 412) return coded('CONFLICT');
  if (status === 423) return coded('BUSY');
  if (status === 413 || status === 507) return coded('DISK_FULL');
  return coded('SERVER', String(status));
}

const urlOf = (/** @type {WebdavAccess} */ access, /** @type {string} */ remote, folder = false) => `${access.baseUrl}${encodePath(remote)}${folder && remote ? '/' : ''}`;

/**
 * Checks the connection and finds the WebDAV root. An address that already holds the Nextcloud path is used as it is; for a bare one
 * https://host/remote.php/dav/files/<user>/ is tried first, then the address itself.
 * @param {{ server: unknown, username: unknown, password: unknown }} fields @returns {Promise<WebdavAccess>}
 */
async function checkWebdav({ server, username, password }) {
  const user = String(username ?? '').trim();
  const secret = String(password ?? '');
  const url = parseServerAddress(server);
  if (!user || user.includes(':') || !secret) throw coded('BAD_CREDENTIALS');
  const nextcloud = /\/remote\.php\/(dav|webdav)(\/|$)/.test(url.pathname);
  const candidates = nextcloud ? [url.href] : [new URL(`remote.php/dav/files/${encodeURIComponent(user)}/`, url).href, url.href];
  for (const baseUrl of candidates) {
    const access = { baseUrl, username: user, password: secret };
    const response = await send(access, 'PROPFIND', baseUrl, { headers: { Depth: '0', 'Content-Type': 'application/xml' }, text: PROPS });
    response.resume();
    const status = response.statusCode ?? 0;
    if (status === 207) return access;
    if (status === 401 || status === 403 || status >= 500) throw refused(status);
    // 404, 405, 200 (a web page): not WebDAV here; the next candidate, if any.
  }
  throw coded('BAD_ADDRESS');
}

/** @param {string} xml one d:response */
function entryOf(xml) {
  return { etag: xmlText(xml, 'getetag'), modified: xmlText(xml, 'getlastmodified'), size: Number(xmlText(xml, 'getcontentlength')) || 0 };
}

/** @param {WebdavAccess} access @param {string} remote @returns {Promise<SeenRemote|null>} null: no such file */
async function stat(access, remote) {
  const response = await send(access, 'PROPFIND', urlOf(access, remote), { headers: { Depth: '0', 'Content-Type': 'application/xml' }, text: PROPS });
  const xml = await bodyOf(response);
  if (response.statusCode === 404) return null;
  if (response.statusCode !== 207) throw refused(response.statusCode ?? 0);
  return entryOf(xml);
}

/** The folders and the .benthic files of a folder, for the folder browser. @param {WebdavAccess} access @param {string} folder */
async function list(access, folder) {
  const url = urlOf(access, folder, true);
  const response = await send(access, 'PROPFIND', url, { headers: { Depth: '1', 'Content-Type': 'application/xml' }, text: PROPS });
  const xml = await bodyOf(response);
  if (response.statusCode !== 207) throw refused(response.statusCode ?? 0);
  const own = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '');
  /** @type {string[]} */
  const folders = [];
  /** @type {{ name: string, size: number, modified: string }[]} */
  const files = [];
  for (const [, one] of xml.matchAll(/<(?:[\w-]+:)?response(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?response>/gi)) {
    let at;
    try {
      at = decodeURIComponent(new URL(xmlText(one, 'href'), url).pathname).replace(/\/$/, '');
    } catch {
      continue;
    }
    const name = at.slice(at.lastIndexOf('/') + 1);
    if (at === own || !name || name.startsWith('.')) continue;
    if (/<(?:[\w-]+:)?collection\b/i.test(one)) folders.push(name);
    else if (/\.benthic$/i.test(name)) files.push({ name, size: entryOf(one).size, modified: entryOf(one).modified });
  }
  folders.sort((a, b) => a.localeCompare(b));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return { folders, files };
}

/** Creates the folders one by one (MKCOL); one that exists answers 405 and is fine. @param {WebdavAccess} access @param {string} folder */
async function ensureFolder(access, folder) {
  const parts = folder.split('/').filter(Boolean);
  for (let i = 1; i <= parts.length; i++) {
    const response = await send(access, 'MKCOL', urlOf(access, parts.slice(0, i).join('/'), true));
    response.resume();
    const status = response.statusCode ?? 0;
    if (status !== 201 && status !== 200 && status !== 405) throw refused(status);
  }
}

/**
 * @param {WebdavAccess} access @param {string} remote @param {string} target
 * @param {{ signal?: AbortSignal, onProgress?: (done: number, total: number) => void }} [options]
 * @returns {Promise<SeenRemote>} the version that was read
 */
async function download(access, remote, target, { signal, onProgress } = {}) {
  const before = await stat(access, remote);
  if (!before) throw coded('NOT_FOUND');
  const response = await send(access, 'GET', urlOf(access, remote), { timeoutMs: TRANSFER_TIMEOUT_MS, signal });
  if (response.statusCode !== 200) {
    response.resume();
    throw refused(response.statusCode ?? 0);
  }
  try {
    let done = 0;
    response.on('data', (chunk) => onProgress?.((done += chunk.length), before.size));
    await pipeline(response, fs.createWriteStream(target, { mode: 0o600 }), { signal });
  } catch (e) {
    fs.rmSync(target, { force: true });
    if (signal?.aborted) throw coded('CANCELLED');
    throw /** @type {any} */ (e).code === 'ENOSPC' ? coded('DISK_FULL') : coded('NETWORK');
  }
  // Replaced while it was read: the version seen must be the one read.
  const after = await stat(access, remote);
  if (!after || !sameVersion(before, after) || (after.size && fs.statSync(target).size !== after.size)) {
    fs.rmSync(target, { force: true });
    throw coded('NETWORK', 'changed while read');
  }
  return after;
}

/**
 * Sends the file. `expected`: the version it replaces (If-Match), null when there must be none (If-None-Match), undefined to replace
 * whatever is there.
 * @param {WebdavAccess} access @param {string} remote @param {string} source
 * @param {{ expected?: SeenRemote|null, signal?: AbortSignal, onProgress?: (done: number, total: number) => void }} [options]
 *   `signal`: CANCELLED; the server may have the whole file all the same when it comes late (document.cjs looks)
 * @returns {Promise<SeenRemote>}
 */
async function upload(access, remote, source, { expected, signal, onProgress } = {}) {
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/octet-stream' };
  if (expected === null) headers['If-None-Match'] = '*';
  else if (expected && strong(expected.etag)) headers['If-Match'] = expected.etag;
  const folder = remote.includes('/') ? remote.slice(0, remote.lastIndexOf('/')) : '';
  const total = fs.statSync(source).size;
  const put = async () => {
    let done = 0;
    const response = await send(access, 'PUT', urlOf(access, remote), { headers, file: source, timeoutMs: TRANSFER_TIMEOUT_MS, signal, onBytes: (n) => onProgress?.((done += n), total) });
    response.resume();
    return response.statusCode ?? 0;
  };
  let status = await put();
  if ((status === 409 || status === 404) && folder) {
    // The folder is gone, or not made yet. A file that had a version there is gone with it.
    await ensureFolder(access, folder);
    delete headers['If-Match'];
    status = await put();
  }
  if (status < 200 || status > 299) throw refused(status);
  // The version is read back with the request every later check uses, so both always agree on its form.
  const after = await stat(access, remote);
  if (!after || (after.size && after.size !== fs.statSync(source).size)) throw coded('SERVER', 'incomplete');
  return after;
}

/**
 * Renames a file in its folder (MOVE, never over another file: « Renommer le carnet », task 2026-12-16-611).
 * @param {WebdavAccess} access @param {string} remote @param {string} target
 * @returns {Promise<SeenRemote>} the file's version under its new name
 * @throws EXISTS: a file of that name is there
 */
async function move(access, remote, target) {
  if (await stat(access, target)) throw coded('EXISTS');
  const response = await send(access, 'MOVE', urlOf(access, remote), { headers: { Destination: urlOf(access, target), Overwrite: 'F' } });
  response.resume();
  const status = response.statusCode ?? 0;
  if (status === 412) throw coded('EXISTS');
  if (status !== 201 && status !== 204) throw refused(status);
  const after = await stat(access, target);
  if (!after) throw coded('SERVER', 'moved file not found');
  return after;
}

module.exports = { checkWebdav, parseServerAddress, cleanPath, stat, list, ensureFolder, download, upload, move, sameVersion };
