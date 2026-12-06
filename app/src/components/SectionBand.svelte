<script>
  // @ts-check
  // Header band of the four sections (spec, "Side menu and section headers,
  // identity"): under the top bar, the same gradient, a faint dive profile,
  // the one-line summary, and a wave that joins the content. `tall` when a
  // search bar follows the summary. `overMap`, on Sites, whose map runs under
  // the band: the wave cuts the band, so the map shows under the curve.
  // `desktop`: the first column's header of the desktop app (task 2026-11-29-435): the same band, as high as its content,
  // with the wave kept at the tablet's wavelength (a tile repeated along the width, not stretched with it). The page's
  // own title row and buttons are the children.
  // The page title is not here: it sits on the ☰ row of the top bar (task 2026-11-14-117).

  // iPad (task 2026-12-01-470): the list panes of Carnet, Sites, Statistiques and Outils open with the band too, its `title`
  // white and 34 pt above the summary; the top bar above it only holds the sidebar button and the « ⋯ + » capsule.
  /** @type {{ summary?: string, title?: string, placeholder?: boolean, tall?: boolean, overMap?: boolean, pill?: boolean, chip?: boolean, bare?: boolean, summaryKey?: unknown, syncLine?: boolean, desktop?: boolean, class?: string, children?: import('svelte').Snippet }} */
  import { ios, ipad } from '../lib/layout.svelte.js';
  import { BAND_PROFILE } from '../lib/band-profile.js';
  import { overlayScrollbar } from '../lib/overlay-scrollbar.js';
  import SyncProfileLine from './SyncProfileLine.svelte';
  let { summary = '', title = '', placeholder = false, tall = false, overMap = false, pill = false, chip = false, bare = false, summaryKey = undefined, syncLine = false, desktop = false, summaryHidden = false, class: extra = '', children } = $props();

  /** @type {HTMLElement|undefined} */
  let band = $state();
  /**
   * The band reaches the right edge of its scrolling area: the area's scrollbar is laid over the content instead of
   * taking a 4 px gutter beside it (Christian's report of 27 November 2026; lib/overlay-scrollbar.js).
   */
  $effect(() => {
    const scroller = /** @type {HTMLElement|null} */ (band?.closest('.page-content, [data-bc-scroll]') ?? null);
    if (scroller) return overlayScrollbar(scroller);
  });

  const PROFILE = BAND_PROFILE;

  /**
   * iPad (task 2026-12-01-470): once the header's title has scrolled under the bar, the bar shows the title small and centred,
   * as an iOS large title collapses (theme.css, data-bc-band-title on the bar). Attributes, not classes: Svelte owns the
   * bar's class.
   */
  $effect(() => {
    if (!ipad() || !band) return;
    const title = band.querySelector('.bc-section-band--title');
    const scroller = /** @type {HTMLElement|null} */ (band.closest('.page-content, [data-bc-scroll]'));
    const page = /** @type {any} */ (band.closest('.page'));
    if (!title || !scroller || !page) return;
    // The page's bar: Framework7's iOS theme keeps the bars of a view together, outside the pages.
    const barOf = () => /** @type {HTMLElement|null} */ (page.f7Page?.navbarEl ?? page.querySelector(':scope > .navbar'));
    let frame = 0;
    const update = () => {
      frame = 0;
      const bar = barOf();
      const r = title.getBoundingClientRect();
      // A section not on screen (a hidden tab) has no layout: it is measured again once shown (the observer below).
      if (!bar || !r.height) return;
      const shown = r.bottom <= bar.getBoundingClientRect().bottom;
      if (shown) bar.setAttribute('data-bc-band-title', 'shown');
      else bar.removeAttribute('data-bc-band-title');
      bar.querySelector('.title')?.setAttribute('aria-hidden', String(!shown));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener('scroll', schedule, { passive: true });
    const sizes = new ResizeObserver(schedule);
    sizes.observe(title);
    schedule();
    return () => {
      scroller.removeEventListener('scroll', schedule);
      sizes.disconnect();
      cancelAnimationFrame(frame);
      const bar = barOf();
      bar?.removeAttribute('data-bc-band-title');
      bar?.querySelector('.title')?.removeAttribute('aria-hidden');
    };
  });

  /**
   * A summary's parts (« 1 358 plongées », « 236 sites », « dernière plongée il y a 3 jours »), joined by « · ». When a
   * part starts a new line (a narrow band: the tablet's list), the « · » before it is hidden and its first letter is a
   * capital (to-do #211): « 1 358 plongées · 236 sites » / « Dernière plongée il y a 3 jours ». Measured after layout and
   * again when the band's width or the summary changes. The separator is hidden, not removed, so the lines stay the same.
   * @param {HTMLElement} node @param {string} _summary
   */
  function wrapMarks(node, _summary) {
    let frame = 0;
    const mark = () => {
      frame = 0;
      const parts = /** @type {HTMLElement[]} */ ([...node.querySelectorAll('.bc-section-band--part')]);
      parts.forEach((part, i) => {
        const start = i > 0 && part.getBoundingClientRect().top > parts[i - 1].getBoundingClientRect().top + 2;
        part.classList.toggle('bc-section-band--line-start', start);
        part.previousElementSibling?.classList.toggle('bc-section-band--sep-hidden', start);
      });
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(mark); };
    const observer = new ResizeObserver(later);
    observer.observe(node);
    later();
    return { update: later, destroy: () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame); } };
  }
