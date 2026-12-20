// @ts-check
// The one progress line of a file import, from the moment a logbook file or a sites file is received or chosen until
// the import is finished. Pure: the screen (components/ImportProgress.svelte) reads the state through a sink; the
// plugin's events and the web layer's piece loops feed `report`.
//
// Phases, in order. A flow takes the ones it needs; the weights are shared out among those only, so the bar always
// reaches 100 % at the end:
//   copy   the file is copied into the app (bytes: native progress events, or the web layer's pieces of 3 MB)
//   check  the file is read in windows of 2 MB (what it is, its sites and years)
//   read   the core reads the dives to count them (first launch, the previous version's logbook)
//   import the core imports the dives
// Inside read and import the core reports the pieces of a big UDDF file it has read ("importProgress" events, `piece`
// below): the bar is determinate for those; a file read whole (small, or another format) reports nothing and the
// segment stays indeterminate.
//   save   the logbook is written (and synced)
// The weights are estimates of the time each takes on a 100 MB logbook on a phone; they only shape the bar.

/** @typedef {'copy'|'read'|'check'|'import'|'save'} ImportPhase */

/** @type {Record<ImportPhase, number>} */
export const PHASE_WEIGHTS = { copy: 0.3, read: 0.3, check: 0.2, import: 0.4, save: 0.1 };

/** The phases the diver can still cancel: nothing is in the logbook yet. */
export const CANCELLABLE = /** @type {ImportPhase[]} */ (['copy', 'check']);

/** The error thrown by a reporter once the diver cancelled; the callers clean up and stay silent on it. */
export const CANCELLED = 'CANCELLED';

/** @param {unknown} e whether an error is the diver's cancellation */
export const isCancelled = (e) => String(/** @type {any} */ (e)?.code ?? /** @type {any} */ (e)?.message ?? e).includes(CANCELLED);

/**
 * @typedef {Object} ImportState
 * @property {boolean} active a flow is running or waiting between its steps
 * @property {boolean} visible the line is on screen (hidden while the diver answers a question)
 * @property {ImportPhase|''} phase
 * @property {number} fraction overall, 0..1, never going back
 * @property {number} done units of the phase (bytes)
 * @property {number} total 0 when unknown
 * @property {boolean} indeterminate the phase reports nothing inside (the core's import)
 * @property {boolean} cancellable
 * @property {boolean} cancelling
 * @property {number} segment grows each time the line comes back after a pause (the time left starts again)
 * @property {string} subject the file's name, for the screen reader
 * @property {ImportFile|null} file a dive file imported with its progress screen (components/FileImportScreen.svelte) instead
 *   of the line: its card and its steps (lib/file-import-steps.js)
 */

/**
 * @typedef {Object} ImportFile
 * @property {string} name
 * @property {number} size bytes; 0 when unknown (a file already in the app's cache)
 * @property {number} dives the dives the file holds when they were counted before (first launch), else 0
 * @property {string} [format] the format's name read from the file's content (lib/file-sniff.js); '' when the content tells
 *   none; absent until read, the extension names it then (lib/file-import-steps.js)
 */

/** @returns {ImportState} */
export const idleState = () => ({ active: false, visible: false, phase: '', fraction: 0, done: 0, total: 0, indeterminate: false, cancellable: false, cancelling: false, segment: 0, subject: '', file: null });

/**
 * The overall fraction of a phase partly done, among the phases of a flow.
 * @param {ImportPhase[]} phases
 * @param {ImportPhase} phase
 * @param {number} inside 0..1 within the phase
 */
export function overallFraction(phases, phase, inside) {
  const index = phases.indexOf(phase);
  if (index < 0) return 0;
  const sum = phases.reduce((n, p) => n + PHASE_WEIGHTS[p], 0);
  const before = phases.slice(0, index).reduce((n, p) => n + PHASE_WEIGHTS[p], 0);
  return Math.min(1, (before + PHASE_WEIGHTS[phase] * Math.min(1, Math.max(0, inside))) / sum);
}

