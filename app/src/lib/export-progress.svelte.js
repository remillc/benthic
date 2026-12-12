// @ts-check
// The app's one export progress (to-do #323): the state read by components/FileExportProgress.svelte (mounted once, in
// App.svelte, as the import's card) and the one way to build a .benthic archive with it shown (lib/export-progress.js).
import { createExportProgress, idleExportState, withExportProgress } from './export-progress.js';
import { showSnackbar } from './snackbar.js';
import { t } from './i18n.js';

/** @type {import('./export-progress.js').ExportState} */
export const exportState = $state(idleExportState());

export const exportProgress = createExportProgress((s) => Object.assign(exportState, s));

/**
 * « Télécharger mes données »: the archive built with its progress card, then handed to the person (share sheet, save
 * dialog). « Annuler » deletes the partial file and says so; nothing else changes. Other failures are thrown.
 * @param {{ withMedia?: boolean, logbookName?: string }} options
 * @returns {Promise<{ saved: boolean, path?: string } | null>} null when cancelled or another export is running
 */
export async function runBenthicExport({ withMedia = true, logbookName = '' }) {
  const { buildExport, deliverExport } = await import('./full-export.js');
  const run = await withExportProgress(exportProgress, (o) => buildExport({ withMedia, logbookName, ...o }));
  if (run.cancelled) {
    showSnackbar(t('exportFlow.cancelled'));
    return null;
  }
  if (!run.result) return null;
  return deliverExport(run.result.file);
}
