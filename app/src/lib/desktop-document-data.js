// @ts-check
// The Benthic data of a Benthic Desktop logbook document (task 2026-12-14-596): what Subsurface's format does not hold. Pure, over
// the app's file store (lib/file-store.js):
//   - `snapshotOf`: every file that belongs to the document, as it is stored, at one moment, and its print: two equal prints are
//     the same data, so the main process tells whether the document changed since its last save;
//   - `writeSnapshot`: a document's data put in the store in place of the one that leaves;
//   - `toGit` / `fromGit`: the same data as the files of the git repository's `benthic` branch.
//
// What goes to the git repository (decided by Christian on 14 December 2026): everything but the diver's profile. The
// certifications, the insurance, the medical certificates, the other documents, the files of trips, and their scans and PDFs are
// written in clear, whether the repository is private or public: keeping it private is the diver's choice (the interface warns at
// the connection). What stays on this computer is `residue`, kept by the main process for the document and put back when it is
// opened here: the profile (date of birth, emergency contact, blood group). The dives' photos and videos stay too, in their own
// folder. An item or a file this device cannot open is written sealed, as it is, and comes back unchanged.
import { sortedJson } from './file-store.js';
import { fromBase64, toBase64 } from './secret-box.js';
import { LOGBOOK_DATA_FOLDERS } from './benthic-import.js';
import { isSyncedPath } from './account-sync.js';

/**
 * The device's own lists, saved with the document so that another computer has them, but not part of it: opening one adds what is
 * missing here and removes nothing, and a change to them does not make the document modified.
 */
export const SHARED_FOLDERS = ['cylinder-types/', 'weight-types/', 'dismissed-suits/', 'dismissed-computers/'];

/** @typedef {[string, string][]} Pairs paths and texts, in path order */

const inFolders = (/** @type {string} */ path, /** @type {string[]} */ folders) => folders.some((f) => path.startsWith(f));

