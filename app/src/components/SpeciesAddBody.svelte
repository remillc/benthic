<script>
  // @ts-check
  // « Ajouter une espèce » (task 2026-12-22-653; android-tablette-faune-ajouter-paysage, faune-ajouter-hors-ligne-android): the
  // search field, the results (the diver's own species first, then the catalogue, or without a network the offline list under its
  // notice: task 2026-12-24-664, android-tablette-faune-ajouter-hors-ligne-paysage), the sources' credit, and « Ajouter « … »
  // vous-même » last. The search runs again when the network comes or goes, so the full catalogue comes back by itself. The body only: a dialog on a tablet and a computer
  // (components/SpeciesDialog.svelte), a page on a phone.
  // Task 2026-12-24-673: each result ends with a chevron › (dark grey; the system's light grey on iOS): touching it opens the species'
  // page (« Espèce »), which adds it; nothing is added from the list.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { searchSpecies } from '../lib/species.svelte.js';
  import { habitatsText } from '../lib/species.js';
  import { connection } from '../lib/online.svelte.js';
  import { ios, desktopApp, layout } from '../lib/layout.svelte.js';

  /**
   * `onpick`: a result opened (its page); `onown`: « Ajouter … vous-même » with the text typed.
   * @type {{ onpick: (row: import('../lib/species.js').ResultRow) => void, onown: (text: string) => void, busy?: boolean }}
   */
  let { onpick, onown, busy = false } = $props();

  let query = $state('');
  /** @type {import('../lib/species.js').ResultRow[]} */
  let rows = $state([]);
  let offline = $state(false);
  let searching = $state(false);
  let asked = 0;

  $effect(() => {
    const q = query.trim();
    void connection.online;   // read: a network that comes back brings the catalogue back
    if (!q) {
      rows = [];
      searching = false;
      return;
    }
    const n = ++asked;
    searching = true;
    const timer = setTimeout(async () => {
      try {
        const r = await searchSpecies(q);
        if (n !== asked) return;
        rows = r.rows;
        offline = r.offline;
      } catch (e) {
        console.error('Searching species', e);
      } finally {
        if (n === asked) searching = false;
      }
    }, 250);
    return () => clearTimeout(timer);
  });

  const lang = $derived(currentLanguage());
  /** The results' tile, as the boards draw it: 56 px on an Android phone, 52 on an iPhone, 48 on a tablet and a computer. */
  const tile = $derived(layout.phone && !desktopApp ? (ios ? 52 : 56) : 48);
  const ownRows = $derived(rows.filter((r) => r.own));
  const catalogueRows = $derived(rows.filter((r) => r.species));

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
    <SpeciesThumb speciesId={r.key} photo={r.species?.photo ?? null} own={r.own?.photo ?? null} drawing={r.species?.drawing ?? r.own?.drawing ?? null} size={tile} radius={tile === 56 ? 12 : 10} results />
    <span class="bc-species-add--texts">
      <span class="bc-species-add--name">{name}<SpeciesNameTag source={r.own ? null : r.species?.nameSource} /></span>
      {#if sci}<span class="bc-species-add--sci">{sci}</span>{/if}
      <span class="bc-species-add--line">{lineOf(r)}</span>
    </span>
    {#if ios}
      <svg class="bc-species-add--next bc-species-add--next-ios" width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M3 3l7 7-7 7" /></svg>
    {:else}
      <svg class="bc-species-add--next" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    {/if}
  </button>
{/snippet}

<div class="bc-species-add">
  <label class="bc-species-add--search">
    <Icon name="search" size={22} />
    <input class="bc-species-add--input" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder={t('species.search')} aria-label={t('species.search')} bind:value={query} use:focus />
    {#if query}
      <button type="button" class="bc-species-add--clear" aria-label={t('species.clear')} onclick={() => (query = '')}><Icon name="close" size={22} weight={2} /></button>
    {/if}
  </label>

  {#if query.trim()}
    {#if offline}
      <div class="bc-species-add--offline" role="status"><Icon name="wifiOff" size={22} weight={1.8} /><span>{t('species.offline')}</span></div>
    {/if}
    {#if ownRows.length}
      <p class="bc-species-add--heading">{t('species.yours')}</p>
      <div class="bc-species-add--card">{#each ownRows as r (r.key)}{@render resultRow(r)}{/each}</div>
    {/if}
    {#if catalogueRows.length}
      <p class="bc-species-add--heading">{offline ? t('species.common') : t('species.catalogue')}</p>
      <div class="bc-species-add--card">{#each catalogueRows as r (r.key)}{@render resultRow(r)}{/each}</div>
    {:else if !searching && !ownRows.length}
      <p class="bc-species-add--empty" role="status">{t('species.noResult')}</p>
    {/if}
    {#if searching && !rows.length}<p class="bc-species-add--empty" role="status">{t('species.searching')}</p>{/if}
    {#if !offline}<p class="bc-species-add--credits">{t('species.credits')}</p>{/if}
    <div class="bc-species-add--card bc-species-add--own-card">
      <button type="button" class="bc-species-add--own" disabled={busy} onclick={() => onown(query.trim())}>
        <span class="bc-species-add--pen" aria-hidden="true"><Icon name="pencilLine" size={20} weight={1.8} /></span>
        <span class="bc-species-add--texts">
          <span class="bc-species-add--name">{t('species.addYourself', { text: query.trim() })}</span>
          <span class="bc-species-add--own-line">{offline ? t('species.addYourselfOffline') : t('species.addYourselfLine')}</span>
        </span>
        <span class="bc-species-add--chevron" aria-hidden="true"><Icon name="chevron" size={20} /></span>
      </button>
    </div>
  {:else}
    <p class="bc-species-add--hint">{t('species.typeName')}</p>
  {/if}
</div>

<style>
  @layer bc.components {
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
  }
</style>
