<script>
  // @ts-check
  // The dialogs of « Faune et flore » on a tablet and a computer (task 2026-12-22-653; android-tablette-faune-ajouter-paysage,
  // -saisie-, -observation-): a box 72 px from the top, centred, 28 px corners, its title then its main action (when `onaction`:
  // `actionLabel`, with a + when `actionPlus`; task 2026-12-24-673: « + Ajouter à la plongée », « + Ajouter ») and the close button; the content scrolls under them. Moved under <body> so that no page transform clips it; Escape and the system Back
  // close it (lib/back-button.js: `bc-md3-dialog` answers « bc-cancel »).
  // `onback` (task 2026-12-24-670: the observation opened from the search results): a ← at the left of the title goes back to the
  // dialog under it, and Escape and the system Back do the same; the ✕ stays and closes everything, except on an Android phone where
  // the ← replaces it. `hidden`: the dialog stays mounted, out of sight, so that its content keeps its state (the results' query
  // and scroll position) while another dialog is over it. `top`: the box's distance from under the status bar (48 px; the drawing
  // picker's 16 px, with `compact` for its tighter header). `closeButton` false: no ✕ (the picker has its ← only).
  // Its look follows the device (lib/species-look.js): on an Android phone a full page (faune-*-android: the top app bar, its leading
  // ✕, ‹ for « Ajouter une espèce » (`lead` 'chevron') or ← when it goes back, the title, the main action as a filled pill, no ✕ on
  // the right); on an iPhone an iOS page sheet (ios-faune-*: from 2 px under the status bar to the bottom, its bar « Annuler » /
  // title / action, « ‹ Résultats » or « ‹ Retour » when it goes back, « OK » alone when `done`: an observation, saved as it
  // changes); on an iPad the same bar on a 540 px form sheet (tablette-faune-*). The bodies read the same look for their own layout.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * @type {{ title: string, width?: number, top?: number, compact?: boolean, onclose: () => void, onback?: (() => void)|null, backLabel?: string, hidden?: boolean, onaction?: (() => void)|null, actionLabel?: string, iosActionLabel?: string, actionPlus?: boolean, actionDisabled?: boolean, closeButton?: boolean, lead?: 'close'|'chevron', done?: boolean, iosBackLabel?: string, iosWidth?: number, iosTop?: number, class?: string, children: import('svelte').Snippet }}
   */
  let { title, width = 560, top = 48, compact = false, onclose, onback = null, backLabel = '', hidden = false, onaction = null, actionLabel = '', iosActionLabel = '', actionPlus = false, actionDisabled = false, closeButton = true, lead = 'close', done = false, iosBackLabel = '', iosWidth = 540, iosTop = 36, class: extra = '', children } = $props();

  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  /** Android phone: the ← takes the ✕'s place. */
  const backOnly = $derived(!!onback && look === 'page');
  /** The box's place and size: the dialog's, the iPad form sheet's; a page and the iPhone sheet fill the window (CSS). */
  const boxStyle = $derived(look === 'ios-pad' ? `width: min(${iosWidth}px, calc(100% - 48px)); --bc-species-dialog-top: ${iosTop}px` : look === 'dialog' ? `width: min(${width}px, calc(100% - 48px)); --bc-species-dialog-top: ${top}px` : '');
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
<div class="bc-md3-dialog bc-species-dialog bc-species-dialog--{look} {extra}" class:modal-in={!hidden} class:bc-species-dialog--hidden={hidden} inert={hidden} use:portal onkeydown={keydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="bc-species-dialog--scrim" onclick={look === 'page' || look === 'ios-phone' ? undefined : dismiss}></div>
  <div class="bc-species-dialog--box" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" bind:this={box} style={boxStyle}>
    {#if iosLook}
      <div class="bc-species-dialog--ios-bar">
        <span class="bc-species-dialog--ios-start">
          {#if onback}
            <button type="button" class="bc-species-dialog--ios-link bc-species-dialog--ios-back" aria-label={backLabel || t('species.backToResults')} onclick={onback}><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M10 3L3 10l7 7" /></svg>{iosBackLabel || t('species.back')}</button>
          {:else if !done && closeButton}
            <button type="button" class="bc-species-dialog--ios-link" onclick={onclose}>{t('species.cancel')}</button>
          {/if}
        </span>
        <h2 {id} class="bc-species-dialog--ios-title">{title}</h2>
        <span class="bc-species-dialog--ios-end">
          {#if onaction}
            <button type="button" class="bc-species-dialog--ios-link bc-species-dialog--ios-strong bc-species-dialog--save" disabled={actionDisabled} onclick={onaction}>{iosActionLabel || actionLabel}</button>
          {:else if done}
            <button type="button" class="bc-species-dialog--ios-link bc-species-dialog--ios-strong" onclick={onclose}>{t('species.done')}</button>
          {/if}
        </span>
      </div>
    {:else}
      <div class="bc-species-dialog--head" class:bc-species-dialog--with-back={!!onback} class:bc-species-dialog--compact={compact}>
        {#if look === 'page' && !onback}
          <button type="button" class="bc-species-dialog--back" aria-label={lead === 'chevron' ? t('species.back') : t('species.close')} onclick={onclose}>
            {#if lead === 'chevron'}<svg class="bc-species-dialog--chevron" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{:else}<Icon name="close" size={24} weight={2} />{/if}
          </button>
        {:else if onback}
          <button type="button" class="bc-species-dialog--back" aria-label={backLabel || t('species.backToResults')} onclick={onback}><Icon name="arrowBackLine" size={24} weight={2} /></button>
        {/if}
        <h2 {id} class="bc-species-dialog--title">{title}</h2>
        {#if onaction}
          <button type="button" class="bc-species-dialog--save" class:bc-species-dialog--save-plus={actionPlus} disabled={actionDisabled} onclick={onaction}>
            {#if actionPlus}<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>{/if}{actionLabel}
          </button>
        {/if}
        {#if look !== 'page' && !backOnly && closeButton}
          <button type="button" class="bc-species-dialog--close" aria-label={t('species.close')} onclick={onclose}><Icon name="close" size={24} weight={2} /></button>
        {/if}
      </div>
    {/if}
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
      top: calc(var(--bc-safe-top, 0px) + var(--bc-species-dialog-top, 48px));
      transform: translateX(-50%);
      max-height: calc(100% - var(--bc-safe-top, 0px) - var(--bc-safe-bottom, 0px) - var(--bc-species-dialog-top, 48px) - 32px);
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

    /* The drawing picker's header (*-faune-saisie-dessins): 12 px above, 4 px under. */
    .bc-species-dialog--compact {
      padding-top: 12px;
      padding-bottom: 4px;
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

      & svg {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
      }
    }

    /* « + Ajouter à la plongée », « + Ajouter »: the plus 14 px from the left edge, 8 px before the label. */
    .bc-species-dialog--save-plus {
      padding: 0 20px 0 14px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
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

    /* ---- An Android phone (faune-*-android): a full page, the top app bar under the status bar ---- */
    .bc-species-dialog--page {
      & .bc-species-dialog--scrim {
        background: var(--bc-background);
      }

      & .bc-species-dialog--box {
        inset: 0;
        transform: none;
        width: auto;
        max-height: none;
        border-radius: 0;
        box-shadow: none;
      }

      & .bc-species-dialog--head {
        height: 64px;
        box-sizing: content-box;
        padding: var(--bc-safe-top, 0px) 4px 0;
        gap: 0;
      }

      & .bc-species-dialog--title {
        margin-left: 4px;
        font-family: var(--bc-title-font);
        font-size: 22px;
        line-height: 28px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      & .bc-species-dialog--save,
      & .bc-species-dialog--save-plus {
        flex: none;
        margin-right: 8px;
        padding: 0 16px 0 12px;
        gap: 6px;
      }

      & .bc-species-dialog--body {
        padding-bottom: calc(var(--bc-safe-bottom, 0px) + 24px);
      }
    }

    :global(.md) .bc-species-dialog--page .bc-species-dialog--box {
      animation: bc-species-dialog-rise var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    @keyframes bc-species-dialog-rise {
      from {
        opacity: 0;
        transform: translateY(24px);
      }
    }

    .bc-species-dialog--chevron {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* ---- iPhone and iPad (ios-faune-*, tablette-faune-*): an iOS sheet and its bar ---- */
    .bc-species-dialog--ios-phone {
      & .bc-species-dialog--scrim {
        background: var(--bc-species-ios-behind);
      }

      & .bc-species-dialog--box {
        left: 0;
        right: 0;
        bottom: 0;
        top: calc(var(--bc-safe-top, 0px) + 2px);
        transform: none;
        width: auto;
        max-height: none;
        border-radius: 12px 12px 0 0;
        box-shadow: none;
        animation: bc-species-dialog-sheet 0.35s cubic-bezier(0.32, 0.72, 0, 1) backwards;
      }

      & .bc-species-dialog--body {
        padding-bottom: calc(var(--bc-safe-bottom, 0px) + 24px);
      }
    }

    @keyframes bc-species-dialog-sheet {
      from {
        transform: translateY(100%);
      }
    }

    .bc-species-dialog--ios-pad {
      & .bc-species-dialog--scrim {
        background: var(--bc-species-ios-scrim);
      }

      & .bc-species-dialog--box {
        max-height: calc(100% - var(--bc-safe-top, 0px) - var(--bc-species-dialog-top, 36px) - 40px);
        border-radius: 14px;
        box-shadow: 0 10px 40px rgb(0 0 0 / 0.25);
      }
    }

    .bc-species-dialog--ios-phone,
    .bc-species-dialog--ios-pad {
      & .bc-species-dialog--box {
        color: var(--bc-species-ios-ink);
      }

      & .bc-species-dialog--body {
        padding-bottom: 20px;
      }
    }

    .bc-species-dialog--ios-bar {
      flex: none;
      /* 56 px and the hairline under it, as the boards draw it. */
      height: 56px;
      box-sizing: content-box;
      padding: 0 16px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      border-bottom: 0.5px solid var(--bc-separator);
      background: var(--bc-ios-bar);
    }

    .bc-species-dialog--ios-start {
      display: flex;
      min-width: 0;
    }

    .bc-species-dialog--ios-end {
      display: flex;
      justify-content: flex-end;
      min-width: 0;
    }

    .bc-species-dialog--ios-title {
      margin: 0;
      padding: 0 8px;
      font-family: inherit;
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-species-dialog--ios-link {
      width: auto;
      height: 44px;
      padding: 0;
      border: none;
      border-radius: 0;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 17px;
      font-weight: 400;
      white-space: nowrap;

      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-species-dialog--ios-strong {
      font-weight: 600;
    }

    .bc-species-dialog--ios-back {
      margin-left: -6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;

      & svg {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
  }
</style>
