// @ts-check
// The divelogs.de import of the release edition's first launch (task 2026-11-15-218), as two pure
// functions over the plugin's calls: the check of the credentials (the form's button), then the
// download and the read-only count (the progress screen). The dives go into the new logbook once the
// diver has chosen where to keep it, or into the open logbook (`addDownloadToLogbook`, the empty
// logbook's « Télécharger depuis divelogs.de »). The credentials are only passed to the calls and never kept.

/**
 * @typedef {{
 *   check: (o: { user: string, password: string }) => Promise<{ dives: number }>,
 *   download: (o: { user: string, password: string }) => Promise<{ dives: number, path: string }>,
 *   count: (o: { path: string }) => Promise<{ dives: number }>,
 *   discard: (o: { path: string }) => Promise<unknown>,
 * }} DivelogsCalls
 */

/**
 * « Importer »: divelogs.de checks the user name and the password.
 * @param {DivelogsCalls} calls
 * @param {{ user: string, password: string }} credentials
 * @returns {Promise<number>} the dives of the account
 * @throws {Error} the plugin's error (LOGIN_FAILED, NETWORK…)
 */
export async function checkDivelogs(calls, credentials) {
  return (await calls.check({ user: credentials.user.trim(), password: credentials.password })).dives;
}

/**
 * The download in one request (calls without `list`): the download, then the read-only count. The core reports no
 * progress inside the download, so `report` gets the phase changes: `download` (done 0 of total), `read` (done = total).
 * @param {DivelogsCalls} calls
 * @param {{ user: string, password: string }} credentials
 * @param {number} total the dives of the account (from the check)
 * @param {(state: { phase: 'download'|'read', done: number, total: number }) => void} report
 * @param {() => boolean} cancelled true once « Annuler » was pressed
 * @returns {Promise<{ path: string, dives: number }|null>} null when cancelled (nothing is kept)
 * @throws {Error} `NO_DIVES` or the plugin's error; the downloaded file is discarded first
 */
export async function downloadDivelogs(calls, credentials, total, report, cancelled) {
  report({ phase: 'download', done: 0, total });
  const downloaded = await calls.download({ user: credentials.user.trim(), password: credentials.password });
  if (cancelled()) {
    if (downloaded.path) await calls.discard({ path: downloaded.path }).catch(() => {});
    return null;
  }
  report({ phase: 'read', done: downloaded.dives, total: downloaded.dives });
  let dives = 0;
  try {
    dives = downloaded.path ? (await calls.count({ path: downloaded.path })).dives : 0;
  } catch (e) {
    await calls.discard({ path: downloaded.path }).catch(() => {});
    throw e;
  }
  if (!dives) {
    if (downloaded.path) await calls.discard({ path: downloaded.path }).catch(() => {});
    throw new Error('NO_DIVES');
  }
  if (cancelled()) {
    await calls.discard({ path: downloaded.path }).catch(() => {});
    return null;
  }
  return { path: downloaded.path, dives };
}

/** How many dives one request of the resumable download asks for. */
export const DOWNLOAD_BATCH = 25;

/**
 * What a resumable divelogs.de download keeps between an interruption and « Reprendre ».
 * @typedef {{ pending: string[]|null, parts: string[], done: number, total: number }} DownloadProgress
 * `pending`: the ids of the dives not downloaded yet (null before the list was read); `parts`: the files kept.
 */

/** @returns {DownloadProgress} */
export function newDownloadProgress() {
  return { pending: null, parts: [], done: 0, total: 0 };
}

/**
 * Whether the calls can download by ids (`list`, the ids `divelogsCheck` gives, and `downloadIds`, `divelogsDownload`
 * with `ids`): without them the download is one request, with no progress inside it, and a lost connection keeps nothing.
 * @param {any} calls
 */
export function canResume(calls) {
  return typeof calls.list === 'function' && typeof calls.downloadIds === 'function';
}

/**
 * The share of the read step's bar (0..1) the count of the files has reached. Into the open logbook (the empty logbook's
 * « Télécharger depuis divelogs.de »), the same step then imports the files: the count takes the first `READ_COUNT_SHARE`,
 * the import the rest up to `READ_IMPORT_END` (the save after it ends the step).
 * @param {'count'|'import'} stage
 * @param {number} fraction 0..1 within the stage
 * @param {boolean} intoOpen
 */
export function readFraction(stage, fraction, intoOpen) {
  const f = Math.min(1, Math.max(0, fraction || 0));
  if (!intoOpen) return stage === 'count' ? f : 1;
  return stage === 'count' ? READ_COUNT_SHARE * f : READ_COUNT_SHARE + (READ_IMPORT_END - READ_COUNT_SHARE) * f;
}
export const READ_COUNT_SHARE = 0.3;
export const READ_IMPORT_END = 0.95;

