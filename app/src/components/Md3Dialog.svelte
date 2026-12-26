<script>
  // @ts-check
  // Basic dialog of Material 3, as the Settings mock-ups draw it
  // (docs/mockups/reglages-*-android.dc.html): 28 dp corners, a 24 sp headline,
  // the content, then text buttons at the bottom right. Moved under <body> so
  // that no page transform can clip it; Escape and the system Back cancel it
  // (lib/back-button.js). On iOS the same dialog with the system's corners.

  /**
   * @type {{
   *   title: string,
   *   text?: string,
   *   oncancel: () => void,
   *   children: import('svelte').Snippet,
   *   actions: import('svelte').Snippet,
   *   class?: string,
   *   role?: 'dialog'|'alertdialog',
   *   eyebrow?: string,
   *   onclose?: () => void,
   *   closeLabel?: string,
   *   icon?: import('svelte').Snippet,
   *   footer?: import('svelte').Snippet,
   *   centered?: boolean|'icon',
   *   top?: number|null,
   * }}
   * `top`: the surface's top edge in px from the window's top, as some mock-ups place it (kit-enregistrer-nom-android:
   * 250); the middle of the window by default.
   * `centered`: the icon, the title and the text in the middle (with an icon); 'icon': the icon alone in the middle, the title at the
   * start (a permission's explanation); false: what `icon` draws stands above the title, at the start.
   */
  import { fitButtons } from '../lib/dialog-fit.js';
  import Icon from './Icon.svelte';

  let { title, text = '', oncancel, children, actions, class: extraClass = '', role = 'dialog', eyebrow = '', onclose, closeLabel = '', icon, footer, centered = true, top = null } = $props();

  const id = `bc-dialog-${Math.random().toString(36).slice(2, 9)}`;

  /**
   * The buttons stack when they do not fit on one line (task 2026-11-14-143): measured once
   * drawn, and again when the dialog changes width (rotation, font size).
   * @param {HTMLElement} surface
   */
  function fit(surface) {
    const row = /** @type {HTMLElement|null} */ (surface.querySelector('.bc-md3-dialog--actions'));
    const measure = () => fitButtons(surface, row);
    requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return { destroy: () => observer.disconnect() };
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      oncancel();
    };
    node.addEventListener('bc-cancel', cancel);
    // The dialog takes the focus (a screen reader reads its title); Tab then
    // reaches the selected choice, without a focus ring drawn at opening.
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"], [role="alertdialog"]'))?.focus({ preventScroll: true }));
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
      oncancel();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-md3-dialog modal-in {extraClass}" class:bc-md3-dialog--at-top={top != null} style:padding-top={top != null ? `${top}px` : undefined} use:portal onkeydown={keydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="bc-md3-dialog--scrim" onclick={oncancel}></div>
  <div class="bc-md3-dialog--surface" {role} aria-modal="true" aria-labelledby={id} tabindex="-1" use:fit>
    <!-- The wizard dialogs (the CSV import): a small line above the title and a close button at the top right. -->
    {#if eyebrow}<p class="bc-md3-dialog--eyebrow">{eyebrow}</p>{/if}
    {#if onclose}
      <button type="button" class="bc-md3-dialog--close" aria-label={closeLabel} onclick={onclose}><Icon name="close" size={22} /></button>
    {/if}
    {#if icon}<div class={centered ? 'bc-md3-dialog--icon' : 'bc-md3-dialog--above'}>{@render icon()}</div>{/if}
    <h2 {id} class:bc-md3-dialog--centered={!!icon && centered === true}>{title}</h2>
    {#if text}<p class="bc-md3-dialog--text" class:bc-md3-dialog--centered={!!icon && centered === true}>{text}</p>{/if}
    <div class="bc-md3-dialog--content" data-bc-scroll>{@render children()}</div>
    {#if footer}<div class="bc-md3-dialog--footer">{@render footer()}</div>{/if}
    <div class="bc-md3-dialog--actions">{@render actions()}</div>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-md3-dialog {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: inherit;
    }

    .bc-md3-dialog.bc-md3-dialog--at-top {
      align-items: flex-start;
    }

    .bc-md3-dialog--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-md3-dialog--surface {
      position: relative;
      box-sizing: border-box;
      width: min(560px, calc(100% - 48px));
      max-height: calc(100% - 96px);
      display: flex;
      flex-direction: column;
      padding: 24px 0 24px;
      border-radius: 28px;
      background: var(--bc-dialog);
      color: var(--bc-text);
      outline: none;
    }

    /* Android: the dialog grows in from 90 % (spatial spring) while it fades in
       (effects spring); the scrim fades in. It is removed at once on closing. */
    :global(.md) .bc-md3-dialog--surface {
      animation:
        bc-dialog-grow var(--bc-motion-spatial-fast-ms) var(--bc-motion-spatial-fast) backwards,
        bc-dialog-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    :global(.md) .bc-md3-dialog--scrim {
      animation: bc-dialog-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    @keyframes bc-dialog-grow {
      from {
        transform: scale(0.9);
      }
    }

    @keyframes bc-dialog-fade {
      from {
        opacity: 0;
      }
    }

    .bc-md3-dialog--eyebrow {
      margin: -4px 64px 2px 24px;
      color: var(--bc-release-link);
      font-size: 12px;
      line-height: 16px;
      font-weight: 500;
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }

    .bc-md3-dialog--close {
      position: absolute;
      top: 16px;
      right: 16px;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }
    }

    /* A hero icon above the title (the done dialogs): icon, title and line are centred. */
    .bc-md3-dialog--icon {
      display: flex;
      justify-content: center;
      margin: 0 24px 16px;
    }

    /* What stands above the title, at the start (the « Benthic+ » chip of the logbook's transfer). */
    .bc-md3-dialog--above {
      margin: 0 24px;
    }

    .bc-md3-dialog--centered {
      text-align: center;
    }

    h2 {
      margin: 0 24px 16px;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-md3-dialog--text {
      margin: -8px 24px 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-md3-dialog--content {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }

    /* A line under the content that does not scroll with it, above the buttons. */
    .bc-md3-dialog--footer {
      flex: none;
      margin: 12px 24px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-md3-dialog--actions {
      margin: 10px 12px 0 24px;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;

      & :global(button) {
        /* Framework7 stretches buttons: text buttons keep their own width. */
        width: auto;
        flex: none;
        height: 40px;
        padding: 0 12px;
        border: none;
        border-radius: 20px;
        background: none;
        color: var(--bc-action);
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        letter-spacing: 0.1px;
        white-space: nowrap;
        cursor: pointer;
      }

      & :global(.bc-md3-dialog--start) {
        margin-right: auto;
      }

      /* The main action, the last button, in 600 (reglages2-gaz-nombre-android). */
      & :global(button:last-child) {
        font-weight: 600;
      }

      /* The main action filled in the secondary colour, the other one a link-coloured text button, both 600
         (bureau-reglages-equipement-type, bureau-reglages-equipement-lest). */
      & :global(.bc-md3-dialog--filled) {
        padding: 0 24px;
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);
        font-weight: 600;
      }

      & :global(.bc-md3-dialog--link) {
        color: var(--bc-dialog-link);
        font-weight: 600;
      }
    }

    /* Not on one line: one per line, aligned to the end, the main action (the last) on top. */
    :global(.bc-dialog-stacked) .bc-md3-dialog--actions {
      flex-direction: column-reverse;
      align-items: flex-end;

      :global(button) {
        max-width: 100%;
        height: auto;
        min-height: 40px;
        padding: 10px 12px;
        line-height: 20px;
        white-space: normal;
        text-align: end;
      }

      :global(.bc-md3-dialog--start) {
        margin-right: 0;
      }
    }

    /* iOS: the dim of an iOS alert, black at 20 % (task 2026-12-02-479), not Material's 32 % scrim. */
    :global(.ios) .bc-md3-dialog--scrim {
      background: var(--bc-ios-alert-scrim);
    }

    :global(.ios) .bc-md3-dialog--surface {
      width: min(400px, calc(100% - 48px));
      border-radius: 14px;
    }

    :global(.ios) h2 {
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
      text-align: center;
    }

    :global(.ios) .bc-md3-dialog--actions :global(button) {
      font-size: 17px;
      letter-spacing: 0;
    }

    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-md3-dialog--actions :global(button) {
        transition: box-shadow 120ms linear;
      }
      .bc-md3-dialog--actions :global(button:not(:disabled):hover) {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-md3-dialog--actions :global(button) {
        transition: none;
      }
    }
  }
</style>
