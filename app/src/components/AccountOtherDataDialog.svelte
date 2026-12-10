<script>
  // @ts-check
  // « Cet appareil contient déjà des données » (inbox task 2026-12-10-569, which replaced « Données d’un autre compte » of task
  // 2026-12-06-520; docs/account-sync.md, « Another account on a device that already synced »; Benthic+ only): the diver has just
  // signed in on a device whose account data come from another account, so nothing is sent until they choose.
  // « Ajouter les données de cet appareil à mon compte » (the first choice) goes on to the join step; « Garder seulement les données
  // de mon compte » (destructive: red, a trash icon, its own line, an outlined card apart on Android) replaces this device's copy
  // with the signed-in account's. Closing (« Fermer », Back, the scrim) leaves the choice pending.
  // Four containers (compte-autre-* mock-ups): iPhone, a bottom sheet with « Fermer » at the top left (compte-autre-ios,
  // compte-autre-se-*-ios); iPad, a form sheet of 540 pt with the same layout (tablette-compte-autre*); Android phone, a modal bottom
  // sheet with « Fermer » at the bottom right (compte-autre-android, compte-autre-long-*-android); Android tablet and desktop, a
  // centred Material dialog of 560 dp (android-tablette-compte-autre-*, bureau-compte-autre*). Each address is written once, cut in
  // the middle when long; the note about changes not sent shows only when there are some (`unsent`); the device's account reads
  // « un autre compte » when its address is not known (`other`). Driven by props and callbacks only.
  import { t } from '../lib/i18n.js';
  import { ios, layout } from '../lib/layout.svelte.js';

  /** @type {{ account: string, other?: string, unsent?: number, busy?: boolean, ontake: () => void, onadd: () => void, onclose: () => void }} */
  let { account, other = '', unsent = 0, busy = false, ontake, onadd, onclose } = $props();

  const look = $derived(ios ? (layout.phone ? 'sheet' : 'form') : layout.phone ? 'bottom' : 'md');
  const id = `bc-other-data-${Math.random().toString(36).slice(2, 9)}`;

  /**
   * An address cut in the middle, never at its start or its end: the part from the « + » tag (or the last 15 characters when
   * there is none) stays whole, the part before it shrinks with « … » (`christian.remillard… +test2@gmail.com`).
   * @param {string} address
   */
  const split = (address) => {
    const at = address.lastIndexOf('@');
    const plus = at > 0 ? address.lastIndexOf('+', at) : -1;
    const cut = plus > 0 ? plus : Math.max(0, address.length - 15);
    return { start: address.slice(0, cut), end: address.slice(cut) };
  };
  const rows = $derived([
    { key: 'signed-in', label: t('accountSync.different.signedIn'), address: account },
    { key: 'device', label: t('accountSync.different.device'), address: other },
  ]);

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

