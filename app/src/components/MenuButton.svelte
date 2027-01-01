<script>
  // @ts-check
  // ☰ button on the left of a section's top bar, wherever there is no rail or sidebar (spec,
  // sections 3 and 7). Pushed screens keep their Back button instead. Goes in the
  // Navbar's `left` snippet: Framework7 only places that one on the left.
  // iPad (task 2026-12-01-470): the sidebar is folded; this button, a glass circle at the top left of the list pane, opens it
  // over the list. From 1180 pt (to-do #431) the sidebar stays open beside the views: no button.
  import Icon from './Icon.svelte';
  import { layout, bottomNav, ipad, sidebarDocked } from '../lib/layout.svelte.js';
  import { navigation, openMenu, openSidebar } from '../lib/navigation.svelte.js';
  import { t } from '../lib/i18n.js';
</script>

{#if ipad()}
  {#if !sidebarDocked()}
  <a
    href="#sidebar"
    class="link icon-only external bc-sidebar-button"
    role="button"
    aria-controls="bc-sidebar"
    aria-expanded={navigation.sidebarOpen}
    onclick={(e) => {
      e.preventDefault();
      openSidebar(/** @type {HTMLElement} */ (e.currentTarget));
    }}
  >
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" class="bc-sidebar-button--icon"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M9.5 5v14" /></svg>
    <span class="bc-sr-only">{t('menu.openSidebar')}</span>
  </a>
  {/if}
<!-- Android phone: no ☰, the sections are in the bottom bar (task 2026-11-14-120). -->
{:else if !layout.rail && !bottomNav()}
  <!-- Written by hand, like the "+" button: a real button name and state for screen readers. -->
  <a
    href="#menu"
    class="link icon-only external bc-menu-button"
    role="button"
    aria-controls="bc-menu"
    aria-expanded={navigation.menuOpen}
    onclick={(e) => {
      e.preventDefault();
      openMenu(/** @type {HTMLElement} */ (e.currentTarget));
    }}
  >
    <Icon name="menu" />
    <span class="bc-sr-only">{t('menu.open')}</span>
  </a>
{/if}

<style>
  @layer bc.components {
    .bc-sidebar-button--icon {
      fill: none;
      stroke: var(--bc-secondary);
      stroke-width: 1.8;
      stroke-linejoin: round;
    }
  }
</style>
