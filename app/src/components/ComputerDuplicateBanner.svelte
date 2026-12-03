<script>
  // @ts-check
  // « Doublon possible » at the head of « Ordinateurs de plongée » in Profil › Équipement (task 2026-12-03-481,
  // docs/mockups/profil-equipement-doublon-android, ios-profil-equipement-doublon, android-tablette-profil-equipement-doublon-
  // paysage, bureau-profil-equipement-doublon): an amber banner per piece whose logbook computer should be merged into
  // another's (the rule of « Ordinateurs du carnet »), with « Fusionner ». Fusionner asks as « Ordinateurs du carnet » does
  // (the choice first when several computers may be kept), then merges the logbook computer and the pieces, the profile's
  // computer kept, with the same undo message.
  import Icon from './Icon.svelte';
  import ChoiceDialog from './ChoiceDialog.svelte';
  import { gear, logbookComputers, loadInventory } from '../lib/inventory.svelte.js';
  import { pieceDuplicates, sameRecordings, computerName } from '../lib/computer-duplicates.js';
  import { computerChange } from '../lib/dive-computers.js';
  import { offerUndo } from '../lib/undo.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { mergeAndOfferUndo } from '../lib/gear-selection.svelte.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { t } from '../lib/i18n.js';

  /** @typedef {ReturnType<typeof pieceDuplicates>[number]} Duplicate */

  /** `wide`: the list pane of a wide screen (8 px margins instead of 16). @type {{ wide?: boolean }} */
  let { wide = false } = $props();

  /** Read only: nothing can be merged, only the chips stay. */
  const found = $derived(gear.readOnly ? [] : pieceDuplicates(gear.pieces, logbookComputers.list));
  /** The duplicate whose « Fusionner » opened the choice of the computer to keep. @type {Duplicate|null} */
  let choosing = $state(null);
  let busy = $state(false);

  /** The duplicate's name: its piece's, else the logbook's. @param {Duplicate} d */
  const nameOf = (d) => d.piece?.name ?? computerName(d.computer);

  /** @param {Duplicate} d */
  function explanation(d) {
    if (d.keepers.length > 1) return t('gear.inventory.duplicateMany', { name: nameOf(d) });
    return t(d.computer.serial ? 'gear.inventory.duplicateSame' : 'gear.inventory.duplicateNoSerial', { name: nameOf(d), target: d.keepers[0].piece.name });
  }

  /**
   * A duplicate without a piece (one merged or deleted before merging moved the dives): only its logbook computer is
   * merged, one undoable step; the figures are read again after it and after « Annuler ».
   * @param {Duplicate} d @param {Duplicate['keepers'][number]} keeper @param {string} done
   */
  async function mergeLogbookOnly(d, keeper, done) {
    try {
      await computerChange({ action: 'merge', model: d.computer.model, serial: d.computer.serial, intoModel: keeper.computer.model, intoSerial: keeper.computer.serial });
      await loadInventory();
      offerUndo(done, () => loadInventory());
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Merging a logbook computer', code);
      showSnackbar(t(code.startsWith('WRITE_LOCKED') ? 'edit.writeLocked' : 'edit.failed'));
    }
  }

  /** @param {import('benthic-core').LogbookComputer} c */
  const describe = (c) => (c.serial ? `${c.model}, ${t('settings.logbookComputers.serialShort', { serial: c.serial })}` : c.model);

  /** @param {Duplicate} d */
  const mergeNow = (d) => (d.keepers.length > 1 ? (choosing = d) : confirmMerge(d, d.keepers[0]));

  /** The confirmation of « Ordinateurs du carnet », then the merge. @param {Duplicate} d @param {Duplicate['keepers'][number]} keeper */
  function confirmMerge(d, keeper) {
    const target = keeper.piece.name;
    const common = sameRecordings(d.computer, keeper.computer);
    const text = [
      t('settings.logbookComputers.mergeText', { n: d.computer.dives, name: nameOf(d), target, details: describe(keeper.computer) }),
      common ? t('settings.logbookComputers.mergeCommon', { n: common }) : '',
    ]
      .filter(Boolean)
      .join(' ');
    confirmAction({
      title: t('settings.logbookComputers.mergeTitle', { name: target }),
      text,
      action: t('settings.logbookComputers.mergeAction'),
      onConfirm: async () => {
        if (busy) return;
        busy = true;
        try {
          const done = t('settings.logbookComputers.merged', { name: target });
          if (d.piece) await mergeAndOfferUndo(keeper.piece.id, [d.piece.id], done);
          else await mergeLogbookOnly(d, keeper, done);
        } finally {
          busy = false;
        }
      },
    });
  }
</script>

{#each found as d (`${d.computer.model}|${d.computer.serial}`)}
  <div class="bc-computer-duplicate" class:bc-computer-duplicate--wide={wide} role="group" aria-label={t('settings.logbookComputers.duplicate')}>
    <span class="bc-computer-duplicate--icon"><Icon name="copy" size={20} /></span>
    <span class="bc-computer-duplicate--texts">
      <span class="bc-computer-duplicate--title">{t('settings.logbookComputers.duplicate')}</span>
      <span class="bc-computer-duplicate--text">{explanation(d)}</span>
    </span>
    <button type="button" class="bc-computer-duplicate--merge" disabled={busy} onclick={() => mergeNow(d)}>{t('settings.logbookComputers.mergeAction')}</button>
  </div>
{/each}

{#if choosing}
  {@const d = choosing}
  <ChoiceDialog
    title={t('settings.logbookComputers.mergeWithMany')}
    options={d.keepers.map((k, i) => ({ value: String(i), label: k.piece.name, example: k.computer.serial }))}
    value="0"
    onselect={(v) => {
      choosing = null;
      confirmMerge(d, d.keepers[Number(v)]);
    }}
    oncancel={() => (choosing = null)}
  />
{/if}

<style>
  @layer bc.components {
    /* The amber banner (profil-equipement-doublon-android): 16 px from the list's edges, 12 × 14 padding, 16 px corners
       (iPhone 12), the tertiary container; the title 15/600 (iPhone and the wide screens 16), the text 13/18, the filled
       « Fusionner » 36 px high in rust. */
    .bc-computer-duplicate {
      box-sizing: border-box;
      margin: 0 16px 8px;
      padding: 12px 14px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);

      :global(.ios) & {
        border-radius: 12px;
      }

      &.bc-computer-duplicate--wide {
        margin: 0 8px 8px;
      }
    }

    .bc-computer-duplicate--icon {
      flex: none;
      display: flex;
      color: var(--bc-tertiary-text);
    }

    .bc-computer-duplicate--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-computer-duplicate--title {
      font-size: 15px;
      font-weight: 600;

      :global(.ios) &,
      .bc-computer-duplicate--wide & {
        font-size: 16px;
      }
    }

    .bc-computer-duplicate--text {
      font-size: 13px;
      line-height: 18px;
    }

    .bc-computer-duplicate--merge {
      flex: none;
      width: auto;
      height: 36px;
      padding: 0 14px;
      border: none;
      border-radius: 18px;
      background: var(--bc-tertiary);
      color: var(--bc-on-tertiary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      &:disabled {
        opacity: 0.6;
      }
    }
  }
</style>