</script>

{#snippet summaryText()}
  <p class="bc-section-band--summary bc-value" class:bc-section-band--summary-hidden={summaryHidden} aria-hidden={placeholder || summaryHidden || undefined} use:wrapMarks={summary}>
    {#if placeholder}
      <span class="bc-section-band--placeholder">{summary}</span>
    {:else}
      <!-- The parts are cut at « · » with a space or a no-break space around it; the « · » keeps to the part before it (no-break
           space), so a line can only break after it. -->
      {#each summary.split(/\s·\s/) as part, i (i)}{#if i}<span class="bc-section-band--sep">{'\u00A0· '}</span>{/if}<span class="bc-section-band--part">{part}</span>{/each}
    {/if}
  </p>
{/snippet}

{#if ios && !overMap && !desktop && !ipad()}
  <!-- iPhone (task 289, ios-carnet.dc.html): no band; the summary under the large title, then what the page puts there
       (the search field). -->
  <div class="bc-section-band bc-section-band--ios">
    {#key summaryKey}
      {#if summary}{@render summaryText()}{/if}
    {/key}
    {@render children?.()}
    <!-- No band here: the faint profile and the sync progress line go under the header (task 2026-11-23-340). -->
    {#if syncLine}<SyncProfileLine edge />{/if}
  </div>
{:else}
<div bind:this={band} class="bc-section-band bc-section-band--band {extra}" class:bc-section-band--desktop={desktop} class:bc-section-band--tall={tall} class:bc-section-band--over-map={overMap} class:bc-section-band--pill={pill} class:bc-section-band--with-chip={chip} class:bc-section-band--bare={bare} class:bc-section-band--ipad={ipad() && !desktop}>
  {#if !bare}
    <svg class="bc-section-band--profile" width="300" height="34" viewBox="0 0 300 140" preserveAspectRatio="none" aria-hidden="true">
      <path d="{PROFILE} V140 H0 Z" class="bc-section-band--area" />
      <path d={PROFILE} class="bc-section-band--line" vector-effect="non-scaling-stroke" />
    </svg>
  {/if}
  {#if desktop}
    <span class="bc-section-band--wave bc-section-band--wave-tiled" aria-hidden="true"></span>
  {:else if !overMap && !bare}
    <svg class="bc-section-band--wave" width="300" height="18" viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true"><path d="M0 11 Q37.5 2 75 11 T150 11 T225 11 T300 11 V18 H0 Z" /></svg>
  {/if}
  <!-- iPad: the blue band has a profile of its own, the sync line runs on it as on the Material band (task 2026-11-23-340). -->
  {#if syncLine && ipad() && !desktop}<SyncProfileLine />{/if}
  {#if title && ipad()}<h1 class="bc-section-band--title">{title}</h1>{/if}
  <!-- A new summaryKey cross-fades to the new summary (Sites: the search count). -->
  {#key summaryKey}
    {#if summary}{@render summaryText()}{/if}
  {/key}
  {@render children?.()}
</div>
{/if}

<style>
  @layer bc.components {
    .bc-section-band--band {
      --bc-band-h: calc(var(--f7-safe-area-top) + 120px);
      position: relative;
      overflow: hidden;
      padding: 0 16px 32px;
      background-image: var(--bc-band-grain), var(--bc-band-gradient);
      /* At least down to the band's bottom: on a tablet the status bar is outside the app. */
      background-size: 256px 256px, 100% max(var(--bc-band-h), calc(100% + var(--f7-navbar-height) + var(--f7-safe-area-top)));
      background-position: 0 0, 0 calc(-1 * (var(--f7-navbar-height) + var(--f7-safe-area-top)));
      background-repeat: repeat, no-repeat;
      color: var(--bc-on-band);

      &.bc-section-band--tall {
        --bc-band-h: calc(var(--f7-safe-area-top) + 190px);

        /* The logbook's search field sits 8 px higher; the band keeps its height (task 284). */
        /* :global: the search field comes from the page (a slot); Svelte would drop the rule otherwise. */
        &:has(:global(.bc-band-search, .bc-folding-search--slot)) {
          padding-bottom: 40px;
        }
      }

      &.bc-section-band--pill {
        --bc-band-h: calc(var(--f7-safe-area-top) + 242px);
      }

      /* A small status chip under the summary (Sites, offline). */
      &.bc-section-band--with-chip {
        --bc-band-h: calc(var(--f7-safe-area-top) + 154px);
      }

      /* Only the texts: <BandBackdrop> draws the band under them. */
      &.bc-section-band--bare {
        z-index: 11;
        overflow: visible;
        background: none;
      }

      /* Only the wave's height runs over the map: its pins stay in view. */
      &.bc-section-band--over-map {
        z-index: 3;
        margin-bottom: -18px;
        mask:
          linear-gradient(#000, #000) top / 100% calc(100% - 17px) no-repeat,
          url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%20300%2018%27%20preserveAspectRatio%3D%27none%27%3E%3Cpath%20d%3D%27M0%200%20H300%20V11%20Q262.5%2020%20225%2011%20T150%2011%20T75%2011%20T0%2011%20Z%27%20fill%3D%27black%27/%3E%3C/svg%3E") bottom / 100% 18px no-repeat;
      }
    }

    .bc-section-band--profile {
      position: absolute;
      left: 0;
      bottom: 2px;
      width: 100%;
      height: 34px;

      .bc-section-band--area {
        fill: var(--bc-band-profile-area);
      }

      .bc-section-band--line {
        fill: none;
        stroke: var(--bc-band-profile-line);
        stroke-width: 1.5;
        stroke-linejoin: round;
      }
    }

    .bc-section-band--wave {
      position: absolute;
      left: 0;
      bottom: -1px;
      width: 100%;
      height: 18px;
      display: block;

      path {
        fill: var(--f7-page-bg-color);
      }
    }

    /* Desktop: the band is as high as the header row (and its summary), the gradient covers it exactly, and the wave is a
       tile of the tablet's wavelength (one wave about every 200 px) repeated along the width. */
    .bc-section-band--band.bc-section-band--desktop {
      padding: 4px 8px 52px 16px;
      background-size: 256px 256px, 100% 100%;
      background-position: 0 0, 0 0;
    }

    .bc-section-band--wave-tiled {
      background: var(--bc-background);
      --bc-wave-tile: url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%20400%2018%27%20preserveAspectRatio%3D%27none%27%3E%3Cpath%20d%3D%27M0%2011%20Q50%202%20100%2011%20T200%2011%20T300%2011%20T400%2011%20V18%20H0%20Z%27/%3E%3C/svg%3E");
      mask: var(--bc-wave-tile) 0 0 / 400px 18px repeat-x;
    }

    /* iPad (task 2026-12-01-470, tablette-carnet and the other iPad mock-ups): under the bar, the title white 34 pt bold, the
       summary 15 pt in #D4E2F2 (--bc-on-band-2), 40 pt of blue under the search field. The gradient has one fixed height on the
       bar and the band (--bc-band-h, theme.css), so the two join with no seam. */
    .bc-section-band--band.bc-section-band--ipad {
      --bc-band-h: calc(var(--f7-safe-area-top) + 200px);
      padding: 4px 16px 40px;
      background-size: 256px 256px, 100% var(--bc-band-h);

      &.bc-section-band--tall {
        --bc-band-h: calc(var(--f7-safe-area-top) + 290px);
        padding-bottom: 40px;
      }

      .bc-section-band--summary {
        font-size: 15px;
        line-height: 20px;
        letter-spacing: normal;
      }
    }

    .bc-section-band--title {
      position: relative;
      margin: 0 0 4px;
      font-family: var(--bc-title-font);
      font-size: 34px;
      line-height: 41px;
      font-weight: 700;
      letter-spacing: 0.4px;
      color: var(--bc-on-band);
    }

    @keyframes bc-summary-in {
      from {
        opacity: 0;
      }
    }

    /* iPhone: the summary and the search field under the large title, no band. */
    .bc-section-band--ios {
      position: relative;
      padding: 0 16px 8px;

      .bc-section-band--summary {
        color: var(--bc-text-2);
        font-size: 13px;
        line-height: 18px;
        margin-bottom: 10px;
      }
    }

    /* The line's place while the logbook loads: its text drawn as blocks (Framework7's skeleton text), in the band's colour. */
    .bc-section-band--placeholder {
      color: transparent;
      background: color-mix(in srgb, var(--bc-on-band-2) 28%, transparent);
      border-radius: 4px;
      -webkit-box-decoration-break: clone;
      box-decoration-break: clone;
    }

    /* A part of the summary stays whole; one that starts a line begins with a capital (to-do #211). */
    .bc-section-band--part {
      display: inline-block;
    }

    /* Set by the script (wrapMarks), so Svelte must not drop them as unused. */
    :global(.bc-section-band--line-start)::first-letter {
      text-transform: uppercase;
    }

    :global(.bc-section-band--sep-hidden) {
      visibility: hidden;
    }

    .bc-section-band--summary {
      position: relative;
      animation: bc-summary-in 150ms linear;
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      letter-spacing: 0.25px;
      white-space: pre-line;
      color: var(--bc-on-band-2);
      /* The folding search box fades it while it rises (FoldingSearch.svelte). */
      opacity: var(--bc-summary-opacity, 1);
      transition:
        filter var(--bc-motion-effects-default-ms, 200ms) var(--bc-motion-effects-default, ease),
        translate var(--bc-motion-spatial-default-ms, 300ms) var(--bc-motion-spatial-default, ease);

      /* The page hides it (the logbook's selection mode): it fades out rising, its place kept, and comes back after. */
      /* filter, not opacity: the folding search box keeps its own fade, with no transition. */
      &.bc-section-band--summary-hidden {
        filter: opacity(0);
        translate: 0 -8px;
      }

      @media (prefers-reduced-motion: reduce) {
        translate: none !important;
      }
    }
  }
</style>
