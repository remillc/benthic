<script>
  // @ts-check
  // A ready-made chart of the Statistics section, larger, in the tablet's right pane (task 2026-11-28-425,
  // docs/mockups/android-tablette-stats-graphique-paysage.dc.html): its title and line, then the chart on a card,
  // each bar's value above it when there are few bars. The chart is chosen in the address (?kind=years|durations);
  // the figures follow the free filter, as the list beside it.
  import { untrack } from 'svelte';
  import { Page, Navbar } from 'framework7-svelte';
  import BarChart from '../components/BarChart.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { filter } from '../lib/filter.svelte.js';
  import { startup } from '../lib/startup.svelte.js';
  import { chronological, computeStatistics } from '../lib/statistics.svelte.js';
  import { CHART_KINDS, yearBars, durationBars, durationRange } from '../lib/statistics-charts.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ f7route: { query: { kind?: string } } }} */
  let { f7route } = $props();
  const asked = untrack(() => f7route.query.kind ?? '');
  const kind = CHART_KINDS.includes(asked) ? asked : 'years';

  let result = $state(/** @type {import('../lib/statistics.svelte.js').StatsResult|null} */ (null));
  $effect(() => {
    void logbook.dives;
    void filter.ids;
    if (logbook.loading || !startup.ready) return;
    computeStatistics([]).then((r) => (result = r));
  });

  /** The dives counted by the core, the oldest first. */
  const dives = $derived.by(() => {
    const ids = new Set(result?.diveIds ?? []);
    return chronological(logbook.dives.filter((d) => ids.has(d.id)));
  });
  const years = $derived(yearBars(result));
  const title = $derived(kind === 'years' ? t('stats.chartYears') : t('stats.chartDurations'));
  const line = $derived(
    kind === 'years'
      ? result ? t('stats.chartYearsText', { dives: t('trip.dives', { n: result.total.dives }), n: years.length }) : ''
      : durationRange(dives),
  );
</script>

<Page class="bc-statistics-chart">
  <Navbar {title} subtitle={line} />
  <section class="bc-statistics-chart--card">
    {#if kind === 'years'}
      <BarChart bars={years} tinted values axis={false} height={320} labelSize={13} label={title} />
    {:else}
      <BarChart bars={durationBars(dives)} tinted scale={60} unit={t('units.minutes')} height={320} labelSize={13} label={t('stats.chartDurationsLabel', { n: dives.length })} />
    {/if}
  </section>
</Page>

<style>
  @layer bc.components {
    /* The pane's grey background, the white card standing out on it (the mock-up). The pane paints its pages white
       (App.svelte); as the dive's page, this one keeps the page colour. */
    :global(.view-master-detail .page-master-detail.bc-statistics-chart),
    :global(.page.bc-statistics-chart) {
      background: var(--bc-background);
    }

    /* The chart on a white card, 16 dp from the pane's edges (the mock-up). */
    .bc-statistics-chart--card {
      margin: 12px 16px 24px;
      padding: 32px 24px 24px;
      border-radius: 16px;
      background: var(--bc-surface);
    }
  }
</style>
