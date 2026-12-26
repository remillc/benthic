<script>
  // @ts-check
  // « Où je plonge le plus » (bc-stats-heatmap, tasks 2026-11-14-152 and 154; the card under
  // « Graphiques » in android-stats.dc.html, full screen in
  // stats-carte-chaleur-plein-ecran-android.dc.html): the dives of the Statistics filter as
  // a density (lib/heat-density.js), on a live map (one finger pans, two fingers zoom),
  // desaturated so the heat stands out, opening on the area that holds most of the dives
  // (lib/heatmap.js). No site names, no pins, no credit (it is in About). Full screen is the
  // same live map, slightly closer, with « Centrer sur ma position » and the legend in a
  // white card. Not shown with fewer than 2 sites with coordinates.
  // Up close (task 2026-11-14-155): from zoom 14 the heat fades out and the sites' pins show,
  // with their dives in the filter and no names; a pin opens the card of a selected site.
  // Tablet (task 2026-11-28-425): in the Statistics list the card is a still picture (`href`: no pan, no zoom, no
  // full-screen button) that opens the live map in the right pane, outlined in blue while it is shown there
  // (`selected`); in the pane (`pane`) it is the live map alone, taller, the legend in a white card on it.
  import { f7 } from 'framework7-svelte';
  import SiteMap from './SiteMap.svelte';
  import MapSiteCard from './MapSiteCard.svelte';
  import { busiestArea, siteHeat } from '../lib/heatmap.js';
  import { locateDevice } from '../lib/permissions.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   dives: { site: string }[],
   *   sites: import('benthic-core').SiteSummary[],
   *   height?: string,
   *   href?: string,
   *   selected?: boolean,
   *   pane?: boolean,
   * }}
   * `height`: of the map (the desktop Statistiques screen gives it more room).
   */
  let { dives, sites, height = '170px', href = '', selected = false, pane = false } = $props();
  /** A still picture that opens the pane. */
  const still = $derived(!!href);

  const spots = $derived(siteHeat(dives, sites));
  const frame = $derived(/** @type {[number, number][]} */ (busiestArea(spots).map((s) => [s.lon, s.lat])));
  const shown = $derived(spots.length >= 2);
  const lead = $derived(spots[0]);

  /** The sites as pins up close: their dives in the filter. */
  const pins = $derived(spots.map((s) => ({ uuid: s.site.uuid, name: s.name, latUdeg: s.site.latUdeg, lonUdeg: s.site.lonUdeg, dives: s.count })));
  let selectedUuid = $state(/** @type {number|null} */ (null));
  const selectedSite = $derived(selectedUuid === null ? null : (spots.find((s) => s.site.uuid === selectedUuid)?.site ?? null));

  /** The site's sheet, full screen left first. @param {number} uuid */
  function openSite(uuid) {
    selectedUuid = null;
    map?.exitFullScreen();
    f7.views.current?.router.navigate(`/sites/${uuid}`);
  }

  /** @type {SiteMap|undefined} */
  let map = $state();

  async function centreOnMe() {
    // The position button: the permission's explanation at first use (task 2026-12-26-679).
    const { position } = await locateDevice();
    if (position) map?.centreOn(position);
  }
</script>

