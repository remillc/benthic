<script>
  // @ts-check
  // The title line of a bottom dialog: the title, an optional action before the close button, and, on a tablet or a
  // desktop, the ✕ at the right end, centred on the title (decision of 30 November 2026). Under 768 px the ✕ is hidden
  // (the phone's forms close by swipe or by their own buttons). The dialog's own title class goes on the row: it gives
  // the row its margins and the title's type; the heading inherits the type.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ title: string, onclose: () => void, id?: string, class?: string, children?: import('svelte').Snippet }} */
  let { title, onclose, id, class: cls = '', children } = $props();
</script>

<div class="bc-dialog-title {cls}">
  <h2 {id} class="bc-dialog-title--text">{title}</h2>
  {@render children?.()}
  <button type="button" class="bc-dialog-title--close" aria-label={t('nav.close')} onclick={onclose}><Icon name="close" size={24} /></button>
</div>

<style>
  @layer bc.components {
    .bc-dialog-title {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-dialog-title--text {
      flex: 1;
      min-width: 0;
      margin: 0;
      font: inherit;
      color: inherit;
    }

    .bc-dialog-title--close {
      flex: none;
      width: 48px;
      height: 48px;
      margin: -10px -12px -10px 0;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    @media (max-width: 767px) {
      .bc-dialog-title--close {
        display: none;
      }
    }
  }
</style>
