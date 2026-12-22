// @ts-check
// The logbook document of Benthic Desktop, the renderer's half (task 2026-12-14-596; docs/architecture.md, section 10). The main
// process (desktop/document.cjs) holds the places, the passwords and the last saved version; here the content is built for a save
// and read for an opening, and the Benthic data of the store follows the document. Pure: the app's services are given by
// lib/desktop-document.svelte.js, and the tests give their own.
//
// The content of a file or of a WebDAV server is the full export with the photos and videos (lib/full-export.js), built from the
// version pinned at the start of the save, never from the store while the diver goes on editing. The content of a git repository is
// the logbook's branch, written by the main process, and the files of lib/desktop-document-data.js on the `benthic` branch.
import { createFileStore, memoryBackend, sortedJson } from './file-store.js';
import { createProfile } from './profile.js';
import { createTripStore } from './trip-store.js';
import { buildExport } from './full-export.js';
import { BenthicImportError, inspectBenthic, isDiveFile, stageData, stageEntry, verifyBenthic } from './benthic-import.js';
import { readChunks } from './staged-file.js';
import { entryChunks, stagedSource } from './zip-read.js';
import { MEDIA_EXTENSIONS, itemsOf } from './dive-media.js';
import { planBenthicIds } from './dive-id.js';
import { documentData, forgetAccountSync, fromGit, snapshotOf, toGit, writeSnapshot } from './desktop-document-data.js';

/**
 * Why an operation did not happen. Nothing changed: neither the document at its place nor the logbook of this computer.
 *   From the main process: UNSAVED (the open document has changes: save, or ask again with `discard`), NO_PLACE (the first save asks where),
 *   CONFLICT (`reason`: `changed`, `exists`, `pending`; `modified`: the other version's date), CREDENTIALS_NEEDED, BAD_CREDENTIALS, DENIED,
 *   BAD_ADDRESS, INSECURE_ADDRESS, BAD_BRANCH, NETWORK, SERVER, NOT_FOUND, NOT_A_LOGBOOK, NOT_READABLE, NOT_WRITABLE, DISK_FULL, BUSY,
 *   WRITE_FAILED, TOO_BIG (a file over the git host's limit), BAD_LOGBOOK, NO_VERSION, UNSENT, NO_DOCUMENT, NOT_AVAILABLE, NO_REPOSITORY, UNKNOWN_COMMIT, FAILED.
 *   From here: NOT_BENTHIC, INCOMPLETE (a damaged file), TOO_NEW, CANCELLED, NOT_SAVED_LOCALLY (the last edit could not be written).
 */
export class DocumentError extends Error {
  /** @param {string} code @param {{ reason?: string, modified?: string, cause?: unknown }} [more] */
  constructor(code, { reason = '', modified = '', cause } = {}) {
    super(code);
    this.code = code;
    this.reason = reason;
    this.modified = modified;
    this.cause = cause;
  }
}

/** @param {unknown} e @returns {DocumentError} */
function toDocumentError(e) {
  if (e instanceof DocumentError) return e;
  const error = /** @type {any} */ (e);
  if (error instanceof BenthicImportError) return new DocumentError(error.code, { cause: e });
  if (error?.name === 'AbortError') return new DocumentError('CANCELLED');
  if (/ENOSPC/.test(String(error?.message))) return new DocumentError('DISK_FULL', { cause: e });
  return new DocumentError(typeof error?.code === 'string' && /^[A-Z_]+$/.test(error.code) ? error.code : 'FAILED', { cause: e });
}

/** @template T @param {() => Promise<T>} work @returns {Promise<T>} */
async function coded(work) {
  try {
    return await work();
  } catch (e) {
    throw toDocumentError(e);
  }
}

/**
 * @typedef {Object} DocumentDeps
 * @property {(op: string, options?: any) => Promise<any>} main one operation of desktop/document.cjs; rejects with a DocumentError
 * @property {import('./file-store.js').FileStore} store the Benthic data of the app
 * @property {import('./secret-box.js').SecretBox} box
 * @property {import('./staged-file.js').StagedCore} core the plugin's staged files
 * @property {(name: string) => Promise<import('./full-export.js').SinkFile>} openFile where the archive is written (desktopSink)
 * @property {(path: string) => Promise<unknown>} removeFile deletes a file `openFile` wrote
 * @property {{ stat: (hash: string) => Promise<{ exists: boolean, size: number }>, read: (hash: string, mime: string) => AsyncIterable<Uint8Array>, keep: () => import('./benthic-import.js').MediaDeps }} media
 *   the photos and videos of this computer, by the hash of their content
 * @property {(listener: (p: DocumentProgress) => void) => () => void} [onTransfer] what the main process sends or receives; returns what stops it
 * @property {() => Promise<unknown>} flush writes the edits that wait (the logbook's save of each edit)
 * @property {string} appVersion
 * @property {() => Date} [now]
 */

