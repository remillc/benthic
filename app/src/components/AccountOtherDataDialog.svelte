<script>
  // @ts-check
  // « Données d’un autre compte » (inbox task 2026-12-06-520; docs/account-sync.md, « Another account on a device that already
  // synced »; Benthic+ only): this device last synced its account data with another account, so nothing is sent until the diver
  // chooses. « Prendre les données de … » (the main choice) replaces this device's copy with the signed-in account's; « Ajouter ces
  // données à … » goes on to the join step. Closing (« Fermer », Back, the scrim) leaves the choice pending.
  // Three looks, as the mock-ups draw them: Android, Android tablet and desktop, a Material 3 dialog with two action cards
  // (compte-autre-android, android-tablette-compte-autre-paysage, bureau-compte-autre); iPhone, an action sheet (compte-autre-ios);
  // iPad, an alert with stacked buttons (tablette-compte-autre). With changes not sent yet (`unsent`), a note says how many and what
  // each choice does with them (compte-autre-nonenvoye-*); on iOS « Prendre » is then red. The other account is named only when its
  // address is known (`other`), else « d’un autre compte » (compte-autre-inconnu-android). Driven by props and callbacks only.
  import { t } from '../lib/i18n.js';
  import { ios, layout } from '../lib/layout.svelte.js';

  /** @type {{ account: string, other?: string, unsent?: number, busy?: boolean, ontake: () => void, onadd: () => void, onclose: () => void }} */
  let { account, other = '', unsent = 0, busy = false, ontake, onadd, onclose } = $props();

  const look = $derived(ios ? (layout.phone ? 'sheet' : 'alert') : 'md');
  const named = $derived(!!other);
  const id = `bc-other-data-${Math.random().toString(36).slice(2, 9)}`;

  /** A text with « {account} » kept on one line (the mock-ups' nowrap address). @param {string} key */
  const parts = (key) => {
    const [before, after = ''] = t(key, { account: '\u0000' }).split('\u0000');
    return { before, after };
  };
  const take = $derived(parts('accountSync.different.take'));
  const add = $derived(parts('accountSync.different.add'));

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      if (!busy) onclose();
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
      if (!busy) onclose();
    }
  }
</script>

