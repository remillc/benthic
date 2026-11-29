<script>
  // @ts-check
  // The header of a piece's edit in its pane on a tablet in landscape and on the desktop (task 2026-11-29-429, docs/mockups/
  // bureau-profil-piece-modifier): « Enregistrer » and a ⋮ menu with « Dupliquer » and « Supprimer » (red). The delete asks
  // first (`PieceDeleteDialog`, as the piece sheet's menu does); the dives stay in the logbook.
  import Icon from './Icon.svelte';
  import { gear, change } from '../lib/inventory.svelte.js';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t } from '../lib/i18n.js';

  /**
   * `piece`: the piece being edited; `f7router`: the page's router; `ondelete`: the page asks to confirm (its dialog,
   * `PieceDeleteDialog`, lives outside the navbar, which Framework7 may draw again).
   * @type {{ piece?: { id: string, name: string, type: string }, f7router: any, ondelete: () => void }}
   */
  let { piece, f7router, ondelete } = $props();

  function refused() {
    showSnackbar(t('gear.inventory.readOnlyRefused'));
  }

  async function duplicate() {
    if (!piece) return;
    try {
      const copy = await change((inv) => inv.duplicateGear(/** @type {{ id: string }} */ (piece).id));
      showSnackbar(t('gear.piece.duplicated'));
      // The copy opens in the same pane, ready to be changed; its own Back goes to its sheet.
      f7router.navigate(`/profile/gear/${copy.id}/${copy.type === 'computer' ? 'edit-computer' : 'edit'}`, { reloadCurrent: true, animate: false });
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'gear.inventory.saveFailed'));
    }
  }

  /** @param {MouseEvent} e */
  function more(e) {
    openPopupMenu(
      /** @type {HTMLElement} */ (e.currentTarget),
      [
        { label: t('gear.piece.duplicate'), onclick: () => (gear.readOnly ? refused() : duplicate()), disabled: !piece },
        { label: t('gear.piece.delete'), onclick: () => (gear.readOnly ? refused() : ondelete()), danger: true, disabled: !piece },
      ],
      t('gear.piece.more'),
    );
  }
</script>

<button type="button" class="bc-piece-edit-menu" aria-haspopup="menu" aria-label={t('gear.piece.more')} onclick={more}><Icon name="more" weight={4} /></button>

<style>
  @layer bc.components {
    .bc-piece-edit-menu {
      width: 48px;
      height: 48px;
      margin-inline-end: 4px;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      color: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  }
</style>
