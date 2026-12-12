<script>
  // @ts-check
  // <FileExportProgress> (to-do #323): the progress of « Télécharger mes données » while the .benthic file is built, with
  // « Annuler ». The import's card (<ProgressCard>, docs/ui-specification.md, « Import progress »), mounted once in
  // App.svelte. Two phases (lib/export-progress.js): « Préparation du carnet » while the core writes the logbook
  // (indeterminate), then « Création du fichier », in bytes with the time left.
  import ProgressCard from './ProgressCard.svelte';
  import { exportProgress, exportState } from '../lib/export-progress.svelte.js';
  import { sizeParts } from '../lib/import-progress.js';
  import { t } from '../lib/i18n.js';

  const phaseLabel = $derived(exportState.phase ? t(`exportFlow.${exportState.phase}`) : '');
  const percent = $derived(Math.round(exportState.fraction * 100));
  /** @param {number} bytes */
  const size = (bytes) => {
    const { n, unit } = sizeParts(bytes);
    return t(`importFlow.${unit}`, { n: n.toLocaleString() });
  };
  /** The count on the left: a plain text while the core writes the logbook, else « 12 Mo sur 40 Mo ». */
  const count = $derived(
    exportState.indeterminate ? t('exportFlow.preparing') : t('importFlow.size', { done: size(exportState.done), total: size(exportState.total) }),
  );
  /** What the screen reader hears at the line: « Création du fichier, 42 %, 20 secondes restantes ». */
  const spoken = $derived(t('importFlow.spoken', { phase: phaseLabel, n: percent }));
</script>

{#if exportState.active}
  <ProgressCard
    class="bc-export-progress"
    group={t('exportFlow.group')}
    phase={phaseLabel}
    fraction={exportState.fraction}
    indeterminate={exportState.indeterminate}
    {count}
    {spoken}
    segment={exportState.segment}
    cancel={t('importFlow.cancel')}
    cancellable
    cancelling={exportState.cancelling}
    oncancel={() => exportProgress.cancel()}
  />
{/if}

<style>
  @layer bc.components {
    /* Above the dialogs (13500): « Exporter d’abord » builds the archive from the open-file dialog. */
    :global(.bc-progress-card.bc-export-progress) {
      z-index: 13600;
    }
  }
</style>
