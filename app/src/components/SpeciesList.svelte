<script>
  // @ts-check
  // « Espèces observées » (task 2026-12-22-653, Benthic+; android-tablette-profil-especes-paysage): the title and its line (species,
  // dives, first year), « Chercher une espèce », the sort chips « Les plus vues », « De A à Z », « Récentes » (remembered on the
  // device), then each species with its picture, names, number of dives and last date (or « ajoutée par vous »). `pane`: the
  // 360 px list beside the species' page on a wide screen, the species shown lit; `onpick` takes the choice. Alone on an Android
  // phone (profil-especes-android) the rows sit in one card with a chevron each; on an iPhone (ios-profil-especes) the large title, the
  // system search field, a segmented control and an inset grouped list.
  // On both phones (task 2026-12-29-691) the picture is 96 × 96 with 16 px corners, and the count and the date sit on two lines.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { formatDate } from '../lib/format.js';
  import { deviceStore } from '../lib/device-store.js';
  import { SPECIES_SORTS, filterSpecies, sortSpecies, speciesParam } from '../lib/species.js';
  import { summaries } from '../lib/species.svelte.js';
  import { speciesLook } from '../lib/species-look.js';

  /** @type {{ pane?: boolean, selected?: string|null, onpick?: (speciesId: string) => void }} */
  let { pane = false, selected = null, onpick } = $props();

  const SORT_KEY = 'bc.speciesSort';
  /** @type {import('../lib/species.js').SpeciesSort} */
  let sort = $state(/** @type {any} */ (SPECIES_SORTS.includes(/** @type {any} */ (deviceStore.getItem(SORT_KEY))) ? deviceStore.getItem(SORT_KEY) : 'most'));
  let query = $state('');

  const lang = $derived(currentLanguage());
  const look = $derived(pane ? 'dialog' : speciesLook());
  const iosPhone = $derived(look === 'ios-phone');
  const phone = $derived(look === 'page');
  /** The iPad's pane (tablette-profil-especes): 340 px. */
  const padPane = $derived(pane && speciesLook() === 'ios-pad');
  const all = $derived(summaries());
  const shown = $derived(filterSpecies(sortSpecies(all, sort, lang), query));
  const diveCount = $derived(new Set(all.flatMap((s) => s.dives.map((d) => d.diveId))).size);
  const since = $derived(all.reduce((y, s) => (s.first && s.first.slice(0, 4) < y ? s.first.slice(0, 4) : y), '9999'));
  const line = $derived(
    all.length ? [t('species.countSpecies', { n: all.length }), t('species.countDives', { n: diveCount }), t('species.since', { year: since })].join(' · ') : '',
  );

  /** @param {import('../lib/species.js').SpeciesSort} s */
  function choose(s) {
    sort = s;
    deviceStore.setItem(SORT_KEY, s);
  }

  /** @param {import('../lib/species.js').SpeciesSummary} s */
  function rowLine(s) {
    const dives = t('species.countDives', { n: s.count });
    if (s.own) return t('species.rowOwn', { dives });
    return s.count === 1 ? t('species.rowOne', { dives, date: formatDate(s.last) }) : t('species.rowLast', { dives, date: formatDate(s.last) });
  }

  /** The date alone, under the count on a phone (task 2026-12-29-691): the two lines never break a date. @param {import('../lib/species.js').SpeciesSummary} s */
  function rowDate(s) {
    if (s.own) return t('species.rowOwnNote');
    return t(s.count === 1 ? 'species.rowOneDate' : 'species.rowLastDate', { date: formatDate(s.last) });
  }

  /** @param {MouseEvent} e @param {string} id */
  function pick(e, id) {
    if (!onpick) return;
    e.preventDefault();
    onpick(id);
  }
</script>

