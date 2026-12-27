<script>
  // @ts-check
  // The panes of « Mon profil de plongeur » on a wide screen (tasks 2026-11-18-275 and 277): the profile, a list (the
  // equipment or the maintenance) and the chosen sheet, or a form as a centred dialog over them. Each profile page
  // puts its content in this frame when `profileWide()` is true and keeps its single column otherwise; changing the
  // window size only swaps the layout, the page and its state stay.
  //
  // `bar`: where the page's own top bar goes. `main`: over the right pane (its title and buttons; the Back arrow goes,
  // the navigation rail leads out); `none`: no bar (the panes draw their own titles); `bottom`: a bottom dialog (task 2026-11-29-431): anchored at the bottom, centred, 640 px wide, drawing its own handle and header (the page's bar is hidden; `onclose` is the scrim's tap; `behind` is the screen under it); `dialog`: the dialog's header (the edit of a piece is `main` instead: it opens in the pane, task 2026-11-29-429); `steps`: a dialog that draws its own header and footer (a new piece's two steps), no page bar.
  // `onpick`: opens the trip chosen in the trips' list (the desktop, task 2026-12-13-592).
  // `size`: the dialog's height, `s`, `m` or `l`.
  import ProfileNav from './ProfileNav.svelte';
  import ProfileGearList from './ProfileGearList.svelte';
  import ProfileMaintenanceList from './ProfileMaintenanceList.svelte';
  import TripList from './TripList.svelte';
  import SpeciesList from './SpeciesList.svelte';
  import { showProfilePath } from '../lib/profile-frame.js';
  import { speciesParam } from '../lib/species.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   section: 'gear'|'maintenance'|'trips'|'species'|'certs'|'info', list?: 'gear'|'maintenance'|'trips'|'species'|null, selected?: string|null,
   *   bar?: 'main'|'none'|'dialog'|'steps'|'bottom', size?: 's'|'m'|'l', onclose?: () => void, onpick?: (path: string) => void, behind?: import('svelte').Snippet, children?: import('svelte').Snippet
   * }}
   */
  let { section, list = null, selected = null, bar = 'main', size = 'm', onclose, onpick, behind, children } = $props();
</script>

