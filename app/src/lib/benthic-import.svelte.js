// @ts-check
// The `.benthic` import on screen (task 2026-11-23-360): the file picked and read (`openBenthicFile`), and the run with its
// progress state (`runBenthicImport`), shared by the first launch (an inline step) and the replace flow (an overlay mounted in
// App.svelte). The engine is lib/benthic-import.js; this file gives it the app's services and turns its progress into the
// steps of the screen. Nothing here changes data: the engine writes only when every step succeeded.
import { BenthicCore } from 'benthic-core';
import { services } from './profile.svelte.js';
import { loadProfile } from './profile.svelte.js';
import { loadInventory } from './inventory.svelte.js';
import { loadTrips } from './trips.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { BenthicImportError, importBenthic, importDiveFile, inspectBenthic, isBenthicFile, isBenthicName, isDiveFile, readDiveFile, addDiveFileData } from './benthic-import.js';
import { blobSource, bytesSource } from './zip-read.js';

/**
 * The largest picked file read into memory once. Each read of a picked file on Android goes back through its provider (Google
 * Drive, Files): about 2 s a read whatever its size, so a file of 6 MB with 44 entries took 2 min 30 s to verify and stage
 * on a Galaxy Tab (8 December 2026). An export without videos stays far below; a bigger file is read where it is.
 */
export const MEMORY_COPY_LIMIT = 128 * 1024 * 1024;

export { isBenthicFile, isBenthicName, isDiveFile };

/** The name the dive file's logbook is imported under: « Benthic-plongee-5-2014-04-02.ssrf ». @param {string} fileName */
const ssrfName = (fileName) => `${String(fileName || 'Benthic').replace(/\.benthic$/i, '')}.ssrf`;

/** The screens that read the store show the records and the photos a dive file added. @param {{ records: string[], media: number }} added */
async function showRecords({ records, media }) {
  if (media || records.some((p) => p.startsWith('media/'))) (await import('./dive-media.svelte.js')).refreshMedia();
  if (!records.length) return;
  await loadInventory().catch(() => {});
  signalAccountData('edit');
}

/**
 * One dive shared as a `.benthic` file (task 2026-12-08-556), added to the open logbook through the existing dive import
 * (« Importer un fichier »: its progress line, its merge of duplicates and sites); then its equipment records that this device
 * does not have. Never a replacement of the logbook.
 * @param {import('./benthic-import.js').Inspection} inspection
 * @param {string} fileName
 * @returns {Promise<{ dives: number, records: string[], media: number }>} the dives added
 */
export async function addDiveFile(inspection, fileName) {
  const { store, box } = services();
  const { importFile } = await import('./logbook.svelte.js');
  const result = await importDiveFile(inspection, { store, box, media: deviceMedia(), importLogbook: (bytes) => importFile(new File([/** @type {BlobPart} */ (bytes)], ssrfName(fileName))) });
  await showRecords(result);
  return result;
}

/**
 * The same for a dive file shared with the app (lib/shared-file.js), whose import is confirmed first: the file read and
 * verified now, its records written by `commit` once the dives were imported.
 * @param {import('./benthic-import.js').Inspection} inspection
 * @returns {Promise<{ logbook: Uint8Array, commit: () => Promise<void> }>}
 */
export async function readSharedDiveFile(inspection) {
  const { store, box } = services();
  const read = await readDiveFile(inspection, { box });
  return { logbook: read.logbook, commit: async () => showRecords(await addDiveFileData(inspection, read, { store, media: deviceMedia() })) };
}

/**
 * What the screens read. `phase` is the engine's; `active` while a run goes on.
 */
export const benthicRun = $state({
  active: false,
  /** Shown over the app (the replace flow); the first launch draws the same card inline. */
  overlay: false,
  fileName: '',
  exportedAt: '',
  /** @type {import('./benthic-import.js').Counts|null} */
  counts: null,
  /** @type {'verify'|'logbook'|'data'|'media'|'write'} */
  phase: 'verify',
  verifyFiles: 0,
  verifyTotal: 0,
  verified: false,
  /** `logbook`: the core is reading the dives, no share to show (an indeterminate bar). */
  reading: false,
  /** The share of the current phase, 0..1. */
  fraction: 0,
  done: 0,
  total: 0,
  cancelling: false,
  /** What the run brings besides the dives (task 2026-12-11-572: without Benthic+ neither). */
  withData: true,
  withMedia: true,
  /** @type {'groups'|'replace'|'add'} */
  mode: 'groups',
});

/** The run's abort controller. @type {AbortController|null} */
let controller = null;

/** « Annuler »: stops before anything is written (the engine ends with CANCELLED and nothing changed). */
export function cancelBenthicRun() {
  if (!benthicRun.active || benthicRun.phase === 'write') return;
  benthicRun.cancelling = true;
  controller?.abort();
}

