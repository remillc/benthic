<script>
  // @ts-check
  // « Carnet fermé » (task 2026-12-12-589; docs/mockups/bureau-carnets-accueil.dc.html): what the window shows after
  // « Fermer le carnet », both editions. The logo with « Carnet fermé », a card with the logbook (« Mon carnet · 312
  // plongées · 48 sites · sur cet ordinateur ») and « Ouvrir », then « Importer un carnet… » and « Nouveau carnet… », which
  // open the logbook and then replace it after confirmation (lib/desktop-logbooks.svelte.js), and the sentence that says
  // so. The rail stays, its sections dimmed and inert; Réglages and the account stay active.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { getLogbookName } from '../lib/settings.svelte.js';
  import { logbooks, refreshRecent, openRecent } from '../lib/desktop-logbooks.svelte.js';
  import { closedDetail } from '../lib/desktop-recents.js';
  import { navigation } from '../lib/navigation.svelte.js';

  const entry = $derived(logbooks.recent[0] ?? null);
  const name = $derived(getLogbookName() || entry?.name || t('desktopLogbooks.mainName'));
  const detail = $derived(closedDetail(entry, t));
  /** Réglages (and the account) open over this screen. */
  const visible = $derived(navigation.section !== 'account');
  let busy = $state(false);

  onMount(() => {
    document.documentElement.classList.add('bc-no-logbook');
    void refreshRecent();
    return () => document.documentElement.classList.remove('bc-no-logbook');
  });

  /** @param {'import'|'newLogbook'|''} then */
  async function open(then) {
    if (busy) return;
    busy = true;
    await openRecent(then);
    busy = false;
  }
</script>

{#if visible}
  <main class="bc-logbook-closed" aria-labelledby="bc-logbook-closed-title">
    <div class="bc-logbook-closed--content">
      <div class="bc-logbook-closed--brand">
        <img class="bc-logbook-closed--logo" src="logo-light.svg" alt="" width="54" height="54" />
        <div>
          <p class="bc-logbook-closed--app">Benthic</p>
          <h1 id="bc-logbook-closed-title" class="bc-logbook-closed--title">{t('desktopLogbooks.closed.title')}</h1>
        </div>
      </div>
      <div class="bc-logbook-closed--card">
        <span class="bc-logbook-closed--tile"><Icon name="logbook" size={20} /></span>
        <span class="bc-logbook-closed--text">
          <span class="bc-logbook-closed--name">{name}</span>
          <span class="bc-logbook-closed--detail">{detail}</span>
        </span>
        <button type="button" class="bc-logbook-closed--open" disabled={busy} onclick={() => open('')}>{t('desktopLogbooks.closed.open')}</button>
      </div>
      <div class="bc-logbook-closed--actions">
        <button type="button" class="bc-logbook-closed--action" disabled={busy} onclick={() => open('import')}>{t('desktopLogbooks.closed.import')}</button>
        <button type="button" class="bc-logbook-closed--action" disabled={busy} onclick={() => open('newLogbook')}>{t('desktopLogbooks.menu.newLogbook')}</button>
      </div>
      <p class="bc-logbook-closed--note">{t('desktopLogbooks.closed.note', { name })}</p>
    </div>
  </main>
{/if}

<style>
  @layer bc.components {
    .bc-logbook-closed {
      position: fixed;
      inset: 0 0 0 calc(var(--bc-nav-width) + var(--bc-safe-left));
      /* Over the logbook's pages (Framework7's views: 5000, and they come after in the page), under the rail (6000). */
      z-index: 5900;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow-y: auto;
      background: var(--bc-background);
      color: var(--bc-text);
    }

    .bc-logbook-closed--content {
      box-sizing: border-box;
      width: min(500px, 100%);
      padding: 24px;
    }

    .bc-logbook-closed--brand {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 22px;
    }

    .bc-logbook-closed--logo {
      flex: none;
      width: 54px;
      height: 54px;
    }

    .bc-logbook-closed--app {
      margin: 0;
      font-size: 26px;
      line-height: 30px;
      font-weight: 600;
    }

    .bc-logbook-closed--title {
      margin: 0;
      font-size: 15px;
      line-height: 20px;
      font-weight: 400;
      color: var(--bc-text-2);
    }

    .bc-logbook-closed--card {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--bc-surface);
    }

    .bc-logbook-closed--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-selected-container);
      color: var(--bc-text);
    }

    .bc-logbook-closed--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-logbook-closed--name {
      font-size: 16px;
      line-height: 20px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-logbook-closed--detail {
      font-size: 14px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-logbook-closed--open {
      flex: none;
      /* Framework7 makes every button 100 % wide. */
      width: auto;
      height: 36px;
      padding: 0 18px;
      border: none;
      border-radius: 18px;
      background: var(--bc-primary);
      color: var(--bc-on-primary);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
    }

    .bc-logbook-closed--actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }

    .bc-logbook-closed--action {
      width: auto;
      height: 38px;
      padding: 0 19px;
      border: 1px solid var(--bc-outline);
      border-radius: 19px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      cursor: pointer;
    }

    .bc-logbook-closed--note {
      margin: 18px 0 0;
      font-size: 14px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* Mouse: the Material 3 hover layer. */
    @media (hover: hover) and (pointer: fine) {
      .bc-logbook-closed--open,
      .bc-logbook-closed--action {
        transition: box-shadow 120ms linear;
        &:not(:disabled):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-logbook-closed--open,
      .bc-logbook-closed--action {
        transition: none;
      }
    }

    /* The sections need a logbook: dimmed and inert; Réglages and the account stay. */
    :global(html.bc-no-logbook .bc-nav-rail--item:not(.bc-nav-rail--settings)) {
      opacity: 0.38;
      pointer-events: none;
    }
  }
</style>