<div class="bc-pf bc-pf--bar-{bar} bc-pf--size-{size}" class:bc-pf--three={!!list} class:bc-pf--list-trips={list === 'trips'} class:bc-pf--list-species={list === 'species'}>
  <ProfileNav {section} />
  {#if list === 'gear'}<ProfileGearList {selected} />{:else if list === 'maintenance'}<ProfileMaintenanceList {selected} />{:else if list === 'trips'}<TripList pane selected={Number(selected)} {onpick} />{:else if list === 'species'}<SpeciesList pane {selected} onpick={(id) => showProfilePath(`/profile/species/${speciesParam(id)}`)} />{/if}
  {#if bar === 'steps'}
    <div class="bc-pf--main"></div>
    <div class="bc-pf--scrim"></div>
    <div class="bc-pf--box bc-pf--box-steps" role="dialog" aria-modal="true">{@render children?.()}</div>
  {:else if bar === 'bottom'}
    <!-- `behind`: the screen the dialog opens over (the piece's maintenance), shown but not usable while the dialog is open. -->
    <div class="bc-pf--main" data-bc-scroll inert>{@render behind?.()}</div>
    <div class="bc-pf--scrim" role="presentation" onclick={() => onclose?.()}></div>
    <div class="bc-pf--box bc-pf--box-bottom" role="dialog" aria-modal="true">{@render children?.()}</div>
  {:else if bar === 'dialog'}
    <div class="bc-pf--main"></div>
    <div class="bc-pf--scrim"></div>
    <div class="bc-pf--box" data-bc-scroll role="dialog" aria-modal="true">{@render children?.()}</div>
  {:else}
    <div class="bc-pf--main" data-bc-scroll class:bc-pf--padded={bar === 'main'}>
      {#if children}{@render children()}{:else}<p class="bc-pf--empty">{t('gear.profile.paneEmpty')}</p>{/if}
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-pf {
      --bc-pf-nav: var(--bc-pf-nav-width, 300px);
      --bc-pf-list: 340px;
      --bc-pf-dw: min(640px, 92%);
      position: absolute;
      inset: var(--bc-safe-top) 0 var(--bc-safe-bottom);
      display: flex;
      background: var(--bc-surface);

      @media (min-width: 1200px) {
        --bc-pf-nav: var(--bc-pf-nav-width, 330px);
        --bc-pf-list: 440px;
      }
    }
    .bc-pf--size-s { --bc-pf-dh: 520px; }
    .bc-pf--size-m { --bc-pf-dh: 680px; }
    .bc-pf--size-l { --bc-pf-dh: 780px; }

    .bc-pf--main {
      position: relative;
      flex: 1;
      min-width: 0;
      height: 100%;
      overflow-y: auto;
      box-sizing: border-box;
      background: var(--bc-background);
    }
    .bc-pf--padded {
      padding-top: var(--f7-navbar-height, 56px);
    }
    .bc-pf--empty {
      margin: 0;
      height: 100%;
      display: grid;
      place-items: center;
      color: var(--bc-text-2);
      font-size: 16px;
    }

    /* A form as a dialog: the scrim over the panes, the box centred, the page's own bar as its header. */
    .bc-pf--scrim {
      position: absolute;
      inset: 0;
      background: rgb(0 0 0 / 0.4);
    }
    .bc-pf--box {
      position: absolute;
      left: calc(50% - var(--bc-pf-dw) / 2);
      top: calc(50% - min(var(--bc-pf-dh), 90%) / 2);
      width: var(--bc-pf-dw);
      height: min(var(--bc-pf-dh), 90%);
      box-sizing: border-box;
      padding-top: var(--f7-navbar-height, 56px);
      overflow-y: auto;
      border-radius: 28px;
      background: var(--bc-background);
      box-shadow: 0 8px 32px rgb(0 0 0 / 0.3);
    }

    /* A dialog with its own header and footer: sized by its content, centred, the body scrolls. */
    .bc-pf--box-steps {
      inset: 0;
      margin: auto;
      width: min(760px, 92%);
      height: fit-content;
      max-height: 90%;
      padding-top: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    /* A bottom dialog: at the bottom, centred, as wide as its content, 28 px top corners; the body scrolls. */
    .bc-pf--bar-bottom .bc-pf--scrim {
      position: fixed;
      z-index: 650;
    }
    .bc-pf--box-bottom {
      /* Centred in the window (the navigation rail does not move it). */
      position: fixed;
      inset: auto auto 0 calc(50% - var(--bc-pf-dw) / 2);
      width: var(--bc-pf-dw);
      z-index: 700;
      height: fit-content;
      max-height: 90%;
      padding-top: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      border-radius: 28px 28px 0 0;
      background: var(--bc-drawer);
    }

    /* The page's own bar (Framework7 puts it at the top of the page, over everything). */
    :global(.page-content:has(> .bc-pf)) {
      padding: 0 !important;
      overflow: hidden;
    }
    :global(.page:has(.bc-pf--bar-steps) > .navbar),
    :global(.page:has(.bc-pf--bar-bottom) > .navbar),
    :global(.page:has(.bc-pf--bar-none) > .navbar) {
      display: none;
    }
    :global(.page:has(.bc-pf--bar-main) > .navbar) {
      left: var(--bc-pf-nav-width, 300px);
      width: calc(100% - var(--bc-pf-nav-width, 300px));
    }
    :global(.page:has(.bc-pf--bar-main.bc-pf--three) > .navbar) {
      left: calc(var(--bc-pf-nav-width, 300px) + var(--bc-pf-list-width, 340px));
      width: calc(100% - var(--bc-pf-nav-width, 300px) - var(--bc-pf-list-width, 340px));
    }
    @media (min-width: 1200px) {
      :global(.page:has(.bc-pf--bar-main, .bc-pf--bar-dialog)) {
        --bc-pf-nav-width: 330px;
        --bc-pf-list-width: 440px;
      }
      :global(.page:has(.bc-pf--list-trips)) {
        --bc-pf-list-width: 400px;
      }
    }
    @media (orientation: landscape) {
      :global(html:not(.bc-desktop-app) .page:has(.bc-pf)) {
        --bc-pf-nav-width: 320px;
      }
    }
    @media (orientation: landscape) and (min-width: 1200px) {
      :global(html:not(.bc-desktop-app) .page:has(.bc-pf)) {
        --bc-pf-nav-width: 350px;
      }
    }
    /* iPad (tablette-profil-*): the profile list 340 pt wide on every board. */
    :global(html.bc-ipad .page:has(.bc-pf)) {
      --bc-pf-nav-width: 340px;
    }
    /* « Espèces observées » beside a species (android-tablette-profil-especes-*): the profile 320 px wide, as at less than 1200 px,
       so that the species' page keeps the width of its description. */
    @media (orientation: landscape) and (min-width: 1200px) {
      :global(html:not(.bc-desktop-app) .page:has(.bc-pf--list-species)) {
        --bc-pf-nav-width: 320px;
      }
    }
    :global(.page:has(.bc-pf--bar-main) > .navbar .left:not(:has(.bc-profile-info--cancel-edit, .bc-piece-edit--pane-back, .bc-computer-edit--pane-back, .bc-trip-edit--pane-close, .bc-cert--back))) {
      display: none;
    }
    /* iOS: Framework7 centres a bar's title with an inline `left` measured as if the Back button hidden above were still
       there, the title at the bar's end: -241 px put it over the list beside the pane (to-do #364). The title starts its
       bar instead, hence the !important. */
    :global(.page:has(.bc-pf--bar-main) > .navbar .left:not(:has(.bc-profile-info--cancel-edit, .bc-piece-edit--pane-back, .bc-computer-edit--pane-back, .bc-trip-edit--pane-close, .bc-cert--back)) + .title) {
      left: 0 !important;
    }
    :global(.page:has(.bc-pf--bar-main) > .navbar .title) {
      margin-inline-start: 16px;
    }
    /* Android tablet and desktop: the pane's bar 10 px lower, its title level with the profile's (task 2026-12-07-530, the
       android-tablette- and bureau-profil-* boards); the pane's content moves down with it. */
    :global(html:not(.ios) .page:has(.bc-pf--bar-main) > .navbar) {
      translate: 0 10px;
    }
    :global(html:not(.ios)) .bc-pf--padded {
      padding-top: calc(var(--f7-navbar-height, 56px) + 10px);
    }
    :global(.page:has(.bc-pf--bar-dialog) > .navbar) {
      --f7-safe-area-top: 0px;
      left: calc(50% - min(640px, 92%) / 2);
      top: calc(50% + (var(--bc-safe-top) - var(--bc-safe-bottom)) / 2 - min(var(--bc-pf-dh, 680px), calc((100% - var(--bc-safe-top) - var(--bc-safe-bottom)) * 0.9)) / 2);
      width: min(640px, 92%);
      border-radius: 28px 28px 0 0;
      overflow: hidden;
      z-index: 600;
    }
    :global(.page:has(.bc-pf--size-s) > .navbar) { --bc-pf-dh: 520px; }
    :global(.page:has(.bc-pf--size-m) > .navbar) { --bc-pf-dh: 680px; }
    :global(.page:has(.bc-pf--size-l) > .navbar) { --bc-pf-dh: 780px; }
  }
</style>