/**
 * A `.benthic` file the diver picked, read for « Nouveau carnet » or the replace dialog: its end and its manifest. A file up to
 * MEMORY_COPY_LIMIT is first read into memory in one pass, and every later read (the checks, the logbook, the data) is made there.
 * @param {File} file
 * @returns {Promise<import('./benthic-import.js').Inspection>}
 * @throws {BenthicImportError}
 */
export async function openBenthicFile(file) {
  if (file.size <= MEMORY_COPY_LIMIT) return inspectBenthic(bytesSource(new Uint8Array(await file.arrayBuffer())));
  return inspectBenthic(blobSource(file));
}

/**
 * The same for a `.benthic` file already in the app's cache (opened from another app): read through the plugin, in pieces.
 * @param {import('./zip-read.js').ByteSource} source
 * @returns {Promise<import('./benthic-import.js').Inspection>}
 * @throws {BenthicImportError}
 */
export function openBenthicSource(source) {
  return inspectBenthic(source);
}

/**
 * The media hook of the device: the plugin's media folder (`mediaAdopt`, the dive media sync). `put` stages each original in the
 * cache in pieces, `finish` adopts them into the media folder under the hash of their content, `discard` deletes what was
 * staged. A plugin without `mediaAdopt` gives none: the originals are then verified and counted and not kept. The full export
 * carries the originals only, not the dives' reference files, so an adopted original is not attached to a dive; one dive shared
 * as a file carries its reference file too (`media/`), written by addDiveFileData.
 * @returns {import('./benthic-import.js').MediaDeps|undefined}
 */
export function deviceMedia() {
  const core = /** @type {any} */ (BenthicCore);
  if (typeof core.mediaAdopt !== 'function') return undefined;
  /** @type {string[]} */
  const staged = [];
  return {
    async put(name, chunks) {
      const { toBase64 } = await import('./zip-fit.js');
      let path = '';
      for await (const chunk of chunks) {
        const data = toBase64(chunk);
        ({ path } = path ? await core.stageImport({ path, data, append: true }) : await core.stageImport({ name, data }));
      }
      if (path) staged.push(path);
      return { undo: async () => {} };
    },
    async finish() {
      for (const path of staged.splice(0)) await core.mediaAdopt({ path });
    },
    async discard() {
      for (const path of staged.splice(0)) await core.discardImport({ path }).catch(() => {});
    },
  };
}

/**
 * Runs the import with the app's services and the screen's state.
 * @param {import('./benthic-import.js').Inspection} inspection
 * @param {{
 *   fileName: string,
 *   overlay?: boolean,
 *   applyLogbook: (logbook: { path: string, dives: number }|null) => Promise<unknown>,
 *   logbookOnly?: boolean,
 *   mode?: 'groups'|'replace'|'add',
 *   withMedia?: boolean,
 * }} options `logbookOnly`, `mode`, `withMedia`: as importBenthic takes them; `applyLogbook` is the existing path that makes the logbook (the new device logbook, `replaceDeviceLogbook`, or the merge of « Ajouter »)
 * @returns {Promise<{ dives: number, nothingNew: boolean, files: number, skipped: number }>}
 * @throws {BenthicImportError} INCOMPLETE, CANCELLED, BAD_LOGBOOK, TOO_NEW, FAILED: nothing was changed
 */
export async function runBenthicImport(inspection, { fileName, overlay = false, applyLogbook, logbookOnly = false, mode = 'groups', withMedia = true }) {
  if (benthicRun.active) throw new BenthicImportError('FAILED');
  controller = new AbortController();
  Object.assign(benthicRun, {
    active: true,
    overlay,
    fileName,
    exportedAt: inspection.exportedAt,
    counts: inspection.counts,
    phase: 'verify',
    verifyFiles: 0,
    verifyTotal: inspection.files.length,
    verified: false,
    reading: false,
    fraction: 0,
    done: 0,
    total: 0,
    cancelling: false,
    withData: !logbookOnly,
    withMedia,
    mode,
  });
  const { store, box } = services();
  try {
    const result = await importBenthic(
      inspection,
      { core: BenthicCore, store, box, applyLogbook, media: deviceMedia() },
      {
        signal: controller.signal,
        logbookOnly,
        mode,
        withMedia,
        onProgress: (p) => {
          if (p.phase !== benthicRun.phase) {
            if (benthicRun.phase === 'verify') benthicRun.verified = true;
            benthicRun.phase = p.phase;
          }
          benthicRun.reading = !!p.reading;
          benthicRun.done = p.done;
          benthicRun.total = p.total;
          benthicRun.fraction = p.total > 0 ? Math.min(1, p.done / p.total) : 0;
          if (p.phase === 'verify') benthicRun.verifyFiles = p.files;
        },
      },
    );
    benthicRun.verified = true;
    // The screens that read the store show what came in.
    if (!logbookOnly) {
      await Promise.all([loadInventory(), loadProfile(), loadTrips()]).catch(() => {});
      signalAccountData('edit');
    }
    return result;
  } finally {
    benthicRun.active = false;
    benthicRun.overlay = false;
    benthicRun.cancelling = false;
    controller = null;
  }
}
