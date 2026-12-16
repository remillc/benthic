<script>
  // @ts-check
  // The dialogs of the equipment selection (to-do 227), confirming what the ⋮ menu offers as for a single piece: « Quelle
  // pièce garder ? » before a merge (the same dialog as the sites' merge), the retire dialog with its optional reason, and the
  // delete-for-good dialog. The state and the actions are the selection's (lib/gear-selection.svelte.js).
  import ChoiceDialog from './ChoiceDialog.svelte';
  import Md3Dialog from './Md3Dialog.svelte';
  import RetirePieceDialog from './RetirePieceDialog.svelte';
  import { defaultKeeper } from '../lib/gear-selection.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ selection: ReturnType<typeof import('../lib/gear-selection.svelte.js').createGearSelection> }} */
  let { selection } = $props();

  const dialog = $derived(selection.dialog);
  const mergeType = $derived(dialog && typeof dialog === 'object' ? dialog.merge : null);
  const toMerge = $derived(mergeType ? selection.pieces.filter((g) => g.type === mergeType) : []);
  const count = $derived(selection.pieces.length);
  const nameOne = $derived(selection.pieces[0]?.name ?? '');
  /** « Retirer de l'équipement » applies to the pieces still in service among those checked. */
  const toRetire = $derived(selection.activePieces);
</script>

{#if mergeType && toMerge.length >= 2}
  <ChoiceDialog
    title={t('gear.inventory.mergeKeepTitle')}
    note={t('gear.inventory.mergeKeepNote')}
    options={toMerge.map((g) => ({ value: g.id, label: g.name, example: g.serial ? t('gear.inventory.serialLine', { serial: g.serial }) : '' }))}
    value={defaultKeeper(toMerge).id}
    onselect={(keepId) => selection.merge(keepId, mergeType)}
    oncancel={() => (selection.dialog = null)}
  />
{/if}

{#if dialog === 'retire' && toRetire.length}
  <RetirePieceDialog name={toRetire[0].name} computer={toRetire.length === 1 && toRetire[0].type === 'computer'} count={toRetire.length} oncancel={() => (selection.dialog = null)} onconfirm={(reason) => selection.retire(reason)} />
{/if}

{#if dialog === 'delete' && count}
  <Md3Dialog
    class="bc-gear-selection--forever"
    title={count > 1 ? t('gear.forever.titleMany', { n: count }) : t('gear.forever.title')}
    text={count > 1 ? t('gear.forever.textMany') : t('gear.forever.text', { name: nameOne })}
    role="alertdialog"
    oncancel={() => (selection.dialog = null)}
  >
    <span></span>
    {#snippet actions()}
      <button type="button" onclick={() => (selection.dialog = null)}>{t('gear.retire.cancel')}</button>
      <button type="button" class="bc-gear-selection--forever-confirm" onclick={() => selection.remove()}>{t('gear.forever.confirm')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    :global(.bc-md3-dialog--actions button.bc-gear-selection--forever-confirm) {
      color: var(--bc-alarm);
    }
  }
</style>
