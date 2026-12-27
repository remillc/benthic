<script>
  // @ts-check
  // « Ajouter une espèce » (task 2026-12-22-653; android-tablette-faune-ajouter-paysage, faune-ajouter-hors-ligne-android): the
  // search field, the results (the diver's own species first, then the catalogue, or without a network the offline list under its
  // notice: task 2026-12-24-664, android-tablette-faune-ajouter-hors-ligne-paysage), the sources' credit, and « Ajouter « … »
  // vous-même » last. The search runs again when the network comes or goes, so the full catalogue comes back by itself. The body only: a dialog on a tablet and a computer
  // (components/SpeciesDialog.svelte), a page on a phone.
  // Task 2026-12-24-673: each result ends with a chevron › (dark grey; the system's light grey on iOS): touching it opens the species'
  // page (« Espèce »), which adds it; nothing is added from the list.
  // Each device's look (lib/species-look.js): the Android phone's page (faune-ajouter*-android: a 56 px search field, cards 16 px from
  // the edges, the short credits), the iOS lists of the iPhone and the iPad (ios-faune-ajouter*, tablette-faune-ajouter*: the
  // system's search field, uppercase headings, inset grouped rows, « Ajouter … vous-même » as a blue row).
  // 25 December 2026: the species living near the dive come first within each kind of match (lib/species-region.js): `near` is the
  // dive site's position; without one, the phone's position when the app may already read it (never asked for), else none.
  // Task 2026-12-26-678: the catalogue's results under « Signalées dans cette région » then « Ailleurs » (lib/species.js
  // regionGroups), the exact name matches on top with no heading; no region heading when no result is in the region.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { knownPosition, searchSpecies } from '../lib/species.svelte.js';
  import { habitatsText, regionGroups } from '../lib/species.js';
  import { connection } from '../lib/online.svelte.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * `onpick`: a result opened (its page); `onown`: « Ajouter … vous-même » with the text typed; `near`: the dive site's position.
   * @type {{ onpick: (row: import('../lib/species.js').ResultRow) => void, onown: (text: string) => void, busy?: boolean, near?: { latUdeg: number, lonUdeg: number }|null }}
   */
  let { onpick, onown, busy = false, near = null } = $props();

  /** The phone's position, read once when the dive has none and the app may already read it. */
  let phonePosition = $state(/** @type {{ latUdeg: number, lonUdeg: number }|null} */ (null));
  $effect(() => {
    if (near) return;
    let live = true;
    knownPosition().then((p) => { if (live) phonePosition = p; });
    return () => { live = false; };
  });
  const from = $derived(near ?? phonePosition);

  let query = $state('');
  /** @type {import('../lib/species.js').ResultRow[]} */
  let rows = $state([]);
  /** The catalogue species recorded in the site's region (lib/species.svelte.js searchSpecies). @type {Set<string>} */
  let regional = $state(new Set());
  /** Why the offline list answers: no connection, or the server did not (lib/species.js catalogueNotice); null: the catalogue. */
  let notice = $state(/** @type {'offline'|'server'|null} */ (null));
  const offline = $derived(notice !== null);
  let searching = $state(false);
  let asked = 0;

  $effect(() => {
    const q = query.trim();
    void connection.online;   // read: a network that comes back brings the catalogue back
    const position = from;     // read: the phone's position, when it comes, orders the results again
    if (!q) {
      rows = [];
      searching = false;
      return;
    }
    const n = ++asked;
    searching = true;
    const timer = setTimeout(async () => {
      try {
        const r = await searchSpecies(q, position);
        if (n !== asked) return;
        rows = r.rows;
        regional = r.regional;
        notice = r.notice;
      } catch (e) {
        console.error('Searching species', e);
      } finally {
        if (n === asked) searching = false;
      }
    }, 250);
    return () => clearTimeout(timer);
  });

  const lang = $derived(currentLanguage());
  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  /** A phone's board gives the credits without the offline sentence (faune-ajouter-android, ios-faune-ajouter). */
  const phone = $derived(look === 'page' || look === 'ios-phone');
  /** The results' tile, as the boards draw it (25 % larger since task 2026-12-26-682): 70 px on an Android phone, 65 on an
   * iPhone, 60 on a tablet and a computer. */
  const tile = $derived(look === 'page' ? 70 : look === 'ios-phone' ? 65 : 60);
  const ownRows = $derived(rows.filter((r) => r.own));
  const catalogueRows = $derived(rows.filter((r) => r.species));
  const groups = $derived(regionGroups(catalogueRows, query, (r) => regional.has(r.key)));

  /** @param {import('../lib/species.js').ResultRow} r */
  function lineOf(r) {
    const parts = [];
    if (r.own) parts.push(t('species.addedByYou'));
    else if (r.offline) parts.push(t('species.offlineList'));
    else if (r.species) {
      const h = habitatsText(r.species.habitats, (x) => t(`species.habitat.${x}`), lang);
      if (h) parts.push(h);
    }
    if (r.species?.alias) parts.push(t('species.alsoCalled', { name: r.species.alias }));
    if (r.seen) parts.push(t('species.seen', { n: r.seen }));
    return parts.join(' · ');
  }

  /** @param {HTMLInputElement} node */
  const focus = (node) => {
    setTimeout(() => node.focus({ preventScroll: true }), 120);
  };
