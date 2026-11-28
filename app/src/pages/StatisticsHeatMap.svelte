<script>
  // @ts-check
  // « Où je plonge le plus » in the tablet's right pane (task 2026-11-28-425,
  // docs/mockups/android-tablette-stats-chaleur-paysage.dc.html): the title and « {site} en tête, {n} plongées »,
  // the live heat map (tasks 154, 155, 162: pan, zoom, the sites' pins up close) with its full-screen button at the
  // top right and the legend in a white card at the bottom left, then « Le plus fréquenté », « Pays » and « Sites ».
  // The dives follow the free filter, as the list beside it.
  import { Page, Navbar } from 'framework7-svelte';
  import HeatMapCard from '../components/HeatMapCard.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { filter } from '../lib/filter.svelte.js';
  import { startup } from '../lib/startup.svelte.js';
  import { chronological, computeStatistics } from '../lib/statistics.svelte.js';
  import { heatFigures } from '../lib/statistics-charts.js';
  import { siteHeat } from '../lib/heatmap.js';
  import { cachedSites } from '../lib/core-cache.js';
  import { t } from '../lib/i18n.js';

  let result = $state(/** @type {import('../lib/statistics.svelte.js').StatsResult|null} */ (null));
  $effect(() => {
    void logbook.dives;
    void filter.ids;
    if (logbook.loading || !startup.ready) return;
    computeStatistics([]).then((r) => (result = r));
  });

  let sites = $state(/** @type {import('benthic-core').SiteSummary[]} */ ([]));
  $effect(() => {
    logbook.sitesVersion;
    if (logbook.loading || !startup.ready) return;
    cachedSites().then(
      (/** @type {import('benthic-core').SiteSummary[]} */ list) => (sites = list),
      (/** @type {unknown} */ e) => console.error('Sites', e),
    );
  });

  const dives = $derived.by(() => {
    const ids = new Set(result?.diveIds ?? []);
    return chronological(logbook.dives.filter((d) => ids.has(d.id)));
  });
  const figures = $derived(heatFigures(siteHeat(dives, sites)));
  const lead = $derived(figures.busiest ? t('stats.heatLead', { site: figures.busiest.name, dives: t('trip.dives', { n: figures.busiest.count }) }) : '');
</script>

<Page class="bc-statistics-heatmap">
  <Navbar title={t('stats.heatTitle')} subtitle={lead} />
  <div class="bc-statistics-heatmap--map">
    <HeatMapCard {dives} {sites} pane height="470px" />
  </div>
  {#if figures.busiest}
    <dl class="bc-statistics-heatmap--figures">
      <div>
        <dt>{t('stats.heatBusiest')}</dt>
        <dd>{t('stats.heatBusiestValue', { site: figures.busiest.name, dives: t('trip.dives', { n: figures.busiest.count }) })}</dd>
      </div>
      <div>
        <dt>{t('stats.heatCountries')}</dt>
        <!-- No site with a country: « — », not 0. -->
        <dd class="bc-value">{figures.countries || '—'}</dd>
      </div>
      <div>
        <dt>{t('stats.heatSites')}</dt>
        <dd class="bc-value">{figures.sites}</dd>
      </div>
    </dl>
  {/if}
</Page>

<style>
  @layer bc.components {
    /* The pane's grey background, the white card standing out on it (the mock-up). The pane paints its pages white
       (App.svelte); as the dive's page, this one keeps the page colour. */
    :global(.view-master-detail .page-master-detail.bc-statistics-heatmap),
    :global(.page.bc-statistics-heatmap) {
      background: var(--bc-background);
    }

    .bc-statistics-heatmap--map {
      margin: 12px 16px 0;
    }

    /* The figures under the map, side by side (the mock-up: a label above its value). */
    .bc-statistics-heatmap--figures {
      margin: 20px 16px 24px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px 32px;

      div {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      dt {
        font-size: 12px;
        line-height: 16px;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        font-size: 20px;
        line-height: 28px;
        color: var(--bc-text);
      }
    }
  }
</style>