/** @param {Pairs} pairs @returns {Pairs} */
const inOrder = (pairs) => [...pairs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

/** @param {Uint8Array} bytes */
async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The print of a document's data: the SHA-256 of its files' paths and texts, the shared lists left out. @param {Pairs} pairs @returns {Promise<string>} */
export function printOf(pairs) {
  return sha256Hex(new TextEncoder().encode(JSON.stringify(inOrder(pairs.filter(([p]) => inFolders(p, LOGBOOK_DATA_FOLDERS))))));
}

/** The files of a document among others, with their print. @param {Pairs} pairs @returns {Promise<{ data: Pairs, print: string }>} */
export async function documentData(pairs) {
  const data = inOrder(pairs.filter(([p]) => inFolders(p, LOGBOOK_DATA_FOLDERS) || inFolders(p, SHARED_FOLDERS)));
  return { data, print: await printOf(data) };
}

/** @param {import('./file-store.js').FileStore} store @returns {Promise<{ data: Pairs, print: string }>} */
export const snapshotOf = async (store) => documentData(await store.entries());

/**
 * The store holds the data of the document that opens, in one transaction. Written again after a stop, the result is the same.
 * @param {import('./file-store.js').FileStore} store @param {Pairs} data
 */
export async function writeSnapshot(store, data) {
  const here = new Map(await store.entries());
  const own = new Set(data.filter(([p]) => inFolders(p, LOGBOOK_DATA_FOLDERS)).map(([p]) => p));
  const writes = data.filter(([p, text]) => (own.has(p) ? here.get(p) !== text : inFolders(p, SHARED_FOLDERS) && !here.has(p)));
  const removes = [...here.keys()].filter((p) => inFolders(p, LOGBOOK_DATA_FOLDERS) && !own.has(p));
  if (writes.length || removes.length) await store.replaceTexts(writes, removes);
}

/**
 * The store starts anew with an account (task 2026-12-14-598): what waited to be sent and the state of an earlier sync go, so that the first
 * sync joins both sides and never deletes the account's data for what a document did not hold.
 * @param {import('./file-store.js').FileStore} store
 */
export async function forgetAccountSync(store) {
  const pending = /** @type {any} */ (await store.read('meta/pending.json'));
  const paths = (Array.isArray(pending?.paths) ? pending.paths : []).filter((/** @type {unknown} */ p) => !isSyncedPath(p));
  await store.batch({ writes: [['meta/pending.json', { ...pending, format: 1, paths }]], removes: ['meta/sync.json'] });
}

// --- The git repository's `benthic` branch -------------------------------------------------------------------------------

/** The file names the branch takes (desktop/document.cjs has the same rule); a file with another name stays on this computer. */
const GIT_NAME = /^[a-z][a-z-]*\/[A-Za-z0-9._-]+\.json$/;
const CARD = /^certifications\/[^/]+\.json$/;
const TRIP = /^trips\/[^/]+\.json$/;
/** An attached file in clear: a photo of a card, a scan or a PDF, a file of a trip. */
const ATTACHED = /^(certifications\/photos|trips\/files)\/[^/]+\.json$/;

/** @param {string|undefined} text @returns {any} null when it is not an object of JSON */
function parsed(text) {
  try {
    const value = JSON.parse(text ?? '');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** The id a card is sealed under: its own, or its old one once it was renamed (lib/profile.js). @param {any} card */
const sealIdOf = (card) => card.sealId ?? card.id;

/**
 * The attached files of an item, opened and written beside it in clear. A file this device cannot open keeps its reference, and its
 * sealed file goes to the branch too.
 * @param {any[]} documents @param {{ name: (n: number) => string, sealId: (d: any) => string }} how
 * @param {Map<string, string>} stored @param {import('./secret-box.js').SecretBox} box
 * @param {(path: string, text: string, sealed: string) => void} add
 */
async function openFiles(documents, { name, sealId }, stored, box, add) {
  const out = [];
  for (const d of documents) {
    const from = `documents/${d?.hash}.json`;
    const sealed = parsed(stored.get(from));
    let bytes = null;
    try {
      if (sealed?.enc) bytes = await box.openBytes(sealed.enc, { id: sealId(d), format: 1 });
    } catch {
      // Sealed with another key.
    }
    if (!bytes) {
      out.push(d);
      continue;
    }
    const { hash: _hash, ...rest } = d;
    const file = name(out.length + 1);
    out.push({ ...rest, file });
    add(file, sortedJson({ format: 1, mime: d.mime ?? 'image/jpeg', data: toBase64(bytes) }), from);
  }
  return out;
}

/**
 * @param {any[]} documents as the branch holds them @param {(d: any) => string} sealId @param {Map<string, string>} branch
 * @param {import('./secret-box.js').SecretBox} box @param {(path: string, text: string) => void} add
 */
async function sealFiles(documents, sealId, branch, box, add) {
  const out = [];
  for (const d of documents) {
    const open = typeof d?.file === 'string' && ATTACHED.test(d.file) ? parsed(branch.get(d.file)) : null;
    if (typeof open?.data !== 'string') {
      out.push(d);
      continue;
    }
    const sealed = await box.sealBytes(fromBase64(open.data), { id: sealId(d), format: 1 });
    const hash = await sha256Hex(fromBase64(sealed.ct));
    add(`documents/${hash}.json`, sortedJson({ format: 1, enc: sealed }));
    const { file: _file, ...rest } = d;
    out.push({ ...rest, hash });
  }
  return out;
}

const listOf = (/** @type {unknown} */ value) => (Array.isArray(value) ? value : []);

/**
 * @param {Pairs} data a document's data
 * @param {import('./secret-box.js').SecretBox} box
 * @returns {Promise<{ files: Pairs, residue: Pairs }>} `files`: the whole content of the branch; `residue`: what stays on this computer
 */
export async function toGit(data, box) {
  /** @type {Pairs} */
  const files = [];
  const stored = new Map(data);
  /** The files that are in the branch, under their name or inside an item. */
  const there = new Set();
  const add = (/** @type {string} */ path, /** @type {string} */ text, /** @type {string} */ from) => {
    files.push([path, text]);
    there.add(from);
  };
  for (const [path, text] of data) {
    if (path.startsWith('profile/') || path.startsWith('documents/') || !GIT_NAME.test(path)) continue;
    const name = path.slice(path.indexOf('/') + 1, -'.json'.length);
    const item = CARD.test(path) || TRIP.test(path) ? parsed(text) : null;
    if (item && TRIP.test(path) && listOf(item.documents).length) {
      const documents = await openFiles(item.documents, { name: (n) => `trips/files/${name}-${n}.json`, sealId: (d) => d.sealId ?? item.id }, stored, box, add);
      add(path, sortedJson({ ...item, documents }), path);
      continue;
    }
    let content = null;
    try {
      if (CARD.test(path) && item?.enc) content = await box.open(item.enc, { id: sealIdOf(item), format: item.format ?? 1 });
    } catch {
      // Sealed with another key: written as it is.
    }
    if (!content) {
      add(path, text, path);
      continue;
    }
    const documents = await openFiles(listOf(content.documents), { name: (n) => `certifications/photos/${name}-${n}.json`, sealId: () => sealIdOf(item) }, stored, box, add);
    const { enc: _sealed, ...outside } = item;
    add(path, sortedJson({ ...outside, clear: { ...content, documents } }), path);
  }
  // The attached files nothing here could open: sealed, as they are, so that they are never lost.
  for (const [path, text] of data) if (path.startsWith('documents/') && !there.has(path) && GIT_NAME.test(path)) add(path, text, path);
  return { files: inOrder(files), residue: data.filter(([path]) => !there.has(path) && !inFolders(path, SHARED_FOLDERS)) };
}

/**
 * @param {Pairs} files the files of the branch @param {Pairs} residue what this computer kept for the document
 * @param {import('./secret-box.js').SecretBox} box this device's: what must be sealed in its store is sealed with it again
 * @returns {Promise<Pairs>} the document's data, as the store keeps it
 */
export async function fromGit(files, residue, box) {
  /** @type {Map<string, string>} */
  const out = new Map();
  const branch = new Map(files);
  const add = (/** @type {string} */ path, /** @type {string} */ text) => void out.set(path, text);
  for (const [path, text] of files) {
    if (ATTACHED.test(path) || path.startsWith('profile/') || !(inFolders(path, LOGBOOK_DATA_FOLDERS) || inFolders(path, SHARED_FOLDERS))) continue;
    const item = CARD.test(path) || TRIP.test(path) ? parsed(text) : null;
    if (item && TRIP.test(path) && listOf(item.documents).some((d) => d?.file)) {
      add(path, sortedJson({ ...item, documents: await sealFiles(item.documents, (d) => d.sealId ?? item.id, branch, box, add) }));
    } else if (CARD.test(path) && item?.clear && typeof item.id === 'string') {
      const documents = await sealFiles(listOf(item.clear.documents), () => sealIdOf(item), branch, box, add);
      const { clear, ...outside } = item;
      add(path, sortedJson({ ...outside, enc: await box.seal({ ...clear, documents }, { id: sealIdOf(item), format: item.format ?? 1 }) }));
    } else add(path, text);
  }
  // What the branch says wins; this computer adds what the branch does not hold.
  for (const [path, text] of residue) if (inFolders(path, LOGBOOK_DATA_FOLDERS) && !out.has(path)) out.set(path, text);
  return inOrder([...out]);
}
