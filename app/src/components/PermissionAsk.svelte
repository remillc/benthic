<script>
  // @ts-check
  // A permission's explanation before the system's own request (task 2026-12-26-679; mock-ups docs/mockups/*-autorisation-*,
  // sync-notif-explication-android, ios-sync-notif-explication): the icon centred with no background, a title that says what
  // the diver gains, what Benthic does with it and does not do, then in bold « Touchez « Continuer » pour autoriser Benthic à
  // … ». Android: a basic dialog, the title at the start, « Plus tard » and « Continuer » at the bottom right. iPhone: a bottom
  // sheet; iPad: a card in the middle; both with a filled « Continuer » above « Plus tard ». « Continuer » (`oncontinue`) opens
  // the system request; « Plus tard » (`onlater`, Back, Escape, the scrim) closes it, and the next use asks again.
  import Md3Dialog from './Md3Dialog.svelte';
  import Icon from './Icon.svelte';
  import { ios, layout } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   icon: 'permissionPin'|'permissionCamera'|'permissionBell'|'permissionBluetooth',
   *   title: string,
   *   text: string,
   *   note: string,
   *   action: string,
   *   continueLabel?: string,
   *   laterLabel?: string,
   *   oncontinue: () => void,
   *   onlater: () => void,
   * }}
   */
  let { icon, title, text, note, action, continueLabel = t('permission.continue'), laterLabel = t('permission.later'), oncontinue, onlater } = $props();

  // The Md3Dialog's `icon` snippet below takes the name `icon` in its block.
  const iconName = $derived(icon);
  const id = `bc-permission-ask-${Math.random().toString(36).slice(2, 9)}`;

  /** @param {HTMLElement} node */
  function portal(node) {
    document.body.appendChild(node);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      onlater();
    };
    node.addEventListener('bc-cancel', cancel);
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
      },
    };
  }
</script>

{#if ios}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bc-permission-ask modal-in" class:bc-permission-ask--sheet={layout.phone} class:bc-permission-ask--card={!layout.phone} use:portal onkeydown={(e) => e.key === 'Escape' && onlater()}>
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="bc-permission-ask--scrim" onclick={onlater}></div>
    <div class="bc-permission-ask--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1">
      <span class="bc-permission-ask--icon" aria-hidden="true"><Icon name={icon} size={32} weight={2} /></span>
      <h2 {id} class="bc-permission-ask--title">{title}</h2>
      <p class="bc-permission-ask--text">{text}</p>
      <p class="bc-permission-ask--note">{note}</p>
      <p class="bc-permission-ask--action">{action}</p>
      <button type="button" class="bc-permission-ask--continue" data-action="continue" onclick={oncontinue}>{continueLabel}</button>
      <button type="button" class="bc-permission-ask--later" data-action="later" onclick={onlater}>{laterLabel}</button>
    </div>
  </div>
{:else}
  <Md3Dialog {title} class="bc-permission-ask bc-permission-ask--dialog" oncancel={onlater} centered="icon">
    {#snippet icon()}<span class="bc-permission-ask--icon" aria-hidden="true"><Icon name={iconName} size={28} weight={2} /></span>{/snippet}
    <div class="bc-permission-ask--body">
      <p class="bc-permission-ask--text">{text}</p>
      <p class="bc-permission-ask--text">{note}</p>
      <p class="bc-permission-ask--action">{action}</p>
    </div>
    {#snippet actions()}
      <button type="button" class="bc-md3-dialog--link" data-action="later" onclick={onlater}>{laterLabel}</button>
      <button type="button" class="bc-md3-dialog--link" data-action="continue" onclick={oncontinue}>{continueLabel}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    .bc-permission-ask--icon {
      display: flex;
      justify-content: center;
      color: var(--bc-permission-icon);
    }

    /* Android: the dialog leaves 16 dp on each side of a phone (358 dp on a 390 dp screen). */
    :global(.bc-permission-ask--dialog .bc-md3-dialog--surface) {
      width: min(560px, calc(100% - 32px));
    }

    /* The first line 8 dp under the title (autorisation-localisation-android); a negative margin would be clipped by
       the scrolling content. */
    :global(.bc-permission-ask--dialog .bc-md3-dialog--surface h2) {
      margin-bottom: 8px;
    }

    .bc-permission-ask--body {
      padding: 0 24px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;

      & .bc-permission-ask--text {
        margin: 0;
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }

      & .bc-permission-ask--action {
        margin: 0;
        font-size: 14px;
        line-height: 20px;
        font-weight: 600;
        color: var(--bc-text);
      }
    }

    /* iPhone: a bottom sheet; iPad: a card in the middle. */
    .bc-permission-ask--sheet,
    .bc-permission-ask--card {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      justify-content: center;
      font-family: -apple-system, 'SF Pro Text', system-ui, sans-serif;
    }

    .bc-permission-ask--sheet {
      align-items: flex-end;
    }

    .bc-permission-ask--card {
      align-items: center;
    }

    .bc-permission-ask--scrim {
      position: absolute;
      inset: 0;
      background: rgb(0 0 0 / 0.3);
    }

    .bc-permission-ask--surface {
      position: relative;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      text-align: center;
      background: var(--bc-permission-sheet);
      color: var(--bc-permission-ink);
      outline: none;
    }

    .bc-permission-ask--sheet .bc-permission-ask--surface {
      width: 100%;
      padding: 28px 24px max(40px, env(safe-area-inset-bottom, 0px));
      border-radius: 12px 12px 0 0;
      animation: bc-permission-ask-rise 280ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
    }

    .bc-permission-ask--card .bc-permission-ask--surface {
      width: min(420px, calc(100% - 48px));
      padding: 28px 24px 20px;
      border-radius: 14px;
    }

    @keyframes bc-permission-ask-rise {
      from {
        transform: translateY(100%);
      }
    }

    .bc-permission-ask--title {
      margin: 16px 0 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 700;
    }

    .bc-permission-ask--surface .bc-permission-ask--text {
      margin: 8px 0 0;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-permission-text);
    }

    .bc-permission-ask--note {
      margin: 6px 0 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-permission-note);
    }

    .bc-permission-ask--surface .bc-permission-ask--action {
      margin: 12px 0 0;
      font-size: 15px;
      line-height: 21px;
      font-weight: 600;
    }

    .bc-permission-ask--continue,
    .bc-permission-ask--later {
      width: 100%;
      border: none;
      padding: 0;
      font: inherit;
      font-size: 17px;
      cursor: pointer;
    }

    .bc-permission-ask--continue {
      margin-top: 24px;
      height: 50px;
      border-radius: 12px;
      background: var(--bc-permission-filled);
      color: var(--bc-on-permission-filled);
      font-weight: 600;
    }

    .bc-permission-ask--later {
      margin-top: 8px;
      height: 44px;
      background: none;
      color: var(--bc-permission-link);
    }
  }
</style>
