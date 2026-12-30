<script>
  // @ts-check
  // A species' page (tasks 2026-12-22-653 and 2026-12-23-661, Benthic+; android-tablette-profil-especes-paysage,
  // android-tablette-profil-especes-onglets-*, profil-espece-android): the photo with its credit (author, licence, source, and the
  // source of the name), « Vos photos » (the diver's photos of it), the names, the number of dives, the first and last time, then two
  // folder tabs: « Description » (the lead of its Wikipedia article, with the attribution; open first) and « Plongées » with its count
  // (the 5 most recent dives with their notes; with more, « Les 5 plus récentes » and « Voir les N plongées dans le carnet », the
  // logbook filtered by the species). A species with no article has no tabs: only its dives. A row opens the dive.
  // On a phone (profil-espece-android, ios-profil-espece) the picture spans the top of a card that holds the names, the credit and
  // the three figures; « Vos photos » and the tabs follow. The iPhone takes the iOS type: bold titles, an uppercase header, the
  // chevron and inset separators of an iOS list.
  // Task 2026-12-26-678: « Répartition » at the bottom (SpeciesRange.svelte), with no « ce site » (no dive here); none for a species
  // shown by its genus's or family's name, nor for one of the diver's own.
  // Task 2026-12-30-692: online, the rest of the Wikipedia article follows the summary in « Description », asked from the Benthic
  // server when the page opens (or when the network comes back) and held in this page's memory only, never on disk.
  // Task 2026-12-30-694: on an Android tablet the header follows the width of the species column, not of the device (a container
  // query): under 600 px the picture spans the top of a card that holds the names, the credit and the figures
  // (android-tablette-profil-especes-paysage); from 600 px the picture and the texts sit side by side in one card
  // (android-tablette-profil-especes-paysage-entete-b).
  // Task 2026-12-30-695: the photo at the top opens full screen (SpeciesPhotoViewer.svelte), followed by the diver's photos;
  // a « Vos photos » thumbnail opens the same series at that photo.
  import Icon from './Icon.svelte';
  import GearIcon from './GearIcon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesDescription from './SpeciesDescription.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesRange from './SpeciesRange.svelte';
  import SpeciesPhotoViewer from './SpeciesPhotoViewer.svelte';
  import { t, currentLocale, currentLanguage } from '../lib/i18n.js';
  import { dateFormatOf, formatNumber } from '../lib/format.js';
  import { creditLine, firstAndLast, groupNameLine, recentDives, speciesTabs } from '../lib/species.js';
  import { ios, desktopApp, phoneDevice } from '../lib/layout.svelte.js';
  import { diveParamOf } from '../lib/dive-id.js';
  import { filterLogbookBySpecies, speciesArticle, speciesDescription } from '../lib/species.svelte.js';
  import { articleView } from '../lib/species-article.js';
  import { connection } from '../lib/online.svelte.js';
  import { chooseSection } from '../lib/navigation.svelte.js';
  import { speciesLook } from '../lib/species-look.js';

  /** @type {{ summary: import('../lib/species.js').SpeciesSummary, f7router: any }} */
  let { summary, f7router } = $props();

  const credit = $derived(creditLine(summary.photo, summary.speciesId, { photo: (v) => t('species.creditPhoto', { v }), name: (v) => t('species.creditName', { v }) }));
  const times = $derived(firstAndLast(summary, currentLocale()));
  const recent = $derived(recentDives(summary));
  // A name that is its genus's or family's (task 2026-12-24-668): « Pas de nom en français pour cette espèce ; Sébaste est le nom de son genre. »
  const groupLine = $derived(groupNameLine(summary, currentLanguage(), (source, params) => t(`species.groupNameLine.${source}`, params)));

  const look = $derived(speciesLook());
  const iosPhone = $derived(look === 'ios-phone');
  /** The phone's card: the picture across its top. */
  const hero = $derived(look === 'page' || iosPhone);
  /** The iPad's picture (tablette-profil-especes): 420 by 260. */
  const pad = $derived(look === 'ios-pad');
  /** The Android tablet's header, sized by its column (task 2026-12-30-694). */
  const androidPad = $derived(look === 'dialog' && !desktopApp);
  let heroWidth = $state(0);

  /** @type {SpeciesPhotoViewer|undefined} */
  let photoViewer = $state();
  /** The top picture opens the series: the catalogue's photo, else the diver's first; a drawing opens nothing. */
  const openTop = $derived(summary.photo || summary.ownPhotos.length ? () => photoViewer?.open(summary.photo ? null : summary.ownPhotos[0].hash) : null);

  /** undefined while it is read, null without an article. @type {import('../lib/species.js').SpeciesDescription|null|undefined} */
  let description = $state(undefined);
  /** @type {'description'|'dives'} */
  let tab = $state('description');
  const tabs = $derived(description === undefined ? [] : speciesTabs(description));

  /**
   * The whole article, in memory while the page is open (task 2026-12-30-692).
   * @type {{ id: string, status: 'idle'|'loading'|'ready'|'failed', article: import('../lib/species-article.js').SpeciesArticle|null }}
   */
  let whole = $state({ id: '', status: 'idle', article: null });
  const view = $derived(articleView({ online: connection.online, status: whole.status, article: whole.article }));

  // Another species: its description, and « Description » open again.
  $effect(() => {
    const id = summary.speciesId;
    description = undefined;
    tab = 'description';
    whole = { id, status: 'idle', article: null };
    speciesDescription(id).then((d) => {
      if (summary.speciesId === id) description = d;
    });
  });

  /** Asks the server for the whole article. */
  function loadArticle() {
    const id = whole.id;
    whole = { id, status: 'loading', article: null };
    speciesArticle(id).then(
      (article) => {
        if (whole.id === id) whole = { id, status: 'ready', article };
      },
      () => {
        if (whole.id === id) whole = { id, status: 'failed', article: null };
      },
    );
  }

  // Online with a summary shown: the rest of the article, once. Offline, an article not read yet is asked again when the network
  // comes back (a failure while offline is the network's).
  $effect(() => {
    if (!description) return;
    if (connection.online && whole.status === 'idle') loadArticle();
    else if (!connection.online && (whole.status === 'loading' || whole.status === 'failed')) whole = { ...whole, status: 'idle' };
  });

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

