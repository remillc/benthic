<script>
  // @ts-check
  // Main navigation of the tablet layout (spec, section 3): the 220 px sidebar
  // on iPad, the 96 px navigation rail on Android (no "+": it is the floating button of the
  // Logbook, spec section 7). iPad (task 2026-11-30-463): the sections, then at the bottom the account row (it opens the
  // account popover), Réglages and À propos. Android (task
  // 2026-11-14-126): the sections drawn as in the phone's bottom bar, and at the bottom only the
  // account avatar, which opens the account sheet. The phones have their own navigation
  // (NavigationBar.svelte on Android, NavMenu.svelte on iPhone).
  import { Panel } from 'framework7-svelte';
  import NavIcon from './NavIcon.svelte';
  import NavBadge from './NavBadge.svelte';
  import AccountAvatar from './AccountAvatar.svelte';
  import { desktopSample } from '../lib/desktop-sample.js';
  import NavRailAccount from './NavRailAccount.svelte';
  import { ios } from '../lib/layout.svelte.js';
  import { navigation, sections, chooseSection, openSettings, openAbout, closeSidebar, restoreFocus } from '../lib/navigation.svelte.js';
  import { t } from '../lib/i18n.js';

  // iPad: Réglages or À propos lit while it shows over a section (the row the iPhone's side menu lights too).
  const current = $derived(navigation.page || navigation.section);

  /**
   * @param {MouseEvent} e
   * @param {() => void} go
   */
  function choose(e, go) {
    e.preventDefault();
    // iPad: the sidebar folds once a row is chosen (task 2026-12-01-470); from 1180 pt it stays open (to-do #431).
    if (ios) closeSidebar();
    go();
  }

  /** iPad: while the sidebar is open over the list, the screens behind cannot be reached, by touch or by a screen reader. */
  function sidebarShown(/** @type {boolean} */ open) {
    navigation.sidebarOpen = open;
    document.querySelector('.views')?.toggleAttribute('inert', open);
    if (!open) navigation.accountOpen = false;
  }
</script>

