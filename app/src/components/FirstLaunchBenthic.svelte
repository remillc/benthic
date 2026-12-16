<script>
  // @ts-check
  // The progress of a `.benthic` import on the first launch (task 2026-11-23-360; mock-ups « Importer un carnet, fichier
  // .benthic, progrès »): the file card, the step list, « Gardez l’app ouverte jusqu’à la fin… » and « Annuler ». The run itself
  // is started by FirstLaunchSteps (lib/benthic-import.svelte.js); this only shows it. « Annuler » stops before anything is written.
  import { onMount } from 'svelte';
  import BenthicFileCard from './BenthicFileCard.svelte';
  import BenthicProgressSteps from './BenthicProgressSteps.svelte';
  import { benthicRun, cancelBenthicRun } from '../lib/benthic-import.svelte.js';
  import { desktopApp } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { fileScreen, importProgress, importState } from '../lib/import-progress.svelte.js';
  import { fileCardDetail } from '../lib/file-import-steps.js';
  import { sizeText } from '../lib/benthic-import-text.js';
  import { formatNumber } from '../lib/format.js';

  // `file`: the import of a dive file (task 2026-12-16-609, *-premier-lancement-production-importer-fichier-progres): its card
  // and its steps; « Annuler » stops it and nothing is added (lib/logbook.svelte.js importData). While it is on screen the import
  // draws here, not over the app (components/FileImportScreen.svelte).
  /** @type {{ file?: boolean }} */
  let { file = false } = $props();
  onMount(() => {
    if (!file) return;
    fileScreen.inline++;
    return () => void fileScreen.inline--;
  });
  /** @param {number} bytes */
  const bytes = (bytes) => sizeText(bytes, t, (n) => formatNumber(n, Number.isInteger(n) ? 0 : 1));
  const cancelling = $derived(file ? importState.cancelling : benthicRun.cancelling);
  const locked = $derived(file ? !importState.cancellable : benthicRun.phase === 'write');
</script>

<div class="bc-first-launch-benthic" class:bc-first-launch-benthic--file={file}>
  {#if file}
    <BenthicFileCard file name={importState.file?.name ?? ''} detail={fileCardDetail(importState.file, t, bytes)} />
    <BenthicProgressSteps file />
  {:else}
    <BenthicFileCard name={benthicRun.fileName} exportedAt={benthicRun.exportedAt} />
    <BenthicProgressSteps />
  {/if}
  <p class="bc-first-launch-benthic--help">{t(desktopApp ? 'benthicImport.progress.helpDesktop' : 'benthicImport.progress.help')}</p>
  <button type="button" class="bc-first-launch-benthic--cancel" disabled={cancelling || locked} onclick={file ? () => importProgress.cancel() : cancelBenthicRun}>
    {t(cancelling ? 'benthicImport.progress.cancelling' : 'benthicImport.progress.cancel')}
  </button>
</div>

<style>
  @layer bc.components {
    .bc-first-launch-benthic {
      display: flex;
      flex-direction: column;
      gap: 16px;
      margin-top: 12px;
    }

    .bc-first-launch-benthic--help {
      margin: 0;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-benthic--cancel {
      align-self: flex-end;
      height: 48px;
      padding: 0 22px;
      border: 1px solid var(--bc-release-field-border);
      border-radius: 24px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.15s;

      &:disabled {
        cursor: default;
        opacity: 0.38;
      }

      @media (hover: hover) {
        &:hover:not(:disabled) {
          background: var(--bc-release-hover);
        }
      }
    }

    @media (max-width: 767.98px) {
      .bc-first-launch-benthic--cancel {
        align-self: stretch;
      }
    }

    /* A dive file's progress: « Annuler » at the end of the row, its own width (*-importer-fichier-progres). */
    .bc-first-launch-benthic.bc-first-launch-benthic--file .bc-first-launch-benthic--cancel {
      align-self: flex-end;
      width: auto;
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-first-launch-benthic--cancel {
        transition: none;
      }
    }
  }
</style>
