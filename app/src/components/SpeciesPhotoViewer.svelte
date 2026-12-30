<script>
  // @ts-check
  // A species' photo full screen, followed by the diver's photos of it (inbox task 2026-12-30-695; profil-espece-android-photo,
  // ios-profil-espece-photo, android-tablette-profil-espece-photo-paysage, tablette-profil-especes-photo,
  // bureau-profil-especes-photo). The platform's photo viewer (MediaViewer.svelte) with one series (lib/species.js
  // `speciesPhotoSeries`): the catalogue's photo first, without actions, with the names and the credit; then the diver's photos
  // in the order of « Vos photos », with the actions they have on their dive (share, remove from the dive, use as the site's
  // photo). `open(hash)` opens the series on the diver's photo `hash`, or on its first picture.
  import MediaViewer from './MediaViewer.svelte';
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';
  import { ios, layout } from '../lib/layout.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmActionSheet } from '../lib/dialogs.js';
  import { loadDiveMedia, mediaState, openOriginal, removeDiveMedia, setSitePhoto } from '../lib/dive-media.svelte.js';
  import { shareMedia } from '../lib/media-share.js';
  import { countsText } from '../lib/dive-media-text.js';
  import { photoCredit, seriesStart, speciesPhotoSeries } from '../lib/species.js';
  import { cataloguePhotoSrc } from '../lib/species.svelte.js';
  import { gear } from '../lib/inventory.svelte.js';
  import { loadDive } from '../lib/dive-preload.js';

  /** @typedef {import('../lib/dive-media.svelte.js').DiveMediaItem} DiveMediaItem */

  /** @type {{ summary: import('../lib/species.js').SpeciesSummary }} */
  let { summary } = $props();

  /** The diver's photos of the species, by hash, as their dives hold them. @type {Record<string, DiveMediaItem>} */
  let owned = $state({});
  /** The catalogue photo's thumbnail (the desktop's strip). */
  let leadThumb = $state('');
  /** The picture the viewer opens on, or none. @type {number|null} */
  let viewer = $state(null);
  /** The hashes a confirmation is about. @type {string[]|null} */
  let removing = $state(null);

  $effect(() => {
    void mediaState.rev;
    const wanted = new Set(summary.ownPhotos.map((p) => p.hash));
    const dives = [...new Set(summary.ownPhotos.map((p) => p.diveId))];
    let current = true;
    Promise.all(dives.map((d) => loadDiveMedia(d).catch(() => []))).then((lists) => {
      if (!current) return;
      /** @type {Record<string, DiveMediaItem>} */
      const map = {};
      for (const list of lists) for (const item of list) if (wanted.has(item.hash)) map[item.hash] = item;
      owned = map;
    });
    return () => {
      current = false;
    };
  });

  $effect(() => {
    const id = summary.speciesId;
    const photo = summary.photo;
    let current = true;
    leadThumb = '';
    if (photo)
      cataloguePhotoSrc(id, photo, 'thumb').then((src) => {
        if (current) leadThumb = src;
      });
    return () => {
      current = false;
    };
  });

  const leadHash = $derived(`species:${summary.speciesId}`);
  /** The series, without a photo its dive no longer holds. */
  const series = $derived(speciesPhotoSeries(summary).filter((p) => p.kind === 'species' || owned[p.photo.hash]));
  /** @type {DiveMediaItem[]} */
  const items = $derived(
    series.map((p) =>
      p.kind === 'species'
        ? { hash: leadHash, mime: 'image/jpeg', size: 0, takenAt: '', caption: '', thumb: '', kind: /** @type {const} */ ('photo'), thumbSrc: leadThumb, hasOriginal: true }
        : owned[p.photo.hash],
    ),
  );
  const species = $derived({
    name: summary.name,
    scientificName: summary.scientificName,
    credit: summary.photo ? photoCredit(summary.photo, (v) => t('species.creditPhoto', { v })) : '',
    lead: !!summary.photo,
  });

  /** Opens the series on the diver's photo `hash`, or on its first picture. @param {string|null} [hash] */
  export function open(hash = null) {
    if (!series.length) return;
    viewer = seriesStart(series, hash);
  }

  /** @param {DiveMediaItem} item */
  function load(item) {
    if (item.hash !== leadHash) return openOriginal(item);
    return cataloguePhotoSrc(summary.speciesId, summary.photo, 'full').then((src) => src || Promise.reject(new Error('OFFLINE')));
  }

  /** @param {string} hash */
  const diveOf = (hash) => summary.ownPhotos.find((p) => p.hash === hash)?.diveId ?? '';
  /** @param {string[]} hashes */
  const picked = (hashes) => items.filter((i) => hashes.includes(i.hash) && i.hash !== leadHash);

  /** @param {string[]} hashes */
  async function share(hashes) {
    try {
      await shareMedia(picked(hashes), openOriginal);
    } catch (e) {
      const message = String(/** @type {any} */ (e)?.message);
      if (/cancel|abort|dismiss/i.test(message)) return;
      console.error('Sharing photos', e);
      showSnackbar(message === 'NOT_ON_SERVER' ? t('detail.mediaNotOnServer') : message === 'OFFLINE' ? t('detail.mediaOffline') : t('detail.mediaShareFailed'));
    }
  }

  /** @param {string[]} hashes */
  function askRemove(hashes) {
    const chosen = picked(hashes);
    if (gear.readOnly || !chosen.length) return;
    if (ios && !layout.desktop) {
      confirmActionSheet({
        text: t('detail.mediaRemoveTextIos', { n: chosen.length }),
        action: t('detail.mediaRemoveAction', { counts: countsText(chosen) }),
        onConfirm: () => doRemove(chosen.map((i) => i.hash)),
      });
    } else removing = chosen.map((i) => i.hash);
  }

  /** @param {string[]} hashes */
  async function doRemove(hashes) {
    removing = null;
    try {
      for (const diveId of new Set(hashes.map(diveOf))) if (diveId) await removeDiveMedia(diveId, hashes.filter((h) => diveOf(h) === diveId));
    } catch (e) {
      console.error('Removing photos', e);
      showSnackbar(t('detail.mediaRemoveFailed'));
    }
  }

  /** « Remplacer la photo du site »: the site of the photo's dive, by its position, else by its name. @param {DiveMediaItem} item */
  async function replaceSitePhoto(item) {
    const ref = summary.dives.find((d) => d.diveId === diveOf(item.hash))?.dive;
    try {
      const c = ref?.id === undefined ? null : ((await loadDive(ref.id))?.siteCoordinates ?? null);
      await setSitePhoto(c ? c.latUdeg + ',' + c.lonUdeg : 'name:' + (ref?.site ?? ''), item);
      showSnackbar(t('detail.mediaSitePhotoSet'));
    } catch (e) {
      console.error('Site photo', e);
      showSnackbar(t('detail.mediaAddFailed'));
    }
  }
</script>

<MediaViewer open={viewer !== null} start={viewer ?? 0} {items} readOnly={gear.readOnly} {load} onclose={() => (viewer = null)} onshare={share} onremove={askRemove} onreplace={replaceSitePhoto} {species} back={summary.name} />

{#if removing}
  {@const chosen = picked(removing)}
  <Md3Dialog title={t('detail.mediaRemoveTitle', { counts: countsText(chosen) })} text={t('detail.mediaRemoveText', { n: chosen.length })} role="alertdialog" class="bc-species-photo-remove" oncancel={() => (removing = null)}>
    <span></span>
    {#snippet actions()}
      <button type="button" onclick={() => (removing = null)}>{t('dialog.cancel')}</button>
      <button type="button" class="bc-species-photo-remove--confirm" onclick={() => removing && doRemove(removing)}>{t('detail.mediaRemove')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    :global(.bc-species-photo-remove .bc-md3-dialog--actions .bc-species-photo-remove--confirm) {
      color: var(--bc-media-danger);
    }
  }
</style>
