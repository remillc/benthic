<script>
  // @ts-check
  // « Photos et vidéos » of the dive detail, for a Benthic+ account (task 2026-11-23-359; no mock-up in the repository: built from the
  // task's text): a row of 76 dp square thumbnails that scrolls sideways (photos, then videos with a play disc and their length at
  // the bottom right), a dashed « Ajouter » tile, then under the row the green cloud line « 3 photos et 1 vidéo, sur tous vos
  // appareils » and « Tout voir », which opens the dive's gallery. The free version and the demo logbook never get this component.
  import Icon from './Icon.svelte';
  import DiveGallery from './DiveGallery.svelte';
  import MediaViewer from './MediaViewer.svelte';
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';
  import { ios, layout } from '../lib/layout.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmActionSheet } from '../lib/dialogs.js';
  import { addDiveMedia, loadDiveMedia, mediaState, openOriginal, removeDiveMedia, runMediaSync, setSitePhoto } from '../lib/dive-media.svelte.js';
  import { shareMedia } from '../lib/media-share.js';
  import { countsOf, depthAtOffset, durationText, offsetInDive } from '../lib/dive-media.js';
  import { countsText } from '../lib/dive-media-text.js';
  import { formatDate, formatDepth } from '../lib/format.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * `dive`: what the gallery says of the dive (its number, site and date, its profile for the depth under each picture) and
   * `prefs` the units.
   * @type {{ diveId: string, readOnly?: boolean, dive?: { number?: number, site?: string, date: string, samples?: any, siteCoordinates?: { latUdeg: number, lonUdeg: number }|null }, prefs?: any }}
   */
  let { diveId, readOnly = false, dive = undefined, prefs = undefined } = $props();

  /** @type {import('../lib/dive-media.svelte.js').DiveMediaItem[]} */
  let items = $state([]);
  let adding = $state(false);
  let gallery = $state(false);
  /** The picture the viewer shows, or none. @type {number|null} */
  let viewer = $state(null);
  /** What a confirmation is about: the hashes to take off the dive. @type {string[]|null} */
  let removing = $state(null);
  /** @type {HTMLInputElement|undefined} */
  let input = $state();

  $effect(() => {
    // Read again when a sync or a download changed something.
    void mediaState.rev;
    const id = diveId;
    let current = true;
    loadDiveMedia(id).then((list) => {
      if (current) items = list;
    }, () => {});
    return () => {
      current = false;
    };
  });

  // The transfers wait for a quiet moment; opening a dive is one.
  $effect(() => {
    void diveId;
    runMediaSync();
  });

  const counts = $derived(countsOf(items));
  const summary = $derived.by(() => {
    if (!items.length) return t('detail.mediaEmpty');
    const photos = counts.photos ? t('detail.mediaPhotos', { n: counts.photos }) : '';
    const videos = counts.videos ? t('detail.mediaVideos', { n: counts.videos }) : '';
    return t('detail.mediaSynced', { counts: photos && videos ? t('detail.mediaBoth', { photos, videos }) : photos || videos });
  });
  /** iPad (tablette-plongee-notes-faune): an iOS grouped section, its uppercase header with « B+ », the thumbnails, then a
   * « 3 photos et 1 vidéo » row that opens the gallery, and « Sur tous vos appareils. » under the group. */
  const iosPad = $derived(speciesLook() === 'ios-pad');
  /** A phone's dive detail (task 2026-12-25-674): a card with its icon and title. */
  const phone = $derived(layout.phone && !layout.desktop);
  const countsLine = $derived.by(() => {
    if (!items.length) return t('detail.mediaNone');
    const photos = counts.photos ? t('detail.mediaPhotos', { n: counts.photos }) : '';
    const videos = counts.videos ? t('detail.mediaVideos', { n: counts.videos }) : '';
    return photos && videos ? t('detail.mediaBoth', { photos, videos }) : photos || videos;
  });
  // The row follows the order of the dive (time taken), as the gallery does.
  const ordered = $derived(items);

  const title = $derived(t('detail.mediaGallery'));
  const subtitle = $derived(
    dive ? (dive.number ? t('detail.mediaDiveLine', { number: dive.number, site: dive.site || t('dive.siteNotSet'), date: formatDate(dive.date) }) : t('detail.mediaDiveLineNoNumber', { site: dive.site || t('dive.siteNotSet'), date: formatDate(dive.date) })) : '',
  );

  /** The depth of the profile when the picture was taken (its offset in the dive); nothing when it falls outside the dive. @param {import('../lib/dive-media.svelte.js').DiveMediaItem} item */
  function depthOf(item) {
    if (!dive?.samples || !prefs) return '';
    const offset = offsetInDive(item.takenAt, dive.date);
    const mm = offset === null ? null : depthAtOffset(dive.samples, offset);
    return mm === null ? '' : formatDepth(mm, prefs);
  }

  /** @param {string[]} hashes */
  const picked = (hashes) => items.filter((i) => hashes.includes(i.hash));

  /** @param {string[]} hashes */
  function askRemove(hashes) {
    if (readOnly || !hashes.length) return;
    if (ios && !layout.desktop) {
      const chosen = picked(hashes);
      confirmActionSheet({
        text: t('detail.mediaRemoveTextIos', { n: chosen.length }),
        action: t('detail.mediaRemoveAction', { counts: countsText(chosen) }),
        onConfirm: () => doRemove(hashes),
      });
    } else removing = hashes;
  }

  /** @param {string[]} hashes */
  async function doRemove(hashes) {
    removing = null;
    try {
      await removeDiveMedia(diveId, hashes);
    } catch (e) {
      console.error('Removing photos and videos', e);
      showSnackbar(t('detail.mediaRemoveFailed'));
    }
  }

  /** @param {string[]} hashes */
  async function share(hashes) {
    try {
      await shareMedia(picked(hashes), openOriginal);
    } catch (e) {
      const message = String(/** @type {any} */ (e)?.message);
      if (/cancel|abort|dismiss/i.test(message)) return;
      console.error('Sharing photos and videos', e);
      showSnackbar(message === 'NOT_ON_SERVER' ? t('detail.mediaNotOnServer') : message === 'OFFLINE' ? t('detail.mediaOffline') : t('detail.mediaShareFailed'));
    }
  }

  /** @param {import('../lib/dive-media.svelte.js').DiveMediaItem} item */
  async function replaceSitePhoto(item) {
    const c = dive?.siteCoordinates;
    const key = c ? c.latUdeg + ',' + c.lonUdeg : 'name:' + (dive?.site ?? '');
    try {
      await setSitePhoto(key, item);
      showSnackbar(t('detail.mediaSitePhotoSet'));
    } catch (e) {
      console.error('Site photo', e);
      showSnackbar(t('detail.mediaAddFailed'));
    }
  }

  /** @param {Event} event */
  async function chosen(event) {
    const target = /** @type {HTMLInputElement} */ (event.currentTarget);
    const files = [...(target.files ?? [])];
    target.value = '';
    if (!files.length) return;
    adding = true;
    try {
      await addDiveMedia(diveId, files);
    } catch (e) {
      console.error('Adding photos and videos', e);
      showSnackbar(t('detail.mediaAddFailed'));
    } finally {
      adding = false;
    }
  }

  /** @param {import('../lib/dive-media.svelte.js').DiveMediaItem} item @param {number} index */
  const labelOf = (item, index) =>
    item.kind === 'video' ? t('detail.mediaVideoLabel', { n: index + 1, duration: durationText(item.durationMs ?? 0) }) : t('detail.mediaPhotoLabel', { n: index + 1 });