/**
 * The resumable download: the list of the account's dives, then batches of `DOWNLOAD_BATCH` ids, each one
 * kept as a file as soon as it arrives. The download step counts the dives batch by batch; the read step counts the
 * files read (`read`, 0..1). An error leaves `progress` as it is (the batches received stay in
 * `parts`, the others in `pending`): calling it again with the same `progress` downloads only what is missing.
 * @param {{
 *   list: (o: { user: string, password: string }) => Promise<{ ids: string[] }>,
 *   downloadIds: (o: { user: string, password: string, ids: string[] }) => Promise<{ dives: number, path: string }>,
 *   count: (o: { path: string }) => Promise<{ dives: number }>,
 *   discard: (o: { path: string }) => Promise<unknown>,
 * }} calls
 * @param {{ user: string, password: string }} credentials
 * @param {DownloadProgress} progress changed in place
 * @param {(state: { phase: 'download'|'read', done: number, total: number, read?: number }) => void} report
 * @param {() => boolean} cancelled
 * @returns {Promise<{ path: string, paths: string[], dives: number }|null>} null when cancelled (the parts are discarded)
 * @throws {Error} the plugin's error, with `progress` kept (`NO_DIVES`: the parts are discarded)
 */
export async function downloadDivelogsResumable(calls, credentials, progress, report, cancelled) {
  const auth = { user: credentials.user.trim(), password: credentials.password };
  if (!progress.pending) {
    const listed = (await calls.list(auth)).ids;
    progress.pending = [...listed];
    progress.total = listed.length;
    progress.done = 0;
  }
  report({ phase: 'download', done: progress.done, total: progress.total });
  while (progress.pending.length) {
    if (cancelled()) return discardParts(calls, progress);
    const ids = progress.pending.slice(0, DOWNLOAD_BATCH);
    const part = await calls.downloadIds({ ...auth, ids });
    if (part.path) progress.parts.push(part.path);
    progress.pending = progress.pending.slice(ids.length);
    progress.done += ids.length;
    report({ phase: 'download', done: progress.done, total: progress.total });
  }
  if (cancelled()) return discardParts(calls, progress);
  report({ phase: 'read', done: progress.total, total: progress.total, read: 0 });
  let dives = 0;
  try {
    for (let i = 0; i < progress.parts.length; i++) {
      dives += (await calls.count({ path: progress.parts[i] })).dives;
      report({ phase: 'read', done: progress.total, total: progress.total, read: (i + 1) / progress.parts.length });
    }
  } catch (e) {
    await discardParts(calls, progress);
    throw e;
  }
  if (!dives) {
    await discardParts(calls, progress);
    throw new Error('NO_DIVES');
  }
  return { path: progress.parts[0], paths: [...progress.parts], dives };
}

/**
 * @param {{ discard: (o: { path: string }) => Promise<unknown> }} calls
 * @param {DownloadProgress} progress
 * @returns {Promise<null>}
 */
export async function discardParts(calls, progress) {
  for (const path of progress.parts) await calls.discard({ path }).catch(() => {});
  progress.parts = [];
  progress.pending = null;
  progress.done = 0;
  progress.total = 0;
  return null;
}

/**
 * The plugin's error as the progress screen takes it: a lost connection after part of the dives came in is an
 * interruption (« Reprendre »); anything else, or a loss before the first dive, goes back to the form.
 * @param {string} code
 * @param {number} done the dives already downloaded
 * @returns {'interrupted'|'form'}
 */
export function failureKind(code, done) {
  return (code === 'NETWORK' || code === 'NETWORK_LOST') && done > 0 ? 'interrupted' : 'form';
}

/**
 * « Télécharger depuis divelogs.de » of the empty logbook (12 December 2026): the files downloaded go into the open logbook,
 * one import each (one undoable step each; the core deletes a file once it has read it). A file with nothing new in it is
 * skipped, not a failure. On a failure the files not imported yet are discarded and the error goes on; the dives already
 * added stay (they are undoable).
 * @param {{ import: (path: string) => Promise<number>, discard: (o: { path: string }) => Promise<unknown> }} calls
 *   `import` adds one file to the open logbook and gives the number of dives added
 * @param {{ path: string, paths?: string[] }} read what the progress screen read
 * @param {(e: unknown) => string} code the error's code (lib/account.js errorCode)
 * @param {(done: number, total: number) => void} [progress] the files done (imported or skipped) of all: the read step's bar
 * @returns {Promise<{ added: number, steps: number }>} the dives added, and the undoable steps they took
 */
export async function addDownloadToLogbook(calls, read, code, progress = () => {}) {
  const paths = read.paths?.length ? read.paths : [read.path];
  let added = 0;
  let steps = 0;
  for (let i = 0; i < paths.length; i++) {
    try {
      added += await calls.import(paths[i]);
      steps++;
    } catch (e) {
      if (!code(e).startsWith('NO_NEW_DIVES')) {
        for (const rest of paths.slice(i + 1)) await calls.discard({ path: rest }).catch(() => {});
        throw e;
      }
    }
    progress(i + 1, paths.length);
  }
  return { added, steps };
}
