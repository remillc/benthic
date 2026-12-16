<script>
  // @ts-check
  // The card of a `.benthic` file (task 2026-11-23-360): the Benthic logo, the file's name and « Export complet de Benthic, 2026-11-20 ».
  // On « Nouveau carnet », on the progress screen and in the replace overlay. A dive file's progress (task 2026-12-16-609,
  // *-importer-fichier-progres): a file icon on a white tile, and « Subsurface, 3,4 Mo » (`detail`) under the name.
  import { exportDay } from '../lib/benthic-import-text.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ name: string, exportedAt?: string, file?: boolean, detail?: string }} */
  let { name, exportedAt = '', file = false, detail = '' } = $props();
</script>

<div class="bc-benthic-file-card">
  {#if file}
    <span class="bc-benthic-file-card--tile" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z M14 3v4h4" /></svg>
    </span>
  {:else}
    <img class="bc-benthic-file-card--logo" src="logo-light.svg" alt="" width="40" height="40" />
  {/if}
  <span class="bc-benthic-file-card--text">
    <span class="bc-benthic-file-card--name">{name}</span>
    {#if file}
      {#if detail}<span class="bc-benthic-file-card--detail">{detail}</span>{/if}
    {:else if exportedAt}<span class="bc-benthic-file-card--detail">{t('benthicImport.fileCardDetail', { date: exportDay(exportedAt) })}</span>{/if}
  </span>
</div>

<style>
  @layer bc.components {
    .bc-benthic-file-card {
      display: flex;
      gap: 14px;
      align-items: center;
      padding: 12px 16px;
      border-radius: 16px;
      /* A tinted card, no outline (task 2026-12-15-604, *-importer-benthic* boards). */
      background: var(--bc-release-tile);
    }

    /* The logo alone, no tile (Christian, 9 December 2026). */
    .bc-benthic-file-card--logo {
      flex: none;
      display: block;
      width: 40px;
      height: 40px;
    }

    /* A dive file: its icon on a white tile of 40 dp, corners of 12. */
    .bc-benthic-file-card--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      justify-content: center;

      svg {
        fill: none;
        stroke: var(--bc-secondary);
        stroke-width: 2;
        stroke-linejoin: round;
      }
    }

    .bc-benthic-file-card--text {
      display: flex;
      min-width: 0;
      flex-direction: column;
      gap: 2px;
    }

    .bc-benthic-file-card--name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .bc-benthic-file-card--detail {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }
  }
</style>