{#snippet names()}
  <h2 class="bc-species-page--name" class:bc-species-page--name-title={look !== 'dialog'}>{summary.name}<SpeciesNameTag source={summary.nameSource} large={phoneDevice && !ios} /></h2>
  <div class="bc-species-page--sci">{summary.scientificName || (summary.own ? t('species.addedByYou') : '')}</div>
  {#if groupLine}<p class="bc-species-page--group-line">{groupLine}</p>{/if}
{/snippet}

{#snippet figures()}
  <div class="bc-species-page--figures">
    <div class="bc-species-page--figure"><span class="bc-species-page--value">{formatNumber(summary.count, 0)}</span><span class="bc-species-page--label">{t('species.divesWord', { n: summary.count })}</span></div>
    <div class="bc-species-page--figure"><span class="bc-species-page--value">{times.first}</span><span class="bc-species-page--label">{t('species.firstTime')}</span></div>
    <div class="bc-species-page--figure"><span class="bc-species-page--value">{times.last}</span><span class="bc-species-page--label">{t('species.lastTime')}</span></div>
  </div>
{/snippet}

{#snippet photos()}
  {#if summary.ownPhotos.length}
    <p class="bc-species-page--heading">{t('species.yourPhotos')}</p>
    <div class="bc-species-page--photos">
      {#each summary.ownPhotos as p (p.hash)}
        <SpeciesThumb speciesId={summary.speciesId} own={p} drawing={summary.drawing} size={hero ? 76 : 72} radius={iosPhone ? 10 : 12} onopen={() => photoViewer?.open(p.hash)} />
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet page()}
<div class="bc-species-page" class:bc-species-page--phone={hero} class:bc-species-page--ios={iosPhone}>
  {#if hero}
    <div class="bc-species-page--hero" bind:clientWidth={heroWidth}>
      <SpeciesThumb speciesId={summary.speciesId} photo={summary.photo} own={summary.photo ? null : (summary.ownPhotos[0] ?? null)} drawing={summary.drawing} size={heroWidth || 358} height={iosPhone ? 210 : 220} radius={0} full badge={false} onopen={openTop} class="bc-species-page--photo" />
      <div class="bc-species-page--hero-body">
        {@render names()}
        {#if credit}<p class="bc-species-page--credit">{credit}</p>{/if}
        {@render figures()}
      </div>
    </div>
    {@render photos()}
  {:else if androidPad}
    <div class="bc-species-page--top">
      <div class="bc-species-page--header">
        <SpeciesThumb speciesId={summary.speciesId} photo={summary.photo} own={summary.photo ? null : (summary.ownPhotos[0] ?? null)} drawing={summary.drawing} drawn={150} full fluid badge={false} onopen={openTop} class="bc-species-page--photo" />
        <div class="bc-species-page--header-body">
          {@render names()}
          {#if credit}<p class="bc-species-page--credit">{credit}</p>{/if}
          {@render figures()}
        </div>
      </div>
      {@render photos()}
    </div>
  {:else}
    <div class="bc-species-page--media" class:bc-species-page--media-pad={pad}>
      <SpeciesThumb speciesId={summary.speciesId} photo={summary.photo} own={summary.photo ? null : (summary.ownPhotos[0] ?? null)} drawing={summary.drawing} size={pad ? 420 : 456} height={pad ? 260 : 282} radius={24} full badge={false} onopen={openTop} class="bc-species-page--photo" />
      {#if credit}<p class="bc-species-page--credit">{credit}</p>{/if}
      {@render photos()}
    </div>
  {/if}
  <div class="bc-species-page--about">
    {#if !hero && !androidPad}
      {@render names()}
      {@render figures()}
    {/if}
    {#if tabs.length}
      <div class="bc-species-page--tabs" role="tablist">
        {#each tabs as k, i (k)}
          {@const on = tab === k}
          <button
            type="button"
            role="tab"
            id="bc-species-tab-{k}"
            aria-selected={on}
            aria-controls="bc-species-panel"
            data-tab={k}
            class="bc-species-page--tab"
            class:bc-species-page--tab-on={on}
            class:bc-species-page--tab-before={!on && tabs.indexOf(tab) > i}
            class:bc-species-page--tab-after={!on && tabs.indexOf(tab) < i}
            onclick={() => (tab = k)}
          >
            {#if on && i > 0}<span class="bc-species-page--flare bc-species-page--flare-left" aria-hidden="true"></span>{/if}
            {#if k === 'description'}
              <Icon name="menuBook" size={20} />{t('species.description')}
            {:else}
              <GearIcon type="diver" size={22} />{t('species.dives')}<span class="bc-species-page--count">{formatNumber(summary.count, 0)}</span>
            {/if}
            {#if on}<span class="bc-species-page--flare bc-species-page--flare-right" aria-hidden="true"></span>{/if}
          </button>
        {/each}
      </div>
    {:else if description === null}
      <p class="bc-species-page--heading bc-species-page--dives-title">{t('species.dives')}</p>
    {/if}
    {#if description !== undefined}
      <div id="bc-species-panel" role={tabs.length ? 'tabpanel' : undefined} aria-labelledby={tabs.length ? `bc-species-tab-${tab}` : undefined}>
        {#if description && tab === 'description'}
          <div class="bc-species-page--card bc-species-page--card-joined bc-species-page--about-card">
            <SpeciesDescription {description} {view} article={whole.article} onretry={loadArticle} />
          </div>
        {:else}
          <div class="bc-species-page--card bc-species-page--dives">
            {#if recent.titled}<p class="bc-species-page--recent">{t('species.recentDives', { n: recent.dives.length })}</p>{/if}
            {#each recent.dives as d (d.diveId)}
              <button type="button" class="bc-species-page--dive" onclick={() => openDive(d)}>
                <span class="bc-species-page--dive-texts">
                  <span class="bc-species-page--dive-site">{d.dive.site || t('dive.siteNotSet')}</span>
                  <span class="bc-species-page--dive-line">{[d.dive.number ? t('detail.number', { number: formatNumber(d.dive.number, 0) }) : '', dayOf(d.dive.date)].filter(Boolean).join(' · ')}</span>
                  {#if d.observation.notes}<span class="bc-species-page--dive-note">{d.observation.notes}</span>{/if}
                </span>
                {#if iosPhone}<Icon name="chevronLine" size={12} weight={2} />{:else}<Icon name="chevronThin" size={20} weight={2} />{/if}
              </button>
            {/each}
          </div>
          {#if recent.link}
            <button type="button" class="bc-species-page--logbook" onclick={showInLogbook}>{t('species.seeDivesInLogbook', { n: recent.total })}<Icon name="arrowForwardLine" size={18} weight={2} /></button>
          {/if}
        {/if}
      </div>
    {/if}
    {#if !summary.own && !summary.nameSource}<SpeciesRange speciesId={summary.speciesId} flush />{/if}
  </div>
</div>
{/snippet}

{#if androidPad}
  <div class="bc-species-page--column">{@render page()}</div>
{:else}
  {@render page()}
{/if}

<SpeciesPhotoViewer bind:this={photoViewer} {summary} />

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

    .bc-species-page--media-pad {
      max-width: 420px;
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

    /* Phones and iPad (profil-espece*-android, ios-profil-espece*, tablette-profil-especes-*): the name in the title font. */
    .bc-species-page--name-title {
      font-family: var(--bc-title-font);
    }

    .bc-species-page--sci {
      font-size: 17px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-page--group-line {
      margin: 6px 0 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text);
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

    .bc-species-page--tabs {
      margin-top: 20px;
      display: flex;
      align-items: flex-end;
      gap: 6px;
    }

    /* The tab set back: lower, sand-coloured. */
    .bc-species-page--tab {
      width: auto;
      position: relative;
      height: 42px;
      padding: 0 18px;
      border: none;
      border-radius: 14px 14px 0 0;
      background: var(--bc-species-tab-off);
      color: var(--bc-text-2);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 8px;

      & :global(.bc-icon),
      & :global(.bc-gear-icon) {
        flex: none;
      }

      & :global(.bc-gear-icon) {
        stroke-width: 1.8;
      }
    }

    .bc-species-page--tab-before {
      margin-right: 10px;
    }

    .bc-species-page--tab-after {
      margin-left: 10px;
    }

    /* The open tab: a white card joined to the content below, its foot curving into it. */
    .bc-species-page--tab-on {
      height: 50px;
      padding: 0 22px;
      border-radius: 16px 16px 0 0;
      background: var(--bc-surface);
      color: var(--bc-species-accent);
      font-weight: 600;
    }

    .bc-species-page--flare {
      position: absolute;
      bottom: 0;
      width: 16px;
      height: 16px;
    }

    .bc-species-page--flare-left {
      left: -16px;
      background: radial-gradient(circle at 0 0, transparent 15.5px, var(--bc-surface) 16px);
    }

    .bc-species-page--flare-right {
      right: -16px;
      background: radial-gradient(circle at 100% 0, transparent 15.5px, var(--bc-surface) 16px);
    }

    .bc-species-page--count {
      min-width: 22px;
      height: 20px;
      padding: 0 6px;
      box-sizing: border-box;
      border-radius: 10px;
      background: var(--bc-species-count-off);
      color: var(--bc-text-2);
      font-size: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;

      .bc-species-page--tab-on & {
        background: var(--bc-species-chip-on);
        color: var(--bc-on-species-chip-on);
      }
    }

    .bc-species-page--card {
      border-radius: 16px;
      background: var(--bc-surface);
    }

    /* Under the first tab, open: its corner is the tab's. */
    .bc-species-page--card-joined {
      border-top-left-radius: 0;
    }

    .bc-species-page--about-card {
      padding: 18px 20px 14px;
    }

    .bc-species-page--dives-title {
      margin-top: 20px;
    }

    .bc-species-page--dives {
      overflow: hidden;
      padding-bottom: 6px;
    }

    .bc-species-page--recent {
      margin: 0;
      padding: 14px 16px 4px;
      font-size: 13px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    /* « Voir les N plongées dans le carnet → ». */
    .bc-species-page--logbook {
      width: auto;
      margin: 10px 4px 0;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 6px;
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
        border-top: 1px solid var(--bc-species-divider);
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
    /* Phones (profil-espece-android, ios-profil-espece): the picture across a white card that holds the names, the credit and
       the figures; « Vos photos » under it; the tabs a little wider than the card. */
    .bc-species-page--phone {
      padding: 0 0 24px;
      gap: 0;

      /* The mock-ups' 8 px (16 px on iOS) above the tabs collapses into their 20 px. */
      & .bc-species-page--about {
        margin: 0 12px;
      }

      & .bc-species-page--tabs {
        margin-top: 20px;
      }

      & .bc-species-page--heading {
        margin: 16px 20px 8px;
        line-height: 20px;
      }

      & .bc-species-page--photos {
        margin: 0 16px;
        flex-wrap: nowrap;
        overflow-x: auto;
      }

      & .bc-species-page--dives {
        padding-bottom: 4px;
      }

      & .bc-species-page--dive {
        padding: 12px 16px;
        color: var(--bc-text-2);

        & .bc-species-page--dive-texts {
          color: var(--bc-text);
        }
      }

      & .bc-species-page--dive-line {
        line-height: 18px;
      }

      & .bc-species-page--dive-note {
        line-height: 20px;
      }

      & .bc-species-page--logbook {
        margin-top: 12px;
      }
    }

    .bc-species-page--hero {
      margin: 0 16px;
      border-radius: 24px;
      overflow: hidden;
      background: var(--bc-surface);

      & :global(.bc-species-page--photo) {
        display: flex;
      }
    }

    .bc-species-page--hero-body {
      padding: 14px 16px 16px;

      & .bc-species-page--name {
        font-size: 26px;
        line-height: 32px;
      }

      & .bc-species-page--sci {
        font-size: 16px;
        line-height: 22px;
      }

      & .bc-species-page--credit {
        margin: 6px 0 0;
      }
    }

    /* Android tablet (task 2026-12-30-694): the species column is the container its header reads. */
    .bc-species-page--column {
      container: bc-species-column / inline-size;
    }

    /* A column under 600 px (android-tablette-profil-especes-paysage): the picture, 16:9 and at most 320 px high, across the top
       of a card that holds the names, the credit and the figures. */
    .bc-species-page--header {
      border-radius: 24px;
      overflow: hidden;
      background: var(--bc-surface);

      & :global(.bc-species-page--photo) {
        width: 100%;
        max-height: 320px;
        aspect-ratio: 16 / 9;
        border-radius: 0;
      }
    }

    .bc-species-page--header-body {
      padding: 14px 18px 16px;

      & .bc-species-page--credit {
        margin: 6px 0 0;
      }
    }

    /* A column of 600 px and more (android-tablette-profil-especes-paysage-entete-b): the picture, 4:3 and half the card, on the
       left; the names at the top on the right, the figures level with the foot of the picture, then the credit. */
    @container bc-species-column (min-width: 600px) {
      .bc-species-page--header {
        padding: 16px;
        display: flex;
        gap: 20px;

        & :global(.bc-species-page--photo) {
          align-self: flex-start;
          width: 50%;
          max-width: 520px;
          max-height: none;
          aspect-ratio: 4 / 3;
          border-radius: 16px;
        }

        & :global(.bc-species-thumb--drawing) {
          width: 140px;
          height: 140px;
        }
      }

      .bc-species-page--header-body {
        flex: 1;
        min-width: 0;
        padding: 0;
        display: flex;
        flex-direction: column;

        & .bc-species-page--figures {
          order: 1;
          margin-top: auto;
          padding-top: 14px;
        }

        & .bc-species-page--credit {
          order: 2;
        }
      }
    }

    /* iPhone (ios-profil-espece): a 12 px card, bold names and figures, the iOS grey, an uppercase header, iOS list rows. */
    .bc-species-page--ios {
      color: var(--bc-species-ios-ink);

      & .bc-species-page--hero {
        margin-top: 4px;
        border-radius: 12px;
      }

      & .bc-species-page--hero-body {
        padding: 12px 16px 14px;

        & .bc-species-page--name {
          font-size: 28px;
          line-height: 34px;
          font-weight: 700;
        }

        & .bc-species-page--sci {
          font-size: 17px;
          line-height: normal;
        }
      }

      & .bc-species-page--sci,
      & .bc-species-page--credit,
      & .bc-species-page--label {
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-page--figures {
        margin-top: 12px;
      }

      & .bc-species-page--value {
        font-weight: 700;
      }

      & .bc-species-page--heading {
        margin: 20px 32px 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        color: var(--bc-species-ios-secondary);
        text-transform: uppercase;
        letter-spacing: 0.02em;
      }

      & .bc-species-page--about {
        margin: 0 16px;
      }

      & .bc-species-page--dive {
        position: relative;
        padding: 10px 16px;
        color: var(--bc-species-ios-search-icon);

        & + .bc-species-page--dive {
          border-top: none;
        }

        /* The inset separator of an iOS list. */
        & + .bc-species-page--dive::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-species-ios-row-line);
        }

        & .bc-species-page--dive-texts {
          color: var(--bc-species-ios-ink);
        }
      }

      & .bc-species-page--dive-site {
        font-size: 17px;
        font-weight: 400;
      }

      & .bc-species-page--dive-line {
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-page--dive-note {
        font-size: 15px;
      }
    }
  }
</style>
