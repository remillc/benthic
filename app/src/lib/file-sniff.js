// @ts-check
// The format of a dive file, from its content, for the import's progress screen (« example.xml — MacDive, 170 Ko »,
// « Format MacDive reconnu »). An extension can be shared by several formats: Subsurface's core reads every `.xml` the
// same way and picks the stylesheet from the root element (core/parse-xml.cpp, `xslt_files[]`), and a `.db` from the
// tables of the SQLite database (core/file.cpp, `try_to_open_db`). The tests here follow the core's, in its order, so the
// name shown is the reader the core will use. Only the start of a file is read (an XML head; a database's schema pages).
// A format the content does not tell gets no name (an empty string), never a wrong one. Product names, never translated.
import { fileFormat } from './file-import-steps.js';

/** @typedef {(offset: number, length: number) => Promise<Uint8Array>} RangeReader */

/** The bytes of an XML file read to find its root element (comments and the doctype can come first). */
export const XML_HEAD_BYTES = 16384;

/**
 * The XML root elements the core reads with a stylesheet (core/parse-xml.cpp, `xslt_files[]`, matched without case), and
 * the name shown. `Dive` is two readers, told apart by an attribute; the CSV roots are made by the core from a CSV file
 * and never found in a file.
 * @type {Record<string, string>}
 */
const XML_ROOTS = {
  suunto: 'Suunto Dive Manager',
  jdivelog: 'JDiveLog',
  dives: 'MacDive',
  divelogsdata: 'divelogs.de',
  profile: 'UDCF',
  divinglog: 'Diving Log',
  logbook: 'DiveLog',
  av1: 'AV1',
  exporttrak: 'Mares',
  divelog: 'Subsurface',
};

/**
 * The name of a UDDF file: the APD Inspiration's (its generator is AP's software) or plain UDDF.
 * @param {string} head the start of the file
 */
export function uddfFormat(head) {
  const generator = /<generator[\s>][\s\S]*?<\/generator>/i.exec(head)?.[0] ?? '';
  return /ap_diving|Ambient Pressure Diving|AP DiveSight/i.test(generator) ? 'UDDF APD Inspiration' : 'UDDF';
}

/**
 * The format of an XML file from its start, the way the core picks its reader: the root element's name, then for `Dive`
 * an attribute (Suunto DM4's `xmlns`, Shearwater's `version`), and a root whose first child is `<program name='subsurface'>`
 * (Subsurface's old `<dives>` files) stays Subsurface. Empty when the root is not one the core knows.
 * @param {string} head the start of the file, as text
 */
