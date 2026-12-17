<script>
  // @ts-check
  // The dives a download brought, one row each in a white card (profile thumbnail, « Plongée 12 » with its number in
  // the logbook, or the one it will take, the date and time, the duration then the depth). While the download runs the
  // newest row carries the « Nouvelle » chip (task 2026-11-23-357; mock-ups *-telechargement-encours, task 515).
  import ProfileThumbnail from './ProfileThumbnail.svelte';
  import { formatDate, formatDepth, formatDuration, formatMinutes, formatTimeOfDay } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /**
   * `number`: the dive's number in the logbook, only for dives already in it. `title`: the headline instead of « Plongée 12 »
   * (a dive merged with the dive noted by hand: « N° 41 · Mary’s Place », task 2026-12-17-614).
   * @typedef {{ key: string, date: string, durationSeconds: number, maxDepthMm: number, profile: number[], number?: number, title?: string }} DownloadedDive
   */

  /** `minutes`: the durations in minutes alone (« 61 min »), as the merge's end step draws them. */
  /** @type {{ dives: DownloadedDive[], prefs: any, chip?: boolean, whenText?: (iso: string) => string, minutes?: boolean }} */
  let { dives, prefs, chip = false, whenText, minutes = false } = $props();

  /** « 2026-11-08, 10 h 42 », in the date and time formats of Settings (or the screen's own, `whenText`). @param {string} iso */
  const when = (iso) => (whenText ? whenText(iso) : t('download.diveWhen', { date: formatDate(iso), time: formatTimeOfDay(iso) }));
</script>

<ul class="bc-download-dives">
  {#each dives as d, i (d.key)}
    <li class="bc-download-dives--row">
      <ProfileThumbnail profile={d.profile} maxDepthMm={d.maxDepthMm} {prefs} />
      <span class="bc-download-dives--texts">
        <span class="bc-download-dives--headline">
          <span class="bc-download-dives--number">{d.title ?? (d.number ? t('download.diveNumber', { n: d.number }) : when(d.date))}</span>
          {#if chip && i === 0}<span class="bc-download-dives--chip">{t('download.newChip')}</span>{/if}
        </span>
        {#if d.number}<span class="bc-download-dives--supporting">{when(d.date)}</span>{/if}
      </span>
      <span class="bc-download-dives--values">
        <span class="bc-download-dives--duration">{minutes ? formatMinutes(d.durationSeconds) : formatDuration(d.durationSeconds)}</span>
        {#if d.maxDepthMm}<span class="bc-download-dives--supporting">{formatDepth(d.maxDepthMm, prefs)}</span>{/if}
      </span>
    </li>
  {/each}
</ul>

<style>
  @layer bc.components {
    /* A white card with 20 px corners, rows of 80 px (64 + the padding, as drawn), a rule from the texts (mock-ups *-telechargement-encours, *-fin*). */
    .bc-download-dives {
      margin: 0;
      padding: 0;
      list-style: none;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-download-dives--row {
      position: relative;
      box-sizing: border-box;
      min-height: 80px;
      padding: 8px 16px;
      display: flex;
      align-items: center;
      gap: 16px;
      color: var(--bc-text);

      & + &::before {
        content: '';
        position: absolute;
        top: 0;
        left: 88px;
        right: 0;
        height: 1px;
        background: var(--bc-row-divider);
      }

      :global(.bc-profile-thumbnail--thumbnail) {
        height: 40px;
        border-radius: 8px;
      }
    }

    .bc-download-dives--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-download-dives--headline {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 16px;
      line-height: 22px;
    }

    .bc-download-dives--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download-dives--values {
      flex: none;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-variant-numeric: tabular-nums;
    }

    .bc-download-dives--duration {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-download-dives--chip {
      padding: 0 8px;
      height: 20px;
      display: inline-flex;
      align-items: center;
      border-radius: 10px;
      background: var(--bc-secondary-container);
      color: var(--bc-on-secondary-container);
      font-size: 12px;
      line-height: 16px;
      font-weight: 600;
    }
  }
</style>
