<script>
  // @ts-check
  // « Aucun forfait actif » of the desktop app (task 2026-12-12-587, docs/mockups/bureau-compte-sans-forfait*.dc.html): the
  // account button at the top right of the steps' half, with a red dot when a notice waits, and its menu: the account and the
  // notice, then « Se connecter avec un autre compte », « Restaurer les achats » (the Mac App Store build only, StoreKit's restore,
  // lib/desktop-store.svelte.js) and « Se déconnecter ». Arrows, Home and End move in the menu; Escape, Tab
  // and a click outside close it.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { access } from '../lib/desktop-access.svelte.js';
  import { leaveAccount } from '../lib/desktop-activation.js';
  import { desktopMas, masStore, restoreDesktopPurchases } from '../lib/desktop-store.svelte.js';
  import { formatDateChoice } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  const email = $derived(access.email || access.noPlanEmail);
  const initial = $derived(email.trim().charAt(0).toLocaleUpperCase());
  const ended = $derived(access.endedOn ? formatDateChoice(new Date(`${access.endedOn}T00:00:00Z`), 'medium') : '');

  let open = $state(false);
  let leaving = $state(false);
  /** @type {HTMLElement|undefined} */
  let root = $state();
  /** @type {HTMLButtonElement|undefined} */
  let button = $state();

  const items = () => [.../** @type {NodeListOf<HTMLButtonElement>} */ (root?.querySelectorAll('[role="menuitem"]') ?? [])];

  async function show() {
    open = true;
    await tick();
    items()[0]?.focus();
  }

  /** @param {boolean} [back] the focus goes back to the button */
  function close(back = true) {
    open = false;
    if (back) button?.focus();
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Tab') return close(false);
    const list = items();
    const at = list.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  }

  $effect(() => {
    if (!open) return;
    /** @param {PointerEvent} e */
    const outside = (e) => {
      if (!root?.contains(/** @type {Node} */ (e.target))) close(false);
    };
    window.addEventListener('pointerdown', outside, true);
    return () => window.removeEventListener('pointerdown', outside, true);
  });

  /** @param {boolean} signIn the sign-in opens next */
  async function leave(signIn) {
    if (leaving) return;
    leaving = true;
    try {
      await leaveAccount({ signIn });
    } finally {
      leaving = false;
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-no-plan-account" bind:this={root} onkeydown={keydown}>
  <button type="button" class="bc-no-plan-account--button" aria-label={t(ended ? 'desktopPlan.noPlan.accountNotice' : 'desktopPlan.noPlan.account', { email })} aria-haspopup="menu" aria-expanded={open} bind:this={button} onclick={() => (open ? close() : show())}>
    <span class="bc-no-plan-account--circle">
      {#if initial}{initial}{:else}<Icon name="account" size={24} />{/if}
      {#if ended}<span class="bc-no-plan-account--dot" aria-hidden="true"></span>{/if}
    </span>
  </button>
  {#if open}
    <div class="bc-no-plan-account--menu" role="menu" aria-label={t('desktopPlan.noPlan.menu')}>
      <div class="bc-no-plan-account--card" role="presentation">
        <div class="bc-no-plan-account--identity">
          <span class="bc-no-plan-account--avatar" aria-hidden="true">{initial}</span>
          <span class="bc-no-plan-account--texts">
            <span class="bc-no-plan-account--email">{email}</span>
            <span class="bc-no-plan-account--status">{t('desktopPlan.noPlan.title')}</span>
          </span>
        </div>
        {#if ended}
          <div class="bc-no-plan-account--notice" role="status">
            <span class="bc-no-plan-account--notice-dot" aria-hidden="true"></span>
            <span>{t('desktopPlan.noPlan.ended', { date: ended })}</span>
          </div>
        {/if}
      </div>
      <div class="bc-no-plan-account--card" role="presentation">
        <button type="button" role="menuitem" tabindex="-1" class="bc-no-plan-account--entry" disabled={leaving} onclick={() => leave(true)}>
          <span class="bc-no-plan-account--tile"><Icon name="accountSwitch" size={20} weight={1.9} /></span>
          <span>{t('desktopPlan.noPlan.otherAccount')}</span>
        </button>
        {#if desktopMas}
          <button type="button" role="menuitem" tabindex="-1" class="bc-no-plan-account--entry" disabled={leaving || masStore.busy} onclick={() => (close(), void restoreDesktopPurchases())}>
            <span class="bc-no-plan-account--tile"><Icon name="cart" size={20} weight={1.9} /></span>
            <span>{t('desktopPlan.mas.restore')}</span>
          </button>
        {/if}
        <button type="button" role="menuitem" tabindex="-1" class="bc-no-plan-account--entry" disabled={leaving} onclick={() => leave(false)}>
          <span class="bc-no-plan-account--tile"><Icon name="signOutLine" size={20} weight={1.9} /></span>
          <span>{t('account.signOut')}</span>
        </button>
      </div>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-no-plan-account--button {
      position: absolute;
      top: 20px;
      right: 24px;
      z-index: 5;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 24px;
      background: none;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
      }
    }

    .bc-no-plan-account--circle,
    .bc-no-plan-account--avatar {
      position: relative;
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      font-size: 17px;
      font-weight: 600;
    }

    .bc-no-plan-account--avatar {
      width: 48px;
      height: 48px;
      font-size: 20px;
    }

    .bc-no-plan-account--dot {
      position: absolute;
      top: 0;
      right: 0;
      box-sizing: border-box;
      width: 14px;
      height: 14px;
      border-radius: 7px;
      background: var(--bc-no-plan-dot);
      border: 2px solid var(--bc-no-plan-dot-ring);
    }

    .bc-no-plan-account--menu {
      position: absolute;
      top: 72px;
      right: 28px;
      z-index: 6;
      box-sizing: border-box;
      width: min(380px, 100% - 40px);
      padding: 12px;
      border-radius: 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: var(--bc-background);
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }

    .bc-no-plan-account--card {
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-no-plan-account--identity {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 16px 16px 12px;
    }

    .bc-no-plan-account--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .bc-no-plan-account--email {
      font-size: 16px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .bc-no-plan-account--status {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-no-plan-account--notice {
      display: flex;
      gap: 10px;
      margin: 0 12px 12px;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--bc-no-plan-notice);
      color: var(--bc-on-no-plan-notice);
      font-size: 14px;
      line-height: 19px;
    }

    .bc-no-plan-account--notice-dot {
      flex: none;
      width: 10px;
      height: 10px;
      margin-top: 5px;
      border-radius: 5px;
      background: var(--bc-no-plan-dot);
    }

    .bc-no-plan-account--entry {
      position: relative;
      box-sizing: border-box;
      width: 100%;
      min-height: 52px;
      padding: 8px 12px;
      border: 0;
      background: none;
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      text-align: start;
      cursor: pointer;

      /* The divider starts at the texts. */
      & + .bc-no-plan-account--entry::before {
        content: '';
        position: absolute;
        top: 0;
        inset-inline: 60px 0;
        height: 1px;
        background: var(--bc-separator);
      }

      &:hover {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
        border-radius: 16px;
      }
    }

    .bc-no-plan-account--tile {
      flex: none;
      width: 36px;
      height: 36px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      background: var(--bc-release-tile);
      color: var(--bc-no-plan-tile-icon);
    }
  }
</style>
