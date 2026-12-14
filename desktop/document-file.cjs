// SPDX-License-Identifier: GPL-2.0
// A logbook document that is a file of this computer (task 2026-12-14-596): its state on the disk, whether it changed since the app
// last saw it (size and date, then its SHA-256), and its replacement in one step. The new content is written beside the file,
// put on the disk and read back before it takes the file's name, so a full disk, a stop or a pulled drive leaves the old file.
// Where a file cannot be added beside it (the Mac App Store's sandbox opens the chosen file only), it is written in place,
// with the previous content kept in the app's folder until the new one was read back.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { coded, pause, BUSY } = require('./document-store.cjs');

/** @param {unknown} error @returns {Error} the same, with the code the interface knows */
function fileError(error) {
  const e = /** @type {any} */ (error);
  if (['CONFLICT', 'DISK_FULL', 'NOT_WRITABLE', 'NOT_FOUND', 'BUSY', 'WRITE_FAILED', 'NOT_READABLE'].includes(e?.code)) return e;
  switch (e?.code) {
    case 'ENOSPC':
    case 'EDQUOT':
    case 'EFBIG':
      return coded('DISK_FULL');
    case 'EACCES':
    case 'EPERM':
    case 'EROFS':
      return coded('NOT_WRITABLE');
    case 'ENOENT':
    case 'ENOTDIR':
    case 'ENODEV':
    case 'ENXIO':
    case 'UNKNOWN':
      return coded('NOT_FOUND');
    case 'EBUSY':
    case 'ETXTBSY':
      return coded('BUSY');
    default:
      return coded('WRITE_FAILED', String(e?.code ?? ''));
  }
}

/** @param {string} file @returns {Promise<string>} */
async function sha256(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1024 * 1024 })) hash.update(chunk);
  return hash.digest('hex');
}

/** @typedef {{ size: number, mtimeMs: number, sha256: string }} SeenFile */

/**
 * @param {{ io?: typeof fs.promises }} [options] `io`: the tests give one that fails
 */
