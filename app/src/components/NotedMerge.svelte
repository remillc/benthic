<script>
  // @ts-check
  // <NotedMerge> (task 2026-12-17-614): the dives noted by hand beside the dives a download or an import brought, before they
  // are merged. Mock-ups *-telechargement-fusion (`manual` false: each pair on a card, the noted dive, an arrow, the downloaded
  // one) and *-telechargement-fusion-manuelle (`manual`: each downloaded dive with its « Plongée notée » picker, the notes left
  // alone in dashed cards). The same body on every device; the frame and the buttons are the screen's (pages/Download.svelte,
  // pages/NotedMergePage.svelte). The pairing is lib/noted-merge.js; `merge` is the screen's state, changed here.
  import ProfileThumbnail from './ProfileThumbnail.svelte';
  import Icon from './Icon.svelte';
  import { checkOf, leftAlone, pickerChoices, whenParts } from '../lib/noted-merge.js';
  import { formatDepth, formatMinutes } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /** @typedef {import('benthic-core').Dive} Dive */

  /**
   * @type {{
   *   offer: import('../lib/noted-merge.svelte.js').MergeOffer,
   *   merge: { manual: boolean, choice: Record<number, number>, open: number },
   *   product?: string,
   *   imported?: boolean,
   *   prefs: any,
   * }}
   */
  let { offer, merge, product = '', imported = false, prefs } = $props();

  const choiceMap = $derived(new Map(Object.entries(merge.choice).map(([k, v]) => [Number(k), v])));
  /** « 2026-11-08 » and « 8 h 05 », as the mock-ups draw them (whatever the formats of Settings). @param {string} iso */
  const dayText = (iso) => t('notedMerge.date', whenParts(iso));
  /** @param {string} iso */
  const timeText = (iso) => t('notedMerge.time', whenParts(iso));

  const notedById = $derived(new Map(offer.noted.map((n) => [n.id, n])));

  /** « N° 41 · Mary’s Place », « N° 41 », or the site alone. @param {Dive} d */
  function title(d) {
    if (d.number && d.site) return t('notedMerge.diveTitle', { n: d.number, site: d.site });
    if (d.number) return t('notedMerge.diveNumber', { n: d.number });
    return d.site || dayText(d.date);
  }

  /** « Notée à la main · Avec Julie · 3 photos ». @param {Dive} d @param {ReturnType<typeof checkOf>} [check] */
  function notedLine(d, check = null) {
    const info = offer.details[d.id];
    const parts = [t('notedMerge.noted')];
    if (info?.buddies.length) parts.push(t('notedMerge.withBuddies', { names: info.buddies.join(', ') }));
    if (info?.photos) parts.push(t('notedMerge.photos', { n: info.photos }));
    else if (info?.notes) parts.push(t('notedMerge.note'));
    if (check?.kind === 'duration') parts.push(t('notedMerge.notedMinutes', { n: Math.round(check.noted / 60) }));
    return parts.join(' · ');
  }

  /** « Perdix 2 · 8 h 05 ». @param {Dive} d */
  const measuredTitle = (d) => [product, timeText(d.date)].filter(Boolean).join(' · ');

  /** « À vérifier : 45 min notées, 72 min mesurées ». @param {NonNullable<ReturnType<typeof checkOf>>} c */
  function checkText(c) {
    if (c.kind === 'duration') return t('notedMerge.checkDuration', { noted: Math.round(c.noted / 60), measured: Math.round(c.measured / 60) });
    return t('notedMerge.checkDepth', { noted: formatDepth(c.noted, prefs), measured: formatDepth(c.measured, prefs) });
  }

  /** The noted dive chosen for a downloaded one (manual), or guessed (automatic). @param {Dive} d */
  const partnerOf = (d) => notedById.get(merge.manual ? (choiceMap.get(d.id) ?? 0) : (offer.plan.guess.get(d.id) ?? 0)) ?? null;

  /** @param {Dive} d @param {number} notedId */
  function choose(d, notedId) {
    // A note goes with one dive: chosen here, it leaves the dive that had it.
    if (notedId) for (const [k, v] of Object.entries(merge.choice)) if (v === notedId) merge.choice[Number(k)] = 0;
    merge.choice[d.id] = notedId;
    merge.open = 0;
  }

  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.key === 'Escape' && merge.open) {
      e.stopPropagation();
      merge.open = 0;
    }
  }
</script>

