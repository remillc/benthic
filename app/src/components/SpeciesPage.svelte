<script>
  // @ts-check
  // A species' page (task 2026-12-22-653, Benthic+; android-tablette-profil-especes-paysage, profil-espece-android): the photo with
  // its credit (author, licence, source, and the source of the name), « Vos photos » (the diver's photos of it), the names, the
  // number of dives, the first and last time, « Voir ces plongées dans le carnet » (the logbook filtered by the species), and its
  // dives with their notes, newest first. A row opens the dive.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import { t, currentLocale } from '../lib/i18n.js';
  import { dateFormatOf, formatNumber } from '../lib/format.js';
  import { creditLine, firstAndLast } from '../lib/species.js';
  import { diveParamOf } from '../lib/dive-id.js';
  import { filterLogbookBySpecies } from '../lib/species.svelte.js';
  import { chooseSection } from '../lib/navigation.svelte.js';

  /** How many dives the page lists before « Voir les N plongées ». */
  const FIRST_DIVES = 4;

  /** @type {{ summary: import('../lib/species.js').SpeciesSummary, f7router: any }} */
  let { summary, f7router } = $props();

  let allDives = $state(false);
  const credit = $derived(creditLine(summary.photo, summary.speciesId, { photo: (v) => t('species.creditPhoto', { v }), name: (v) => t('species.creditName', { v }) }));
  const times = $derived(firstAndLast(summary, currentLocale()));
  const dives = $derived(allDives ? summary.dives : summary.dives.slice(0, FIRST_DIVES));

  /** « 20 déc. 2026 » @param {string} iso */
  const dayOf = (iso) => dateFormatOf({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 19)}Z`));

  async function showInLogbook() {
    filterLogbookBySpecies(summary);
    await chooseSection('logbook');
  }

  /** @param {import('../lib/species.js').SpeciesDive} d */
  function openDive(d) {
    if (d.dive.id === undefined) return;
    f7router.navigate(`/dives/${diveParamOf(d.dive.id)}`);
  }
</script>

<div class="bc-species-page">
  <div class="bc-species-page--media">
    <SpeciesThumb speciesId={summary.speciesId} photo={summary.photo} own={summary.photo ? null : (summary.ownPhotos[0] ?? null)} size={456} height={282} radius={24} full badge={false} class="bc-species-page--photo" />
    {#if credit}<p class="bc-species-page--credit">{credit}</p>{/if}
    {#if summary.ownPhotos.length}
      <p class="bc-species-page--heading">{t('species.yourPhotos')}</p>
      <div class="bc-species-page--photos">
        {#each summary.ownPhotos as p (p.hash)}
          <SpeciesThumb speciesId={summary.speciesId} own={p} size={72} radius={12} />
        {/each}
      </div>
    {/if}
  </div>
  <div class="bc-species-page--about">
    <h2 class="bc-species-page--name">{summary.name}</h2>
    <div class="bc-species-page--sci">{summary.scientificName || (summary.own ? t('species.addedByYou') : '')}</div>
    <div class="bc-species-page--figures">
      <div class="bc-species-page--figure"><span class="bc-species-page--value">{formatNumber(summary.count, 0)}</span><span class="bc-species-page--label">{t('species.divesWord', { n: summary.count })}</span></div>
      <div class="bc-species-page--figure"><span class="bc-species-page--value">{times.first}</span><span class="bc-species-page--label">{t('species.firstTime')}</span></div>
      <div class="bc-species-page--figure"><span class="bc-species-page--value">{times.last}</span><span class="bc-species-page--label">{t('species.lastTime')}</span></div>
    </div>
    <button type="button" class="bc-species-page--logbook" onclick={showInLogbook}><Icon name="filter" size={22} />{t('species.seeInLogbook')}</button>
    <p class="bc-species-page--heading bc-species-page--dives-title">{t('species.dives')}</p>
    <div class="bc-species-page--dives">
      {#each dives as d (d.diveId)}
        <button type="button" class="bc-species-page--dive" onclick={() => openDive(d)}>
          <span class="bc-species-page--dive-texts">
            <span class="bc-species-page--dive-site">{d.dive.site || t('dive.siteNotSet')}</span>
            <span class="bc-species-page--dive-line">{[d.dive.number ? t('detail.number', { number: formatNumber(d.dive.number, 0) }) : '', dayOf(d.dive.date)].filter(Boolean).join(' · ')}</span>
            {#if d.observation.notes}<span class="bc-species-page--dive-note">{d.observation.notes}</span>{/if}
          </span>
          <Icon name="chevron" size={20} />
        </button>
      {/each}
    </div>
    {#if !allDives && summary.dives.length > FIRST_DIVES}
      <button type="button" class="bc-species-page--more" onclick={() => (allDives = true)}>{t('species.seeAllDives', { n: summary.dives.length })}</button>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-species-page {
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      color: var(--bc-text);
      /* The mock-ups set no line height: the font's own. */
      line-height: normal;
    }

    .bc-species-page--media {
      max-width: 456px;
    }

    .bc-species-page--media :global(.bc-species-page--photo) {
      max-width: 100%;
    }

    .bc-species-page--credit {
      margin: 6px 4px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-page--heading {
      margin: 16px 4px 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-species-page--photos {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .bc-species-page--name {
      margin: 0;
      font-family: inherit;
      font-size: 28px;
      line-height: 34px;
      font-weight: 500;
    }

    .bc-species-page--sci {
      font-size: 17px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-page--figures {
      margin-top: 14px;
      display: flex;
      gap: 8px;
    }

    .bc-species-page--figure {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    .bc-species-page--value {
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }

    .bc-species-page--label {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-page--logbook {
      width: auto;
      margin-top: 16px;
      height: 44px;
      padding: 0 20px;
      border: none;
      border-radius: 22px;
      background: var(--bc-species-accent);
      color: var(--bc-on-species-accent);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .bc-species-page--dives-title {
      margin-top: 20px;
    }

    .bc-species-page--dives {
      border-radius: 16px;
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-species-page--dive {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;
      border: none;
      background: transparent;
      color: var(--bc-text-2);
      font: inherit;
      text-align: start;

      & + .bc-species-page--dive {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-species-page--dive-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      color: var(--bc-text);
    }

    .bc-species-page--dive-site {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-species-page--dive-line {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-page--dive-note {
      font-size: 14px;
    }

    .bc-species-page--more {
      width: auto;
      margin-top: 8px;
      padding: 8px 4px;
      border: none;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
    }
  }
</style>