/** @typedef {{ phase: string, done: number, total: number }} DocumentProgress bytes, when the phase knows them */
/** @typedef {import('./desktop-document-data.js').Pairs} Pairs */

/** @param {DocumentDeps} deps */
export function createDesktopDocument(deps) {
  const { main, store, box, core, media } = deps;

  // --- The content of a save ---

  /** The photos and videos the data names, each once, with their thumbnails. @param {import('./file-store.js').FileStore} from @returns {Promise<import('./full-export.js').MediaItem[]>} */
  async function mediaOf(from) {
    /** @type {Map<string, { mime: string, ext: string, size: number }>} */
    const wanted = new Map();
    for (const file of await from.readAll('media/')) {
      for (const item of itemsOf(file)) {
        if (!wanted.has(item.hash)) wanted.set(item.hash, { mime: item.mime, ext: MEDIA_EXTENSIONS[item.mime] ?? 'bin', size: Number(item.size) || 0 });
        if (item.thumb && !wanted.has(item.thumb)) wanted.set(item.thumb, { mime: 'image/jpeg', ext: 'jpg', size: 0 });
      }
    }
    const out = [];
    for (const [hash, { mime, ext, size }] of wanted) {
      const here = await media.stat(hash);
      out.push({ name: `${hash}.${ext}`, size: here.exists ? here.size : size, onDevice: here.exists, ...(here.exists ? { open: () => media.read(hash, mime) } : {}) });
    }
    return out;
  }

  /**
   * The .benthic file of a pinned version. @param {Pairs} data @param {any} logbook what `saveLogbook` answered
   * @param {{ onProgress?: (p: DocumentProgress) => void, signal?: AbortSignal }} options
   */
  async function buildArchive(data, logbook, { onProgress, signal }) {
    const backend = memoryBackend();
    await backend.apply(data, []);
    const version = createFileStore(backend);
    return buildExport(
      { withMedia: true, fileName: 'document.benthic', signal, onProgress: (p) => onProgress?.({ phase: p.phase, done: p.doneBytes, total: p.totalBytes }) },
      {
        store: version,
        profile: createProfile(version, box, { now: deps.now }),
        trips: createTripStore(version, box, { now: deps.now }),
        appVersion: deps.appVersion,
        now: deps.now,
        logbook: {
          diveCount: async () => logbook.dives,
          siteCount: async () => logbook.sites,
          open: async () => ({
            size: logbook.compressedSize,
            chunks: () => readChunks(core, logbook.path, logbook.compressedSize),
            deflated: { size: logbook.size, crc32: logbook.crc32, sha256: logbook.sha256 },
            dispose: async () => {},
          }),
        },
        settings: null,
        media: () => mediaOf(version),
        openFile: deps.openFile,
        keepSealed: true,
      },
    );
  }

  // --- The content of an opening ---

  /** The photos and videos of an archive, kept in this computer's media folder. @param {import('./benthic-import.js').Inspection} inspection @param {{ check: () => void, onProgress?: (p: DocumentProgress) => void }} o */
  async function bringMedia(inspection, { check, onProgress }) {
    const files = inspection.files.filter((f) => f.path.startsWith('dive-media/') && !f.path.includes('..') && f.size > 0);
    if (!files.length) return;
    const total = inspection.counts.mediaBytes;
    let done = 0;
    const keeper = media.keep();
    try {
      for (const f of files) {
        const entry = /** @type {import('./zip-read.js').ZipEntry} */ (inspection.entries.get(f.path));
        const chunks = (async function* () {
          for await (const chunk of entryChunks(inspection.source, entry)) {
            check();
            done += chunk.length;
            onProgress?.({ phase: 'media', done, total });
            yield chunk;
          }
        })();
        await keeper.put(f.path.slice('dive-media/'.length), chunks, entry.size);
      }
      // Kept under the hash of their content: what the open logbook has is never written over.
      await keeper.finish();
    } catch (e) {
      await keeper.discard().catch(() => {});
      throw e;
    }
  }

  // --- One change of the open document ---

  async function flush() {
    try {
      await deps.flush();
    } catch (e) {
      // A read-only logbook has no edit to write, and neither has a window where no logbook is loaded.
      const text = `${/** @type {any} */ (e)?.code ?? ''} ${/** @type {any} */ (e)?.message ?? ''}`;
      if (!/READ_ONLY|NO_LOG\b/.test(text)) throw new DocumentError('NOT_SAVED_LOCALLY', { cause: e });
    }
  }

  /** The document that leaves: its print, and its data when the main process must set it aside. */
  async function leaving() {
    await flush();
    const now = await snapshotOf(store);
    const { document } = await main('state');
    return { print: now.print, ...(document?.adopted ? { data: now.data } : {}) };
  }

  /** The data the main process recorded for the change goes into the store, then the change is done and the window starts again. */
  async function finishChange() {
    const change = await main('data');
    if (change) await writeSnapshot(store, change.data);
    if (change?.leaves) await forgetAccountSync(store);
    return main('applied');
  }

  /**
   * One operation of the main process that moves a whole file: its progress, and the diver's « Annuler ».
   * @param {string} op @param {any} options @param {{ onProgress?: (p: DocumentProgress) => void, signal?: AbortSignal }} o
   */
  async function transfer(op, options, { onProgress, signal }) {
    if (signal?.aborted) throw new DocumentError('CANCELLED');
    const cancel = () => void main('cancel').catch(() => {});
    signal?.addEventListener('abort', cancel, { once: true });
    const stop = onProgress ? deps.onTransfer?.(onProgress) : undefined;
    try {
      return await main(op, options);
    } finally {
      stop?.();
      signal?.removeEventListener('abort', cancel);
    }
  }

  /** Whether the data holds what only its owner should read: the profile, the certifications, the documents. @param {Pairs} data */
  const isPersonal = (data) => data.some(([p]) => /^(profile|certifications|documents)\//.test(p));

  const api = {
    /** The document, the recent ones, and whether it has unsaved changes (the dot). */
    status: () =>
      coded(async () => {
        const s = await main('state');
        const modified = !!s.document && (s.document.divesModified || !!s.document.renamed || (await snapshotOf(store)).print !== s.document.data);
        return { ...s, modified };
      }),

    /**
     * The start of the window, before the logbook is loaded: makes the buyer's logbook a document the first time, finishes an interrupted
     * change, opens again a document saved elsewhere since (`restarting`: the window starts again), and says what is left to ask:
     *   ready        the logbook can be loaded (`offline`, `code`: its git server did not answer)
     *   recover      the app stopped with unsaved changes: `recover` or `ignore`
     *   unreachable  the file or the server does not answer (`code`): `close`, then the start screen
     *   closed       no logbook: the start screen
     * @param {{ name: string }} o the name the logbook of this computer has in the app (« Mon carnet »)
     * @returns {Promise<{ action: 'ready'|'recover'|'unreachable'|'closed'|'restarting', code?: string, offline?: boolean, state: any }>}
     */
    start: ({ name }) =>
      coded(async () => {
        const { print } = await snapshotOf(store);
        if (!(await main('state')).active) await main('adopt', { name, print });
        const found = await main('start', { print });
        if (found.action === 'apply') return { action: 'restarting', state: await finishChange() };
        if (found.action !== 'changed') return found;
        try {
          return { action: 'restarting', state: await api.open({ id: found.state.document.id }) };
        } catch (e) {
          // The other version is damaged or stopped answering: the one of this computer stays, whole.
          return { action: 'unreachable', code: /** @type {DocumentError} */ (e).code, state: found.state };
        }
      }),

    /**
     * « Enregistrer », « Enregistrer sous… » (`choice`), « Remplacer quand même » (`replace`).
     * @param {{ choice?: string, replace?: boolean, onProgress?: (p: DocumentProgress) => void, signal?: AbortSignal, confirmPersonal?: () => Promise<boolean> }} [o]
     *   `confirmPersonal`: asked before the first file that holds the personal data in clear; false: CANCELLED
     * @returns {Promise<any>} the state; `accessKept: false`: the password will be asked again at the next start; `missingMedia`: the photos and
     *   videos the logbook names that this computer does not have, left out of the file
     */
    save: ({ choice, replace = false, onProgress, signal, confirmPersonal } = {}) =>
      coded(async () => {
        await flush();
        const { data, print } = await snapshotOf(store);
        const { token, kind, firstFile } = await main('saveBegin', { choice, replace });
        /** @type {{ path: string }|null} */
        let archive = null;
        try {
          if (kind === 'git') {
            const { files, residue } = await toGit(data, box);
            onProgress?.({ phase: 'send', done: 0, total: 0 });
            return { ...(await main('saveCommit', { token, files, residue, data, print })), missingMedia: 0 };
          }
          if (firstFile && confirmPersonal && isPersonal(data) && !(await confirmPersonal())) throw new DocumentError('CANCELLED');
          onProgress?.({ phase: 'prepare', done: 0, total: 0 });
          const logbook = await main('saveLogbook', { token });
          const { file, skipped } = await buildArchive(data, logbook, { onProgress, signal });
          archive = file;
          if (signal?.aborted) throw new DocumentError('CANCELLED');
          onProgress?.({ phase: 'send', done: 0, total: 0 });
          return { ...(await transfer('saveCommit', { token, file: file.path, data, print }, { onProgress, signal })), missingMedia: skipped.length };
        } catch (e) {
          await main('saveCancel', { token }).catch(() => {});
          throw e;
        } finally {
          if (archive) await deps.removeFile(archive.path).catch(() => {});
        }
      }),

    /**
     * Opens a document in place of the open one: a file or a connection just chosen (`choice`), or one of the list (`id`). `discard`: the unsaved
     * changes of the open one are given up. The window starts again at the end.
     * @param {{ choice?: string, id?: string, prefer?: 'mine'|'theirs', discard?: boolean, onProgress?: (p: DocumentProgress) => void, signal?: AbortSignal }} o
     */
    open: ({ choice, id, prefer, discard = false, onProgress, signal }) =>
      coded(async () => {
        const check = () => {
          if (signal?.aborted) throw new DocumentError('CANCELLED');
        };
        onProgress?.({ phase: 'fetch', done: 0, total: 0 });
        const from = await transfer('openBegin', { choice, id, prefer }, { onProgress, signal });
        /** @type {string|null} */
        let logbook = null;
        try {
          /** @type {Pairs} */
          let data;
          if (from.kind === 'other') {
            // The logbook of another app: its dives and sites, and no Benthic data.
            logbook = from.path;
            data = [];
          } else if (from.kind === 'git') data = await fromGit(from.files, from.residue, box);
          else {
            const inspection = await inspectBenthic(stagedSource(core, from.path, from.size));
            if (isDiveFile(inspection)) throw new DocumentError('NOT_A_LOGBOOK');
            await verifyBenthic(inspection, { signal, onProgress: (p) => onProgress?.({ phase: 'verify', done: p.bytes, total: inspection.counts.bytes }) });
            const entry = inspection.entries.get('logbook/logbook.ssrf');
            if (entry) logbook = (await stageEntry(core, inspection.source, entry, 'logbook.ssrf', undefined, signal)).path;
            const read = await stageData(inspection, { box, now: deps.now, document: true }, { signal });
            data = read.writes.filter(([, value]) => value != null).map(([p, value]) => [p, sortedJson(value)]);
            await bringMedia(inspection, { check, onProgress });
          }
          check();
          onProgress?.({ phase: 'build', done: 0, total: 0 });
          const { audit } = await main('openBuild', { token: from.token, logbook });
          check();
          // From here the opening cannot be cancelled.
          await main('openCommit', { token: from.token, assignments: planBenthicIds(audit), ...(await documentData(data)), current: await leaving(), discard });
        } catch (e) {
          await main('openCancel', { token: from.token }).catch(() => {});
          throw e;
        } finally {
          if (logbook && from.kind !== 'other') await core.discardImport({ path: logbook }).catch(() => {});
        }
        return finishChange();
      }),

    /** « Nouveau carnet ». @param {{ name: string, discard?: boolean }} o */
    create: ({ name, discard = false }) =>
      coded(async () => {
        await main('create', { name, discard, ...(await leaving()) });
        return finishChange();
      }),

    /** « Fermer le carnet ». A logbook of before the documents that was never saved is set aside in the app's folder, with its data. @param {{ discard?: boolean }} [o] */
    close: ({ discard = false } = {}) =>
      coded(async () => {
        await main('close', { discard, ...(await leaving()) });
        return finishChange();
      }),

    /** « Récupérer »: the unsaved changes stay. */
    recover: () => coded(() => main('recover')),

    /** « Ignorer »: back to the last saved version. Also « Ne pas enregistrer » when the app quits. */
    ignore: () =>
      coded(async () => {
        await flush();
        await main('ignore');
        return finishChange();
      }),

    /** The window closes with nothing unsaved. */
    end: () =>
      coded(async () => {
        await flush();
        return main('end', { print: (await snapshotOf(store)).print });
      }),

    // --- Benthic+ (task 2026-12-14-598; lib/document-transfer.js has the order) ---

    /** Writes the edits that wait: what is sent is the logbook as it is on screen. */
    flush: () => coded(flush),
    /** The diver's answer, remembered before the account is touched. @param {{ keep: boolean, replace?: boolean }} o */
    transferBegin: (o) => coded(() => main('transferBegin', o)),
    /** The document stays the logbook of this computer for now; the window starts again. */
    transferStop: () => coded(() => main('transferStop')),
    /** The logbook is the account's from here; the window starts again. `keep`: the Benthic data stays, and joins the account's at the first sync. @param {{ keep: boolean }} o */
    leave: ({ keep }) =>
      coded(async () => {
        // What the account gets is not the history of this computer's store.
        await forgetAccountSync(store);
        const now = await snapshotOf(store);
        const change = await main('leave', keep ? {} : { print: now.print, data: now.data });
        return change ? finishChange() : null;
      }),

    // Where a document is, or goes: the main process asks, checks and remembers (desktop/document.cjs `ops`).
    /** @param {{ name?: string }} [o] @returns {Promise<{ canceled: boolean, choice?: string, place?: any, exists?: boolean }>} */
    chooseSave: (o = {}) => coded(() => main('chooseSave', o)),
    /** @param {{ filter?: string }} [o] @returns {Promise<{ canceled: boolean, choice?: string, place?: any }>} */
    chooseOpen: (o = {}) => coded(() => main('chooseOpen', o)),
    /** @param {{ url: string, username?: string, token: string, write?: boolean }} o @returns {Promise<{ choice: string, visibility: 'public'|'private'|'unknown', branches: string[], defaultBranch: string, empty: boolean }>} */
    checkGit: (o) => coded(() => main('checkGit', o)),
    /** @param {{ server: string, username: string, password: string }} o @returns {Promise<{ choice: string, host: string, username: string }>} */
    checkWebdav: (o) => coded(() => main('checkWebdav', o)),
    /** @param {{ choice: string, folder?: string }} o @returns {Promise<{ folders: string[], files: { name: string, size: number, modified: string }[] }>} */
    listFolder: (o) => coded(() => main('listFolder', o)),
    /** @param {{ choice: string, branch?: string, folder?: string, fileName?: string }} o @returns {Promise<{ choice: string, place: any, exists: boolean }>} */
    target: (o) => coded(() => main('target', o)),
    /** @param {{ id: string, secret: string, username?: string }} o @returns {Promise<{ kept: boolean }>} */
    credentials: (o) => coded(() => main('credentials', o)),
    /** @param {{ id: string }} o */
    forget: (o) => coded(() => main('forget', o)),

    /** The versions of a git document, as lib/backup-history.js reads them (`listVersions(document)`). @param {string} action @param {string[]} [args] */
    history: (action, args = []) => coded(() => main('history', { action, args })),
    /** The dives of an earlier version come back, as an unsaved change; the window starts again. @param {string} commit @param {string} [dir] one dive only: its folder in that version */
    restoreVersion: (commit, dir) =>
      coded(async () => {
        await flush();
        return main('restoreVersion', { commit, ...(dir ? { dir } : {}) });
      }),
    /**
     * « Renommer le carnet » (task 2026-12-16-611): a file, here or on a WebDAV server, is renamed with it (EXISTS: one of that name is
     * there); a git repository keeps the name with its next save. `check`: only whether the file's new name is free.
     * @param {{ name: string, check?: boolean }} o
     */
    rename: (o) => coded(() => main('rename', o)),
    /** The print of the Benthic data now, read only when the store changed (`state().document.data` is the saved one). */
    print: () => coded(async () => (await snapshotOf(store)).print),
  };
  return api;
}

/** @typedef {ReturnType<typeof createDesktopDocument>} DesktopDocument */
