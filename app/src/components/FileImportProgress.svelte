<script>
  // @ts-check
  // <FileImportProgress> (docs/ui-specification.md, « Import progress »): the one progress line of a file import, from
  // the moment a logbook file or a sites file is received or chosen until the import is finished. Mounted once, in
  // App.svelte, over every screen, so that it stays across the screens of a flow. The card is <ProgressCard>: a short
  // phase label and « Annuler » (copy and check only), the bar, the count and the time left. The phases and their
  // weights are lib/import-progress.js.
  import ProgressCard from './ProgressCard.svelte';
  import { importProgress, importState } from '../lib/import-progress.svelte.js';
  import { benthicRun } from '../lib/benthic-import.svelte.js';
  import { sizeParts } from '../lib/import-progress.js';
  import { t } from '../lib/i18n.js';

  const phaseLabel = $derived(importState.phase ? t(`importFlow.${importState.phase}`) : '');
  const percent = $derived(Math.round(importState.fraction * 100));
  /** @param {number} bytes */
  const size = (bytes) => {
    const { n, unit } = sizeParts(bytes);
    return t(`importFlow.${unit}`, { n: n.toLocaleString() });
  };
  /** The count on the left: the bytes of the copy and the check, a plain text while the core reads, else the percentage. */
  const count = $derived(
    importState.indeterminate
      ? t(importState.phase === 'save' ? 'importFlow.saving' : 'importFlow.reading')
      : importState.total > 0 && (importState.phase === 'copy' || importState.phase === 'check')
        ? t('importFlow.size', { done: size(importState.done), total: size(importState.total) })
        : t('importFlow.percent', { n: percent }),
  );
  /** What the screen reader hears at the line: « Import des plongées, 42 %, 20 secondes restantes » (the time left is added by ProgressLine). */
  const spoken = $derived(t('importFlow.spoken', { phase: phaseLabel, n: percent }));
</script>

<!-- A .benthic import draws its own steps (components/BenthicProgressSteps.svelte), and so does a dive file's import (its progress
     screen, task 2026-12-16-609): the one line stays out of their way. -->
{#if importState.active && importState.visible && !benthicRun.active && !importState.file}
  <ProgressCard
    class="bc-import-progress"
    group={t('importFlow.group')}
    phase={phaseLabel}
    fraction={importState.fraction}
    indeterminate={importState.indeterminate}
    {count}
    {spoken}
    segment={importState.segment}
    cancel={t('importFlow.cancel')}
    cancellable={importState.cancellable}
    cancelling={importState.cancelling}
    oncancel={() => importProgress.cancel()}
  />
{/if}