function createFilePlace({ io = fs.promises } = {}) {
  /** @param {string} file @returns {Promise<{ size: number, mtimeMs: number }|null>} null: no such file, though its folder is there */
  async function stat(file) {
    try {
      const s = await io.stat(file);
      if (!s.isFile()) throw coded('NOT_FOUND');
      return { size: s.size, mtimeMs: s.mtimeMs };
    } catch (e) {
      if (/** @type {any} */ (e).code !== 'ENOENT') throw fileError(e);
    }
    try {
      await io.stat(path.dirname(file));
    } catch {
      throw coded('NOT_FOUND');
    }
    return null;
  }

  /** What the app remembers of the file now. @param {string} file @returns {Promise<SeenFile>} */
  async function look(file) {
    const s = await stat(file);
    if (!s) throw coded('NOT_FOUND');
    try {
      return { ...s, sha256: await sha256(file) };
    } catch {
      throw coded('NOT_READABLE');
    }
  }

  /**
   * Whether the file is no longer the one the app saw. A file that is gone is not a conflict: there is nothing to lose, it is
   * written again. @param {string} file @param {SeenFile|null} seen @param {string} [ours] the SHA-256 of a save that was interrupted
   * @returns {Promise<{ changed: boolean, missing: boolean, modified: string }>}
   */
  async function compare(file, seen, ours = '') {
    const now = await stat(file);
    if (!now) return { changed: false, missing: true, modified: '' };
    const modified = new Date(now.mtimeMs).toISOString();
    if (seen && now.size === seen.size && now.mtimeMs === seen.mtimeMs) return { changed: false, missing: false, modified };
    let print = '';
    try {
      print = await sha256(file);
    } catch {
      throw coded('NOT_READABLE');
    }
    return { changed: print !== seen?.sha256 && (!ours || print !== ours), missing: false, modified };
  }

  /** @param {string} source @param {string} target @param {string} flags */
  async function copyTo(source, target, flags) {
    const out = await io.open(target, flags, 0o644);
    const hash = crypto.createHash('sha256');
    let size = 0;
    try {
      for await (const chunk of fs.createReadStream(source, { highWaterMark: 1024 * 1024 })) {
        hash.update(chunk);
        for (let at = 0; at < chunk.length; ) at += (await out.write(chunk, at, chunk.length - at, size + at)).bytesWritten;
        size += chunk.length;
      }
      await out.truncate(size);
      await out.sync();
    } finally {
      await out.close();
    }
    return { sha256: hash.digest('hex'), size };
  }

  /**
   * Replaces the file with `source`. `guard` is asked again just before the last step and throws when the file changed meanwhile.
   * @param {string} source @param {string} file @param {{ backup: string, guard?: () => Promise<void> }} options `backup`: where the
   *   previous content goes when the file must be written in place
   * @returns {Promise<SeenFile>}
   */
  async function replace(source, file, { backup, guard = async () => {} }) {
    // A link keeps pointing at the same file: the file it names is the one replaced.
    const target = await io.realpath(file).catch(() => file);
    if (await stat(target)) {
      try {
        await io.access(target, fs.constants.W_OK);
      } catch {
        throw coded('NOT_WRITABLE');
      }
    }
    const tmp = path.join(path.dirname(target), `.~${path.basename(target)}.${crypto.randomBytes(4).toString('hex')}.tmp`);
    /** @type {{ sha256: string, size: number }} */
    let written;
    try {
      written = await copyTo(source, tmp, 'wx');
    } catch (e) {
      await io.rm(tmp, { force: true }).catch(() => {});
      if (['EACCES', 'EPERM', 'EROFS'].includes(/** @type {any} */ (e).code)) return replaceInPlace(source, target, backup, guard);
      throw fileError(e);
    }
    try {
      if ((await sha256(tmp)) !== written.sha256) throw coded('WRITE_FAILED', 'read back');
      await guard();
      for (let n = 1; ; n++) {
        try {
          await io.rename(tmp, target);
          break;
        } catch (e) {
          if (n >= 20 || !BUSY.has(/** @type {any} */ (e).code)) throw e;
          await pause(100);
        }
      }
    } catch (e) {
      await io.rm(tmp, { force: true }).catch(() => {});
      // After the retries, a refusal to replace a file that could be added beside means another program holds it.
      throw ['EACCES', 'EPERM', 'EBUSY'].includes(/** @type {any} */ (e).code) ? coded('BUSY') : fileError(e);
    }
    const s = await io.stat(target);
    return { size: s.size, mtimeMs: s.mtimeMs, sha256: written.sha256 };
  }

  /** @param {string} source @param {string} target @param {string} backup @param {() => Promise<void>} guard @returns {Promise<SeenFile>} */
  async function replaceInPlace(source, target, backup, guard) {
    const existed = (await stat(target)) !== null;
    try {
      await guard();
      if (existed) {
        await io.mkdir(path.dirname(backup), { recursive: true });
        await copyTo(target, `${backup}.tmp`, 'w');
        await io.rename(`${backup}.tmp`, backup);
      }
    } catch (e) {
      await io.rm(`${backup}.tmp`, { force: true }).catch(() => {});
      throw fileError(e);
    }
    try {
      const written = await copyTo(source, target, existed ? 'r+' : 'w');
      if ((await sha256(target)) !== written.sha256) throw coded('WRITE_FAILED', 'read back');
      await io.rm(backup, { force: true }).catch(() => {});
      const s = await io.stat(target);
      return { size: s.size, mtimeMs: s.mtimeMs, sha256: written.sha256 };
    } catch (e) {
      // The previous content comes back; when even that fails, it stays in the app's folder.
      if (existed) {
        try {
          await copyTo(backup, target, 'r+');
          await io.rm(backup, { force: true });
        } catch {
          throw coded('WRITE_FAILED', 'the previous content is kept by the app', { kept: true });
        }
      }
      throw fileError(e);
    }
  }

  return { stat, look, compare, replace };
}

module.exports = { createFilePlace, sha256, fileError };
