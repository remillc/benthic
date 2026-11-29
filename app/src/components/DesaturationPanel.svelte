<script>
  // @ts-check
  // The body of the Desaturation tool on a phone and a tablet (docs/ui-specification.md, section 1, "Tools";
  // docs/mockups/outils-desaturation-android.dc.html, android-tablette-desaturation-paysage.dc.html). The phone's page
  // (pages/Desaturation.svelte) puts it under its navigation bar; the tablet's Outils shows it in the right pane
  // (`tablet`: a smaller chart). The tissues come from the core's model, loaded with the logbook dives before now
  // (toolQuery 'desaturation'); the wait before flying is Benthic's own recommendation (lib/tools.js), never a guarantee.
  import { diveUrl } from '../lib/dive-id.js';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { settings } from '../lib/settings.svelte.js';
  import { setFlightNotify } from '../lib/flight-reminder.svelte.js';
  import { formatDateTime, formatDepth, formatDayAt, formatDuration, formatFullDate, formatRelativeDateTime } from '../lib/format.js';
  import { flightWait, formatHoursMinutes } from '../lib/tools.js';
  import { t } from '../lib/i18n.js';
  import { ALARM_PERCENT, SCALE_STEPS, tissueColor as barColor } from '../lib/tissues.js';
  import { overlapStart, surfaceSeconds } from '../lib/desaturation.js';

  /** @type {{ tablet?: boolean }} `tablet`: the chart is smaller (about 260 x 112 dp instead of 326 x 140). */
  let { tablet = false } = $props();

  let desat = $state(/** @type {import('benthic-core').Desaturation|null} */ (null));
  let failed = $state(false);

  async function load() {
    try {
      desat = await BenthicCore.toolQuery({ kind: 'desaturation' });
      failed = false;
    } catch (e) {
      console.error('Desaturation', e);
      failed = true;
    }
  }

  // Read again when the logbook changes (a sync may bring a dive).
  $effect(() => {
    logbook.dives;
    if (!logbook.loading) load();
  });

  // Read again when the app comes back to the screen (to-do #61): the tool was left open,
  // the phone slept or another app was used; its « Au … », wait and tissues are then stale.
  $effect(() => {
    /** Reloads the calculation once the page is visible again. */
    const comeBack = () => {
      if (document.visibilityState === 'visible' && !logbook.loading) load();
    };
    document.addEventListener('visibilitychange', comeBack);
    return () => document.removeEventListener('visibilitychange', comeBack);
  });

  const wait = $derived(desat ? flightWait(desat.dives, desat.now, settings.flightWait) : null);

  /** Seconds since the end of the last dive, from the dives' own times (lib/desaturation.js). */
  const sinceLastDive = $derived(desat ? surfaceSeconds(desat.dives, desat.now) : -1);
  /** Where two dives overlap and the core stopped loading the tissues, or null. */
  const overlapAt = $derived(desat ? overlapStart(desat.dives) : null);

  // Chart geometry, as in the mock-up: 16 bars under the limit line (100 %), the scale on the left.
  const WIDTH = 326;
  const HEIGHT = 140;
  const TOP = 16; // the limit line
  const BOTTOM = 116;
  const LEFT = 34; // room for the scale
  const GAP = 4;
  const BAR = (WIDTH - LEFT - 15 * GAP) / 16;

  /** The height of the scale's line at a load, from the baseline. @param {number} value */
  const lineY = (value) => BOTTOM - (value / 100) * (BOTTOM - TOP);

  /**
   * A compartment's load on the Desaturation scale (task 2026-11-13-115): its surface gradient
   * factor, 0 % at rest (desaturated) to 100 % at the limit, clamped to 0..110. Not the core's
   * `percent` (Subsurface's profile scale, about 37 % at rest), which the dive profile keeps.
   * @param {{ surfaceGf: number }} tissue
   */
  const restLoad = (tissue) => Math.round(Math.max(0, Math.min(tissue.surfaceGf, 110)));

  /** A bar at rest is still drawn: a 2 dp line on the baseline. @param {number} value */
  const barHeight = (value) => Math.max(2, (value / 100) * (BOTTOM - TOP));

  const chartLabel = $derived.by(() => {
    if (!desat) return '';
    const values = desat.tissues.map(restLoad);
    const high = values.filter((v) => v >= ALARM_PERCENT).length;
    const label = t('desaturation.chartLabel', { min: Math.min(...values), max: Math.max(...values) });
    return high ? `${label} ${t('desaturation.chartLabelHigh', { n: high })}` : label;
  });

  const modelText = $derived.by(() => {
    if (!desat) return '';
    if (desat.model === 'vpmb') return t('desaturation.modelVpmb', { n: desat.vpmbConservatism });
    return t('desaturation.modelGf', { low: desat.gfLow, high: desat.gfHigh });
  });
</script>

