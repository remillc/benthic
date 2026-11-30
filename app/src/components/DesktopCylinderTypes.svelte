<script>
  // @ts-check
  // The « Types de bouteilles » card of the desktop Réglages › Équipement (task 2026-11-19-287, mock-up
  // bureau-reglages-equipement; one list since task 2026-11-23-373): the explanation, the types of the logbook's dives
  // and the diver's added ones with the count of dives (« Inutilisé » for an added type no dive uses), « Ajouter un
  // type », then the switches (the `children`). A row opens the 560 px dialog « Modifier le type »
  // (DesktopCylinderTypeDialog).
  import { onMount } from 'svelte';
  import { readTypeRows } from '../lib/cylinder-type-library.svelte.js';
  import DesktopCylinderTypeDialog from './DesktopCylinderTypeDialog.svelte';
  import { t } from '../lib/i18n.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { cylinderTypeLabel } from '../lib/cylinder-types.js';
  import { formatCylinderSize, formatNumber, formatPressure } from '../lib/format.js';

  /** @type {{ children?: import('svelte').Snippet }} */
  let { children } = $props();

  /** @type {import('../lib/cylinder-type-files.js').TypeRow[]} */
  let types = $state([]);
  /** The dialog is open. */
  let dialogOpen = $state(false);
  /** The type it edits, null for a new one. Kept apart from `dialogOpen` so that closing the dialog never leaves the dialog's `type` prop reading a missing object. @type {import('../lib/cylinder-type-files.js').TypeRow|null} */
  let dialogType = $state(null);

  /** @param {import('../lib/cylinder-type-files.js').TypeRow|null} type */
  function openDialog(type) {
    dialogType = type;
    dialogOpen = true;
  }

  async function refresh() {
    try {
      types = await readTypeRows();
    } catch (e) {
      console.error('Reading the cylinder types', e);
    }
  }

  onMount(refresh);

  /** "11,1 L · 207 bar", in the units of the settings. @param {import('benthic-core').CylinderType} type */
  function size(type) {
    return [formatCylinderSize(type.ml, type.mbar, logbook.prefs), type.mbar ? formatPressure(type.mbar, logbook.prefs) : ''].filter(Boolean).join(' · ');
  }

  /** « Dans 12 plongées », or « Ajouté par vous · dans aucune plongée ». @param {import('../lib/cylinder-type-files.js').TypeRow} type */
  function inDives({ dives: n, fileId }) {
    if (n === 0 && fileId) return t('settings.cylinders.addedUnused');
    return t(n === 0 ? 'settings.cylinders.inNoDive' : n === 1 ? 'settings.cylinders.inOneDive' : 'settings.cylinders.inDives', { n: formatNumber(n, 0) });
  }

  async function done() {
    dialogOpen = false;
    await refresh();
  }
</script>

{#snippet list(/** @type {import('../lib/cylinder-type-files.js').TypeRow[]} */ items)}
  {#each items as type (type.name)}
    <div role="listitem" class="bc-desktop-cylinder-types--item">
      <button type="button" class="bc-desktop-cylinder-types--row" aria-haspopup="dialog" onclick={() => openDialog(type)}>
        <span class="bc-desktop-cylinder-types--texts">
          <span class="bc-desktop-cylinder-types--label">{cylinderTypeLabel(type.name)}{#if !type.dives && type.fileId}<span class="bc-desktop-cylinder-types--unused">{t('settings.cylinders.unused')}</span>{/if}</span>
          <span class="bc-desktop-cylinder-types--supporting">{inDives(type)}</span>
        </span>
        <span class="bc-desktop-cylinder-types--value">{size(type)}</span>
      </button>
    </div>
  {/each}
{/snippet}

<div class="bc-desktop-cylinder-types" role="list">
  <p class="bc-desktop-cylinder-types--intro">{t('settings.cylinders.intro')}</p>

  {@render list(types)}

  <div class="bc-desktop-cylinder-types--add">
    <button type="button" class="bc-desktop-cylinder-types--add-button" aria-haspopup="dialog" onclick={() => openDialog(null)}>
      {t('settings.cylinders.add')}
    </button>
  </div>
  {#if children}<div class="bc-desktop-cylinder-types--line" role="separator"></div>{/if}
  {@render children?.()}
</div>

{#if dialogOpen}
  <DesktopCylinderTypeDialog type={dialogType} oncancel={() => (dialogOpen = false)} ondone={done} />
{/if}

<style>
  @layer bc.components {
    .bc-desktop-cylinder-types--intro {
      margin: 0;
      padding: 8px 16px 4px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* bureau-reglages-equipement: a 1 px line 16 px in from both sides between two types, the add button on the right. */
    .bc-desktop-cylinder-types--item + .bc-desktop-cylinder-types--item {
      border-top: 1px solid var(--bc-row-divider);
      margin: 0 16px;

      .bc-desktop-cylinder-types--row {
        margin: 0 -16px;
        width: calc(100% + 32px);
      }
    }

    .bc-desktop-cylinder-types--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 60px;
      padding: 6px 16px;
      display: flex;
      align-items: center;
      gap: 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
      }
    }

    .bc-desktop-cylinder-types--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desktop-cylinder-types--label {
      font-size: 15px;
      line-height: normal;
    }

    .bc-desktop-cylinder-types--supporting {
      font-size: 13px;
      line-height: normal;
      color: var(--bc-text-2);
    }

    /* An outlined label after the name of a type no dive uses. */
    .bc-desktop-cylinder-types--unused {
      margin-inline-start: 8px;
      padding: 0 6px;
      border: 1px solid var(--bc-segmented-outline);
      border-radius: 6px;
      font-size: 12px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-desktop-cylinder-types--line {
      height: 1px;
      margin: 0 16px;
      background: var(--bc-row-divider);
    }

    .bc-desktop-cylinder-types--value {
      flex: none;
      font-size: 14px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
    }

    .bc-desktop-cylinder-types--add {
      display: flex;
      justify-content: flex-end;
      padding: 8px 16px 12px;
    }

    .bc-desktop-cylinder-types--add-button {
      flex: none;
      width: auto;
      height: 42px;
      padding: 0 20px;
      border: 1px solid var(--bc-segmented-outline);
      border-radius: 20px;
      background: none;
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      white-space: nowrap;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: 2px;
      }
    }

    @media (hover: hover) and (pointer: fine) {
      .bc-desktop-cylinder-types--row:hover {
        background: color-mix(in srgb, var(--bc-text) 5%, transparent);
      }
    }
  }
</style>