{#snippet legend()}
  <div class="bc-stats-heatmap--legend" aria-hidden="true">
    <span>{t('stats.heatLess')}</span><span class="bc-stats-heatmap--ramp"></span><span>{t('stats.heatMore')}</span>
  </div>
{/snippet}

{#snippet heading()}
  <h3 class="bc-stats-heatmap--title">{t('stats.heatTitle')}</h3>
  <p class="bc-stats-heatmap--lead">{t('stats.heatLead', { site: lead.name, dives: t('trip.dives', { n: lead.count }) })}</p>
{/snippet}

{#if shown && still}
  <!-- The tablet's list: a still picture; the whole card opens the live map beside the list. -->
  <a {href} data-reload-detail="true" class="bc-stats-heatmap bc-stats-heatmap--link bc-press" class:bc-stats-heatmap--selected={selected} aria-current={selected ? 'true' : undefined}>
    {@render heading()}
    <div class="bc-stats-heatmap--map">
      <SiteMap heat={spots} {frame} names="never" credits={false} desaturated still {height} label={t('stats.heatTitle')} />
    </div>
    {@render legend()}
  </a>
{:else if shown}
  <section class="bc-stats-heatmap" class:bc-stats-heatmap--pane={pane} aria-label={t('stats.heatTitle')}>
    {#if !pane}{@render heading()}{/if}
    <div class="bc-stats-heatmap--map">
      <SiteMap
        bind:this={map}
        heat={spots}
        {frame}
        sites={pins}
        names="never"
        pinsFromZoom={14}
        selected={selectedUuid}
        onselect={(uuid) => (selectedUuid = uuid)}
        onmapclick={() => (selectedUuid = null)}
        credits={false}
        desaturated
        closerInFullScreen
        roundButton={pane}
        {height}
        label={t('stats.heatTitle')}
        fullscreenLabel={t('stats.heatFullscreen')}
        onlocate={centreOnMe}
      >
        {#snippet overlay(/** @type {boolean} */ full)}
          {#if full || pane}<div class="bc-stats-heatmap--full-legend" class:bc-stats-heatmap--pane-legend={pane && !full}>{@render legend()}</div>{/if}
          {#if selectedSite}
            <MapSiteCard site={selectedSite} onopen={() => openSite(selectedSite.uuid)} onclose={() => (selectedUuid = null)} />
          {/if}
        {/snippet}
      </SiteMap>
    </div>
    {#if !pane}{@render legend()}{/if}
  </section>
{/if}

<style>
  @layer bc.components {
    .bc-stats-heatmap {
      margin: 0 16px;
      padding: 16px;
      border-radius: 12px;
      background: var(--bc-surface);
    }

    .bc-stats-heatmap--title {
      margin: 0;
      font-size: 16px;
      line-height: 24px;
      font-weight: 500;
      color: var(--bc-text);
    }

    .bc-stats-heatmap--lead {
      margin: 0 0 12px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    /* 170 dp, 8 dp corners; the full-screen button 8 dp from the edges (SiteMap's default). */
    .bc-stats-heatmap--map {
      border-radius: 8px;
      overflow: hidden;
    }

    .bc-stats-heatmap--legend {
      margin-top: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-stats-heatmap--ramp {
      width: 96px;
      height: 8px;
      border-radius: 4px;
      /* The six stops, least (blue) to most (red), as on the map (task 2026-11-14-161). */
      /* The six colours evenly, least to most, as the mock-up's legend. */
      background: linear-gradient(to right, var(--bc-heat-1), var(--bc-heat-2), var(--bc-heat-3), var(--bc-heat-4), var(--bc-heat-5), var(--bc-heat-6));
    }

    /* Tablet, the list: the card is a link to the right pane, outlined in blue while shown there. */
    .bc-stats-heatmap--link {
      display: block;
      color: inherit;
      text-decoration: none;
      border: 2px solid transparent;
      cursor: pointer;
    }

    .bc-stats-heatmap--selected {
      border-color: var(--bc-selected);
    }

    /* Tablet, the right pane: the map alone, its own corners. */
    .bc-stats-heatmap--pane {
      margin: 0;
      padding: 0;
      background: none;

      .bc-stats-heatmap--map {
        border-radius: 16px;
      }
    }

    /* Full screen: the legend in a white card at the bottom left. */
    .bc-stats-heatmap--full-legend {
      position: absolute;
      z-index: 2;
      left: 16px;
      bottom: calc(var(--bc-safe-bottom) + 24px);
      padding: 4px 12px 10px;
      border-radius: 12px;
      background: var(--bc-surface);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
    }

    /* In the pane (not full screen): the card sits 12 dp from the map's corner. */
    .bc-stats-heatmap--pane-legend {
      left: 12px;
      bottom: 12px;
    }
  }
</style>