<!-- `bc-md3-dialog`: Back and Escape reach it as any of Benthic's own dialogs (lib/back-button.js sends « bc-cancel »). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-md3-dialog bc-other-data bc-other-data--{look} modal-in" use:portal onkeydown={keydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="bc-other-data--scrim" onclick={() => !busy && onclose()}></div>
  <div class="bc-other-data--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" data-unsent={unsent}>
    {#if look === 'md'}
      <h2 {id} class="bc-other-data--title">{t('accountSync.different.title')}</h2>
      <p class="bc-other-data--text">{named ? t('accountSync.different.text', { other }) : t('accountSync.different.textUnknown')}</p>
      {#if unsent}
        <div class="bc-other-data--note" role="note">
          <svg class="bc-other-data--note-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z" /></svg>
          <span class="bc-other-data--note-texts">
            <span class="bc-other-data--note-title">{t('accountSync.different.unsentTitle', { n: unsent })}</span>
            <span class="bc-other-data--note-text">{t('accountSync.different.unsentText', { n: unsent })}</span>
          </span>
        </div>
      {/if}
      <div class="bc-other-data--cards">
        <button type="button" class="bc-other-data--card bc-other-data--take" data-action="take" disabled={busy} onclick={ontake}>
          <span class="bc-other-data--card-title">{take.before}<span class="bc-other-data--address">{account}</span>{take.after}</span>
          <span class="bc-other-data--card-text">{named ? t('accountSync.different.takeText', { other }) : t('accountSync.different.takeTextUnknown')}</span>
          {#if unsent}<span class="bc-other-data--card-warning">{t('accountSync.different.takeLost', { n: unsent })}</span>{/if}
        </button>
        <button type="button" class="bc-other-data--card bc-other-data--add" data-action="add" disabled={busy} onclick={onadd}>
          <span class="bc-other-data--card-texts">
            <span class="bc-other-data--card-title">{add.before}<span class="bc-other-data--address">{account}</span>{add.after}</span>
            <span class="bc-other-data--card-text">{t('accountSync.different.addText')}</span>
            {#if unsent}<span class="bc-other-data--card-warning">{t('accountSync.different.addSent', { n: unsent, account })}</span>{/if}
          </span>
          <svg class="bc-other-data--chevron" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
      <div class="bc-other-data--actions">
        <button type="button" class="bc-other-data--close" data-action="close" disabled={busy} onclick={onclose}>{t('accountSync.different.close')}</button>
      </div>
    {:else}
      <div class="bc-other-data--group">
        <div class="bc-other-data--head">
          <p {id} class="bc-other-data--title">{t('accountSync.different.title')}</p>
          <p class="bc-other-data--text">{named ? t('accountSync.different.textIos', { other, account }) : t('accountSync.different.textIosUnknown', { account })}</p>
          {#if unsent}<p class="bc-other-data--warning" role="note">{t('accountSync.different.unsentIos', { n: unsent, account })}</p>{/if}
        </div>
        <button type="button" class="bc-other-data--button bc-other-data--take" class:bc-other-data--destructive={!!unsent} data-action="take" disabled={busy} onclick={ontake}>{take.before}<span class="bc-other-data--address">{account}</span>{take.after}</button>
        <button type="button" class="bc-other-data--button bc-other-data--add" data-action="add" disabled={busy} onclick={onadd}>{add.before}<span class="bc-other-data--address">{account}</span>{add.after}</button>
        {#if look === 'alert'}
          <button type="button" class="bc-other-data--button bc-other-data--close" data-action="close" disabled={busy} onclick={onclose}>{t('accountSync.different.close')}</button>
        {/if}
      </div>
      {#if look === 'sheet'}
        <div class="bc-other-data--group bc-other-data--cancel">
          <button type="button" class="bc-other-data--button bc-other-data--close" data-action="close" disabled={busy} onclick={onclose}>{t('accountSync.different.close')}</button>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-other-data {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: inherit;
    }

    .bc-other-data--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-other-data--surface {
      position: relative;
      box-sizing: border-box;
      outline: none;
      color: var(--bc-text);
    }

    .bc-other-data--address {
      white-space: nowrap;
    }

    button {
      font: inherit;
      cursor: pointer;
    }

    button:disabled {
      cursor: default;
      opacity: 0.6;
    }

    /* --- Material 3 (Android, Android tablet, desktop): compte-autre-android, android-tablette-compte-autre-paysage,
       bureau-compte-autre. 16 px from the phone's edges, 560 px on a tablet and the desktop. */
    .bc-other-data--md .bc-other-data--surface {
      width: min(560px, calc(100% - 32px));
      max-height: calc(100% - 48px);
      overflow-y: auto;
      padding: 24px;
      border-radius: 28px;
      background: var(--bc-background);
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
      animation:
        bc-other-data-grow var(--bc-motion-spatial-fast-ms) var(--bc-motion-spatial-fast) backwards,
        bc-other-data-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    .bc-other-data--md .bc-other-data--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-other-data--md .bc-other-data--text {
      margin: 8px 0 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-other-data--note {
      margin-top: 16px;
      border-radius: 16px;
      background: var(--bc-pending-container);
      padding: 12px 16px;
      display: flex;
      gap: 12px;
      align-items: flex-start;
    }

    .bc-other-data--note-icon,
    .bc-other-data--chevron {
      flex: none;
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-other-data--note-icon {
      stroke: var(--bc-tertiary);
    }

    .bc-other-data--chevron {
      stroke: var(--bc-text-2);
    }

    .bc-other-data--note-texts,
    .bc-other-data--card-texts {
      display: flex;
      flex-direction: column;
    }

    .bc-other-data--note-texts {
      gap: 2px;
    }

    .bc-other-data--note-title {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-pending);
    }

    .bc-other-data--note-text {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-other-data--cards {
      margin-top: 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-other-data--card {
      margin: 0;
      border-radius: 20px;
      text-align: start;
      display: flex;
      gap: 4px;
    }

    .bc-other-data--take.bc-other-data--card {
      flex-direction: column;
      padding: 14px 16px;
      border: none;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.18);
    }

    .bc-other-data--add.bc-other-data--card {
      align-items: center;
      gap: 12px;
      padding: 14px 12px 14px 16px;
      border: 1px solid var(--bc-choice-card-line);
      background: var(--bc-surface);
      color: var(--bc-text);
    }

    .bc-other-data--card-texts {
      flex: 1;
      min-width: 0;
      gap: 4px;
    }

    .bc-other-data--card-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .bc-other-data--add .bc-other-data--card-title {
      color: var(--bc-secondary);
    }

    .bc-other-data--card-text {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-other-data--take .bc-other-data--card-text {
      color: color-mix(in srgb, var(--bc-on-secondary) 86%, transparent);
    }

    .bc-other-data--card-warning {
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-pending);
    }

    .bc-other-data--take .bc-other-data--card-warning {
      color: var(--bc-on-secondary-warning);
    }

    .bc-other-data--actions {
      margin-top: 16px;
      display: flex;
      justify-content: flex-end;
    }

    .bc-other-data--md .bc-other-data--close {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-dialog-link);
      font-size: 14px;
      font-weight: 600;
    }

    .bc-other-data--md button:focus-visible {
      outline: 2px solid var(--bc-secondary);
      outline-offset: 2px;
    }

    @media (hover: hover) and (pointer: fine) {
      .bc-other-data--md button:not(:disabled):hover {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }

    @keyframes bc-other-data-grow {
      from {
        transform: scale(0.9);
      }
    }

    @keyframes bc-other-data-fade {
      from {
        opacity: 0;
      }
    }

    /* --- iOS: the action sheet of the iPhone (compte-autre-ios) and the alert of the iPad (tablette-compte-autre). */
    .bc-other-data--sheet .bc-other-data--scrim,
    .bc-other-data--alert .bc-other-data--scrim {
      background: var(--bc-ios-alert-scrim);
    }

    .bc-other-data--sheet {
      align-items: flex-end;
    }

    .bc-other-data--sheet .bc-other-data--surface {
      width: calc(100% - 16px);
      margin-bottom: max(34px, var(--f7-safe-area-bottom, 0px));
      text-align: center;
      animation: bc-other-data-rise 300ms cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    .bc-other-data--group {
      border-radius: 14px;
      background: var(--bc-ios-alert);
      overflow: hidden;
    }

    .bc-other-data--cancel {
      margin-top: 8px;
      background: var(--bc-surface);
    }

    .bc-other-data--sheet .bc-other-data--head {
      padding: 14px 16px;
    }

    .bc-other-data--sheet .bc-other-data--title {
      margin: 0 0 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-encrypted-text-2);
    }

    .bc-other-data--head .bc-other-data--text {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-encrypted-text-2);
    }

    .bc-other-data--warning {
      margin: 8px 0 0;
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-pending);
    }

    .bc-other-data--button {
      display: block;
      width: 100%;
      margin: 0;
      border: none;
      border-top: 0.5px solid var(--bc-ios-alert-line);
      background: none;
      font-size: 17px;
      line-height: 22px;
      font-weight: 400;
      color: var(--bc-secondary);
      text-align: center;
    }

    .bc-other-data--sheet .bc-other-data--button {
      min-height: 56px;
      padding: 8px 16px;
    }

    .bc-other-data--cancel .bc-other-data--button {
      border-top: none;
      font-weight: 600;
    }

    .bc-other-data--button.bc-other-data--destructive {
      color: var(--bc-ios-destructive);
    }

    .bc-other-data--button:not(:disabled):active {
      background: var(--bc-ios-alert-pressed);
    }

    .bc-other-data--alert .bc-other-data--surface {
      width: 300px;
      border-radius: 14px;
      overflow: hidden;
      text-align: center;
    }

    .bc-other-data--alert .bc-other-data--head {
      padding: 19px 16px 16px;
    }

    .bc-other-data--alert .bc-other-data--title {
      margin: 0 0 6px;
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-other-data--alert .bc-other-data--button {
      min-height: 44px;
      padding: 10px 12px;
    }

    /* The main choice of the alert is semibold, unless it is red (the changes not sent would be lost). */
    .bc-other-data--alert .bc-other-data--take {
      font-weight: 600;
    }

    @keyframes bc-other-data-rise {
      from {
        transform: translateY(100%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-other-data--surface {
        animation: none !important;
      }
    }
  }
</style>
