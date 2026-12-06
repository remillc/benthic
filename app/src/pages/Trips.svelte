<script>
  // @ts-check
  // « Voyages » in the profile (task 2026-12-06-523; docs/mockups/profil-voyages-android.dc.html, ios-profil-voyages,
  // tablette-profil-voyages, android-tablette-profil-voyages-paysage, bureau-profil-voyages): the trips of the logbook by year,
  // the newest first. A trip with a cover is a card (cover, place, region and country, dates and dives); without one, a compact
  // row. A trip is made in the Logbook, by grouping dives: no « new trip » here.
  import BackLink from '../components/BackLink.svelte';
  import { onMount } from 'svelte';
  import { Page, Navbar, theme } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import { tripsByYear } from '../lib/trips.js';
  import { tripsState, loadTrips, logTrips, filesByTrip, tripCoverSrc } from '../lib/trips.svelte.js';
  import { tripPlace, dayRange, regionLine } from '../lib/trip-text.js';
  import { t } from '../lib/i18n.js';

  onMount(loadTrips);

  const ios = theme.ios;
  const trips = $derived(logTrips());
  const byTrip = $derived(filesByTrip(trips));
  const years = $derived(tripsByYear(trips, byTrip));
  const countries = $derived(new Set([...byTrip.values()].map((f) => f.country).filter(Boolean)).size);
  const dives = $derived(trips.reduce((n, trip) => n + trip.dives.length, 0));
  const summary = $derived(
    [t('trips.count', { n: trips.length }), countries ? t('trips.countries', { n: countries }) : '', t('trips.dives', { n: dives })].filter(Boolean).join(' · '),
  );

  /** The covers, by trip file and photo. @type {Record<string, string>} */
  let covers = $state({});
  $effect(() => {
    const wanted = years.flatMap((y) => y.trips).filter((e) => e.file?.coverHash);
    tripsState.files;
    (async () => {
      /** @type {Record<string, string>} */
      const next = {};
      for (const { trip, file } of wanted) {
        const key = `${file?.id}:${file?.coverHash}`;
        next[key] = covers[key] ?? (await tripCoverSrc(file, trip).catch(() => ''));
      }
      covers = next;
    })();
  });
  /** @param {import('../lib/trips.js').TripFile|null} file */
  const coverOf = (file) => (file?.coverHash ? (covers[`${file.id}:${file.coverHash}`] ?? '') : '');

  /** « 12 au 19 mars · 14 plongées » @param {import('../lib/trips.js').LogTrip} trip */
  const datesLine = (trip) => `${dayRange(trip.start, trip.end)} · ${t('trips.dives', { n: trip.dives.length })}`;
</script>

{#snippet body()}
  <div class="bc-trips--content">
    <h1 class="bc-trips--title">{t('trips.title')}</h1>
    <p class="bc-trips--summary">{trips.length ? summary : t('trips.empty')}</p>
    {#each years as { year, trips: list } (year)}
      <h2 class="bc-trips--year">{year}</h2>
      <div class="bc-trips--grid">
        {#each list as { trip, file } (trip.key)}
          {@const cover = coverOf(file)}
          {@const region = regionLine(file)}
          {#if cover}
            <a href={`/trips/${trip.key}`} class="bc-trips--card">
              <img class="bc-trips--cover" src={cover} alt="" />
              <span class="bc-trips--texts">
                <span class="bc-trips--place" class:bc-trips--not-set={!trip.location}>{tripPlace(trip)}</span>
                {#if region}<span class="bc-trips--region">{region}</span>{/if}
                <span class="bc-trips--line">{datesLine(trip)}</span>
              </span>
            </a>
          {:else}
            <a href={`/trips/${trip.key}`} class="bc-trips--row">
              <span class="bc-trips--tile"><Icon name="suitcase" size={22} /></span>
              <span class="bc-trips--texts">
                <span class="bc-trips--place" class:bc-trips--not-set={!trip.location}>{tripPlace(trip)}</span>
                {#if region}<span class="bc-trips--region">{region}</span>{/if}
                <span class="bc-trips--line">{datesLine(trip)}</span>
              </span>
              <span class="bc-trips--chevron"><Icon name="chevron" size={20} /></span>
            </a>
          {/if}
        {/each}
      </div>
    {/each}
    <p class="bc-trips--hint">{t('trips.createHint')}</p>
  </div>
{/snippet}

<Page class="bc-trips" onPageBeforeIn={loadTrips}>
  <Navbar>
    {#snippet left()}
      <BackLink label={t('gear.profile.short')} name={t('trips.title')} />
    {/snippet}
  </Navbar>
  {#if profileWide()}
    <ProfileFrame section="trips" bar="none">{@render body()}</ProfileFrame>
  {:else}
    {@render body()}
  {/if}
</Page>

<style>
  @layer bc.components {
    :global(.bc-trips .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    .bc-trips--content {
      padding: 0 16px 32px;
    }

    .bc-trips--title {
      margin: 0 4px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
    }

    .bc-trips--summary {
      margin: 4px 4px 0;
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trips--year {
      margin: 20px 4px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-trips--grid {
      display: grid;
      gap: 12px;
    }

    .bc-trips--card,
    .bc-trips--row {
      display: flex;
      border-radius: 20px;
      overflow: hidden;
      background: var(--bc-surface);
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-trips--card {
      flex-direction: column;
    }

    .bc-trips--cover {
      display: block;
      width: 100%;
      height: 112px;
      object-fit: cover;
      background: var(--bc-trip-cover);
    }

    .bc-trips--card .bc-trips--texts {
      padding: 12px 16px 16px;
    }

    .bc-trips--row {
      align-items: center;
      gap: 16px;
      min-height: 76px;
      padding: 10px 16px;
      box-sizing: border-box;
    }

    .bc-trips--tile {
      flex: none;
      width: 56px;
      height: 56px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-doc);
      color: var(--bc-text-2);
    }

    .bc-trips--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-trips--place {
      font-size: 18px;
      line-height: 24px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-trips--row .bc-trips--place {
      font-size: 16px;
      font-weight: 400;
    }

    .bc-trips--not-set {
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-trips--region {
      margin-top: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trips--line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trips--chevron {
      flex: none;
      color: var(--bc-text);
    }

    .bc-trips--hint {
      margin: 12px 16px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* iPhone (ios-profil-voyages): the large title, 34/41 bold, the line 17 px. */
    :global(.ios) .bc-trips--title {
      font-size: 34px;
      line-height: 41px;
      font-weight: 700;
    }

    :global(.ios) .bc-trips--summary {
      font-size: 17px;
      line-height: 22px;
    }

    :global(.ios) .bc-trips--card,
    :global(.ios) .bc-trips--row {
      border-radius: 12px;
    }

    /* Wide pane (tablette-profil-voyages): two columns of cards, the title in the pane. */
    :global(.bc-pf) .bc-trips--content {
      padding: 12px 20px 24px;
    }

    :global(.bc-pf) .bc-trips--grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