</script>

<section class="bc-dive-media" class:bc-dive-media--ios-pad={iosPad} class:bc-dive-media--phone={phone} aria-labelledby={phone ? `bc-dive-media-title-${diveId}` : undefined}>
  {#if phone}
    <!-- Phones (detail3-android-notes, detail3-ios-notes; task 2026-12-25-674): the title and its icon inside the card. -->
  {:else if iosPad}
    <h2 class="bc-dive-media--title">
      <svg class="bc-dive-media--title-icon" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2" /><circle cx="12" cy="13" r="3.5" /><path d="M8 6l2-3h4l2 3" /></svg>{t('detail.photos')}<span class="bc-dive-media--plus" title={t('benthicPlus.chipName')}>B+</span>
    </h2>
  {:else}
    <h2 class="bc-dive-media--title">{t('detail.photos')}</h2>
  {/if}
  <div class="bc-dive-media--card">
    {#if phone}
      <div class="bc-dive-media--head">
        <span class="bc-dive-media--icon" aria-hidden="true"><Icon name="mediaFrame" size={22} /></span>
        <h3 class="bc-dive-media--heading" id="bc-dive-media-title-{diveId}">{t('detail.photos')}</h3>
      </div>
    {/if}
    <div class="bc-dive-media--row" role="list">
      {#each ordered as item, index (item.hash)}
        <button type="button" class="bc-dive-media--tile" role="listitem" aria-label={labelOf(item, index)} onclick={() => (viewer = index)}>
          {#if item.thumbSrc}
            <img class="bc-dive-media--image" src={item.thumbSrc} alt="" loading="lazy" />
          {:else}
            <span class="bc-dive-media--placeholder" aria-hidden="true"><Icon name="image" size={24} weight={2} /></span>
          {/if}
          {#if item.kind === 'video'}
            <span class="bc-dive-media--play" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            </span>
            {#if item.durationMs}<span class="bc-dive-media--duration">{durationText(item.durationMs)}</span>{/if}
          {/if}
        </button>
      {/each}
      {#if !readOnly}
        <button type="button" class="bc-dive-media--add" role="listitem" aria-label={t('detail.mediaAddLabel')} disabled={adding} onclick={() => input?.click()}>
          <Icon name="plus" size={22} weight={2} />
          <span>{t('detail.mediaAdd')}</span>
        </button>
      {/if}
    </div>
    <input bind:this={input} class="bc-dive-media--file" type="file" accept="image/*,video/*" multiple tabindex="-1" aria-hidden="true" onchange={chosen} />
    {#if iosPad}
      <button type="button" class="bc-dive-media--all-row" disabled={!items.length} onclick={() => (gallery = true)}>
        <span class="bc-dive-media--counts">{countsLine}</span>
        {#if items.length}
          <span class="bc-dive-media--all-label">{t('detail.mediaSeeAll')}</span>
          <svg class="bc-dive-media--chevron" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" /></svg>
        {/if}
      </button>
    {:else}
    <div class="bc-dive-media--line">
      <span class="bc-dive-media--cloud" aria-hidden="true"><Icon name="cloudCheck" size={20} weight={2} /></span>
      <span class="bc-dive-media--summary">
        {summary}
        {#if mediaState.quotaFull}<span class="bc-dive-media--note">{t('detail.mediaFull')}</span>
        {:else if mediaState.pending > 0}<span class="bc-dive-media--note">{t('detail.mediaPending', { n: mediaState.pending })}</span>{/if}
      </span>
      {#if items.length}
        <button type="button" class="bc-dive-media--all" onclick={() => (gallery = true)}>{t('detail.mediaSeeAll')}</button>
      {/if}
    </div>
    {/if}
  </div>
  {#if iosPad}
    <p class="bc-dive-media--foot">
      {#if mediaState.quotaFull}{t('detail.mediaFull')}
      {:else if mediaState.pending > 0}{t('detail.mediaEverywhere')} {t('detail.mediaPending', { n: mediaState.pending })}
      {:else}{t('detail.mediaEverywhere')}{/if}
    </p>
  {/if}
</section>

<DiveGallery open={gallery} {items} {title} {subtitle} {depthOf} {readOnly} {adding} onclose={() => (gallery = false)} onopen={(i) => (viewer = i)} onadd={() => input?.click()} onshare={share} onremove={askRemove} />

<MediaViewer open={viewer !== null} start={viewer ?? 0} {items} {readOnly} load={openOriginal} onclose={() => (viewer = null)} onshare={share} onremove={askRemove} onreplace={replaceSitePhoto} />

{#if removing}
  {@const chosen = picked(removing)}
  <Md3Dialog title={t('detail.mediaRemoveTitle', { counts: countsText(chosen) })} text={t('detail.mediaRemoveText', { n: chosen.length })} role="alertdialog" class="bc-dive-media-remove" oncancel={() => (removing = null)}>
    <span></span>
    {#snippet actions()}
      <button type="button" onclick={() => (removing = null)}>{t('dialog.cancel')}</button>
      <button type="button" class="bc-dive-media-remove--confirm" onclick={() => removing && doRemove(removing)}>{t('detail.mediaRemove')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    .bc-dive-media {
      margin: 22px 16px 0;
    }

    .bc-dive-media--title {
      margin: 0 0 8px;
      font-family: var(--bc-title-font);
      font-size: 14px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    .bc-dive-media--card {
      border-radius: 16px;
      background: var(--bc-surface);
      color: var(--bc-text);
      padding: 12px 0 8px;
      overflow: hidden;
    }

    /* Phones: a card like the others of the panel (16 px inside, the 40 px icon circle, the 16 px title). */
    .bc-dive-media--phone {
      margin: 12px 16px 0;

      & .bc-dive-media--card {
        padding: 16px 0 8px;
      }

      & .bc-dive-media--row {
        padding: 12px 16px 4px;
      }
    }

    .bc-dive-media--head {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
      padding: 0 16px;
    }

    .bc-dive-media--icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: var(--bc-secondary-container);
      color: var(--bc-on-table-selected);
    }

    .bc-dive-media--heading {
      flex: 1;
      margin: 0;
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-dive-media--row {
      display: flex;
      gap: 8px;
      padding: 0 12px 4px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .bc-dive-media--row::-webkit-scrollbar {
      display: none;
    }

    .bc-dive-media--tile,
    .bc-dive-media--add {
      position: relative;
      flex: none;
      box-sizing: border-box;
      width: 76px;
      height: 76px;
      border-radius: 12px;
      padding: 0;
      overflow: hidden;
    }

    .bc-dive-media--tile {
      border: 0;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
    }

    .bc-dive-media--image {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .bc-dive-media--placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
    }

    /* The play disc and the length are drawn over the picture: white on a dark disc, in both modes. */
    .bc-dive-media--play {
      position: absolute;
      top: 50%;
      left: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      margin: -14px 0 0 -14px;
      border-radius: 50%;
      background: rgb(0 0 0 / 55%);
      color: #fff;
    }

    .bc-dive-media--duration {
      position: absolute;
      right: 4px;
      bottom: 4px;
      padding: 1px 5px;
      border-radius: 6px;
      background: rgb(0 0 0 / 60%);
      color: #fff;
      font-size: 11px;
      line-height: 16px;
      font-variant-numeric: tabular-nums;
    }

    .bc-dive-media--add {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      border: 1.5px dashed var(--bc-outline);
      background: transparent;
      color: var(--bc-text-2);
      font-size: 12px;
      &:disabled {
        opacity: 0.5;
      }
    }

    .bc-dive-media--file {
      display: none;
    }

    :global(.bc-dive-media-remove .bc-md3-dialog--actions .bc-dive-media-remove--confirm) {
      color: var(--bc-media-danger);
    }

    .bc-dive-media--line {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 8px;
      padding: 8px 16px 4px;
      font-size: 14px;
      line-height: 20px;
    }

    .bc-dive-media--cloud {
      display: flex;
      color: var(--bc-release-ok);
    }

    .bc-dive-media--summary {
      min-width: 0;
      color: var(--bc-text);
    }

    .bc-dive-media--note {
      display: block;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-dive-media--all {
      width: auto;
      white-space: nowrap;
      padding: 4px 0 4px 8px;
      border: 0;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-weight: 500;
    }

    /* ---- iPad (tablette-plongee-notes-faune): an iOS grouped section, as « FAUNE ET FLORE » under it ---- */
    .bc-dive-media--ios-pad {
      margin-top: 28px;

      & .bc-dive-media--title {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0 16px 8px;
        font-family: inherit;
        font-size: 13px;
        line-height: 18px;
        font-weight: 600;
        color: var(--bc-species-accent);
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      & .bc-dive-media--title-icon {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      & .bc-dive-media--plus {
        margin-left: 4px;
        padding: 1px 6px;
        border-radius: 6px;
        background: var(--bc-species-plus-chip);
        color: var(--bc-species-accent);
        font-size: 11px;
        line-height: 16px;
        letter-spacing: 0;
      }

      & .bc-dive-media--card {
        border-radius: 12px;
        padding: 0;
      }

      & .bc-dive-media--row {
        gap: 6px;
        padding: 12px 12px 12px;
      }

      & .bc-dive-media--play {
        width: 32px;
        height: 32px;
        margin: -16px 0 0 -16px;
        background: rgb(0 0 0 / 45%);
      }

      & .bc-dive-media--duration {
        right: 6px;
        bottom: 4px;
        padding: 0;
        border-radius: 0;
        background: none;
        font-size: 13px;
        line-height: 18px;
        font-weight: 600;
        text-shadow: 0 1px 2px rgb(0 0 0 / 50%);
      }

      & .bc-dive-media--add {
        border: 1px dashed var(--bc-media-ipad-add-line);
        color: var(--bc-media-ipad-add);
        font-size: 13px;
        font-weight: 600;
      }
    }

    .bc-dive-media--all-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 48px;
      box-sizing: border-box;
      padding: 10px 16px;
      border: 0;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 17px;
      line-height: 22px;
      text-align: start;

      &::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        height: 0.5px;
        background: var(--bc-species-ios-row-line);
      }

      &:disabled {
        opacity: 1;
      }
    }

    .bc-dive-media--counts {
      flex: none;
    }

    .bc-dive-media--all-label {
      flex: 1;
      min-width: 0;
      text-align: right;
      color: var(--bc-species-ios-secondary);
    }

    .bc-dive-media--chevron {
      flex: none;
      fill: none;
      stroke: var(--bc-species-ios-chevron);
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-dive-media--foot {
      margin: 8px 16px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-species-ios-secondary);
    }
  }
</style>
