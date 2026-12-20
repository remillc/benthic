// @ts-check
// The steps of a dive file's progress screen (task 2026-12-16-609; mock-ups *-importer-fichier-progres): what the import really
// does, from the phases of the import (lib/import-progress.js). The mock-ups draw « Lecture du fichier », « Plongées », « Sites »
// and « Équipement et bouteilles »; the core reads the dives, their sites, cylinders and weights in one call that reports nothing
// inside (only the pieces of a big UDDF file), so they are one step here, and the save is the last one:
//   read   « Lecture du fichier »: the file copied into the app (the bytes); done, « Format Subsurface reconnu, 312 plongées »
//   dives  « Plongées et sites » (« Plongées » for a format without sites): the core's import, determinate for a big UDDF file
//   save   « Enregistrement du carnet »: the logbook written (and synced); cannot be cancelled
// A file already in the app's cache has no copy: its first step is done from the start. Pure, for node:test.
import { IMPORT_FORMATS } from './import-formats.js';

/** @typedef {'read'|'dives'|'save'} FileStepKey */
/** @typedef {{ key: FileStepKey, state: 'done'|'current'|'waiting' }} FileStep */

/** The extensions whose files carry dive sites (the others hold dives from a computer: FIT, Suunto, OSTC…). */
const WITH_SITES = new Set(['.ssrf', '.xml', '.uddf', '.udcf', '.dld', '.divelogs', '.jlb', '.sql', '.csv', '.tsv']);

/** @param {string} name */
const extension = (name) => {
  const dot = String(name).lastIndexOf('.');
  return dot < 0 ? '' : String(name).slice(dot).toLowerCase();
};

/**
 * The format's name on the file card (« Subsurface », « UDDF »), from the extension; empty when the extension is shared by
 * several formats (.db) or unknown. Product names, never translated. The progress screen names it from the content when it
 * could read it (`fileKind`, lib/file-sniff.js): an extension alone can be wrong (a MacDive export is a .xml too).
 * @param {string} name the file's name
 */
export function fileFormat(name) {
  const ext = extension(name);
  // A format named only from the content (MacDive's .xml) leaves the extension to the other (Subsurface).
  const all = IMPORT_FORMATS.filter((f) => f.extensions.includes(ext) && !f.byContent);
  if (!all.length) return '';
  // .uddf: plain UDDF and the APD Inspiration's are both UDDF.
  if (all.every((f) => f.name.startsWith(all[0].name))) return all[0].name;
  return '';
}

/**
 * The format's name of an imported file: read from its content (lib/file-sniff.js) when it was, else from its extension.
 * @param {import('./import-progress.js').ImportFile|null|undefined} file
 */
export const fileKind = (file) => (file ? (file.format ?? fileFormat(file.name)) : '');

/** Whether the file's format carries dive sites (the second step says « Plongées et sites »). @param {string} name */
export const fileHasSites = (name) => WITH_SITES.has(extension(name));

/**
 * The steps and their state for the phase the import is in.
 * @param {import('./import-progress.js').ImportPhase|''} phase
 * @returns {FileStep[]}
 */
export function fileImportSteps(phase) {
  const at = phase === 'save' ? 2 : phase === 'import' || phase === 'read' ? 1 : 0;
  /** @type {FileStepKey[]} */
  const keys = ['read', 'dives', 'save'];
  return keys.map((key, i) => ({ key, state: i < at ? 'done' : i === at ? 'current' : 'waiting' }));
}

/**
 * The share of the current step done, 0..1, and whether it is known: the bytes of the copy, the pieces of a big UDDF file.
 * @param {{ phase: string, done: number, total: number, indeterminate: boolean }} state
 */
export function stepFraction(state) {
  if (state.indeterminate || !(state.total > 0)) return { known: false, fraction: 0 };
  return { known: true, fraction: Math.min(1, Math.max(0, state.done / state.total)) };
}

/**
 * @typedef {Object} FileStepView
 * @property {FileStepKey} key
 * @property {'done'|'current'|'waiting'} state
 * @property {string} title
 * @property {string} detail the line under a step that has no count (« Format Subsurface reconnu, 312 plongées », « Lecture des plongées… »)
 * @property {{ done: number, total: number, count: string }|null} line the count and the time left of the current step
 * @property {number} fraction the bar of the current step
 * @property {boolean} indeterminate the bar moves without a value (the core reports nothing inside)
 */

/**
 * What the screen draws for each step (components/BenthicProgressSteps.svelte, BenthicOpenDialog.svelte).
 * @param {import('./import-progress.js').ImportState} state
 * @param {(key: string, params?: Record<string, unknown>) => string} t
 * @param {(n: number) => string} format a number in the device's language
 * @param {(bytes: number) => string} size « 3,4 Mo »
 * @returns {FileStepView[]}
 */
export function fileStepViews(state, t, format, size) {
  const file = state.file;
  const name = file?.name ?? '';
  const kind = fileKind(file);
  const dives = file?.dives ?? 0;
  const { known, fraction } = stepFraction(state);
  return fileImportSteps(state.phase).map(({ key, state: at }) => {
    const title = key === 'read' ? t('fileImport.stepRead') : key === 'save' ? t('fileImport.stepSave') : t(fileHasSites(name) ? 'fileImport.stepDivesSites' : 'fileImport.stepDives');
    /** @type {FileStepView} */
    const view = { key, state: at, title, detail: '', line: null, fraction: 0, indeterminate: false };
    if (at === 'done' && key === 'read') {
      if (kind && dives) view.detail = t('fileImport.readDone', { format: kind, n: dives, count: format(dives) });
      else if (kind) view.detail = t('fileImport.readFormat', { format: kind });
      else if (dives) view.detail = t('fileImport.readDives', { n: dives, count: format(dives) });
    }
    if (at !== 'current') return view;
    view.fraction = fraction;
    view.indeterminate = !known;
    if (key === 'save') view.detail = t('importFlow.saving');
    else if (!known) view.detail = key === 'read' ? '' : t('importFlow.reading');
    else if (key === 'read') view.line = { done: state.done, total: state.total, count: t('benthicImport.progress.count', { done: size(state.done), total: size(state.total) }) };
    else if (dives) {
      const done = Math.round(fraction * dives);
      view.line = { done, total: dives, count: t('benthicImport.progress.count', { done: format(done), total: format(dives) }) };
    } else view.line = { done: state.done, total: state.total, count: t('importFlow.percent', { n: Math.round(fraction * 100) }) };
    return view;
  });
}

/**
 * The line under the file's name on its card: « Subsurface, 3,4 Mo », the format or the size alone when the other is unknown.
 * @param {import('./import-progress.js').ImportFile|null} file
 * @param {(key: string, params?: Record<string, unknown>) => string} t
 * @param {(bytes: number) => string} size
 */
export function fileCardDetail(file, t, size) {
  if (!file) return '';
  const kind = fileKind(file);
  if (kind && file.size > 0) return t('fileImport.card', { format: kind, size: size(file.size) });
  return kind || (file.size > 0 ? size(file.size) : '');
}
