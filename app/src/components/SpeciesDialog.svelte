<script>
  // @ts-check
  // The dialogs of « Faune et flore » on a tablet and a computer (task 2026-12-22-653; android-tablette-faune-ajouter-paysage,
  // -saisie-, -observation-): a box 72 px from the top, centred, 28 px corners, its title then « Enregistrer » (when `onsave`) and the
  // close button; the content scrolls under them. Moved under <body> so that no page transform clips it; Escape and the system Back
  // close it (lib/back-button.js: `bc-md3-dialog` answers « bc-cancel »).
  // `onback` (task 2026-12-24-670: the observation opened from the search results): a ← at the left of the title goes back to the
  // dialog under it, and Escape and the system Back do the same; the ✕ stays and closes everything, except on an Android phone where
  // the ← replaces it. `hidden`: the dialog stays mounted, out of sight, so that its content keeps its state (the results' query
  // and scroll position) while another dialog is over it.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { ios, desktopApp, layout } from '../lib/layout.svelte.js';

  /**
   * @type {{ title: string, width?: number, onclose: () => void, onback?: (() => void)|null, backLabel?: string, hidden?: boolean, onsave?: (() => void)|null, saveDisabled?: boolean, class?: string, children: import('svelte').Snippet }}
   */
  let { title, width = 560, onclose, onback = null, backLabel = '', hidden = false, onsave = null, saveDisabled = false, class: extra = '', children } = $props();

  /** Android phone: the ← takes the ✕'s place. */
  const backOnly = $derived(!!onback && layout.phone && !ios && !desktopApp);
  /** Escape, the system Back and the scrim: one step back when there is one. */
  const dismiss = () => (onback ? onback() : onclose());
  /** @type {HTMLElement|null} */
  let box = $state(null);
  // Shown again (the dialog over it went back): the focus returns to this one.
  $effect(() => {
    if (!hidden) queueMicrotask(() => box?.focus({ preventScroll: true }));
  });

  const id = `bc-species-dialog-${Math.random().toString(36).slice(2, 9)}`;

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      dismiss();
    };
    node.addEventListener('bc-cancel', cancel);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
        previous?.focus?.();
      },
    };
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-md3-dialog bc-species-dialog {extra}" class:modal-in={!hidden} class:bc-species-dialog--hidden={hidden} inert={hidden} use:portal onkeydown={keydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="bc-species-dialog--scrim" onclick={dismiss}></div>
  <div class="bc-species-dialog--box" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" bind:this={box} style="width: min({width}px, calc(100% - 48px))">
    <div class="bc-species-dialog--head" class:bc-species-dialog--with-back={!!onback}>
      {#if onback}
        <button type="button" class="bc-species-dialog--back" aria-label={backLabel || t('species.backToResults')} onclick={onback}><Icon name="arrowBackLine" size={24} weight={2} /></button>
      {/if}
      <h2 {id} class="bc-species-dialog--title">{title}</h2>
      {#if onsave}
        <button type="button" class="bc-species-dialog--save" disabled={saveDisabled} onclick={onsave}>{t('species.save')}</button>
      {/if}
      {#if !backOnly}
        <button type="button" class="bc-species-dialog--close" aria-label={t('species.close')} onclick={onclose}><Icon name="close" size={24} weight={2} /></button>
      {/if}
    </div>
    <div class="bc-species-dialog--body" data-bc-scroll>{@render children()}</div>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-species-dialog {
      position: fixed;
      inset: 0;
      z-index: 13500;
      font-family: inherit;
    }

    .bc-species-dialog--hidden {
      visibility: hidden;
    }

    .bc-species-dialog--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-species-dialog--box {
      position: absolute;
      left: 50%;
      top: calc(var(--bc-safe-top, 0px) + 48px);
      transform: translateX(-50%);
      max-height: calc(100% - var(--bc-safe-top, 0px) - var(--bc-safe-bottom, 0px) - 80px);
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      /* The mock-ups set no line height: the font's own. */
      line-height: normal;
      overflow: hidden;
      border-radius: 28px;
      background: var(--bc-background);
      color: var(--bc-text);
      box-shadow: 0 8px 32px rgb(0 0 0 / 0.25);
      outline: none;
    }

    :global(.md) .bc-species-dialog--box {
      animation: bc-species-dialog-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    :global(.md) .bc-species-dialog--scrim {
      animation: bc-species-dialog-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    @keyframes bc-species-dialog-fade {
      from {
        opacity: 0;
      }
    }

    .bc-species-dialog--head {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 16px 16px 8px 24px;
    }

    /* The board's header with a ←: 8 px before the 48 px button, 4 px between the items. */
    .bc-species-dialog--with-back {
      gap: 4px;
      padding-left: 8px;
    }

    .bc-species-dialog--back {
      flex: none;
      width: 48px;
      height: 48px;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-dialog--title {
      flex: 1;
      margin: 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }

    .bc-species-dialog--save {
      width: auto;
      height: 40px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-species-accent);
      color: var(--bc-on-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 500;

      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-species-dialog--close {
      flex: none;
      width: 40px;
      height: 40px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-dialog--body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 0 0 20px;
    }
  }
</style>
