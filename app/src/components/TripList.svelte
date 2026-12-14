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
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { tripsByYear } from '../lib/trips.js';
  import { tripsState, logTrips, filesByTrip, tripCoverSrc } from '../lib/trips.svelte.js';
  import { tripPlace, dayRange, regionLine } from '../lib/trip-text.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ pane?: boolean, selected?: number|null, onpick?: (path: string) => void }} */
  let { pane = false, selected = null, onpick } = $props();

  const trips = $derived(logTrips());
  const byTrip = $derived(filesByTrip(trips));
  const years = $derived(tripsByYear(trips, byTrip));
  const countries = $derived(new Set([...byTrip.values()].map((f) => f.country).filter(Boolean)).size);
  const dives = $derived(trips.reduce((n, trip) => n + trip.dives.length, 0));
  const summary = $derived(
    [t('trips.count', { n: trips.length }), countries ? t('trips.countries', { n: countries }) : '', t('trips.dives', { n: dives })].filter(Boolean).join(' · '),
  );

  /** The covers, by trip file and photo. @type {Record<string, string>} */
  let covers = $state({ ...known });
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
      known = { ...known, ...next };
    })();
  });
  /** @param {import('../lib/trips.js').TripFile|null} file */
  const coverOf = (file) => (file?.coverHash ? (covers[`${file.id}:${file.coverHash}`] ?? '') : '');

  /** « 12 au 19 mars · 14 plongées » @param {import('../lib/trips.js').LogTrip} trip */
  const datesLine = (trip) => `${dayRange(trip.start, trip.end)} · ${t('trips.dives', { n: trip.dives.length })}`;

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

  /** @param {MouseEvent} e @param {number} key */
  function pick(e, key) {
    if (!pane) return;
    e.preventDefault();
    if (key === selected) return;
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
  <h1 class="bc-trips--title">{t('trips.title')}</h1>
  <p class="bc-trips--summary">{trips.length ? summary : t('trips.empty')}</p>
  {#each years as { year, trips: list } (year)}
    <h2 class="bc-trips--year">{year}</h2>
    <div class="bc-trips--grid">
      {#each list as { trip, file } (trip.key)}
        {@const cover = coverOf(file)}
        {@const region = regionLine(file)}
        {#if cover}
          <a href={`/trips/${trip.key}`} class="bc-trips--card" class:prevent-router={pane} data-trip={trip.key} aria-current={pane && trip.key === selected ? 'true' : undefined} onclick={(e) => pick(e, trip.key)}>
            <img class="bc-trips--cover" src={cover} alt="" />
            <span class="bc-trips--texts">
              <span class="bc-trips--place" class:bc-trips--not-set={!trip.location}>{tripPlace(trip)}</span>
              {#if region}<span class="bc-trips--region">{region}</span>{/if}
              <span class="bc-trips--line">{datesLine(trip)}</span>
            </span>
          </a>
        {:else}
          <a href={`/trips/${trip.key}`} class="bc-trips--row" class:prevent-router={pane} data-trip={trip.key} aria-current={pane && trip.key === selected ? 'true' : undefined} onclick={(e) => pick(e, trip.key)}>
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

<style>
  @layer bc.components {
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

      .bc-trips--hint {
        margin: 12px 4px 0;
        font-size: 13px;
        line-height: 18px;
      }

      a[aria-current] {
        box-shadow: 0 0 0 2px var(--bc-secondary);
      }
    }
  }
</style>
