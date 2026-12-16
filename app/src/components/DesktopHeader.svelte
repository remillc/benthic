<script>
  // @ts-check
  // The header of the first column of the desktop app (task 2026-11-29-435): the tablet's band (SectionBand, `desktop`),
  // with the title row's parts on it. It sits on top of the list column only; the right pane goes up to the top.
  // The page passes its own title, search field and buttons as children, in the shared classes below
  // (`bc-desktop-header--title`, `--summary`, `--search`, `--icon-button`, `--action`): white on the band, the search on white.
  // Réglages, the diver's profile, the first launch and the logbook chooser have no such header.
  // `collapse` (the logbook): the band follows its list's scroll as the Android tablet's (BandBackdrop): it rises, the
  // summary rises and fades out, and `month`, the month of the rows at the top, fades in above the faint profile.

  /**
   * @type {{ class?: string, el?: HTMLElement|undefined, sync?: boolean, collapse?: { rise: number, textOpacity: number, textShift: number, monthOpacity: number }, month?: { label: string, count: string }|null, children?: import('svelte').Snippet }}
   */
  import SectionBand from './SectionBand.svelte';
  import SyncProfileLine from './SyncProfileLine.svelte';
  let { class: extra = '', el = $bindable(), sync = false, collapse, month = null, children } = $props();
</script>

<header
  class="bc-desktop-header {extra}"
  class:bc-desktop-header--collapsing={!!collapse}
  bind:this={el}
  style:--bc-band-rise={collapse ? `${collapse.rise}px` : undefined}
  style:--bc-band-text-opacity={collapse ? String(collapse.textOpacity) : undefined}
  style:--bc-band-text-shift={collapse ? `${collapse.textShift}px` : undefined}
  style:--bc-band-month-opacity={collapse ? String(collapse.monthOpacity) : undefined}
>
  <SectionBand desktop>
    <div class="bc-desktop-header--row">
      {@render children?.()}
    </div>
    {#if month}
      <div class="bc-desktop-header--month-line" role="heading" aria-level="2">
        <span class="bc-desktop-header--month">{month.label}</span>
        <span class="bc-desktop-header--month-count">{month.count}</span>
      </div>
    {/if}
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

    /* Collapsing with the list (the tablet's BandBackdrop): the band is cut `--bc-band-rise` px above its bottom, its faint
       profile, sync line and wave rise with that bottom; the gradient stays still. */
    .bc-desktop-header--collapsing :global(.bc-section-band--band) {
      clip-path: inset(0 0 var(--bc-band-rise, 0px) 0);
    }

    .bc-desktop-header--collapsing :global(:is(.bc-section-band--profile, .bc-section-band--wave, .bc-sync-line)) {
      translate: 0 calc(-1 * var(--bc-band-rise, 0px));
    }

    /* The summary leaves as on the tablet: it rises with the rows and fades out as the month arrives. */
    .bc-desktop-header--collapsing :global(.bc-desktop-header--summary) {
      opacity: var(--bc-band-text-opacity, 1);
      translate: 0 calc(-1 * var(--bc-band-text-shift, 0px));
    }

    /* The month of the rows at the top (the tablet's .bc-band-backdrop--heading): 38 px above the band's bottom, clear of
       the faint profile. */
    .bc-desktop-header--month-line {
      position: absolute;
      left: 16px;
      right: 24px;
      bottom: calc(38px + var(--bc-band-rise, 0px));
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-on-band);
      opacity: var(--bc-band-month-opacity, 0);
      pointer-events: none;
    }

    .bc-desktop-header--month {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-desktop-header--month-count {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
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
