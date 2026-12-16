<script>
  // @ts-check
  // The progress of a `.benthic` import over the app (task 2026-11-23-360): after « Remplacer » of « Remplacer ce carnet ? », and
  // on the desktop once the new logbook is open. Mounted once in App.svelte. A full-screen sheet on a phone, a centred card
  // on a tablet and on the desktop. The first launch draws the same parts inline (FirstLaunchBenthic.svelte).
  import BenthicFileCard from './BenthicFileCard.svelte';
  import BenthicProgressSteps from './BenthicProgressSteps.svelte';
  import { benthicRun, cancelBenthicRun } from '../lib/benthic-import.svelte.js';
  import { desktopApp, ios } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { fileScreen, importProgress, importState } from '../lib/import-progress.svelte.js';
  import { fileCardDetail } from '../lib/file-import-steps.js';
  import { sizeText } from '../lib/benthic-import-text.js';
  import { formatNumber } from '../lib/format.js';

  // The import of a dive file from the logbook (task 2026-12-16-609): the same screen with the file's card and its steps, on an
  // Android phone or tablet and on the desktop (the iPhone and the iPad draw the « Importation » sheet, BenthicOpenDialog.svelte;
  // the first launch draws it in its step, FirstLaunchBenthic.svelte).
  const fileShown = $derived(!!importState.file && importState.active && importState.visible && !fileScreen.inline && !ios && !benthicRun.active);
  /** @param {number} bytes */
  const bytes = (bytes) => sizeText(bytes, t, (n) => formatNumber(n, Number.isInteger(n) ? 0 : 1));
</script>

{#if (benthicRun.active && benthicRun.overlay) || fileShown}
  {@const file = !(benthicRun.active && benthicRun.overlay)}
  {@const cancelling = file ? importState.cancelling : benthicRun.cancelling}
  <div class="bc-benthic-overlay" role="dialog" aria-modal="true" aria-labelledby="bc-benthic-overlay-title" data-run={file ? 'file' : 'benthic'}>
    <div class="bc-benthic-overlay--card">
      <h2 class="bc-benthic-overlay--title" id="bc-benthic-overlay-title">{t(file ? 'fileImport.title' : 'welcomeSteps.importTitle')}</h2>
      {#if file}
        <BenthicFileCard file name={importState.file?.name ?? ''} detail={fileCardDetail(importState.file, t, bytes)} />
        <BenthicProgressSteps file />
      {:else}
        <BenthicFileCard name={benthicRun.fileName} exportedAt={benthicRun.exportedAt} />
        <BenthicProgressSteps />
      {/if}
      <p class="bc-benthic-overlay--help">{t(desktopApp ? 'benthicImport.progress.helpDesktop' : 'benthicImport.progress.help')}</p>
      <button
        type="button"
        class="bc-benthic-overlay--cancel"
        disabled={cancelling || (file ? !importState.cancellable : benthicRun.phase === 'write')}
        onclick={file ? () => importProgress.cancel() : cancelBenthicRun}
      >
        {t(cancelling ? 'benthicImport.progress.cancelling' : 'benthicImport.progress.cancel')}
      </button>
    </div>
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-benthic-overlay {
      position: fixed;
      inset: 0;
      z-index: 14000;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-background);
      overflow-y: auto;
      padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
    }

    .bc-benthic-overlay--card {
      box-sizing: border-box;
      width: 100%;
      max-width: 560px;
      max-height: 100%;
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 24px 20px;
    }

    .bc-benthic-overlay--title {
      margin: 0 0 4px;
      font-size: 24px;
      line-height: 30px;
      font-weight: 600;
    }

    .bc-benthic-overlay--help {
      margin: 0;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-benthic-overlay--cancel {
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

      &:disabled {
        cursor: default;
        opacity: 0.38;
      }
    }

    @media (min-width: 768px) {
      .bc-benthic-overlay {
        background: rgb(0 0 0 / 40%);
      }

      .bc-benthic-overlay--card {
        padding: 28px 28px 24px;
        border-radius: 28px;
        background: var(--bc-background);
        box-shadow: 0 8px 32px rgb(0 0 0 / 28%);
      }
    }

    @media (max-width: 767.98px) {
      .bc-benthic-overlay--cancel {
        align-self: stretch;
      }
    }
  }
</style>
