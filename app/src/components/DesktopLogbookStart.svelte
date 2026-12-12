<script>
  // @ts-check
  // The start screen of the alpha edition (« Fermer le carnet », « Choisir à chaque fois »; task 2026-11-16-242; mock-ups
  // docs/mockups/bureau-demarrage-actuel.dc.html, a 1440 x 900 window): the blue panel of the first launch on the left, with
  // its profile still, and on the right the logbook to open again (components/RecentLogbooks.svelte), « Ou bien » with
  // « Nouveau carnet… » and « Une question ? À propos et contact ». One logbook since 12 December 2026: « Ouvrir un
  // carnet… » and the drop of a logbook file are gone, and « Nouveau carnet… » replaces the logbook of this computer once
  // the diver confirmed (desktop/windows.cjs). It covers the whole window, rail included; the screen steps aside while
  // Réglages is open, and the rail, with its four sections dimmed and inert (task 2026-11-16-240), is back then.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import FirstLaunchPanel from './FirstLaunchPanel.svelte';
  import RecentLogbooks from './RecentLogbooks.svelte';
  import WelcomeHelpLink from './WelcomeHelpLink.svelte';
  import { t } from '../lib/i18n.js';
  import { navigation, openAbout } from '../lib/navigation.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { logbooks, refreshRecent } from '../lib/desktop-logbooks.svelte.js';
  import { markNewLogbook } from '../lib/desktop-first-launch.js';
  import { creationErrorKey } from '../lib/desktop-logbooks.js';

  const visible = $derived(navigation.section !== 'account');

  // The rail is out of sight while this screen is on top (its sections stay dimmed under it: theme-level class below).
  $effect(() => {
    document.documentElement.classList.toggle('bc-start-screen', visible);
    return () => document.documentElement.classList.remove('bc-start-screen');
  });

  onMount(() => {
    document.documentElement.classList.add('bc-no-logbook');
    void refreshRecent();
    return () => document.documentElement.classList.remove('bc-no-logbook');
  });

  /** « Nouveau carnet… »: an empty logbook on this computer, in place of the one there (the main process asks first). */
  async function newLogbook() {
    try {
      markNewLogbook(sessionStorage);
      const result = await /** @type {any} */ (globalThis).benthicDesktop.logbooks.create({ where: 'computer', name: t('desktopLogbooks.mainName') });
      if (result?.canceled) sessionStorage.removeItem('bc.newLogbook');
    } catch (e) {
      sessionStorage.removeItem('bc.newLogbook');
      console.error('Creating the logbook', /** @type {any} */ (e)?.message);
      showSnackbar(t(creationErrorKey(/** @type {any} */ (e))));
    }
  }
</script>

{#if visible}
  <main class="bc-logbook-start" aria-label={t('desktopLogbooks.start.empty')}>
    <FirstLaunchPanel still />
    <div class="bc-logbook-start--column">
      <div class="bc-logbook-start--content">
        {#if logbooks.recent.length}
          <RecentLogbooks />
          <h2 class="bc-logbook-start--or">{t('desktopLogbooks.recents.orElse')}</h2>
        {/if}
        <nav class="bc-logbook-start--choices" aria-label={t('desktopLogbooks.recents.otherChoices')}>
          <button type="button" class="bc-logbook-start--choice" onclick={newLogbook}>
            <span class="bc-logbook-start--tile"><Icon name="plus" size={24} weight={2} /></span>
            <span class="bc-logbook-start--text">
              <span class="bc-logbook-start--label">{t('desktopLogbooks.start.newLogbook')}</span>
              <span class="bc-logbook-start--hint">{t('desktopLogbooks.start.newHint')}</span>
            </span>
            <span class="bc-logbook-start--chevron"><Icon name="chevron" size={20} weight={2} /></span>
          </button>
        </nav>
      </div>
      <WelcomeHelpLink onopen={openAbout} />
    </div>
  </main>
{/if}

<style>
  @layer bc.components {
    .bc-logbook-start {
      position: fixed;
      inset: 0;
      /* Above the rail (6000): the mock-ups show this window without it. */
      z-index: 6100;
      display: flex;
      background: var(--bc-background);
      color: var(--bc-text);
    }

    /* The panel's own rules for the desktop app size it (components/FirstLaunchPanel.svelte); the rest is this column. */
    .bc-logbook-start--column {
      --bc-help-link-left: 50%;
      position: relative;
      box-sizing: border-box;
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 0 clamp(24px, 4.4vw, 64px);
    }

    /* The choices are centred in what the help link leaves; the link stays under them, at the bottom. */
    .bc-logbook-start--content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 24px 0;
    }

    :global(html.bc-desktop-app) .bc-logbook-start--column :global(.bc-welcome-help-link) {
      position: relative;
      inset: auto;
      flex: none;
      transform: none;
      margin: 0 auto 28px;
      white-space: normal;
    }

    .bc-logbook-start--or {
      margin: 28px 0 10px;
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-logbook-start--choices {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-logbook-start--choice {
      box-sizing: border-box;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 10px 16px;
      border: 1px solid var(--bc-separator);
      border-radius: 16px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      transition: background-color 0.15s;

      @media (hover: hover) {
        &:hover {
          background: color-mix(in srgb, var(--bc-text) 6%, var(--bc-surface));
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-start-fill);
        outline-offset: 2px;
      }
    }

    .bc-logbook-start--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-first-tile);
      color: var(--bc-code-active);
    }

    .bc-logbook-start--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-logbook-start--label {
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-logbook-start--hint {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-logbook-start--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    /* The sections need a logbook: dimmed and inert, as the mock-up draws them; Réglages and the account stay. Out of
       sight while this screen is on top. */
    :global(html.bc-no-logbook .bc-nav-rail--item:not(.bc-nav-rail--settings)) {
      opacity: 0.38;
      pointer-events: none;
    }
    :global(html.bc-start-screen .bc-nav-rail--rail) {
      visibility: hidden;
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-logbook-start--choice {
        transition: none;
      }
    }
  }
</style>