{#snippet close()}
  <button type="button" class="bc-other-data--close" data-action="close" disabled={busy} onclick={onclose}>{t('accountSync.different.close')}</button>
{/snippet}

<!-- `bc-md3-dialog`: Back and Escape reach it as any of Benthic's own dialogs (lib/back-button.js sends « bc-cancel »). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-md3-dialog bc-other-data bc-other-data--{look} modal-in" class:bc-other-data--ios={ios} use:portal onkeydown={keydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="bc-other-data--scrim" onclick={() => !busy && onclose()}></div>
  <div class="bc-other-data--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" data-unsent={unsent}>
    {#if look === 'sheet' || look === 'bottom'}<div class="bc-other-data--grabber" aria-hidden="true"></div>{/if}
    {#if ios}<div class="bc-other-data--bar">{@render close()}</div>{/if}
    <h2 {id} class="bc-other-data--title">{t('accountSync.different.title')}</h2>
    <div class="bc-other-data--accounts">
      {#each rows as row, i (row.key)}
        {#if i}<div class="bc-other-data--account-line"></div>{/if}
        <div class="bc-other-data--account" data-account={row.key}>
          <span class="bc-other-data--account-label">{row.label}</span>
          {#if row.address}
            {@const cut = split(row.address)}
            <span class="bc-other-data--address" title={row.address}><span class="bc-other-data--address-start">{cut.start}</span><span class="bc-other-data--address-end">{cut.end}</span></span>
          {:else}
            <span class="bc-other-data--address">{t('accountSync.different.unknown')}</span>
          {/if}
        </div>
      {/each}
    </div>
    <p class="bc-other-data--dives">{t('accountSync.different.dives')}</p>
    {#if unsent > 0}
      <div class="bc-other-data--note" role="note">
        <svg class="bc-other-data--note-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.5" /></svg>
        <span class="bc-other-data--note-text">{t('accountSync.different.unsent', { n: unsent })}</span>
      </div>
    {/if}
    <div class="bc-other-data--choices">
      <button type="button" class="bc-other-data--choice bc-other-data--add" data-action="add" disabled={busy} onclick={onadd}>
        <svg class="bc-other-data--choice-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" /></svg>
        <span class="bc-other-data--choice-texts">
          <span class="bc-other-data--choice-title">{t('accountSync.different.add')}</span>
          <span class="bc-other-data--choice-text">{t('accountSync.different.addText')}</span>
        </span>
        {#if ios}<svg class="bc-other-data--chevron" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>{/if}
      </button>
      {#if ios}<div class="bc-other-data--choice-line"></div>{/if}
      <button type="button" class="bc-other-data--choice bc-other-data--take" data-action="take" disabled={busy} onclick={ontake}>
        <svg class="bc-other-data--choice-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        <span class="bc-other-data--choice-texts">
          <span class="bc-other-data--choice-title">{t('accountSync.different.take')}</span>
          <span class="bc-other-data--choice-text">{t('accountSync.different.takeText')}</span>
        </span>
      </button>
    </div>
    {#if !ios}<div class="bc-other-data--actions">{@render close()}</div>{/if}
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

    .bc-other-data--sheet,
    .bc-other-data--bottom {
      align-items: flex-end;
    }

    .bc-other-data--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-other-data--sheet .bc-other-data--scrim {
      background: var(--bc-other-data-ios-scrim);
    }

    .bc-other-data--form .bc-other-data--scrim {
      background: var(--bc-ios-alert-scrim);
    }

    .bc-other-data--surface {
      position: relative;
      box-sizing: border-box;
      outline: none;
      color: var(--bc-text);
      text-align: start;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    button {
      font: inherit;
      cursor: pointer;
    }

    button:disabled {
      cursor: default;
      opacity: 0.6;
    }

    .bc-other-data--accounts {
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-other-data--account {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    /* The address on one line: its start shrinks with « … », the « +tag@domain » (or its last 15 characters) stays whole. */
    .bc-other-data--address {
      display: flex;
      min-width: 0;
      color: var(--bc-text);
    }

    .bc-other-data--address-start {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-other-data--address-end {
      flex: none;
      white-space: nowrap;
    }

    .bc-other-data--choice {
      width: 100%;
      margin: 0;
      display: flex;
      align-items: center;
      text-align: start;
    }

    .bc-other-data--choice-icon,
    .bc-other-data--note-icon,
    .bc-other-data--chevron {
      flex: none;
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-other-data--choice-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-other-data--choice-text {
      font-size: 13px;
      line-height: 18px;
    }

    .bc-other-data--note {
      display: flex;
      gap: 10px;
      align-items: flex-start;
    }

    /* The destructive choice: red label and trash icon, and its own line saying what it removes. */
    .bc-other-data--take .bc-other-data--choice-title {
      color: var(--bc-other-data-destructive);
    }

    .bc-other-data--take .bc-other-data--choice-icon {
      stroke: var(--bc-other-data-destructive);
    }

    /* --- iPhone (bottom sheet) and iPad (form sheet of 540 pt): compte-autre-ios, compte-autre-se-*-ios, tablette-compte-autre*. */
    .bc-other-data--ios .bc-other-data--surface {
      background: var(--bc-other-data-ios-sheet);
    }

    .bc-other-data--sheet .bc-other-data--surface {
      width: 100%;
      max-height: calc(100% - var(--f7-safe-area-top, 0px) - 8px);
      border-radius: 12px 12px 0 0;
      /* At least 16 px under the last choice, also on an iPhone with a home button (no bottom inset). */
      padding-bottom: calc(16px + var(--bc-safe-bottom, 0px));
      animation: bc-other-data-rise 300ms cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    .bc-other-data--form .bc-other-data--surface {
      width: 540px;
      max-width: calc(100% - 32px);
      max-height: calc(100% - 48px);
      border-radius: 13px;
      padding-bottom: 16px;
      box-shadow: 0 10px 40px rgb(0 0 0 / 0.2);
      animation: bc-other-data-fade 200ms ease-out backwards;
    }

    .bc-other-data--sheet .bc-other-data--grabber {
      width: 36px;
      height: 5px;
      border-radius: 3px;
      background: var(--bc-other-data-ios-grabber);
      margin: 5px auto 0;
    }

    .bc-other-data--bar {
      height: 44px;
      display: flex;
      align-items: center;
      padding: 0 16px;
    }

    .bc-other-data--ios .bc-other-data--close {
      width: auto;
      border: none;
      background: none;
      padding: 0;
      font-size: 17px;
      line-height: 22px;
      color: var(--bc-secondary);
    }

    .bc-other-data--ios .bc-other-data--title {
      margin: 0 16px 12px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 700;
    }

    .bc-other-data--ios .bc-other-data--accounts {
      margin: 0 16px;
      border-radius: 10px;
    }

    .bc-other-data--ios .bc-other-data--account {
      padding: 10px 16px;
    }

    .bc-other-data--ios .bc-other-data--account-label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-ios-secondary-label);
    }

    .bc-other-data--ios .bc-other-data--address {
      font-size: 17px;
      line-height: 22px;
    }

    .bc-other-data--ios .bc-other-data--account-line {
      height: 0.5px;
      margin-left: 16px;
      background: var(--bc-other-data-ios-line);
    }

    .bc-other-data--ios .bc-other-data--dives {
      margin: 8px 32px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-ios-secondary-label);
    }

    .bc-other-data--ios .bc-other-data--note {
      margin: 16px 16px 0;
      padding: 12px;
      border-radius: 10px;
      background: var(--bc-other-data-ios-note);
    }

    .bc-other-data--ios .bc-other-data--note-icon {
      stroke: var(--bc-other-data-ios-note-icon);
    }

    .bc-other-data--ios .bc-other-data--note-text {
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-other-data-ios-note-text);
    }

    .bc-other-data--ios .bc-other-data--choices {
      margin: 24px 16px 0;
      border-radius: 10px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-other-data--ios .bc-other-data--choice {
      gap: 12px;
      padding: 11px 16px;
      border: none;
      background: none;
    }

    .bc-other-data--ios .bc-other-data--choice:not(:disabled):active {
      background: var(--bc-ios-alert-pressed);
    }

    .bc-other-data--ios .bc-other-data--choice-title {
      font-size: 17px;
      line-height: 22px;
    }

    .bc-other-data--ios .bc-other-data--add .bc-other-data--choice-title {
      color: var(--bc-secondary);
    }

    .bc-other-data--ios .bc-other-data--add .bc-other-data--choice-icon {
      stroke: var(--bc-secondary);
    }

    .bc-other-data--ios .bc-other-data--choice-text {
      color: var(--bc-ios-secondary-label);
    }

    .bc-other-data--ios .bc-other-data--chevron {
      stroke: var(--bc-other-data-ios-chevron);
      stroke-width: 2.5;
    }

    .bc-other-data--ios .bc-other-data--choice-line {
      height: 0.5px;
      margin-left: 52px;
      background: var(--bc-other-data-ios-line);
    }

    /* --- Android phone (modal bottom sheet), Android tablet and desktop (Material dialog of 560 dp): compte-autre-android,
       compte-autre-long-*-android, android-tablette-compte-autre-*, bureau-compte-autre*. */
    .bc-other-data--bottom .bc-other-data--surface,
    .bc-other-data--md .bc-other-data--surface {
      background: var(--bc-background);
    }

    .bc-other-data--bottom .bc-other-data--surface {
      width: 100%;
      max-height: calc(100% - var(--f7-safe-area-top, 0px) - 8px);
      border-radius: 28px 28px 0 0;
      /* At least 16 px under « Fermer », over the system's gesture bar when there is one. */
      padding: 0 16px calc(16px + var(--bc-safe-bottom, 0px));
      animation: bc-other-data-rise var(--bc-motion-spatial-default-ms) var(--bc-motion-spatial-default) backwards;
    }

    .bc-other-data--md .bc-other-data--surface {
      width: min(560px, calc(100% - 32px));
      max-height: calc(100% - 48px);
      padding: 24px 24px 16px;
      border-radius: 28px;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
      animation:
        bc-other-data-grow var(--bc-motion-spatial-fast-ms) var(--bc-motion-spatial-fast) backwards,
        bc-other-data-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    .bc-other-data--bottom .bc-other-data--grabber {
      width: 32px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-other-data-grabber);
      opacity: 0.6;
      margin: 16px auto 12px;
    }

    .bc-other-data--bottom .bc-other-data--title {
      margin: 0 0 16px 8px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 400;
    }

    .bc-other-data--md .bc-other-data--title {
      margin: 0 0 16px;
      font-size: 24px;
      line-height: 28px;
      font-weight: 400;
    }

    .bc-other-data:not(.bc-other-data--ios) {
      .bc-other-data--accounts {
        border-radius: 20px;
      }

      .bc-other-data--account {
        padding: 12px 16px;
      }

      .bc-other-data--account-label {
        font-size: 12px;
        line-height: 16px;
        font-weight: 600;
        letter-spacing: 0.2px;
        color: var(--bc-text-2);
      }

      .bc-other-data--address {
        font-size: 16px;
        line-height: 22px;
      }

      .bc-other-data--account-line {
        height: 1px;
        margin: 0 16px;
        background: var(--bc-row-divider);
      }

      .bc-other-data--dives {
        margin: 8px 8px 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-text-2);
      }

      .bc-other-data--note {
        margin-top: 12px;
        padding: 12px 14px;
        border-radius: 16px;
        background: var(--bc-other-data-note);
      }

      .bc-other-data--note-icon {
        stroke: var(--bc-other-data-note-icon);
      }

      .bc-other-data--note-text {
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-other-data-note-text);
      }

      .bc-other-data--choices {
        margin-top: 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .bc-other-data--choice {
        gap: 14px;
        padding: 14px 16px;
        border-radius: 20px;
      }

      .bc-other-data--choice-title {
        font-size: 16px;
        line-height: 22px;
        font-weight: 600;
      }

      .bc-other-data--choice-text {
        color: var(--bc-text-2);
      }

      /* The first choice tonal, the destructive one outlined and apart: never the colour alone. */
      .bc-other-data--add {
        border: none;
        background: var(--bc-secondary-container);
        color: var(--bc-other-data-add-ink);
      }

      .bc-other-data--add .bc-other-data--choice-icon {
        stroke: var(--bc-other-data-add-ink);
      }

      .bc-other-data--take {
        border: 1px solid var(--bc-other-data-take-line);
        background: var(--bc-surface);
      }

      .bc-other-data--close {
        width: auto;
        height: 40px;
        padding: 0 16px;
        border: none;
        border-radius: 20px;
        background: transparent;
        font-size: 14px;
        font-weight: 600;
        color: var(--bc-dialog-link);
      }

      button:focus-visible {
        outline: 2px solid var(--bc-secondary);
        outline-offset: 2px;
      }

      @media (hover: hover) and (pointer: fine) {
        button:not(:disabled):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }

    .bc-other-data--actions {
      margin-top: 8px;
      display: flex;
      justify-content: flex-end;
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
