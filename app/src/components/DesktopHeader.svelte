<script>
  // @ts-check
  // The header of the first column of the desktop app (task 2026-11-29-435): the tablet's band (SectionBand, `desktop`),
  // with the title row's parts on it. It sits on top of the list column only; the right pane goes up to the top.
  // The page passes its own title, search field and buttons as children, in the shared classes below
  // (`bc-desktop-header--title`, `--summary`, `--search`, `--icon-button`, `--action`): white on the band, the search on white.
  // Réglages, the diver's profile, the first launch and the logbook chooser have no such header.

  /** @type {{ class?: string, el?: HTMLElement|undefined, sync?: boolean, children?: import('svelte').Snippet }} */
  import SectionBand from './SectionBand.svelte';
  import SyncProfileLine from './SyncProfileLine.svelte';
  let { class: extra = '', el = $bindable(), sync = false, children } = $props();
</script>

<header class="bc-desktop-header {extra}" bind:this={el}>
  <SectionBand desktop>
    <div class="bc-desktop-header--row">
      {@render children?.()}
    </div>
    <!-- The exchange with the server at start: the line on the band's faint profile (task 2026-11-23-340). -->
    {#if sync}<SyncProfileLine />{/if}
  </SectionBand>
</header>

<style>
  @layer bc.components {
    .bc-desktop-header {
      flex: none;
      position: relative;
      /* Lets a page hide its optional parts (the shortcut hint) in a narrow column. */
      container-type: inline-size;
      /* Above the list: the wave and the sync line are drawn over its first pixels. */
      z-index: 2;
      /* The band's own scroll-bar code looks for a scrolling parent: none here. */
    }

    .bc-desktop-header--row {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 64px;
      padding: 8px 0 0;
    }

    /* The parts the pages put in the row. Specific enough to win over a page's own class on the same element. */
    .bc-desktop-header :global(.bc-desktop-header--title) {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 22px;
      font-weight: 500;
      color: var(--bc-on-band);
    }

    .bc-desktop-header :global(.bc-desktop-header--summary) {
      margin: 2px 0 0;
      font-size: 13px;
      color: var(--bc-on-band-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-desktop-header :global(.bc-desktop-header--icon-button) {
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-on-band);
      cursor: pointer;
    }

    .bc-desktop-header :global(.bc-desktop-header--icon-button:hover:not(:disabled)) {
      background: color-mix(in srgb, var(--bc-on-band) 14%, transparent);
    }

    .bc-desktop-header :global(.bc-desktop-header--icon-button:focus-visible) {
      outline: 2px solid var(--bc-on-band);
      outline-offset: -2px;
    }

    .bc-desktop-header :global(.bc-desktop-header--icon-button:disabled) {
      opacity: 0.5;
      cursor: default;
    }

    /* A button with a label (« Nouveau site »): outlined in white. */
    .bc-desktop-header :global(.bc-desktop-header--action) {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex: none;
      /* Framework7 gives a bare button the full width. */
      width: auto;
      height: 40px;
      padding: 0 16px;
      border: 1px solid var(--bc-on-band);
      border-radius: 20px;
      background: none;
      color: var(--bc-on-band);
      font: inherit;
      font-size: 15px;
      white-space: nowrap;
      cursor: pointer;
    }

    .bc-desktop-header :global(.bc-desktop-header--action:hover) {
      background: color-mix(in srgb, var(--bc-on-band) 14%, transparent);
    }

    /* The search field: on white, as on the tablet's band. */
    .bc-desktop-header :global(.bc-desktop-header--search) {
      display: flex;
      align-items: center;
      gap: 12px;
      height: 44px;
      padding: 0 12px 0 16px;
      border: 2px solid transparent;
      border-radius: 22px;
      background: var(--bc-surface);
      color: var(--bc-text-2);
    }

    .bc-desktop-header :global(.bc-desktop-header--search:focus-within) {
      border-color: var(--bc-on-band-2);
    }

    .bc-desktop-header :global(.bc-desktop-header--search input) {
      flex: 1;
      min-width: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      outline: none;
    }
  }
</style>
