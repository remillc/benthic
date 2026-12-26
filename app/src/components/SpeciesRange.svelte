<script>
  // @ts-check
  // « Répartition » of a species' page (task 2026-12-26-678; *-faune-ajouter-fiche, *-faune-ajouter-hors-ligne-fiche,
  // tablette-faune-ajouter-fiche-defilee, android-tablette-faune-ajouter-fiche-defilee-paysage): after the Description, the freshwater
  // regions and the seas the species was recorded in, most records first (species.svelte.js speciesRangeOf: the server, else the
  // offline list), each with its source.
  // The dive site's area comes first with a « ce site » pill; five rows, then « Voir les N … » unfolds the list in place and
  // « Réduire » folds it back. No record counts. Nothing when neither the server nor the offline list knows the species.
  // Android, tablets and the computer: a globe heading, then one white card holding both lists (faune-ajouter-fiche-android); iPhone
  // and iPad: two iOS grouped lists, each under its uppercase header, the credit as its footer (ios-faune-ajouter-fiche).
  import Icon from './Icon.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { speciesRangeOf } from '../lib/species.svelte.js';
  import { RANGE_ROWS } from '../lib/species-region.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * `near`: the dive site's position (« ce site »), null outside a dive. `flush`: inside a page that already has its margins (a
   * species' page from the log, a trip or the profile).
   * @type {{ speciesId: string, near?: { latUdeg: number, lonUdeg: number }|null, flush?: boolean }}
   */
  let { speciesId, near = null, flush = false } = $props();

  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  const lang = $derived(currentLanguage());

  /** @type {import('../lib/species-region.js').RangeList[]} */
  let lists = $state([]);
  /** The lists unfolded, by kind. @type {Record<string, boolean>} */
  let open = $state({});
  $effect(() => {
    const id = speciesId;
    const at = near;
    const l = lang;
    let live = true;
    open = {};
    speciesRangeOf(id, at, l).then((r) => { if (live) lists = r; });
    return () => { live = false; };
  });

  /** @param {import('../lib/species-region.js').RangeList} list */
  const titleOf = (list) => (list.kind === 'freshwater' ? t('species.rangeFreshwater') : t('species.rangeSeas'));
  /** @param {import('../lib/species-region.js').RangeList} list */
  const moreOf = (list) => t(list.kind === 'freshwater' ? 'species.rangeMoreFreshwater' : 'species.rangeMoreSeas', { n: list.rows.length });
  /** @param {import('../lib/species-region.js').RangeList} list */
  const creditOf = (list) => (list.kind === 'freshwater' ? t('species.rangeCreditFreshwater') : t('species.rangeCreditSeas'));
  /** @param {import('../lib/species-region.js').RangeList} list */
  const shown = (list) => (open[list.kind] ? list.rows : list.rows.slice(0, RANGE_ROWS));
</script>

{#snippet toggle(/** @type {import('../lib/species-region.js').RangeList} */ list)}
  {#if list.rows.length > RANGE_ROWS}
    <button type="button" class="bc-species-range--toggle" aria-expanded={!!open[list.kind]} onclick={() => (open = { ...open, [list.kind]: !open[list.kind] })}>{open[list.kind] ? t('species.rangeLess') : moreOf(list)}</button>
  {/if}
{/snippet}

{#if lists.length}
  <section class="bc-species-range bc-species-range--{look}" class:bc-species-range--ios={iosLook} class:bc-species-range--flush={flush} aria-label={t('species.range')}>
    {#if iosLook}
      {#each lists as list (list.kind)}
        <p class="bc-species-range--header">{titleOf(list)}</p>
        <div class="bc-species-range--group" data-kind={list.kind}>
          {#each shown(list) as row, i (i)}
            <div class="bc-species-range--row">{row.name}{#if row.here}<span class="bc-species-range--pill">{t('species.rangeHere')}</span>{/if}</div>
          {/each}
          {@render toggle(list)}
        </div>
        <p class="bc-species-range--credit">{creditOf(list)}</p>
      {/each}
    {:else}
      <div class="bc-species-range--title"><Icon name="globeThin" size={20} weight={1.8} />{t('species.range')}</div>
      <div class="bc-species-range--card">
        {#each lists as list (list.kind)}
          <div class="bc-species-range--list" data-kind={list.kind}>
            <div class="bc-species-range--name">{titleOf(list)}</div>
            {#each shown(list) as row, i (i)}
              <div class="bc-species-range--row"><span class="bc-species-range--text">{row.name}{#if row.here}<span class="bc-species-range--pill">{t('species.rangeHere')}</span>{/if}</span></div>
            {/each}
            {@render toggle(list)}
            <div class="bc-species-range--credit">{creditOf(list)}</div>
          </div>
        {/each}
      </div>
    {/if}
  </section>
{/if}

<style>
  @layer bc.components {
    /* ---- Android, tablets and the computer (faune-ajouter-fiche-android, bureau-faune-ajouter-fiche) ---- */
    .bc-species-range {
      margin: 20px 24px 0;
      color: var(--bc-text);
    }

    .bc-species-range--page {
      margin: 20px 16px 0;
    }

    /* A dialog's sheet scrolled to the end keeps 20 px under the card (*-fiche-defilee). */
    .bc-species-range--dialog {
      padding-bottom: 20px;
    }

    .bc-species-range--title {
      margin: 0 4px 8px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-species-accent);
    }

    .bc-species-range--card {
      padding: 12px 16px 14px;
      border-radius: 16px;
      background: var(--bc-surface);
    }

    .bc-species-range--list + .bc-species-range--list {
      margin-top: 16px;
    }

    .bc-species-range--name {
      margin-bottom: 2px;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-species-range--row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 0;
      border-top: 1px solid var(--bc-species-range-line);
    }

    .bc-species-range--text {
      flex: 1;
      min-width: 0;
      font-size: 15px;
      line-height: 20px;
    }

    .bc-species-range--pill {
      margin-left: 4px;
      height: 20px;
      padding: 0 8px;
      border-radius: 10px;
      background: var(--bc-species-range-pill);
      color: var(--bc-on-species-range-pill);
      font-size: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      vertical-align: 1px;
    }

    .bc-species-range--toggle {
      display: block;
      width: auto;
      text-align: start;
      margin-top: 2px;
      padding: 8px 0;
      border: 0;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-species-range--credit {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-species-range-credit);
    }

    /* ---- iPhone and iPad (ios-faune-ajouter-fiche, tablette-faune-ajouter-fiche-defilee): grouped lists ---- */
    .bc-species-range--ios {
      --bc-species-range-inset: 16px;
      --bc-species-range-label: 32px;

      margin: 0;
      padding-bottom: 20px;

      & .bc-species-range--header {
        margin: 20px var(--bc-species-range-label) 6px;
        font-size: 13px;
        line-height: 18px;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-range--group {
        margin: 0 var(--bc-species-range-inset);
        border-radius: 12px;
        overflow: hidden;
        background: var(--bc-surface);
      }

      & .bc-species-range--row {
        margin-left: 16px;
        padding: 11px 16px 11px 0;
        border-top: none;
        border-bottom: 0.5px solid var(--bc-separator);
        font-size: 17px;
        line-height: 22px;
        color: var(--bc-species-ios-ink);
      }

      /* The last row of a list without « Voir les … » has no line under it. */
      & .bc-species-range--row:last-child {
        border-bottom: none;
      }

      & .bc-species-range--pill {
        margin-left: 0;
        height: 22px;
        border-radius: 11px;
        background: var(--bc-species-range-ios-pill);
        font-size: 13px;
        vertical-align: baseline;
      }

      & .bc-species-range--toggle {
        display: block;
        width: 100%;
        margin: 0;
        padding: 11px 16px;
        font-size: 17px;
        line-height: 22px;
        font-weight: 400;
        text-align: start;
      }

      & .bc-species-range--credit {
        margin: 6px var(--bc-species-range-label) 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }
    }

    .bc-species-range.bc-species-range--flush {
      --bc-species-range-inset: 0px;
      --bc-species-range-label: 16px;

      margin: 0;
    }

    .bc-species-range--ios-pad {
      --bc-species-range-inset: 20px;
      --bc-species-range-label: 36px;
    }
  }
</style>