{#snippet notedRow(/** @type {Dive} */ n, /** @type {string} */ line)}
  <div class="bc-noted-merge--row">
    <span class="bc-noted-merge--tile" aria-hidden="true"><Icon name="pencilLine" size={22} weight={2} /></span>
    <span class="bc-noted-merge--texts">
      <span class="bc-noted-merge--headline">{title(n)}</span>
      <span class="bc-noted-merge--supporting">{line}</span>
    </span>
  </div>
{/snippet}

{#snippet measuredRow(/** @type {Dive} */ d)}
  <div class="bc-noted-merge--row">
    <ProfileThumbnail profile={d.profile} maxDepthMm={d.maxDepthMm} {prefs} />
    <span class="bc-noted-merge--texts">
      <span class="bc-noted-merge--headline">{measuredTitle(d)}</span>
      <span class="bc-noted-merge--supporting">{t(imported ? 'notedMerge.imported' : 'notedMerge.downloaded')}</span>
    </span>
    <span class="bc-noted-merge--values">
      <span class="bc-noted-merge--duration">{formatMinutes(d.durationSeconds)}</span>
      {#if d.maxDepthMm}<span class="bc-noted-merge--supporting">{formatDepth(d.maxDepthMm, prefs)}</span>{/if}
    </span>
  </div>
{/snippet}

{#snippet check(/** @type {ReturnType<typeof checkOf>} */ c)}
  {#if c}
    <div class="bc-noted-merge--check" role="note">
      <Icon name="warningLine" size={16} weight={2} />{checkText(c)}
    </div>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-noted-merge" class:bc-noted-merge--manual={merge.manual} onkeydown={onKeydown}>
  <div class="bc-noted-merge--head">
    <span class="bc-noted-merge--disc" aria-hidden="true"><Icon name="mergeDown" size={40} weight={2} /></span>
    <h1 class="bc-noted-merge--title">{merge.manual ? t('notedMerge.manualTitle') : t('notedMerge.title', { n: offer.noted.length })}</h1>
    <p class="bc-noted-merge--text">
      {merge.manual ? t('notedMerge.manualText') : product ? t('notedMerge.pairsText', { product }) : t('notedMerge.pairsTextNoName')}
      {t('notedMerge.keepsText')}
    </p>
  </div>

  {#each offer.plan.days as day (day.day)}
    <h2 class="bc-noted-merge--day">{dayText(day.day)}</h2>
    {#each day.measured as d (d.id)}
      {@const partner = partnerOf(d)}
      {@const c = partner ? checkOf(partner, d) : null}
      <div class="bc-noted-merge--card" data-dive={d.id}>
        {#if !merge.manual}
          {#if partner}
            {@render notedRow(partner, notedLine(partner, c))}
            <div class="bc-noted-merge--arrow" aria-hidden="true"><Icon name="arrowDownLine" size={16} weight={2} /></div>
          {/if}
          {@render measuredRow(d)}
          {@render check(c)}
        {:else}
          {@const choices = pickerChoices(d, offer.noted, merge.choice[d.id] ?? 0)}
          {@const opened = merge.open === d.id}
          {@render measuredRow(d)}
          <button
            type="button"
            class="bc-noted-merge--field"
            class:bc-noted-merge--field-open={opened}
            role="combobox"
            aria-expanded={opened}
            aria-controls="bc-noted-merge-list-{d.id}"
            onclick={() => (merge.open = opened ? 0 : d.id)}
          >
            <span class="bc-noted-merge--field-texts">
              <span class="bc-noted-merge--field-label">{t('notedMerge.picker')}</span>
              <span class="bc-noted-merge--field-value" class:bc-noted-merge--field-none={!partner}>{partner ? title(partner) : t('notedMerge.none')}</span>
            </span>
            <span class="bc-noted-merge--field-icon" class:bc-noted-merge--field-icon-open={opened} aria-hidden="true"><Icon name="expand" size={24} /></span>
          </button>
          {#if opened}
            <div class="bc-noted-merge--list" role="listbox" id="bc-noted-merge-list-{d.id}" aria-label={t('notedMerge.picker')}>
              <button type="button" role="option" class="bc-noted-merge--option" aria-selected={!partner} onclick={() => choose(d, 0)}>
                <span class="bc-noted-merge--option-title">{t('notedMerge.none')}</span>
              </button>
              {#each choices.sameDay as n (n.id)}
                <button type="button" role="option" class="bc-noted-merge--option" aria-selected={partner?.id === n.id} onclick={() => choose(d, n.id)}>
                  <span class="bc-noted-merge--option-title">{title(n)}</span>
                  <span class="bc-noted-merge--option-line">{notedLine(n)}</span>
                </button>
              {/each}
              {#if choices.others.length}
                <div class="bc-noted-merge--group" role="presentation">{t('notedMerge.others')}</div>
                {#each choices.others as n (n.id)}
                  <button type="button" role="option" class="bc-noted-merge--option" aria-selected={partner?.id === n.id} onclick={() => choose(d, n.id)}>
                    <span class="bc-noted-merge--option-title">{title(n)}</span>
                    <span class="bc-noted-merge--option-line">{t('download.diveWhen', { date: dayText(n.date), time: timeText(n.date) })}</span>
                  </button>
                {/each}
              {/if}
            </div>
          {/if}
          {@render check(c)}
        {/if}
      </div>
    {/each}
    {#if merge.manual}
      {#each leftAlone(day.noted, choiceMap) as n (n.id)}
        <div class="bc-noted-merge--alone" data-noted={n.id}>
          {@render notedRow(n, t('notedMerge.alone'))}
        </div>
      {/each}
    {/if}
  {/each}
</div>

<style>
  @layer bc.components {
    /* Mock-ups *-telechargement-fusion*: a 72 px disc, a 24 px title and its text centred, then the days, each pair on a white
       card with 20 px corners; rows of 60 px (the 56 × 40 tile or profile, the texts, the duration and depth). */
    .bc-noted-merge {
      color: var(--bc-text);
    }

    .bc-noted-merge--head {
      margin-top: 4px;
      padding: 0 24px;
      text-align: center;
    }

    .bc-noted-merge--disc {
      width: 72px;
      height: 72px;
      margin: 0 auto;
      border-radius: 36px;
      background: var(--bc-noted-merge-disc);
      color: var(--bc-on-noted-merge-disc);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-noted-merge--title {
      margin: 16px 0 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-noted-merge--text {
      margin: 8px 0 0;
      font-size: 15px;
      line-height: 22px;
      color: var(--bc-text-2);
    }

    .bc-noted-merge--day {
      margin: 20px 0 0;
      padding: 0 16px;
      min-height: 40px;
      display: flex;
      align-items: center;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-noted-merge--card {
      margin: 0 16px 8px;
      padding: 4px 0;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-noted-merge--row {
      box-sizing: border-box;
      min-height: 60px;
      padding: 8px 16px;
      display: flex;
      align-items: center;
      gap: 16px;

      :global(.bc-profile-thumbnail--thumbnail) {
        height: 40px;
        border-radius: 8px;
      }
    }

    .bc-noted-merge--tile {
      flex: none;
      width: 56px;
      height: 40px;
      border-radius: 8px;
      background: var(--bc-noted-merge-tile);
      color: var(--bc-on-noted-merge-tile);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-noted-merge--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-noted-merge--headline {
      font-size: 16px;
      line-height: 22px;
    }

    .bc-noted-merge--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-noted-merge--values {
      flex: none;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-variant-numeric: tabular-nums;
    }

    .bc-noted-merge--duration {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-noted-merge--arrow {
      height: 20px;
      margin-left: 44px;
      display: flex;
      align-items: center;
      color: var(--bc-noted-merge-link);
    }

    .bc-noted-merge--check {
      margin: 0 16px 10px 88px;
      padding: 4px 10px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--bc-noted-merge-check);
      color: var(--bc-on-noted-merge-check);
      font-size: 13px;
      line-height: 18px;

      :global(svg) {
        flex: none;
        color: var(--bc-on-noted-merge-tile);
      }
    }

    /* The « Plongée notée » picker: an outlined field (2 px and blue while its list is open) and the list under it. */
    .bc-noted-merge--field {
      box-sizing: border-box;
      width: calc(100% - 32px);
      min-height: 52px;
      margin: 0 16px 12px;
      padding: 4px 12px 4px 16px;
      border: 1px solid var(--bc-noted-merge-field);
      border-radius: 8px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      text-align: left;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }

    .bc-noted-merge--field-open {
      border: 2px solid var(--bc-noted-merge-link);
      padding: 3px 11px 3px 15px;

      .bc-noted-merge--field-label {
        color: var(--bc-noted-merge-link);
      }
    }

    .bc-noted-merge--field-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-noted-merge--field-label {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-noted-merge--field-value {
      font-size: 16px;
      line-height: 22px;
    }

    .bc-noted-merge--field-none {
      color: var(--bc-noted-merge-field);
    }

    .bc-noted-merge--field-icon {
      flex: none;
      display: flex;
      color: var(--bc-text);
    }

    .bc-noted-merge--field-icon-open {
      transform: rotate(180deg);
    }

    .bc-noted-merge--list {
      margin: -6px 16px 12px;
      padding: 4px 0;
      border-radius: 8px;
      background: var(--bc-menu-panel);
      box-shadow: 0 4px 12px rgb(0 0 0 / 0.18);
      overflow: hidden;
    }

    .bc-noted-merge--option {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      padding: 6px 16px;
      border: 0;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      text-align: left;
      display: flex;
      flex-direction: column;
      justify-content: center;
      cursor: pointer;

      &[aria-selected='true'] {
        background: var(--bc-noted-merge-option);
      }
    }

    .bc-noted-merge--option-title {
      font-size: 16px;
      line-height: 22px;
    }

    .bc-noted-merge--option-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-noted-merge--group {
      padding: 10px 16px 4px;
      font-size: 12px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    /* A note no downloaded dive took: it stays as it is. */
    .bc-noted-merge--alone {
      margin: 0 16px 8px;
      padding: 4px 0;
      border: 1px dashed var(--bc-noted-merge-dashed);
      border-radius: 16px;
    }
  }
</style>