</script>

{#snippet resultRow(/** @type {import('../lib/species.js').ResultRow} */ r)}
  {@const name = r.own ? r.own.name : (r.species?.name ?? '')}
  {@const sci = r.own ? (r.own.scientificName ?? '') : (r.species?.scientificName ?? '')}
  <button type="button" class="bc-species-add--row" disabled={busy} onclick={() => onpick(r)}>
    <SpeciesThumb speciesId={r.key} photo={r.species?.photo ?? null} own={r.own?.photo ?? null} drawing={r.species?.drawing ?? r.own?.drawing ?? null} size={tile} radius={tile === 70 ? 15 : 12} results />
    <span class="bc-species-add--texts">
      <span class="bc-species-add--name">{name}<SpeciesNameTag source={r.own ? null : r.species?.nameSource} /></span>
      {#if sci}<span class="bc-species-add--sci">{sci}</span>{/if}
      <span class="bc-species-add--line">{lineOf(r)}</span>
    </span>
    {#if iosLook}
      <svg class="bc-species-add--next bc-species-add--next-ios" width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M3 3l7 7-7 7" /></svg>
    {:else}
      <svg class="bc-species-add--next" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    {/if}
  </button>
{/snippet}

<div class="bc-species-add bc-species-add--{look}" class:bc-species-add--ios={iosLook}>
  <div class="bc-species-add--top">
  <label class="bc-species-add--search">
    {#if iosLook}
      <svg class="bc-species-add--glass" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0 -13zM15.5 15.5L20 20" /></svg>
    {:else}
      <Icon name="search" size={look === 'page' ? 24 : 22} weight={look === 'page' ? 1.8 : undefined} />
    {/if}
    <input class="bc-species-add--input" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder={t('species.search')} aria-label={t('species.search')} bind:value={query} use:focus />
    {#if query}
      <button type="button" class="bc-species-add--clear" aria-label={t('species.clear')} onclick={() => (query = '')}>
        {#if iosLook}<span class="bc-species-add--clear-ios"><svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></span>{:else}<Icon name="close" size={look === 'page' ? 20 : 22} weight={2} />{/if}
      </button>
    {/if}
  </label>
  </div>

  {#if query.trim()}
    {#if offline}
      <div class="bc-species-add--offline" role="status">{#if notice === 'server'}<Icon name="offline" size={22} /><span>{t('species.serverDown')}</span>{:else}<Icon name="wifiOff" size={22} weight={1.8} /><span>{t('species.offline')}</span>{/if}</div>
    {/if}
    {#if ownRows.length}
      <p class="bc-species-add--heading">{t('species.yours')}</p>
      <div class="bc-species-add--card">{#each ownRows as r (r.key)}{@render resultRow(r)}{/each}</div>
    {/if}
    {#if groups}
      {#if groups.exact.length}<div class="bc-species-add--exact"><div class="bc-species-add--card">{#each groups.exact as r (r.key)}{@render resultRow(r)}{/each}</div></div>{/if}
      <p class="bc-species-add--heading" data-group="region">{t('species.inRegion')}</p>
      <div class="bc-species-add--card">{#each groups.region as r (r.key)}{@render resultRow(r)}{/each}</div>
      {#if groups.elsewhere.length}
        <p class="bc-species-add--heading" data-group="elsewhere">{t('species.elsewhere')}</p>
        <div class="bc-species-add--card">{#each groups.elsewhere as r (r.key)}{@render resultRow(r)}{/each}</div>
      {/if}
    {:else if catalogueRows.length}
      <p class="bc-species-add--heading">{offline ? t('species.common') : t('species.catalogue')}</p>
      <div class="bc-species-add--card">{#each catalogueRows as r (r.key)}{@render resultRow(r)}{/each}</div>
    {:else if !searching && !ownRows.length}
      <p class="bc-species-add--empty" role="status">{t('species.noResult')}</p>
    {/if}
    {#if searching && !rows.length}<p class="bc-species-add--empty" role="status">{t('species.searching')}</p>{/if}
    {#if !offline}<p class="bc-species-add--credits">{phone ? t('species.creditsShort') : t('species.credits')}</p>{/if}
    <div class="bc-species-add--card bc-species-add--own-card">
      <button type="button" class="bc-species-add--own" disabled={busy} onclick={() => onown(query.trim())}>
        {#if iosLook}
          <span class="bc-species-add--pen-ios" aria-hidden="true"><Icon name="pencilLine" size={22} weight={1.8} /></span>
        {:else}
          <span class="bc-species-add--pen" aria-hidden="true"><Icon name="pencilLine" size={20} weight={1.8} /></span>
        {/if}
        <span class="bc-species-add--texts">
          <span class="bc-species-add--name">{t('species.addYourself', { text: query.trim() })}</span>
          <span class="bc-species-add--own-line">{offline ? t('species.addYourselfOffline') : t('species.addYourselfLine')}</span>
        </span>
        {#if iosLook}
          <svg class="bc-species-add--own-next" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8" /></svg>
        {:else}
          <span class="bc-species-add--chevron" aria-hidden="true"><Icon name="chevron" size={20} /></span>
        {/if}
      </button>
    </div>
  {:else}
    <p class="bc-species-add--hint">{t('species.typeName')}</p>
  {/if}
</div>

<style>
  @layer bc.components {
    /* The search field stays at the top while the results scroll under it (Christian, 25 December 2026). flow-root keeps the
       field's top margin inside, so nothing shows above it; the negative margin keeps the spacing below as it was. */
    .bc-species-add--top {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flow-root;
      background: var(--bc-background);
      padding-bottom: 8px;
      margin-bottom: -8px;
    }

    .bc-species-add--search {
      margin: 4px 24px 0;
      height: 48px;
      border-radius: 24px;
      padding: 0 8px 0 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
    }

    .bc-species-add--input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: none;
      outline: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      caret-color: var(--bc-species-accent);

      &::-webkit-search-cancel-button {
        display: none;
      }
    }

    .bc-species-add--clear {
      width: 40px;
      height: 40px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-add--offline {
      margin: 16px 24px 0;
      padding: 12px 16px;
      border-radius: 16px;
      display: flex;
      gap: 12px;
      align-items: flex-start;
      background: var(--bc-species-offline);
      color: var(--bc-on-species-offline);
      font-size: 14px;
      line-height: 20px;
    }

    .bc-species-add--heading {
      margin: 16px 28px 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    /* The exact matches, on top with no heading (task 2026-12-26-678): the heading's space above them. */
    .bc-species-add--exact {
      padding-top: 16px;
    }

    .bc-species-add--card {
      margin: 0 24px;
      border-radius: 16px;
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-species-add--row,
    .bc-species-add--own {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 16px;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      text-align: start;

      & + .bc-species-add--row {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-species-add--own {
      padding: 12px 16px;
    }

    .bc-species-add--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-species-add--name {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-species-add--sci {
      font-size: 14px;
      line-height: 20px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-add--line {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-add--own-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-species-add--next {
      flex: none;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-species-add--next-ios {
      stroke: var(--bc-species-ios-chevron);
      stroke-width: 2.4;
    }

    .bc-species-add--pen {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-surface-2);
    }

    .bc-species-add--chevron {
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-species-add--credits {
      margin: 8px 28px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-add--own-card {
      margin-top: 12px;
    }

    .bc-species-add--empty,
    .bc-species-add--hint {
      margin: 16px 28px 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    /* ---- An Android phone (faune-ajouter*-android) ---- */
    .bc-species-add--page {
      & .bc-species-add--search {
        margin: 0 16px;
        height: 56px;
        border-radius: 28px;
        padding: 0 8px 0 16px;
      }

      & .bc-species-add--offline {
        margin: 16px 16px 0;
      }

      & .bc-species-add--heading {
        margin: 20px 20px 8px;
        line-height: 20px;
      }

      & .bc-species-add--card {
        margin: 0 16px;
        border-radius: 20px;
      }

      & .bc-species-add--row {
        padding: 10px 16px;
      }

      & .bc-species-add--own {
        padding: 14px 16px;
      }

      & .bc-species-add--own-card {
        margin-top: 16px;
      }

      & .bc-species-add--credits {
        margin: 8px 20px 0;
      }

      & .bc-species-add--empty,
      & .bc-species-add--hint {
        margin: 16px 20px 0;
      }
    }

    /* ---- iPhone and iPad (ios-faune-ajouter*, tablette-faune-ajouter*): 16 px from the edges on an iPhone, 20 on an iPad ---- */
    .bc-species-add--ios {
      --bc-species-add-inset: 16px;
      --bc-species-add-label: 32px;

      & .bc-species-add--search {
        margin: 12px var(--bc-species-add-inset) 0;
        height: 36px;
        border-radius: 10px;
        padding: 0 8px;
        gap: 6px;
        background: var(--bc-species-ios-search);
        color: var(--bc-species-ios-search-icon);
      }

      & .bc-species-add--input {
        font-size: 17px;
        color: var(--bc-species-ios-ink);
      }

      & .bc-species-add--clear {
        width: 28px;
        height: 28px;
      }

      & .bc-species-add--offline {
        margin: 12px var(--bc-species-add-inset) 0;
        border-radius: 12px;
        font-size: 15px;
      }

      & .bc-species-add--heading {
        margin: 20px var(--bc-species-add-label) 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-add--card {
        margin: 0 var(--bc-species-add-inset);
        border-radius: 12px;
      }

      & .bc-species-add--row {
        position: relative;
        padding: 8px 16px;

        & + .bc-species-add--row {
          border-top: none;
          /* The separator takes its own 0.5 pt above the row (ios-faune-ajouter*). */
          padding-top: 8.5px;

          &::before {
            content: '';
            position: absolute;
            top: 0;
            left: 80px;
            right: 0;
            height: 0.5px;
            background: var(--bc-species-ios-row-line);
          }
        }
      }

      & .bc-species-add--name {
        font-size: 17px;
        font-weight: 400;
        color: var(--bc-species-ios-ink);
      }

      & .bc-species-add--sci {
        font-size: 15px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-add--line {
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-add--credits {
        margin: 6px var(--bc-species-add-label) 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-add--own-card {
        margin-top: 20px;
      }

      & .bc-species-add--own {
        /* 44 px for the texts, under the 10 px paddings: 64 px, as the boards draw it. */
        min-height: 64px;
        padding: 10px 16px;

        & .bc-species-add--name {
          color: var(--bc-species-accent);
        }
      }

      & .bc-species-add--own-line {
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-add--empty,
      & .bc-species-add--hint {
        margin: 16px var(--bc-species-add-label) 0;
        font-size: 15px;
        color: var(--bc-species-ios-secondary);
      }
    }

    .bc-species-add--ios-pad {
      --bc-species-add-inset: 20px;
      --bc-species-add-label: 36px;

      & .bc-species-add--search {
        margin-top: 14px;
      }

      & .bc-species-add--heading {
        margin-top: 18px;
        letter-spacing: 0;
      }

      & .bc-species-add--own-card {
        margin-top: 18px;
      }

      & .bc-species-add--own-next {
        stroke: var(--bc-species-ios-chevron);
      }
    }

    .bc-species-add--glass {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-species-add--clear-ios {
      width: 18px;
      height: 18px;
      border-radius: 9px;
      background: var(--bc-species-ios-search-icon);
      display: flex;
      align-items: center;
      justify-content: center;

      & svg {
        fill: none;
        stroke: var(--bc-surface);
        stroke-width: 3;
        stroke-linecap: round;
      }
    }

    .bc-species-add--pen-ios {
      flex: none;
      display: flex;
      color: var(--bc-species-accent);
    }

    .bc-species-add--own-next {
      flex: none;
      fill: none;
      stroke: var(--bc-species-ios-search-icon);
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  }
</style>
