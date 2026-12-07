// @ts-check
// The steps of the first download of a Benthic+ logbook (components/FirstLaunchServer.svelte, « Téléchargement du
// carnet »), from the messages of the core's git work ("syncProgress" events).
//
// What the core says while it clones (third_party/subsurface/core/git-access.cpp, transfer_progress_cb): « Transfer
// from storage (n/t) », where n is not a number of dives or objects but a score: 60 × received objects / all objects,
// plus, once every object is there, 20 × resolved deltas / all deltas. t is 60 while the objects come, 80 once the
// deltas are counted. After that the clone checks the files out and the core reads every dive (« Load dives from local
// cache », « Successfully opened dive data »), then the logbook's list is sent to the app: none of that says how far
// it is, and with a large logbook it is most of the wait (7 December 2026: « 80 sur 80 » stood still until the end).
//
// So the download step follows only the objects received from the network (n / 60, a percentage); once they are all
// there, the download is done and the copy on the device runs, without a measure (an indeterminate bar), until the
// logbook is ready. Nothing goes back.

/** The part of Subsurface's transfer score that counts the received objects (the rest, 20, counts the deltas). */
export const OBJECTS_SCORE = 60;

/**
 * `listing`: the repository is looked at, nothing received yet; `download`: objects are received (`received`, 0 to 1);
 * `copy`: everything is received, the device writes and reads the logbook; `done`: the logbook is ready.
 * @typedef {{ step: 'listing'|'download'|'copy'|'done', received: number }} ServerDownloadProgress
 */

/** @type {ServerDownloadProgress} */
export const DOWNLOAD_START = Object.freeze({ step: 'listing', received: 0 });

const ORDER = ['listing', 'download', 'copy', 'done'];

/**
 * The progress after a message of the core; an unknown message keeps it.
 * @param {ServerDownloadProgress} previous
 * @param {string} message
 * @returns {ServerDownloadProgress}
 */
export function serverDownloadProgress(previous, message) {
  const at = ORDER.indexOf(previous.step);
  const transfer = /^Transfer from storage \((\d+)\/(\d+)\)/.exec(String(message ?? ''));
  if (transfer) {
    const n = Number(transfer[1]);
    const total = Number(transfer[2]);
    if (!(total > 0)) return previous;
    // Every object is received (60 of 60, or the deltas counted): what is left is local work.
    if (n >= OBJECTS_SCORE || total > OBJECTS_SCORE) return at < 2 ? { step: 'copy', received: 1 } : previous;
    if (at > 1) return previous;
    return { step: 'download', received: Math.max(previous.received, Math.min(1, n / OBJECTS_SCORE)) };
  }
  if (/^(Load dives from local cache|Successfully opened dive data)/.test(String(message ?? ''))) {
    return at < 2 ? { step: 'copy', received: 1 } : previous;
  }
  return previous;
}

/**
 * The logbook is there: every step is done.
 * @returns {ServerDownloadProgress}
 */
export function downloadFinished() {
  return { step: 'done', received: 1 };
}

/** @typedef {'done'|'current'|'waiting'} StepState */

/**
 * The state of each row of the card, and its bar: under the download while objects come (its value), under the copy
 * while the device works (indeterminate), none once done.
 * @param {ServerDownloadProgress} progress
 * @returns {{ download: StepState, copy: StepState, bar: 'download'|'copy'|null, percent: number }}
 *   percent: 0 to 100, how much of the download is received
 */
export function downloadRows(progress) {
  const at = ORDER.indexOf(progress.step);
  return {
    download: at < 2 ? 'current' : 'done',
    copy: at < 2 ? 'waiting' : at === 2 ? 'current' : 'done',
    bar: at < 2 ? 'download' : at === 2 ? 'copy' : null,
    percent: Math.round(Math.min(1, Math.max(0, progress.received)) * 100),
  };
}
