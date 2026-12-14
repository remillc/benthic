// @ts-check
// The Benthic data of a Benthic Bureau logbook document (task 2026-12-14-596): what Subsurface's format does not hold. Pure, over
// the app's file store (lib/file-store.js):
//   - `snapshotOf`: every file that belongs to the document, as it is stored, at one moment, and its print: two equal prints are
//     the same data, so the main process tells whether the document changed since its last save;
//   - `writeSnapshot`: a document's data put in the store in place of the one that leaves;
//   - `toGit` / `fromGit`: the same data as the files of the git repository's `benthic` branch.
//
// What goes to the git repository (decided by Christian on 14 December 2026): everything but the diver's personal data. The
// certifications and the photos of their cards are written in clear, whether the repository is private or public: keeping it
// private is the diver's choice (the interface warns at the connection). What stays on this computer is `residue`, kept by the
// main process for the document and put back when it is opened here: the profile (date of birth, emergency contact, blood
// group), the insurance, the medical certificates and the other documents, and the files joined to trips. A certification this
// device cannot open is written sealed, as it is, and comes back unchanged.
import { sortedJson } from './file-store.js';
import { fromBase64, toBase64 } from './secret-box.js';
import { LOGBOOK_DATA_FOLDERS } from './benthic-import.js';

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

// --- The git repository's `benthic` branch -------------------------------------------------------------------------------

/** The file names the branch takes (desktop/document.cjs has the same rule); a file with another name stays on this computer. */
const GIT_NAME = /^[a-z][a-z-]*\/[A-Za-z0-9._-]+\.json$/;
const CARD = /^certifications\/[^/]+\.json$/;
const PHOTO = /^certifications\/photos\/[^/]+\.json$/;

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
 * @param {Pairs} data a document's data
 * @param {import('./secret-box.js').SecretBox} box
 * @returns {Promise<{ files: Pairs, residue: Pairs }>} `files`: the whole content of the branch; `residue`: what stays on this computer
 */
export async function toGit(data, box) {
  /** @type {Pairs} */
  const files = [];
  const stored = new Map(data);
  /** The files that are in the branch, under their name or inside a card. */
  const there = new Set();
  for (const [path, text] of data) {
    if (path.startsWith('profile/') || path.startsWith('documents/') || !GIT_NAME.test(path)) continue;
    const card = CARD.test(path) ? parsed(text) : null;
    let content = null;
    try {
      if (card?.enc) content = await box.open(card.enc, { id: sealIdOf(card), format: card.format ?? 1 });
    } catch {
      // Sealed with another key: written as it is.
    }
    if (!card || !content) {
      files.push([path, text]);
      there.add(path);
      continue;
    }
    // An insurance, a medical certificate or another document: personal, it stays here.
    if (content.kind && content.kind !== 'certification') continue;
    const documents = [];
    for (const d of Array.isArray(content.documents) ? content.documents : []) {
      const sealed = parsed(stored.get(`documents/${d.hash}.json`));
      let bytes = null;
      try {
        if (sealed?.enc) bytes = await box.openBytes(sealed.enc, { id: sealIdOf(card), format: 1 });
      } catch {
        // Its reference stays in the card, and the sealed file stays here.
      }
      if (!bytes) {
        documents.push(d);
        continue;
      }
      const { hash, ...rest } = d;
      const photo = `certifications/photos/${path.slice('certifications/'.length, -'.json'.length)}-${documents.length + 1}.json`;
      documents.push({ ...rest, file: photo });
      files.push([photo, sortedJson({ format: 1, mime: d.mime ?? 'image/jpeg', data: toBase64(bytes) })]);
      there.add(`documents/${hash}.json`);
    }
    const { enc: _sealed, ...outside } = card;
    files.push([path, sortedJson({ ...outside, clear: { ...content, documents } })]);
    there.add(path);
  }
  return { files: inOrder(files), residue: data.filter(([path]) => !there.has(path) && !inFolders(path, SHARED_FOLDERS)) };
}

/**
 * @param {Pairs} files the files of the branch @param {Pairs} residue what this computer kept for the document
 * @param {import('./secret-box.js').SecretBox} box this device's: the certifications are sealed with it again
 * @returns {Promise<Pairs>} the document's data, as the store keeps it
 */
export async function fromGit(files, residue, box) {
  /** @type {Map<string, string>} */
  const out = new Map();
  const branch = new Map(files);
  for (const [path, text] of files) {
    if (PHOTO.test(path) || path.startsWith('profile/') || !(inFolders(path, LOGBOOK_DATA_FOLDERS) || inFolders(path, SHARED_FOLDERS))) continue;
    const card = CARD.test(path) ? parsed(text) : null;
    if (!card?.clear || typeof card.id !== 'string') {
      out.set(path, text);
      continue;
    }
    const documents = [];
    for (const d of Array.isArray(card.clear.documents) ? card.clear.documents : []) {
      const photo = typeof d.file === 'string' && PHOTO.test(d.file) ? parsed(branch.get(d.file)) : null;
      if (typeof photo?.data !== 'string') {
        documents.push(d);
        continue;
      }
      const sealed = await box.sealBytes(fromBase64(photo.data), { id: sealIdOf(card), format: 1 });
      const hash = await sha256Hex(fromBase64(sealed.ct));
      out.set(`documents/${hash}.json`, sortedJson({ format: 1, enc: sealed }));
      const { file: _file, ...rest } = d;
      documents.push({ ...rest, hash });
    }
    const { clear, ...outside } = card;
    out.set(path, sortedJson({ ...outside, enc: await box.seal({ ...clear, documents }, { id: sealIdOf(card), format: card.format ?? 1 }) }));
  }
  // What the branch says wins; this computer adds what the branch does not hold.
  for (const [path, text] of residue) if (inFolders(path, LOGBOOK_DATA_FOLDERS) && !out.has(path)) out.set(path, text);
  return inOrder([...out]);
}
