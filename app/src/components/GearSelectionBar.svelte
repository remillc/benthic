<script>
  // @ts-check
  // The bar shown while pieces of the equipment are checked (to-do 227): ✕ to leave the selection, the number checked, and
  // ⋮ with « Fusionner les <type> », « Retirer de l'équipement » and « Supprimer ». On the phone it covers the top bar, on a wide
  // screen it takes the place of the list's title. Back leaves the selection first (lib/back-button.js: `bc-cancel`).
  import Icon from './Icon.svelte';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { ios } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ selection: ReturnType<typeof import('../lib/gear-selection.svelte.js').createGearSelection>, overlay?: boolean }} */
  let { selection, overlay = false } = $props();

  /** Back leaves the selection (lib/back-button.js sends `bc-cancel` to the bar). @param {HTMLElement} el */
  function cancelable(el) {
    const leave = () => selection.clear();
    el.addEventListener('bc-cancel', leave);
    return { destroy: () => el.removeEventListener('bc-cancel', leave) };
  }

  /** @param {MouseEvent} e */
  function more(e) {
    openPopupMenu(/** @type {HTMLElement} */ (e.currentTarget), selection.menu(), t('gear.inventory.more'));
  }
</script>

<div class="bc-gear-selection-bar" class:bc-gear-selection-bar--overlay={overlay} role="toolbar" aria-label={t('gear.inventory.selected', { n: selection.pieces.length })} use:cancelable>
  <button type="button" class="bc-gear-selection-bar--icon" onclick={() => selection.clear()}>
    <Icon name="close" size={24} /><span class="bc-sr-only">{t('gear.inventory.selectionClose')}</span>
  </button>
  <span class="bc-gear-selection-bar--count" role="status">{t('gear.inventory.selected', { n: selection.pieces.length })}</span>
  <button type="button" class="bc-gear-selection-bar--icon bc-gear-selection-bar--more" aria-haspopup="menu" onclick={more}>
    <Icon name={ios ? 'ellipsis' : 'more'} size={ios ? 28 : 24} weight={ios ? 1.6 : 4} /><span class="bc-sr-only">{t('gear.inventory.more')}</span>
  </button>
</div>

<style>
  @layer bc.components {
    .bc-gear-selection-bar {
      min-height: 56px;
      padding: 0 8px 0 4px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--bc-surface-2);
      color: var(--bc-text);
    }

    .bc-gear-selection-bar--overlay {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 600;
      height: calc(var(--f7-navbar-height) + var(--f7-safe-area-top));
      padding-top: var(--f7-safe-area-top);
    }

    .bc-gear-selection-bar--icon {
      width: 48px;
      height: 48px;
      border: 0;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      color: inherit;
      cursor: pointer;
    }

    .bc-gear-selection-bar--count {
      font-size: 22px;
      line-height: 28px;
    }

    .bc-gear-selection-bar--more {
      margin-left: auto;
    }
  }
</style>
