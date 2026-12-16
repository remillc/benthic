// @ts-check
// The progress of « Télécharger mes données » (the .benthic archive, lib/full-export.js) while the file is built, with
// « Annuler » (to-do #323). Pure: the card (components/FileExportProgress.svelte) reads the state through a sink; the
// export's `onProgress` feeds `report`. Measured on 12 December 2026 (desktop, 527 dives, a 29.5 MB logbook): the core
// writes the logbook in 0.2 s and compresses it to 4.2 MB in 0.3 s, in one call that reports nothing; what follows is
// a copy of the compressed bytes, the Benthic data and, when asked, the photos and videos. Two phases, then:
//   prepare  the Benthic data are gathered and the core writes and compresses the logbook: indeterminate
//   write    the archive is written: determinate, in bytes (the time left is estimated from them)
// « Annuler » stops the export in both: during `prepare` it takes effect when the core's call returns (its file is
// deleted), during `write` at the next piece; the partial archive is deleted either way (buildExport).

/** @typedef {'prepare'|'write'} ExportPhase */

/**
 * @typedef {Object} ExportState
 * @property {boolean} active an export is being built
 * @property {ExportPhase|''} phase
 * @property {boolean} indeterminate the phase reports nothing inside
 * @property {number} done bytes written
 * @property {number} total bytes to write; 0 when unknown
 * @property {number} fraction 0..1 within `write`, never going back
 * @property {boolean} cancelling « Annuler » was pressed; the export is stopping
 * @property {number} segment grows at each export (the time left starts again)
 */

/** @returns {ExportState} */
export const idleExportState = () => ({ active: false, phase: '', indeterminate: false, done: 0, total: 0, fraction: 0, cancelling: false, segment: 0 });

/** @param {unknown} e whether an error is a cancelled export (buildExport's AbortError) */
export const isAbort = (e) => /** @type {any} */ (e)?.name === 'AbortError';

/**
 * @typedef {Object} ExportProgressController
 * @property {ExportState} state a copy of the state
 * @property {() => AbortSignal|null} begin starts an export; null when one is already running
 * @property {(p: import('./full-export.js').ExportProgress) => void} report buildExport's `onProgress`
 * @property {() => void} cancel « Annuler »
 * @property {() => void} end the export is over (built, failed or cancelled)
 */

/**
 * @param {(state: ExportState) => void} sink receives a copy of the state at each change
 * @returns {ExportProgressController}
 */
export function createExportProgress(sink) {
  let state = idleExportState();
  let segment = 0;
  /** @type {AbortController|null} */
  let controller = null;

  /** @param {Partial<ExportState>} change */
  const set = (change) => {
    state = { ...state, ...change };
    sink({ ...state });
  };

  return {
    get state() {
      return { ...state };
    },
    begin() {
      if (state.active) return null;
      controller = new AbortController();
      segment++;
      state = { ...idleExportState(), active: true, phase: 'prepare', indeterminate: true, segment };
      sink({ ...state });
      return controller.signal;
    },
    report(p) {
      if (!state.active || state.cancelling) return;
      if (p.phase === 'prepare') {
        if (state.phase !== 'prepare') return; // never back
        set({ indeterminate: true });
        return;
      }
      const total = p.totalBytes;
      const fraction = total > 0 ? Math.min(1, p.doneBytes / total) : 0;
      set({ phase: 'write', indeterminate: !(total > 0), done: p.doneBytes, total, fraction: Math.max(state.phase === 'write' ? state.fraction : 0, fraction) });
    },
    cancel() {
      if (!state.active || state.cancelling) return;
      set({ cancelling: true });
      controller?.abort();
    },
    end() {
      controller = null;
      state = { ...idleExportState(), segment };
      sink({ ...state });
    },
  };
}

/**
 * Builds the archive with the progress shown: `build` gets the signal and the progress callback to hand to buildExport.
 * Resolves `{ cancelled: true }` after « Annuler » (the partial file is already deleted), `{ busy: true }` when an export
 * is already running, else `{ result }`. Any other failure is thrown; the progress ends in every case.
 * @template T
 * @param {ExportProgressController} progress
 * @param {(o: { signal: AbortSignal, onProgress: (p: import('./full-export.js').ExportProgress) => void }) => Promise<T>} build
 * @returns {Promise<{ result: T, cancelled?: undefined, busy?: undefined } | { cancelled: true, result?: undefined, busy?: undefined } | { busy: true, result?: undefined, cancelled?: undefined }>}
 */
export async function withExportProgress(progress, build) {
  const signal = progress.begin();
  if (!signal) return { busy: true };
  try {
    return { result: await build({ signal, onProgress: (p) => progress.report(p) }) };
  } catch (e) {
    if (signal.aborted && isAbort(e)) return { cancelled: true };
    throw e;
  } finally {
    progress.end();
  }
}