{#snippet rail()}
<nav class="bc-nav-rail bc-nav-rail--rail" class:ios aria-label={t('menu.sections')}>
  {#if ios}
    <p class="bc-nav-rail--title">{t('menu.title')}</p>
  {/if}
  {#each sections() as section (section)}
    <a
      href="#{section}"
      class="bc-nav-rail--item"
      aria-current={(ios ? current : navigation.section) === section ? 'page' : undefined}
      onclick={(e) => choose(e, () => chooseSection(section))}
    >
      <span class="bc-nav-rail--icon bc-press-indicator">
        <NavIcon {section} thin={ios} active={navigation.section === section} />
        {#if section === 'profile' && !ios}<NavBadge />{/if}
      </span>
      <span class="bc-nav-rail--label">{t(`tabs.${section}`)}</span>
      <!-- iPad: the count of overdue maintenance at the end of the row (tablette-carnet.dc.html). -->
      {#if section === 'profile' && ios}<NavBadge inline />{/if}
    </a>
  {/each}
  <div class="bc-nav-rail--spacer"></div>
  {#if !ios}
  <!-- The sample logbook has no account (task 2026-12-03-483, bureau-carnet-exemple): no avatar. -->
  {#if !desktopSample}<AccountAvatar rail />{/if}{:else}
  <NavRailAccount />
  <a href="#settings" class="bc-nav-rail--item" aria-current={current === 'settings' ? 'page' : undefined} onclick={(e) => choose(e, openSettings)}>
    <span class="bc-nav-rail--icon bc-press-indicator"><NavIcon section="settings" thin /></span>
    <span class="bc-nav-rail--label">{t('settings.title')}</span>
  </a>
  <a href="#about" class="bc-nav-rail--item" aria-current={current === 'about' ? 'page' : undefined} onclick={(e) => choose(e, openAbout)}>
    <span class="bc-nav-rail--icon bc-press-indicator"><NavIcon section="about" thin /></span>
    <span class="bc-nav-rail--label">{t('about.title')}</span>
  </a>
  {/if}
</nav>
{/snippet}

{#if ios}
  <!-- iPad (task 2026-12-01-470): folded behind the sidebar button of the list pane (MenuButton.svelte), it opens over the list;
       from 1180 pt wide it stays open beside the views (to-do #431, html.bc-sidebar-docked). -->
  <Panel id="bc-sidebar" class="bc-nav-rail--panel" left cover swipe swipeOnlyClose aria-label={t('menu.title')} onPanelOpen={() => sidebarShown(true)} onPanelClose={() => sidebarShown(false)} onPanelClosed={restoreFocus}>
    {@render rail()}
  </Panel>
{:else}
  {@render rail()}
{/if}

<style>
  @layer bc.components {
    /* Android: Material 3 navigation rail. */
    .bc-nav-rail--rail {
      position: fixed;
      inset: 0 auto 0 0;
      z-index: 6000;
      /* It also covers the left safe area (camera cut-out in landscape). */
      width: calc(var(--bc-nav-width) + var(--bc-safe-left));
      box-sizing: border-box;
      padding: calc(var(--f7-safe-area-top) + 24px) 0 calc(var(--f7-safe-area-bottom) + 16px) var(--bc-safe-left);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      /* Never cut at the foot: a window too low for the rail's items makes it scroll, with no visible bar. */
      overflow-y: auto;
      scrollbar-width: none;
      background: var(--bc-background);
      color: var(--bc-text);
      & > :not(.bc-nav-rail--spacer) {
        flex-shrink: 0;
      }

      /* A low window (the desktop app's smallest is 560 dp, less its title bar): closer items keep the account button in view.
         On the Mac the window's buttons keep their room above the first item. */
      @media (max-height: 520px) {
        gap: 4px;
        padding-top: max(calc(var(--f7-safe-area-top) + 12px), var(--bc-window-buttons-height));
      }
    }

    .bc-nav-rail--item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      min-width: 56px;
      color: var(--bc-text-2);
      font-size: 13px;
      line-height: 16px;
      font-weight: 400;
      text-decoration: none;

      .bc-nav-rail--icon {
        position: relative;
        width: 56px;
        height: 32px;
        border-radius: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      /* As the phone's bottom bar: the active section in the secondary colour on its pill. */
      &[aria-current='page'] {
        color: var(--bc-nav-active);
        font-weight: 600;

        .bc-nav-rail--icon {
          background: var(--bc-nav-active-container);
          color: var(--bc-nav-active);
        }
      }

      /* Mouse (the desktop app, task 2026-11-15-180): the Material 3 hover layer on the pill, ink
         for the icon and label; the active pill keeps its colours under the layer. An action: the hand pointer
         (docs/system-design.md, « Pointer »). */
      @media (hover: hover) and (pointer: fine) {
        cursor: pointer;

        .bc-nav-rail--icon {
          position: relative;
          &::after {
            content: '';
            position: absolute;
            inset: 0;
            border-radius: inherit;
            background: var(--bc-text);
            opacity: 0;
            transition: opacity 120ms linear;
          }
        }
        &:hover .bc-nav-rail--icon::after {
          opacity: 0.08;
        }
        &:hover:not([aria-current='page']) {
          color: var(--bc-text);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .bc-nav-rail--icon::after {
          transition: none;
        }
      }

      /* Keyboard focus: the Material 3 focus ring, 2 dp outside the pill. */
      &:focus-visible {
        outline: none;

        .bc-nav-rail--icon {
          outline: 2px solid var(--bc-on-table-selected);
          outline-offset: 2px;
        }
      }
    }

    .bc-nav-rail--spacer {
      flex: 1;
    }

    .bc-nav-rail--title {
      display: none;
    }

    /* iPad: the sidebar is a panel over the list (task 2026-12-01-470), 220 pt and the left safe area. */
    :global(.panel.bc-nav-rail--panel) {
      --f7-panel-width: calc(var(--bc-nav-width) + var(--bc-safe-left));
      --f7-panel-bg-color: var(--bc-background);
      box-shadow: 0 0 24px rgb(0 0 0 / 0.18);

      .bc-nav-rail--rail {
        position: absolute;
        width: 100%;
      }
    }

    /* iPad from 1180 pt (to-do #431): the panel stays open beside the views, as the Android rail, without its shadow; Framework7
       never opens it, so no backdrop, no swipe and the screens stay reachable. */
    :global(html.bc-sidebar-docked .panel.bc-nav-rail--panel) {
      display: block;
      transform: none;
      transition: none;
      box-shadow: none;
    }

    /* iPad: sidebar with 44 pt rows and a rounded highlight. */
    .bc-nav-rail--rail.ios {
      align-items: stretch;
      gap: 2px;
      padding: calc(var(--f7-safe-area-top) + 32px) 12px calc(var(--f7-safe-area-bottom) + 16px)
        calc(12px + var(--bc-safe-left));
      border-right: 0.5px solid var(--bc-separator);

      .bc-nav-rail--title {
        display: block;
        margin: 0;
        padding: 0 10px 14px;
        font-size: 22px;
        font-weight: 700;
      }

      .bc-nav-rail--item {
        height: 44px;
        flex-direction: row;
        gap: 10px;
        padding: 0 10px;
        border-radius: 10px;
        color: var(--bc-text);
        font-size: 17px;
        font-weight: 400;
        letter-spacing: normal;

        .bc-nav-rail--icon {
          width: 22px;
          height: 22px;
          border-radius: 0;
          background: none;
          /* The mock-ups' line icons are ink, the chosen row's too (to-do #282). */
          color: var(--bc-text);
        }

        &[aria-current='page'] {
          background: var(--bc-tint);
          font-weight: 600;

          .bc-nav-rail--icon {
            background: none;
          }
        }
      }

      /* The label takes the row's width: the Profil badge sits at its end. */
      .bc-nav-rail--label {
        flex: 1;
        min-width: 0;
      }
    }
  }
</style>