export function xmlFormat(head) {
  const text = String(head)
    .replace(/^﻿/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/gi, '');
  const root = /<([A-Za-z_][\w.:-]*)([^>]*)>/.exec(text);
  if (!root) return '';
  const name = root[1].replace(/^.*:/, '').toLowerCase();
  const attrs = root[2];
  if (name === 'uddf') return uddfFormat(text);
  const child = /<([A-Za-z_][\w.:-]*)([^>]*)>/.exec(text.slice(root.index + root[0].length));
  if (child && /\bname\s*=\s*(['"])subsurface\1/i.test(child[2])) return 'Subsurface';
  if (name === 'dive') {
    if (/\sxmlns\s*=/.test(attrs)) return 'Suunto Dive Manager 4';
    if (/\sversion\s*=/.test(attrs)) return 'Shearwater';
    return '';
  }
  return XML_ROOTS[name] ?? '';
}

/** @param {Uint8Array} bytes @param {number} at */
const u16 = (bytes, at) => (bytes[at] << 8) | bytes[at + 1];
/** @param {Uint8Array} bytes @param {number} at */
const u32 = (bytes, at) => ((bytes[at] << 24) >>> 0) + (bytes[at + 1] << 16) + (bytes[at + 2] << 8) + bytes[at + 3];

/** A SQLite varint at `at`: its value and the bytes it takes. @param {Uint8Array} bytes @param {number} at */
function varint(bytes, at) {
  let value = 0;
  for (let i = 0; i < 9; i++) {
    const b = bytes[at + i] ?? 0;
    if (i === 8) return { value: value * 256 + b, size: 9 };
    value = value * 128 + (b & 0x7f);
    if (!(b & 0x80)) return { value, size: i + 1 };
  }
  return { value, size: 9 };
}

/** The bytes a record's column takes, from its serial type. @param {number} type */
function serialSize(type) {
  if (type >= 12) return Math.floor((type - (type % 2 ? 13 : 12)) / 2);
  return [0, 1, 2, 3, 4, 6, 8, 8, 0, 0, 0, 0][type] ?? 0;
}

/** At most this many pages of the schema are read: a dive log's schema fits in a few. */
const MAX_SCHEMA_PAGES = 256;

/**
 * The tables of a SQLite database, from its schema table (`sqlite_master`, the b-tree of page 1), read page by page.
 * @param {RangeReader} read
 * @returns {Promise<{ name: string, sql: string }[]|null>} null when the file is not a SQLite database
 */
export async function sqliteTables(read) {
  const header = await read(0, 100);
  if (header.length < 100 || new TextDecoder().decode(header.subarray(0, 16)) !== 'SQLite format 3\0') return null;
  const pageSize = u16(header, 16) === 1 ? 65536 : u16(header, 16);
  const usable = pageSize - header[20];
  if (pageSize < 512 || usable < 480) return null;
  const decoder = new TextDecoder();
  /** @param {number} n */
  const page = (n) => read((n - 1) * pageSize, pageSize);
  /** @type {{ name: string, sql: string }[]} */
  const tables = [];
  let visited = 0;
  /** @type {number[]} */
  const queue = [1];
  while (queue.length && visited < MAX_SCHEMA_PAGES) {
    const n = /** @type {number} */ (queue.shift());
    visited++;
    const bytes = await page(n);
    const at = n === 1 ? 100 : 0;
    const kind = bytes[at];
    const cells = u16(bytes, at + 3);
    if (kind === 0x05) {
      for (let i = 0; i < cells; i++) queue.push(u32(bytes, u16(bytes, at + 12 + 2 * i)));
      queue.push(u32(bytes, at + 8));
      continue;
    }
    if (kind !== 0x0d) continue;
    for (let i = 0; i < cells; i++) {
      let p = u16(bytes, at + 8 + 2 * i);
      const length = varint(bytes, p);
      p += length.size;
      p += varint(bytes, p).size;
      const total = length.value;
      const max = usable - 35;
      let local = total;
      if (total > max) {
        const min = Math.floor(((usable - 12) * 32) / 255) - 23;
        const k = min + ((total - min) % (usable - 4));
        local = k <= max ? k : min;
      }
      const payload = new Uint8Array(total);
      payload.set(bytes.subarray(p, p + local));
      let filled = local;
      let next = local < total ? u32(bytes, p + local) : 0;
      while (next && filled < total && visited < MAX_SCHEMA_PAGES) {
        visited++;
        const over = await page(next);
        const part = over.subarray(4, Math.min(usable, 4 + total - filled));
        payload.set(part, filled);
        filled += part.length;
        next = u32(over, 0);
      }
      const record = readRecord(payload, decoder);
      if (record[0] === 'table') tables.push({ name: String(record[1] ?? ''), sql: String(record[4] ?? '') });
    }
  }
  return tables;
}

/**
 * The text columns of a record (sqlite_master: type, name, tbl_name, rootpage, sql); other columns are null.
 * @param {Uint8Array} payload @param {TextDecoder} decoder
 * @returns {(string|null)[]}
 */
function readRecord(payload, decoder) {
  const head = varint(payload, 0);
  /** @type {number[]} */
  const types = [];
  for (let p = head.size; p < head.value && types.length < 16; ) {
    const v = varint(payload, p);
    types.push(v.value);
    p += v.size;
  }
  let at = head.value;
  return types.map((type) => {
    const size = serialSize(type);
    const value = type >= 13 && type % 2 ? decoder.decode(payload.subarray(at, at + size)) : null;
    at += size;
    return value;
  });
}

/**
 * The database tests of the core (core/file.cpp, `try_to_open_db`), in its order: a table of that name whose statement
 * holds that word. Shearwater's desktop database and Atomic Cobalt's have no sample file yet.
 */
const DATABASES = [
  { table: 'Dive', word: 'SampleBlob', name: 'Suunto Dive Manager 5' },
  { table: 'Dive', word: 'ProfileBlob', name: 'Suunto Dive Manager 4' },
  { table: 'system', word: 'dbVersion', name: 'Shearwater Desktop' },
  { table: 'SyncV3MetadataDiveLog', word: 'CreatedDevice', name: 'Shearwater Cloud' },
  { table: 'TrackPoints', word: 'DepthPressure', name: 'Atomic Cobalt' },
  { table: 'DBInfo', word: 'PrgName', name: 'Diving Log' },
  { table: 'dive_data', word: 'ndl_tts_s', name: 'Seac Sync' },
];

/**
 * The format of a SQLite database file, from its tables; empty when none of the core's readers takes it.
 * @param {RangeReader} read
 */
export async function databaseFormat(read) {
  const tables = await sqliteTables(read);
  if (!tables) return '';
  // SQLite compares names without case, and LIKE without case for ASCII letters.
  const found = DATABASES.find(({ table, word }) => tables.some((t) => t.name.toLowerCase() === table.toLowerCase() && t.sql.toLowerCase().includes(word.toLowerCase())));
  return found?.name ?? '';
}

/**
 * The format's name of a file the diver imports, from its content where the extension is shared or generic (`.xml`,
 * `.uddf`, `.db`), else from its extension (lib/file-import-steps.js `fileFormat`). Never throws: a file that cannot be
 * read is named from its extension.
 * @param {string} name the file's name
 * @param {RangeReader} read
 * @returns {Promise<string>}
 */
export async function sniffFileFormat(name, read) {
  const ext = (/\.[^.\\/]*$/.exec(String(name))?.[0] ?? '').toLowerCase();
  try {
    if (ext === '.xml' || ext === '.uddf') {
      const head = new TextDecoder().decode(await read(0, XML_HEAD_BYTES));
      return ext === '.uddf' ? uddfFormat(head) : xmlFormat(head);
    }
    if (ext === '.db') return await databaseFormat(read);
  } catch {
    // Unreadable here: the core will say.
  }
  return fileFormat(name);
}

/** A reader over a File or Blob. @param {Blob} blob @returns {RangeReader} */
export const blobReader = (blob) => async (offset, length) => new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());

/**
 * Names the format of the dive file on the progress screen, once per file: nothing when the flow has no file card or
 * the format is already known.
 * @param {{ state: import('./import-progress.js').ImportState, identify: (format: string) => void }} progress
 * @param {string} name
 * @param {RangeReader} read
 */
export async function identifyImport(progress, name, read) {
  const file = progress.state.file;
  if (!file || file.format !== undefined) return;
  progress.identify(await sniffFileFormat(name, read));
}
