<script module>
  // @ts-check
  /** Where the list was when a trip was chosen beside it: that choice replaces the page, the next list takes the place up. */
  let kept = { top: 0, focus: false };
  /** The covers already read, by trip file and photo: they stay from one page to the next. @type {Record<string, string>} */
  let known = {};
</script>

<script>
  // @ts-check
  // The trips by year, the newest first (pages/Trips.svelte). `pane`: the desktop's 400 px list beside the trip (task
  // 2026-12-13-592; docs/mockups/bureau-profil-voyage-large.dc.html): one column, the trip shown is ringed, the arrows move
  // through the cards and Enter opens one. `onpick` takes the choice (the edit form asks before its changes are lost).
  // Only the newest trip is a large card with its cover (task 2026-12-23-656), pale with a photo icon until it has one; every
  // older trip is a compact card: a grey tile with the suitcase, its place, region and dates, a chevron. A trip with no dive
  // yet (task 2026-12-16-610) shows « Aucune plongée » after its dates. `add`: the « + » of « Nouveau voyage » beside the title (the iPad's pane, tablette-profil-voyages).
  import { onMount, untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import { isEmptyTrip, tripsByYear } from '../lib/trips.js';
  import { tripsState, logTrips, filesByTrip, tripCoverSrc } from '../lib/trips.svelte.js';
  import { tripPlace, dayRange, regionLine } from '../lib/trip-text.js';
  import { t } from '../lib/i18n.js';
  import { theme } from 'framework7-svelte';
  import { profileWide } from '../lib/profile-frame.js';

  /** @type {{ pane?: boolean, selected?: number|string|null, onpick?: (path: string) => void, add?: boolean }} */
  let { pane = false, selected = null, onpick, add = false } = $props();

  const ios = theme.ios;
  /** Tablets and desktop: the chevron as their boards draw it, 2 px. */
  const wide = $derived(profileWide());
  const trips = $derived(logTrips());
  const byTrip = $derived(filesByTrip(trips));
  const empty = $derived(tripsState.files.filter(isEmptyTrip));
  const years = $derived(tripsByYear(trips, byTrip, empty));
  /** The newest trip, the only large card. */
  const first = $derived(years[0]?.trips[0]?.trip.key);
  const countries = $derived(new Set([...byTrip.values(), ...empty].map((f) => f.country).filter(Boolean)).size);
  const dives = $derived(trips.reduce((n, trip) => n + trip.dives.length, 0));
  const count = $derived(trips.length + empty.length);
  const summary = $derived(
    [t('trips.count', { n: count }), countries ? t('trips.countries', { n: countries }) : '', t('trips.dives', { n: dives })].filter(Boolean).join(' · '),
  );

  /** The covers, by trip file and photo. @type {Record<string, string>} */
  let covers = $state({ ...known });
  // The covers already read are taken untracked: this effect writes `covers`, and reading it here too ran the effect again
  // after each of its own writes, without end once every cover was known (effect_update_depth_exceeded).
  $effect(() => {
    const wanted = years.flatMap((y) => y.trips).filter((e) => e.trip.key === first && e.file?.coverHash);
    tripsState.files;
    const had = untrack(() => covers);
    (async () => {
      /** @type {Record<string, string>} */
      const next = {};
      for (const { trip, file } of wanted) {
        const key = `${file?.id}:${file?.coverHash}`;
        next[key] = had[key] ?? (await tripCoverSrc(file, trip).catch(() => ''));
      }
      covers = next;
      known = { ...known, ...next };
    })();
  });
  /** @param {import('../lib/trips.js').TripFile|null} file */
  const coverOf = (file) => (file?.coverHash ? (covers[`${file.id}:${file.coverHash}`] ?? '') : '');

  /**
   * « 12 au 19 mars · 14 plongées »; a trip with no dive yet: « 12 au 19 avril · Aucune plongée », or « Aucune plongée » without dates.
   * @param {{ start: string, end: string, dives: unknown[] }} trip @param {import('../lib/trips.js').TripFile|null} file
   */
  const datesLine = (trip, file) =>
    trip.dives.length ? `${dayRange(trip.start, trip.end)} · ${t('trips.dives', { n: trip.dives.length })}` : [file?.arrivesOn ? dayRange(trip.start, trip.end) : '', t('trips.noDives')].filter(Boolean).join(' · ');
  /** @param {number|string} key */
  const isSelected = (key) => pane && selected !== null && String(key) === String(selected);

  /** @type {HTMLElement|undefined} */
  let root = $state();
  onMount(() => {
    if (!pane || !root) return;
    const { top } = kept;
    root.scrollTop = top;
    // The router then moves the new page in the document, which sends the list back to its top: put back before it is painted.
    requestAnimationFrame(() => root && (root.scrollTop = top));
    if (!kept.focus) return;
    kept = { top: kept.top, focus: false };
    // A page on its way in cannot hold the focus: given again until it stays, unless something else took it.
    const until = Date.now() + 700;
    const take = () => {
      const card = /** @type {HTMLElement|null} */ (root?.querySelector('[aria-current]') ?? null);
      const active = document.activeElement;
      if (!card || (active && active !== document.body && active !== card && active.isConnected && !active.closest('[data-trip]'))) return;
      if (active !== card) card.focus({ preventScroll: true });
      if (Date.now() < until) setTimeout(take, 50);
    };
    take();
  });

  /** @param {MouseEvent} e @param {number|string} key */
  function pick(e, key) {
    if (!pane) return;
    e.preventDefault();
    if (isSelected(key)) return;
    // The router does not follow the link (class `prevent-router`): `onpick` decides.
    kept = { top: root?.scrollTop ?? 0, focus: true };
    onpick?.(`/trips/${key}`);
  }

  /** @param {KeyboardEvent} e */
  function arrows(e) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!pane || !root || (!step && e.key !== 'Home' && e.key !== 'End')) return;
    const cards = [.../** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('a[data-trip]'))];
    const at = cards.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (at < 0) return;
    e.preventDefault();
    cards[step ? Math.min(cards.length - 1, Math.max(0, at + step)) : e.key === 'Home' ? 0 : cards.length - 1]?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-trips--content" class:bc-trips--pane={pane} data-bc-scroll={pane ? '' : undefined} bind:this={root} onkeydown={arrows}>
  <div class="bc-trips--head">
    <h1 class="bc-trips--title">{t('trips.title')}</h1>
    {#if add}<a href="/trips/new" class="link icon-only bc-trips--add"><Icon name="plus" /><span class="bc-sr-only">{t('trips.newTrip')}</span></a>{/if}
  </div>
  <p class="bc-trips--summary">{count ? summary : t('trips.empty')}</p>
  {#each years as { year, trips: list } (year)}
    <h2 class="bc-trips--year">{year}</h2>
    <div class="bc-trips--grid">
      {#each list as { trip, file } (trip.key)}
        {@const cover = coverOf(file)}
        {@const region = regionLine(file)}
        {#if trip.key === first}
          <a href={`/trips/${trip.key}`} class="bc-trips--card" class:prevent-router={pane} data-trip={trip.key} aria-current={isSelected(trip.key) ? 'true' : undefined} onclick={(e) => pick(e, trip.key)}>
            {#if cover}<img class="bc-trips--cover" src={cover} alt="" />{:else}<span class="bc-trips--cover bc-trips--cover-none"><Icon name="coverPhoto" size={32} weight={1.6} /></span>{/if}
            <span class="bc-trips--texts">
              <span class="bc-trips--place" class:bc-trips--not-set={!trip.location}>{tripPlace(trip)}</span>
              {#if region}<span class="bc-trips--region">{region}</span>{/if}
              <span class="bc-trips--line">{datesLine(trip, file)}</span>
            </span>
          </a>
        {:else}
          <a href={`/trips/${trip.key}`} class="bc-trips--row" class:prevent-router={pane} data-trip={trip.key} aria-current={isSelected(trip.key) ? 'true' : undefined} onclick={(e) => pick(e, trip.key)}>
            <span class="bc-trips--tile"><Icon name="suitcase" size={22} weight={1.6} /></span>
            <span class="bc-trips--texts">
              <span class="bc-trips--place" class:bc-trips--not-set={!trip.location}>{tripPlace(trip)}</span>
              {#if region}<span class="bc-trips--region">{region}</span>{/if}
              <span class="bc-trips--line">{datesLine(trip, file)}</span>
            </span>
            <span class="bc-trips--chevron"><Icon name="chevronLine" size={ios ? 16 : 20} weight={ios ? 2.4 : wide ? 2 : 2.2} /></span>
          </a>
        {/if}
      {/each}
    </div>
  {/each}
</div>

<style>
  @layer bc.components {
    .bc-trips--content {
      padding: 0 16px 32px;
    }

    .bc-trips--head {
      display: flex;
      align-items: center;
    }

    .bc-trips--add {
      margin-inline-start: auto;
      color: var(--bc-secondary);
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

    /* The newest trip's cover, 200 px on every device (task 2026-12-23-657). */
    .bc-trips--cover {
      display: block;
      width: 100%;
      height: 200px;
      object-fit: cover;
      background: var(--bc-trip-cover);
    }

    .bc-trips--cover-none {
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-cover-pale);
      color: var(--bc-trip-on-cover-pale);
    }

    .bc-trips--card .bc-trips--texts {
      padding: 12px 16px 14px;
      gap: 2px;
    }

    /* A compact card (profil-voyages-android, ios-profil-voyages, tablette-profil-voyages): a 52 px grey tile, 17 px place. */
    .bc-trips--row {
      align-items: center;
      gap: 16px;
      padding: 12px 14px 12px 12px;
    }

    .bc-trips--row .bc-trips--texts {
      gap: 1px;
    }

    .bc-trips--tile {
      flex: none;
      width: 52px;
      height: 52px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-tile);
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
      font-size: 17px;
      line-height: 22px;
      font-weight: 400;
    }

    .bc-trips--not-set {
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-trips--region {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trips--row .bc-trips--region {
      line-height: 19px;
    }

    .bc-trips--line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trips--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text);
    }

    :global(.bc-pf) .bc-trips--chevron {
      color: var(--bc-text-2);
    }

    :global(.ios) .bc-trips--chevron {
      color: var(--bc-ios-chevron);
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

    /* iPad (tablette-profil-voyages): the pane's title 28 px bold, its line 15 px. */
    :global(.ios .bc-pf) {
      .bc-trips--title {
        margin-top: 5px;
        font-size: 28px;
        line-height: 34px;
      }

      .bc-trips--summary {
        font-size: 15px;
        line-height: 20px;
      }
    }

    /* Wide pane (tablette-profil-voyages): two columns of cards, the title in the pane. */
    :global(.bc-pf) .bc-trips--content {
      padding: 12px 20px 24px;
    }

    :global(.bc-pf) .bc-trips--grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    /* Android tablet and desktop (android-tablette-profil-voyages-paysage, bureau-profil-voyages): the place 16 px medium. */
    :global(.md .bc-pf) {
      /* The title in the pane's 64 px bar, 22 px, as the boards draw it (the same as beside a trip, below). */
      .bc-trips--content {
        padding-top: 8px;
      }

      .bc-trips--title {
        margin: 0 -4px;
        font-size: 22px;
        line-height: 64px;
      }

      .bc-trips--summary {
        margin-top: 0;
        font-size: 14px;
      }

      .bc-trips--year {
        margin-top: 16px;
      }

      .bc-trips--row {
        padding: 14px 12px 14px 14px;
      }

      .bc-trips--row .bc-trips--place {
        font-size: 16px;
        font-weight: 500;
      }
    }

    /* Android tablet only: a 44 px tile, the region 18 px high (the desktop keeps the phone's 52 px tile). */
    :global(html:not(.bc-desktop-app).md .bc-pf) {
      .bc-trips--tile {
        width: 44px;
        height: 44px;
        background: var(--bc-trip-tile-wide);
      }

      .bc-trips--row .bc-trips--region {
        line-height: 18px;
      }
    }

    /* Beside the trip (bureau-profil-voyage-large): 400 px, one column, a line on its right. */
    :global(.bc-pf) .bc-trips--pane {
      flex: none;
      width: 400px;
      height: 100%;
      box-sizing: border-box;
      padding: 8px 20px 24px;
      overflow-y: auto;
      background: var(--bc-background);
      border-right: 1px solid var(--bc-separator);

      .bc-trips--title {
        margin: 0 -4px;
        font-size: 22px;
        line-height: 64px;
      }

      .bc-trips--summary {
        margin-top: 0;
        font-size: 14px;
      }

      .bc-trips--year {
        margin-top: 16px;
      }

      .bc-trips--grid {
        grid-template-columns: minmax(0, 1fr);
      }

      a[aria-current] {
        box-shadow: 0 0 0 2px var(--bc-secondary);
      }
    }
  }
</style>
