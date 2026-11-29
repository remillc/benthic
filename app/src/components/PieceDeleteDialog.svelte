<script>
  // @ts-check
  // « Supprimer » from the edit of a piece in its pane (task 2026-11-29-429): the same confirmation as the piece sheet's, then
  // the list. The piece, its photos and its history go; the dives stay in the logbook.
  import Md3Dialog from './Md3Dialog.svelte';
  import { change } from '../lib/inventory.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ piece: { id: string, name: string }, f7router: any, onclose: () => void }} */
  let { piece, f7router, onclose } = $props();

  async function removeForGood() {
    // The page drops its copy of the piece when the dialog closes: keep the id first.
    const id = piece.id;
    onclose();
    try {
      await change((inv) => inv.deleteGear(id));
      showSnackbar(t('gear.piece.deleted'));
      f7router.navigate('/profile/gear/', { reloadCurrent: true, animate: false });
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'gear.inventory.saveFailed'));
    }
  }
</script>

<Md3Dialog class="bc-piece-forever" title={t('gear.forever.title')} text={t('gear.forever.text', { name: piece.name })} role="alertdialog" oncancel={onclose}>
  <span></span>
  {#snippet actions()}
    <button type="button" onclick={onclose}>{t('gear.retire.cancel')}</button>
    <button type="button" class="bc-piece-delete-dialog--confirm" onclick={removeForGood}>{t('gear.forever.confirm')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    :global(.bc-md3-dialog--actions button.bc-piece-delete-dialog--confirm) {
      color: var(--bc-alarm);
    }
  }
</style>