<div class="bc-species-list" class:bc-species-list--pane={pane} class:bc-species-list--pad-pane={padPane} class:bc-species-list--phone={phone} class:bc-species-list--ios={iosPhone} data-bc-scroll={pane ? '' : undefined}>
  <div class="bc-species-list--head">
    <h1 class="bc-species-list--title">{t('species.title')}</h1>
    {#if line}<p class="bc-species-list--line">{line}</p>{/if}
  </div>
  {#if all.length}
    <label class="bc-species-list--search">
      <Icon name="search" size={iosPhone ? 18 : phone ? 22 : 20} />
      <input class="bc-species-list--input" type="search" autocomplete="off" placeholder={t('species.search')} aria-label={t('species.search')} bind:value={query} />
      {#if query}<button type="button" class="bc-species-list--clear" aria-label={t('species.clear')} onclick={() => (query = '')}><Icon name="close" size={20} weight={2} /></button>{/if}
    </label>
    {#if iosPhone}
      <div class="bc-species-list--segments" role="radiogroup" aria-label={t('species.title')}>
        {#each SPECIES_SORTS as s (s)}
          <button type="button" class="bc-species-list--segment" class:bc-species-list--segment-on={sort === s} role="radio" aria-checked={sort === s} onclick={() => choose(s)}>{t(`species.sort.${s}`)}</button>
        {/each}
      </div>
    {:else}
      <div class="bc-species-list--chips" role="radiogroup" aria-label={t('species.title')}>
        {#each SPECIES_SORTS as s (s)}
          <button type="button" class="bc-species-list--chip" class:bc-species-list--chip-on={sort === s} role="radio" aria-checked={sort === s} onclick={() => choose(s)}>{phone && s === 'recent' ? t('species.sortRecentLong') : t(`species.sort.${s}`)}</button>
        {/each}
      </div>
    {/if}
    <div class="bc-species-list--rows">
      {#each shown as s (s.speciesId)}
        <a href={`/profile/species/${speciesParam(s.speciesId)}`} class="bc-species-list--row" class:prevent-router={!!onpick} class:bc-species-list--on={pane && selected === s.speciesId} aria-current={pane && selected === s.speciesId ? 'true' : undefined} onclick={(e) => pick(e, s.speciesId)}>
          <SpeciesThumb speciesId={s.speciesId} photo={s.photo} own={s.ownPhotos[0] ?? null} drawing={s.drawing} size={phone || iosPhone ? 96 : 60} radius={phone || iosPhone ? 16 : 12} drawn={iosPhone ? 40 : phone ? 42 : 0} />
          <span class="bc-species-list--texts">
            <span class="bc-species-list--name">{s.name}<SpeciesNameTag source={s.nameSource} /></span>
            {#if s.scientificName}<span class="bc-species-list--sci">{s.scientificName}</span>{/if}
            {#if phone || iosPhone}
              <span class="bc-species-list--meta">{t('species.countDives', { n: s.count })}</span>
              <span class="bc-species-list--meta">{rowDate(s)}</span>
            {:else}
              <span class="bc-species-list--meta">{rowLine(s)}</span>
            {/if}
          </span>
          {#if iosPhone}<Icon name="chevronLine" size={12} weight={2} />{:else if phone}<Icon name="chevronThin" size={20} weight={2} />{/if}
        </a>
      {:else}
        <p class="bc-species-list--empty">{t('species.noMatch', { text: query.trim() })}</p>
      {/each}
    </div>
  {:else}
    <p class="bc-species-list--empty">{t('species.empty')}</p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-species-list {
      padding-bottom: 16px;
      color: var(--bc-text);
      /* The mock-ups set no line height: the font's own. */
      line-height: normal;
    }

    .bc-species-list--pane {
      flex: none;
      width: 360px;
      height: 100%;
      box-sizing: border-box;
      overflow-y: auto;
      background: var(--bc-background);
      border-right: 1px solid var(--bc-separator);
    }

    .bc-species-list--pad-pane {
      width: 340px;
      border-right-color: var(--bc-species-divider);
    }

    .bc-species-list--head {
      padding: 20px 20px 4px;
    }

    .bc-species-list--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 500;
    }

    .bc-species-list--line {
      margin: 2px 0 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-species-list--search {
      margin: 8px 16px 0;
      height: 44px;
      border-radius: 22px;
      padding: 0 6px 0 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
    }

    .bc-species-list--input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: none;
      outline: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;

      &::placeholder {
        color: var(--bc-outline);
      }

      &::-webkit-search-cancel-button {
        display: none;
      }
    }

    .bc-species-list--clear {
      width: 36px;
      height: 36px;
      padding: 0;
      border: none;
      border-radius: 18px;
      background: transparent;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-list--chips {
      margin: 10px 16px 8px;
      display: flex;
      gap: 8px;
    }

    .bc-species-list--chip {
      width: auto;
      height: 32px;
      padding: 0 12px;
      border: 1px solid var(--bc-outline);
      border-radius: 8px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
    }

    .bc-species-list--chip-on {
      border-color: var(--bc-species-chip-on);
      background: var(--bc-species-chip-on);
      color: var(--bc-on-species-chip-on);
    }

    .bc-species-list--row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 8px;
      padding: 8px 12px;
      border-radius: 16px;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-species-list--on {
      background: var(--bc-species-selected);

      & .bc-species-list--name {
        font-weight: 600;
      }
    }

    .bc-species-list--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-species-list--name {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-species-list--sci {
      font-size: 14px;
      line-height: 20px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-list--meta {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* Android phone (profil-especes-android): a larger head and field, the rows in one white card, a chevron each. */
    .bc-species-list--phone {
      & .bc-species-list--head {
        padding: 0 20px 4px;
      }

      & .bc-species-list--title {
        font-size: 28px;
        line-height: 36px;
      }

      & .bc-species-list--line {
        margin-top: 4px;
        line-height: 20px;
      }

      & .bc-species-list--search {
        margin-top: 12px;
        height: 48px;
        border-radius: 24px;
      }

      & .bc-species-list--input {
        font-size: 16px;
      }

      & .bc-species-list--chips {
        margin: 12px 16px 12px;
      }

      /* 32 px inside the border, as the board draws it: 34 px. */
      & .bc-species-list--chip {
        height: 34px;
        padding: 0 14px;
      }

      & .bc-species-list--rows {
        margin: 0 16px;
        border-radius: 20px;
        background: var(--bc-surface);
        overflow: hidden;
      }

      & .bc-species-list--row {
        margin: 0;
        padding: 10px 16px;
        border-radius: 0;

        & + .bc-species-list--row {
          border-top: 1px solid var(--bc-species-divider);
        }

        & > :global(.bc-icon) {
          flex: none;
          color: var(--bc-text-2);
        }
      }
    }

    /* iPhone (ios-profil-especes): the large title, the search field and segmented control of iOS, an inset grouped list. */
    .bc-species-list--ios {
      color: var(--bc-species-ios-ink);

      & .bc-species-list--head {
        padding: 0;
      }

      & .bc-species-list--title {
        margin: 2px 16px 0;
        font-size: 34px;
        line-height: 41px;
        font-weight: 700;
      }

      & .bc-species-list--line {
        margin: 2px 16px 10px;
        font-size: 15px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-list--search {
        margin: 0 16px;
        height: 36px;
        border-radius: 10px;
        padding: 0 8px;
        gap: 6px;
        background: var(--bc-species-ios-search);
        color: var(--bc-species-ios-search-icon);
      }

      & .bc-species-list--input {
        font-size: 17px;
        color: var(--bc-species-ios-ink);

        &::placeholder {
          color: var(--bc-species-ios-search-icon);
        }
      }

      & .bc-species-list--clear {
        width: 28px;
        height: 28px;
        color: var(--bc-species-ios-search-icon);
      }

      & .bc-species-list--rows {
        margin: 12px 16px 0;
        border-radius: 12px;
        background: var(--bc-surface);
        overflow: hidden;
      }

      & .bc-species-list--row {
        position: relative;
        margin: 0;
        padding: 8px 16px;
        border-radius: 0;
        color: var(--bc-species-ios-ink);

        /* The inset separator, from the texts' edge. */
        & + .bc-species-list--row::before {
          content: '';
          position: absolute;
          top: 0;
          left: 80px;
          right: 0;
          height: 0.5px;
          background: var(--bc-species-ios-row-line);
        }

        & > :global(.bc-icon) {
          flex: none;
          color: var(--bc-species-ios-search-icon);
        }
      }

      & .bc-species-list--name {
        font-size: 17px;
        font-weight: 400;
      }

      & .bc-species-list--sci {
        font-size: 15px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-list--meta,
      & .bc-species-list--empty {
        color: var(--bc-species-ios-secondary);
      }
    }

    .bc-species-list--segments {
      margin: 12px 16px 0;
      height: 32px;
      box-sizing: border-box;
      padding: 2px;
      border-radius: 9px;
      background: var(--bc-species-ios-search);
      display: flex;
    }

    .bc-species-list--segment {
      flex: 1;
      min-width: 0;
      padding: 0;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--bc-species-ios-ink);
      font: inherit;
      font-size: 13px;
      font-weight: 500;
      white-space: nowrap;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-list--segment-on {
      font-weight: 600;
      background: var(--bc-species-ios-segment-on);
      box-shadow: var(--bc-species-ios-segment-shadow);
    }

    .bc-species-list--empty {
      margin: 16px 20px;
      font-size: 14px;
      color: var(--bc-text-2);
    }
  }
</style>