<div class="bc-desaturation-panel" class:bc-desaturation-panel--tablet={tablet}>
  {#if failed}
    <p class="bc-desaturation--lead">{t('desaturation.failed')}</p>
  {:else if desat}
    <p class="bc-desaturation--lead bc-value">{t('desaturation.asOf', { date: formatFullDate(desat.now) })}</p>

    {#if wait && wait.remainingSeconds === 0}
      <!-- The wait is over (docs/mockups/outils-desaturation-terminee-android.dc.html). -->
      <div class="bc-desaturation--over">
        <span class="bc-desaturation--over-icon"><Icon name="checkCircle" size={24} weight={2.2} /></span>
        <span class="bc-desaturation--over-text">
          <span class="bc-desaturation--over-title">{t('desaturation.canFly')}</span>
          <span class="bc-desaturation--over-when bc-value">{t('desaturation.waitOverAt', { when: formatRelativeDateTime(wait.endsAt, desat.now, false) })}</span>
        </span>
      </div>
    {:else}
      <div class="bc-desaturation--tiles">
        <div class="bc-desaturation--tile">
          <span class="bc-desaturation--tile-label">{t('desaturation.beforeFlying')}</span>
          <span class="bc-desaturation--tile-value bc-value" class:bc-desaturation--flight={!!wait}>
            {#if !wait}{t('desaturation.noWait')}{:else}{formatHoursMinutes(wait.remainingSeconds)}{/if}
          </span>
        </div>
        <div class="bc-desaturation--tile">
          <span class="bc-desaturation--tile-label">{t('desaturation.lastDive')}</span>
          <span class="bc-desaturation--tile-value bc-value">
            {sinceLastDive < 0 ? t('desaturation.noRecentDive') : t('desaturation.ago', { time: formatHoursMinutes(sinceLastDive) })}
          </span>
        </div>
      </div>
      {#if wait}
        <!-- The reminder (task 2026-11-13-98): the same setting as in Settings. -->
        <label class="bc-desaturation--notify">
          <span class="bc-desaturation--notify-text">
            <span class="bc-desaturation--notify-label">{t('settings.flight.notify')}</span>
            {#if settings.flightNotify}
              <span class="bc-desaturation--notify-when">{t('desaturation.notifyAt', { when: formatDayAt(wait.endsAt, desat.now) })}</span>
            {/if}
          </span>
          <span class="toggle">
            <input type="checkbox" checked={settings.flightNotify} onchange={(e) => setFlightNotify(e.currentTarget.checked)} />
            <span class="toggle-icon"></span>
          </span>
        </label>
      {/if}
    {/if}
    <p class="bc-desaturation--caption">
      {wait
        ? settings.flightWait !== 'auto'
          ? t('desaturation.ruleFixed', { hours: wait.hours })
          : t(wait.several ? 'desaturation.ruleSeveral' : 'desaturation.ruleSingle', { hours: wait.hours })
        : t('desaturation.atRest')}
    </p>

    <!-- The dives the calculation used, newest first, each one opens its dive (task 2026-11-29-428). -->
    <h2 class="bc-desaturation--section">{t('desaturation.recentDives')}</h2>
    {#if desat.dives.length}
      <p class="bc-desaturation--caption bc-desaturation--recent-line">{t('desaturation.recentDivesLine')}</p>
      <ul class="bc-desaturation--dives">
        {#each [...desat.dives].reverse() as dive (dive.id)}
          <li>
            <a href={diveUrl(dive)} class="bc-desaturation--dive ripple">
              <span class="bc-desaturation--dive-text">
                <span class="bc-desaturation--dive-date bc-value">{formatRelativeDateTime(dive.date, desat.now)}</span>
                <span class="bc-desaturation--dive-line">
                  {dive.site || t('dive.siteNotSet')} · {formatDepth(dive.maxDepthMm, logbook.prefs)} · {formatDuration(dive.durationSeconds)}
                </span>
              </span>
              <span class="bc-desaturation--dive-chevron"><Icon name="chevron" size={20} /></span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="bc-desaturation--caption">{t('desaturation.noDives')}</p>
    {/if}

    <h2 class="bc-desaturation--section">{t('desaturation.tissues')}</h2>
    <div class="card bc-desaturation--card bc-desaturation--chart">
      <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={chartLabel}>
        {#each SCALE_STEPS as step (step)}
          {#if step < 100}<path class="bc-desaturation--grid" d="M{LEFT} {lineY(step)} H{WIDTH}" />{/if}
          <text class="bc-desaturation--axis" x={LEFT - 6} y={lineY(step) + 3.5} text-anchor="end">{step}&nbsp;{t('units.percent')}</text>
        {/each}
        <path class="bc-desaturation--limit" d="M{LEFT} {TOP} H{WIDTH}" />
        <text class="bc-desaturation--axis" x={WIDTH} y="12" text-anchor="end">{t('desaturation.limit')}</text>
        {#each desat.tissues as tissue, i (i)}
          {@const h = barHeight(restLoad(tissue))}
          <rect x={LEFT + i * (BAR + GAP)} y={BOTTOM - h} width={BAR} height={h} rx="1" style:fill={barColor(restLoad(tissue))} />
        {/each}
        <text class="bc-desaturation--axis" x={LEFT} y="134">{t('desaturation.fastToSlow')}</text>
        <text class="bc-desaturation--axis" x={WIDTH} y="134" text-anchor="end">{t('desaturation.restZero')}</text>
      </svg>
    </div>
    <div class="bc-desaturation--legend bc-value" aria-hidden="true">
      <span class="bc-desaturation--alarm-swatch"></span>
      <span>{t('desaturation.legendAlarm')}</span>
    </div>
    <p class="bc-desaturation--caption">{t('desaturation.chartText')} {modelText}</p>
    {#if overlapAt}
      <!-- Two dives overlap: the core stopped loading the tissues there (13 November 2026). -->
      <div class="bc-desaturation--note" role="note">
        <span class="bc-desaturation--note-icon"><Icon name="info" size={20} /></span>
        <span>{t('desaturation.overlap', { date: formatDateTime(overlapAt) })}</span>
      </div>
    {/if}

    <div class="bc-desaturation--note" role="note">
      <span class="bc-desaturation--note-icon"><Icon name="warning" size={20} /></span>
      <span>{t('desaturation.note')}</span>
    </div>
    <p class="bc-desaturation--caption bc-desaturation--last">{t('desaturation.recommendation')}</p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-desaturation--lead {
      margin: 8px 20px 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-desaturation--tiles {
      margin: 8px 16px 0;
      padding: 16px;
      border-radius: 12px;
      background: var(--bc-surface);
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .bc-desaturation--over {
      margin: 8px 16px 0;
      padding: 16px;
      border-radius: 12px;
      background: var(--bc-surface);
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }

    .bc-desaturation--over-icon {
      flex: none;
      display: flex;
      color: var(--bc-text);
    }

    .bc-desaturation--over-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desaturation--over-title {
      font-size: 22px;
      line-height: 28px;
    }

    .bc-desaturation--over-when {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* The dives of the calculation: one card, a row per dive, divided as the Tools rows. */
    .bc-desaturation--dives {
      margin: 0 16px;
      padding: 0;
      list-style: none;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;

      & li + li .bc-desaturation--dive::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        height: 1px;
        background: var(--bc-row-divider);
      }
    }

    .bc-desaturation--dive {
      position: relative;
      overflow: hidden;
      min-height: 72px;
      padding: 8px 20px 8px 16px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-desaturation--dive-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desaturation--dive-date {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-desaturation--dive-line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-desaturation--dive-chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-desaturation--recent-line {
      margin-top: 0;
      margin-bottom: 8px;
    }

    .bc-desaturation--tile {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desaturation--tile-label {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-desaturation--tile-value {
      font-size: 22px;
      line-height: 28px;

      :global(.ios) & {
        font-weight: 600;
      }
    }

    /* What waits for the diver: the tertiary role (docs/system-design.md). */
    .bc-desaturation--flight {
      font-weight: 600;
      color: var(--bc-tertiary);
    }

    .bc-desaturation--notify {
      margin: 12px 16px 0;
      padding: 12px 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-desaturation--notify-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desaturation--notify-label {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-desaturation--notify-when {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-desaturation--section {
      margin: 22px 16px 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--bc-text-2);

      :global(.ios) & {
        margin: 24px 20px 8px;
        font-size: 13px;
        font-weight: 400;
        text-transform: uppercase;
      }
    }

    .bc-desaturation--card {
      margin: 0 16px;
      padding: 16px;
      border-radius: 12px;
      background: var(--bc-surface);
    }

    .bc-desaturation--chart svg {
      display: block;
      width: 100%;
    }

    /* On a tablet the chart keeps a phone's size (about 260 x 112 dp), at the left of its card (the mock-up). */
    .bc-desaturation-panel--tablet .bc-desaturation--chart svg {
      width: 260px;
      max-width: 100%;
    }

    .bc-desaturation--limit {
      stroke: var(--bc-text-2);
      stroke-width: 1;
      stroke-dasharray: 4 4;
    }

    .bc-desaturation--grid {
      stroke: var(--bc-separator);
      stroke-width: 1;
    }

    .bc-desaturation--axis {
      font-size: 10px;
      fill: var(--bc-text-2);
    }

    .bc-desaturation--legend {
      margin: 8px 20px 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--bc-text-2);
    }

    .bc-desaturation--alarm-swatch {
      flex: none;
      width: 12px;
      height: 8px;
      border-radius: 2px;
      background: var(--bc-alarm);
    }

    .bc-desaturation--caption {
      margin: 8px 20px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);

      &.bc-desaturation--last {
        margin-bottom: 32px;
      }
    }

    .bc-desaturation--note {
      margin: 18px 16px 0;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--bc-surface-2);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      font-size: 14px;
      line-height: 20px;
    }

    .bc-desaturation--note-icon {
      flex: none;
      display: flex;
    }
  }
</style>