/**
 * @typedef {Object} ImportProgress
 * @property {ImportState} state a copy of the state
 * @property {boolean} active
 * @property {boolean} cancelled the diver pressed « Annuler »
 * @property {(phases: ImportPhase[], subject?: string, file?: ImportFile|null) => void} begin starts a flow with the phases it will go
 *   through; `file`: the import of a dive file, shown on its progress screen
 * @property {(name: ImportPhase, total?: number, cancellable?: boolean) => void} phase enters a phase (total 0: unknown); throws
 *   CANCELLED once cancelled. `cancellable`: the import phase of a dive file can be cancelled too, its caller undoes what the
 *   core added (lib/logbook.svelte.js importData); by default only the phases of CANCELLABLE
 * @property {(done: number, total?: number) => void} report progress of the phase; throws CANCELLED once cancelled
 * @property {(done: number, total: number) => void} piece the core read `done` of `total` pieces of a big file: in the read and import phases only, and never throws
 * @property {(name: ImportPhase) => (done: number, total?: number) => void} reporter a report function that enters the phase on its first call
 * @property {(file: ImportFile) => void} describe the flow running is the import of a dive file: its progress screen (when it had
 *   no file yet)
 * @property {(format: string) => void} identify the format of the dive file on the progress screen, read from its content
 * @property {() => void} pause hides the line while the diver answers a question; the next phase brings it back
 * @property {() => void} end the flow is over
 * @property {() => void} cancel « Annuler » (only in a cancellable phase)
 * @property {(handler: () => void) => () => void} onCancel something to do at once on cancel (stop the native copy)
 * @property {<T>(phases: ImportPhase[], subject: string, run: () => Promise<T>, file?: ImportFile|null) => Promise<T>} session runs
 *   `run` inside a flow; joins the flow already running instead of starting one (and gives it `file` when it had none)
 */

/**
 * @param {(state: ImportState) => void} sink receives a copy of the state at each change
 * @returns {ImportProgress}
 */
export function createImportProgress(sink) {
  let state = idleState();
  /** @type {ImportPhase[]} */
  let phases = [];
  let segment = 0;
  let cancelled = false;
  /** @type {Set<() => void>} */
  const handlers = new Set();

  /** @param {Partial<ImportState>} change */
  const set = (change) => {
    state = { ...state, ...change };
    sink({ ...state });
  };

  /** @type {ImportProgress} */
  const api = {
    get state() {
      return { ...state };
    },
    get active() {
      return state.active;
    },
    get cancelled() {
      return cancelled;
    },
    begin(list, subject = '', file = null) {
      phases = [...list];
      cancelled = false;
      handlers.clear();
      segment++;
      state = { ...idleState(), active: true, visible: true, segment, subject, file: file ? { ...file } : null };
      sink({ ...state });
    },
    phase(name, total = 0, cancellable = CANCELLABLE.includes(name)) {
      if (!state.active || !phases.includes(name)) return;
      if (cancelled) throw new Error(CANCELLED);
      if (!state.visible) segment++;
      set({
        visible: true,
        segment,
        phase: name,
        done: 0,
        total,
        indeterminate: !(total > 0),
        cancellable,
        fraction: Math.max(state.fraction, overallFraction(phases, name, 0)),
      });
    },
    report(done, total) {
      if (!state.active || !state.phase) return;
      if (cancelled) throw new Error(CANCELLED);
      const all = total ?? state.total;
      const phase = /** @type {ImportPhase} */ (state.phase);
      set({ done, total: all, indeterminate: !(all > 0), fraction: Math.max(state.fraction, overallFraction(phases, phase, all > 0 ? done / all : 0)) });
    },
    piece(done, total) {
      if (!state.active || (state.phase !== 'read' && state.phase !== 'import') || !(total > 0)) return;
      const phase = /** @type {ImportPhase} */ (state.phase);
      set({ done, total, indeterminate: false, fraction: Math.max(state.fraction, overallFraction(phases, phase, done / total)) });
    },
    reporter(name) {
      return (done, total) => {
        if (!state.active) return;
        if (state.phase !== name) api.phase(name, total);
        api.report(done, total);
      };
    },
    describe(file) {
      if (state.active && !state.file) set({ file: { ...file } });
    },
    identify(format) {
      if (state.active && state.file) set({ file: { ...state.file, format } });
    },
    pause() {
      if (state.active) set({ visible: false, cancellable: false });
    },
    end() {
      cancelled = false;
      handlers.clear();
      phases = [];
      state = idleState();
      sink({ ...state });
    },
    cancel() {
      if (!state.active || !state.cancellable || cancelled) return;
      cancelled = true;
      set({ cancelling: true });
      for (const h of handlers) h();
    },
    onCancel(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    async session(list, subject, run, file = null) {
      if (state.active) {
        if (file) api.describe(file);
        return run();
      }
      api.begin(list, subject, file);
      try {
        return await run();
      } finally {
        api.end();
      }
    },
  };
  return api;
}

/**
 * A size as a number and a unit key (kb, mb, gb), for the count « 45 Mo sur 100 Mo ».
 * @param {number} bytes
 * @returns {{ n: number, unit: 'kb'|'mb'|'gb' }}
 */
export function sizeParts(bytes) {
  if (bytes >= 1024 ** 3) return { n: Math.round((bytes / 1024 ** 3) * 10) / 10, unit: 'gb' };
  if (bytes >= 1024 ** 2) return { n: bytes >= 100 * 1024 ** 2 ? Math.round(bytes / 1024 ** 2) : Math.round((bytes / 1024 ** 2) * 10) / 10, unit: 'mb' };
  return { n: Math.max(0, Math.round(bytes / 1024)), unit: 'kb' };
}
