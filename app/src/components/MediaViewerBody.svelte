<script>
  // @ts-check
  // A photo or video full screen (tasks 2026-11-23-367 and 368; the mock-ups are on claude.ai canvases, so this is built from the
  // tasks' text). Black ground, the picture fitted, a swipe goes to the neighbour; touching the picture hides and shows the bars.
  // The line under it says only when it was taken and with what camera: no depth, no time in the dive, no profile.
  //  - Android: gradient top bar (back, « 2 sur 9 », Partager, ⋮), the line at 85 % white, page dots; ⋮: « Remplacer la photo du
  //    site » and « Retirer de la plongée ». On a tablet the picture is centred with round ‹ › buttons on each side, and the
  //    line and the video controls sit under it, 120 dp from the sides.
  //  - iPhone and iPad: translucent navigation bar (« ‹ Photos », « 2 sur 9 » with the date under it, « … ») and translucent
  //    toolbar (Partager, the camera, the trash); iPad adds ‹ ›.
  //  - Desktop: dark ground under the title bar, ✕, the line, Partager, Retirer, ⋮; ‹ › and the arrow keys; a strip of 64 px
  //    thumbnails; the video's controls over the bottom of the video.
  // A trip's photos (inbox task 2026-12-23-659, *profil-voyage-photo*): the same viewer with `ondownload`. Partager and
  // Télécharger only (no ⋮, no trash); the caption names the photo's dive (`diveOf`, a tap opens it: `onopendive`), then date,
  // time and camera; iPhone and iPad go back to the trip (`back`, its place). Android and the desktop put Télécharger in the
  // top bar, iPhone and iPad in the toolbar, with the caption between the two buttons.
  // A species' page (inbox task 2026-12-30-695, *profil-espece*-photo): `species` names the species and says whether the first
  // item is its catalogue photo (`lead`); the diver's photos of it follow. The bars and the photo's box are the trip's (the
  // class bc-media-viewer--framed holds both); the species' photo has no action, no « Précédente », and its caption gives the
  // common name, the Latin name in italics and the credit; the diver's photos keep their actions (share, remove, the ⋮ menu).
  // On a phone the page dots are drawn under the photo. iPhone and iPad go back to the species (`back`, its name).
  // Video: a 48 dp round Lecture/Pause button, elapsed time, seek bar, total time, mute; a play disc only while it is paused.
  import Icon from './Icon.svelte';
  import RowMenu from './RowMenu.svelte';
  import { t } from '../lib/i18n.js';
  import { ios, layout } from '../lib/layout.svelte.js';
  import { durationText, takenLocalIso } from '../lib/dive-media.js';
  import { formatWeekdayDate, formatTimeOfDay } from '../lib/format.js';

  /**
   * @type {{
   *   items: import('../lib/dive-media.svelte.js').DiveMediaItem[],
   *   start: number,
   *   readOnly?: boolean,
   *   load: (item: import('../lib/dive-media.svelte.js').DiveMediaItem) => Promise<string>,
   *   onclose: () => void,
   *   onshare: (hashes: string[]) => void,
   *   onremove: (hashes: string[]) => void,
   *   onreplace: (item: import('../lib/dive-media.svelte.js').DiveMediaItem) => void,
   *   ondownload?: (item: import('../lib/dive-media.svelte.js').DiveMediaItem) => void,
   *   diveOf?: (item: import('../lib/dive-media.svelte.js').DiveMediaItem) => string,
   *   onopendive?: (item: import('../lib/dive-media.svelte.js').DiveMediaItem) => void,
   *   back?: string,
   *   species?: { name: string, scientificName: string, credit: string, lead: boolean },
   * }}
   */
  let { items, start, readOnly = false, load, onclose, onshare, onremove, onreplace, ondownload, diveOf, onopendive, back, species } = $props();
  /** A trip's photos: Partager and Télécharger, the dive in the caption. */
  const trip = $derived(!!ondownload);
  /** The trip's bars and box: a trip's photos and a species' photos. */
  const framed = $derived(trip || !!species);

  // The desktop pattern is the desktop app's wide window (layout.desktop); a narrow window of it follows the phone and tablet looks.
  const desk = $derived(layout.desktop);
  const variant = $derived(desk ? 'desk' : ios ? 'ios' : 'md');
  const wide = $derived(desk || !layout.phone);

  // svelte-ignore state_referenced_locally
  let index = $state(Math.min(Math.max(0, start), Math.max(0, items.length - 1)));
  let chrome = $state(true);
  /** The original of each item shown or about to be: its address, or why it cannot be shown. @type {Record<string, { src?: string, error?: string }>} */
  let originals = $state({});
  /** @type {HTMLElement|undefined} */
  let track = $state();
  /** @type {HTMLVideoElement|undefined} */
  let video = $state();
  /** @type {HTMLElement|undefined} */
  let more = $state();
  let menu = $state(false);
  let playing = $state(false);
  let current = $state(0);
  let length = $state(0);
  let muted = $state(false);

  const item = $derived(items[index]);
  /** The species' own photo, first of a species' series: no action. */
  const lead = $derived(!!species?.lead && index === 0);
  const hidden = $derived(!desk && !chrome);

  // The list changes (a removal here or on another device): stay on a picture that exists.
  $effect(() => {
    if (!items.length) onclose();
    else if (index > items.length - 1) index = items.length - 1;
  });

  // The originals of the picture and its neighbours (a video's only when it is the current one).
  $effect(() => {
    for (const i of [index - 1, index, index + 1]) {
      const it = items[i];
      if (!it || originals[it.hash] || (it.kind === 'video' && i !== index)) continue;
      originals[it.hash] = {};
      load(it).then(
        (src) => (originals[it.hash] = { src }),
        (e) => (originals[it.hash] = { error: String(/** @type {any} */ (e)?.message) === 'NOT_ON_SERVER' ? t('detail.mediaNotOnServer') : t('detail.mediaOffline') }),
      );
    }
  });

  // The track follows the index (buttons, keys, the strip) and the index follows the track (a swipe).
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let settle;
  function scrolled() {
    clearTimeout(settle);
    settle = setTimeout(() => {
      if (!track || !track.clientWidth) return;
      const at = Math.round(track.scrollLeft / track.clientWidth);
      if (at !== index && items[at]) index = at;
    }, 90);
  }
  /** @param {boolean} smooth */
  function align(smooth) {
    if (!track || !track.clientWidth) return;
    const left = index * track.clientWidth;
    if (Math.abs(track.scrollLeft - left) > 2) track.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
  }
  $effect(() => {
    void index;
    align(true);
  });
  $effect(() => {
    if (!track) return;
    const el = track;
    const observer = new ResizeObserver(() => align(false));
    observer.observe(el);
    requestAnimationFrame(() => align(false));
    return () => observer.disconnect();
  });

  // A new picture starts its own state.
  $effect(() => {
    void item?.hash;
    playing = false;
    current = 0;
    length = (item?.durationMs ?? 0) / 1000;
  });

  /** @param {number} step */
  function go(step) {
    const next = index + step;
    if (items[next]) index = next;
  }

  /** @param {KeyboardEvent} event */
  function key(event) {
    if (document.querySelector('.bc-md3-dialog, .actions-modal.modal-in, .bc-row-menu')) return;
    if (event.key === 'ArrowLeft') go(-1);
    else if (event.key === 'ArrowRight') go(1);
    else if (event.key === ' ' && video && event.target === document.body) {
      event.preventDefault();
      toggle();
    }
  }

  function toggle() {
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  /** @param {Event} event */
  function seek(event) {
    if (video) video.currentTime = Number(/** @type {HTMLInputElement} */ (event.currentTarget).value);
  }

  const takenLine = $derived.by(() => {
    const iso = item ? takenLocalIso(item.takenAt) : '';
    return iso ? t('detail.mediaTaken', { date: formatWeekdayDate(iso), time: formatTimeOfDay(iso) }) : '';
  });
  const fullLine = $derived([takenLine, item?.camera].filter(Boolean).join(' · '));
  /** iPhone and iPad, a trip's photo: « jeu. 2026-03-12 · 9 h 22 » under « 3 sur 22 ». */
  const dateTimeLine = $derived.by(() => {
    const iso = item ? takenLocalIso(item.takenAt) : '';
    return iso ? [formatWeekdayDate(iso), formatTimeOfDay(iso)].join(' · ') : '';
  });
  /** The dive of a trip's photo: « Palancar Gardens · N° 298 », '' for the trip's own photos. */
  const diveLabel = $derived(trip && item && diveOf ? diveOf(item) : '');
  const positionText = $derived(t('detail.mediaViewerOf', { n: index + 1, total: items.length }));
  const dots = $derived.by(() => {
    const total = items.length;
    const size = Math.min(total, 9);
    const first = Math.min(Math.max(0, index - 4), total - size);
    return Array.from({ length: size }, (_, k) => first + k);
  });
  /** The desktop's strip: every picture, or in a trip the nine around the current one (bureau-profil-voyage-photo). */
  const stripItems = $derived.by(() => {
    if (!trip) return items.map((_, n) => n);
    const size = Math.min(items.length, 9);
    const first = Math.min(Math.max(0, index - 1), items.length - size);
    return Array.from({ length: size }, (_, k) => first + k);
  });
  const labelOf = (/** @type {import('../lib/dive-media.svelte.js').DiveMediaItem} */ it, /** @type {number} */ n) => (species?.lead && n === 0 ? t('species.photoOf', { name: species.name }) : it.kind === 'video' ? t('detail.mediaVideoLabel', { n: n + 1, duration: durationText(it.durationMs ?? 0) }) : t('detail.mediaPhotoLabel', { n: n + 1 }));

  const menuOptions = $derived([
    ...(item?.kind === 'photo' && !readOnly ? [{ value: 'replace', label: t('detail.mediaReplaceSite') }] : []),
    ...(variant === 'ios' || variant === 'desk' || readOnly ? [] : [{ value: 'remove', label: t('detail.mediaRemoveFromDive') }]),
  ]);
  const hasMenu = $derived(!trip && !lead && menuOptions.length > 0);
</script>

<svelte:window onkeydown={key} />

{#snippet speciesCaption()}
  <span class="bc-media-viewer--species-name">{species?.name}{#if species?.scientificName}{' '}<i class="bc-media-viewer--species-sci">{species.scientificName}</i>{/if}</span>
  {#if species?.credit}<span class="bc-media-viewer--species-credit">{species.credit}</span>{/if}
{/snippet}

{#snippet pageDots()}
  <div class="bc-media-viewer--dots" aria-hidden="true">
    {#each dots as d (d)}<span class="bc-media-viewer--dot" class:bc-media-viewer--dot-on={d === index}></span>{/each}
  </div>
{/snippet}

  <div class="bc-media-viewer--root" class:bc-media-viewer--hidden={hidden} class:bc-media-viewer--framed={framed} class:bc-media-viewer--species={!!species}>
    <div
      class="bc-media-viewer--track"
      bind:this={track}
      onscroll={scrolled}
      role="group"
      aria-roledescription="carousel"
      aria-label={t('detail.mediaGallery')}
    >
      {#each items as it, n (it.hash)}
        {@const shown = Math.abs(n - index) <= 1}
        {@const original = originals[it.hash]}
        <div class="bc-media-viewer--slide" role="group" aria-roledescription="slide" aria-label={labelOf(it, n)}>
          {#if shown}
            {#if it.kind === 'video' && n === index && original?.src}
              <!-- svelte-ignore a11y_media_has_caption -->
              <video
                class="bc-media-viewer--media"
                src={original.src}
                playsinline
                bind:this={video}
                bind:muted
                onclick={() => (chrome = !chrome)}
                onplay={() => (playing = true)}
                onpause={() => (playing = false)}
                onended={() => (playing = false)}
                ontimeupdate={() => (current = video?.currentTime ?? 0)}
                onloadedmetadata={() => {
                  if (video && Number.isFinite(video.duration)) length = video.duration;
                }}
              ></video>
              {#if !playing}
                <button type="button" class="bc-media-viewer--disc" aria-label={t('detail.mediaPlayBig')} onclick={toggle}>
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                </button>
              {/if}
            {:else if original?.src && it.kind === 'photo'}
              <button type="button" class="bc-media-viewer--tap" aria-label={labelOf(it, n)} onclick={() => (chrome = !chrome)}>
                <img class="bc-media-viewer--media" src={original.src} alt="" draggable="false" />
              </button>
            {:else}
              <button type="button" class="bc-media-viewer--tap" onclick={() => (chrome = !chrome)}>
                {#if it.thumbSrc}<img class="bc-media-viewer--media bc-media-viewer--preview" src={it.thumbSrc} alt="" draggable="false" />{/if}
                {#if original?.error}<span class="bc-media-viewer--problem" role="alert">{original.error}</span>{/if}
              </button>
            {/if}
          {/if}
        </div>
      {/each}
    </div>

    {#if wide && items.length > 1}
      {#if !(species && index === 0)}
        <button type="button" class="bc-media-viewer--step bc-media-viewer--prev" aria-label={t('detail.mediaPrevious')} disabled={index === 0} onclick={() => go(-1)}>
          <span class="bc-media-viewer--flip"><Icon name="chevron" size={28} weight={2.4} /></span>
        </button>
      {/if}
      <button type="button" class="bc-media-viewer--step bc-media-viewer--next" aria-label={t('detail.mediaNext')} disabled={index === items.length - 1} onclick={() => go(1)}>
        <Icon name="chevron" size={28} weight={2.4} />
      </button>
    {/if}

    <header class="bc-media-viewer--top">
      {#if variant === 'ios'}
        <button type="button" class="bc-media-viewer--back" onclick={onclose}>
          {#if framed}<Icon name="chevronBack" size={24} weight={2.2} /><span class="bc-media-viewer--back-label">{back ?? ''}</span>{:else}<span class="bc-media-viewer--flip"><Icon name="chevron" size={22} weight={2.4} /></span>{wide ? t('detail.mediaBackDive') : t('detail.mediaBackPhotos')}{/if}
        </button>
        <span class="bc-media-viewer--ios-title">
          <span class="bc-media-viewer--ios-count">{positionText}</span>
          {#if framed ? dateTimeLine : takenLine}<span class="bc-media-viewer--ios-date bc-value">{framed ? dateTimeLine : takenLine}</span>{/if}
        </span>
        {#if hasMenu}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaMore')} bind:this={more} onclick={() => (menu = true)}><Icon name={variant === 'ios' ? 'ellipsis' : 'moreCircle'} size={variant === 'ios' ? 28 : 26} weight={1.8} /></button>{:else}<span class="bc-media-viewer--icon"></span>{/if}
      {:else if variant === 'desk'}
        <button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaCloseEsc')} title={t('detail.mediaCloseEsc')} onclick={onclose}><Icon name="close" size={22} weight={2} /></button>
        {#if trip}
          <span class="bc-media-viewer--desk-title bc-value">{positionText}<span class="bc-media-viewer--desk-line">{#if diveLabel}{' · '}<button type="button" class="bc-media-viewer--desk-dive" onclick={() => item && onopendive?.(item)}>{diveLabel}</button>{/if}{fullLine ? ` · ${fullLine}` : ''}</span></span>
          <button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaShare')} title={t('detail.mediaShare')} onclick={() => item && onshare([item.hash])}><Icon name="shareLine" size={24} weight={1.8} /></button>
          <button type="button" class="bc-media-viewer--icon" aria-label={t('trips.photoDownload')} title={t('trips.photoDownload')} onclick={() => item && ondownload?.(item)}><Icon name="exportLine" size={24} weight={1.8} /></button>
        {:else}
        <span class="bc-media-viewer--desk-title bc-value">{[positionText, takenLine, item?.camera].filter(Boolean).join(' · ')}</span>
        {#if !lead}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaShare')} title={t('detail.mediaShare')} onclick={() => item && onshare([item.hash])}><Icon name="share" size={22} weight={2} /></button>{/if}
        {/if}
        {#if !readOnly && !trip && !lead}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaRemoveFromDive')} title={t('detail.mediaRemoveFromDive')} onclick={() => item && onremove([item.hash])}><Icon name="trash" size={22} weight={2} /></button>{/if}
        {#if hasMenu}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaMore')} bind:this={more} onclick={() => (menu = true)}><Icon name="more" size={22} /></button>{/if}
      {:else}
        <button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaClose')} onclick={onclose}><Icon name={framed ? 'arrowBackLine' : 'arrowBack'} size={24} weight={2} /></button>
        <span class="bc-media-viewer--count">{positionText}</span>
        {#if !lead}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaShare')} onclick={() => item && onshare([item.hash])}><Icon name={trip ? 'shareLine' : 'share'} size={24} weight={trip ? 1.8 : 2} /></button>{/if}
        {#if trip}<button type="button" class="bc-media-viewer--icon" aria-label={t('trips.photoDownload')} onclick={() => item && ondownload?.(item)}><Icon name="exportLine" size={24} weight={1.8} /></button>{/if}
        {#if hasMenu}<button type="button" class="bc-media-viewer--icon" aria-label={t('detail.mediaMore')} bind:this={more} onclick={() => (menu = true)}><Icon name="more" size={24} /></button>{/if}
      {/if}
    </header>

    <footer class="bc-media-viewer--bottom">
      {#if item?.kind === 'video'}
        <div class="bc-media-viewer--controls" role="group" aria-label={t('detail.mediaVideoLabel', { n: index + 1, duration: durationText(length * 1000) })}>
          <button type="button" class="bc-media-viewer--play" aria-label={playing ? t('detail.mediaPause') : t('detail.mediaPlay')} onclick={toggle}>
            {#if playing}
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
            {:else}
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            {/if}
          </button>
          <span class="bc-media-viewer--time" aria-label={t('detail.mediaElapsed')}>{durationText(current * 1000)}</span>
          <input class="bc-media-viewer--seek" type="range" min="0" max={length || 1} step="0.05" value={current} aria-label={t('detail.mediaSeek')} oninput={seek} />
          <span class="bc-media-viewer--time" aria-label={t('detail.mediaTotal')}>{durationText(length * 1000)}</span>
          <button type="button" class="bc-media-viewer--mute" aria-label={muted ? t('detail.mediaUnmute') : t('detail.mediaMute')} aria-pressed={muted} onclick={() => (muted = !muted)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
              {#if muted}<path d="M16 9.5l5 5M21 9.5l-5 5" />{:else}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />{/if}
            </svg>
          </button>
        </div>
      {/if}
      {#if variant === 'md' && trip}
        <div class="bc-media-viewer--caption">
          {#if diveLabel}<button type="button" class="bc-media-viewer--dive" onclick={() => item && onopendive?.(item)}>{diveLabel}<Icon name="chevronLine" size={18} weight={2} /></button>{/if}
          <p class="bc-media-viewer--line bc-value">{fullLine}</p>
        </div>
      {:else if variant === 'md' && species}
        <div class="bc-media-viewer--caption">
          {#if lead}{@render speciesCaption()}{:else}<p class="bc-media-viewer--line bc-value">{fullLine}</p>{/if}
        </div>
      {:else if variant === 'md'}
        <p class="bc-media-viewer--line bc-value">{fullLine}</p>
        {#if items.length > 1}{@render pageDots()}{/if}
      {:else if variant === 'ios'}
        <div class="bc-media-viewer--toolbar">
          {#if trip}
            <button type="button" class="bc-media-viewer--tool" aria-label={t('detail.mediaShare')} onclick={() => item && onshare([item.hash])}><Icon name="shareLine" size={24} weight={1.9} /></button>
            <span class="bc-media-viewer--ios-caption">
              {#if diveLabel}<button type="button" class="bc-media-viewer--dive" onclick={() => item && onopendive?.(item)}>{diveLabel}<Icon name="chevronLine" size={16} weight={2} /></button>{/if}
              {#if item?.camera}<span class="bc-media-viewer--camera bc-value">{item.camera}</span>{/if}
            </span>
            <button type="button" class="bc-media-viewer--tool" aria-label={t('trips.photoDownload')} onclick={() => item && ondownload?.(item)}><Icon name="exportLine" size={24} weight={1.8} /></button>
          {:else if lead}
            <span class="bc-media-viewer--ios-caption">{@render speciesCaption()}</span>
          {:else}
          <button type="button" class="bc-media-viewer--tool" aria-label={t('detail.mediaShare')} onclick={() => item && onshare([item.hash])}><Icon name="share" size={24} weight={1.8} /></button>
          <span class="bc-media-viewer--camera bc-value">{item?.camera ?? ''}</span>
          {#if !readOnly}<button type="button" class="bc-media-viewer--tool" aria-label={t('detail.mediaRemoveFromDive')} onclick={() => item && onremove([item.hash])}><Icon name="trash" size={24} weight={1.8} /></button>{:else}<span class="bc-media-viewer--tool"></span>{/if}
          {/if}
        </div>
      {:else}
        {#if items.length > 1}
          <div class="bc-media-viewer--strip" role="list" aria-label={species ? t('species.photoSeries') : undefined}>
            {#each stripItems as n (items[n].hash)}
              {@const it = items[n]}
              <button type="button" class="bc-media-viewer--thumb" class:bc-media-viewer--thumb-on={n === index} role="listitem" aria-label={t('detail.mediaStripItem', { label: labelOf(it, n) })} aria-current={n === index} onclick={() => (index = n)}>
                {#if it.thumbSrc}<img src={it.thumbSrc} alt="" draggable="false" />{/if}
              </button>
            {/each}
          </div>
        {/if}
      {/if}
    </footer>

    {#if species && variant === 'md' && !wide && items.length > 1}{@render pageDots()}{/if}
    {#if variant === 'desk' && lead}<div class="bc-media-viewer--desk-caption">{@render speciesCaption()}</div>{/if}
  </div>

{#if menu && more}
  <RowMenu
    anchor={more}
    label={t('detail.mediaMore')}
    options={menuOptions}
    value=""
    onselect={(value) => {
      if (!item) return;
      if (value === 'replace') onreplace(item);
      else onremove([item.hash]);
    }}
    onclose={() => (menu = false)}
  />
{/if}

<style>
  @layer bc.components {
    :global(.bc-media-viewer) {
      background: var(--bc-viewer);
      color: var(--bc-viewer-on);
    }

    :global(.bc-media-viewer--desk) {
      background: #0b0b0c;
    }

    .bc-media-viewer--root {
      position: relative;
      height: 100%;
      overflow: hidden;
    }

    .bc-media-viewer--track {
      position: absolute;
      inset: 0;
      display: flex;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
      overscroll-behavior: contain;
    }

    .bc-media-viewer--track::-webkit-scrollbar {
      display: none;
    }

    .bc-media-viewer--slide {
      position: relative;
      flex: none;
      width: 100%;
      height: 100%;
      scroll-snap-align: center;
      scroll-snap-stop: always;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-media-viewer--tap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      border: 0;
      background: none;
      padding: 0;
      color: inherit;
    }

    .bc-media-viewer--media {
      display: block;
      max-width: 100%;
      max-height: 100%;
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #000;
    }

    .bc-media-viewer--preview {
      opacity: 0.55;
    }

    .bc-media-viewer--problem {
      position: absolute;
      left: 24px;
      right: 24px;
      top: 50%;
      transform: translateY(-50%);
      text-align: center;
      font-size: 14px;
      color: rgb(255 255 255 / 85%);
      text-shadow: 0 1px 3px rgb(0 0 0 / 80%);
    }

    .bc-media-viewer--disc {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 72px;
      height: 72px;
      margin: -36px 0 0 -36px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 50%;
      background: rgb(0 0 0 / 55%);
      color: #fff;
    }

    /* ---------- The bars ---------- */
    .bc-media-viewer--top,
    .bc-media-viewer--bottom {
      position: absolute;
      left: 0;
      right: 0;
      transition: opacity 180ms ease;
    }

    .bc-media-viewer--hidden .bc-media-viewer--top,
    .bc-media-viewer--hidden .bc-media-viewer--bottom,
    .bc-media-viewer--hidden .bc-media-viewer--step {
      opacity: 0;
      pointer-events: none;
    }

    .bc-media-viewer--top {
      top: 0;
      display: flex;
      align-items: center;
      gap: 4px;
      /* On the Mac the window's buttons are at its left. */
      padding: calc(var(--f7-safe-area-top, 0px) + 4px) 4px 24px max(4px, var(--bc-window-buttons-width));
      background: linear-gradient(rgb(0 0 0 / 65%), rgb(0 0 0 / 0%));
    }

    .bc-media-viewer--bottom {
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      padding: 28px 16px calc(var(--f7-safe-area-bottom, 0px) + 14px);
      background: linear-gradient(rgb(0 0 0 / 0%), rgb(0 0 0 / 65%));
      pointer-events: none;
    }

    .bc-media-viewer--bottom > * {
      pointer-events: auto;
    }

    .bc-media-viewer--icon {
      flex: none;
      justify-self: end;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: #fff;
      padding: 0;
    }

    .bc-media-viewer--count {
      flex: 1;
      font-size: 18px;
      font-weight: 500;
    }

    .bc-media-viewer--line {
      margin: 0 0 8px;
      text-align: center;
      font-size: 14px;
      line-height: 20px;
      color: rgb(255 255 255 / 85%);
    }

    .bc-media-viewer--dots {
      display: flex;
      justify-content: center;
      gap: 6px;
      padding: 4px 0;
    }

    .bc-media-viewer--dot {
      width: 6px;
      height: 6px;
      border-radius: 3px;
      background: rgb(255 255 255 / 45%);
      transition: width 200ms cubic-bezier(0.2, 0, 0, 1);
    }

    .bc-media-viewer--dot-on {
      width: 16px;
      background: #fff;
    }

    /* ---------- Video controls ---------- */
    .bc-media-viewer--controls {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }

    .bc-media-viewer--play {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border: 0;
      border-radius: 50%;
      background: #fff;
      color: #111;
    }

    .bc-media-viewer--mute {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: #fff;
    }

    .bc-media-viewer--time {
      flex: none;
      min-width: 36px;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      color: #fff;
      text-align: center;
    }

    .bc-media-viewer--seek {
      flex: 1;
      min-width: 0;
      accent-color: #fff;
    }

    /* ---------- Tablet and iPad: the buttons on each side, the line and controls under the picture ---------- */
    .bc-media-viewer--step {
      position: absolute;
      top: 50%;
      width: 56px;
      height: 56px;
      margin-top: -28px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 50%;
      background: rgb(255 255 255 / 20%);
      color: #fff;
      transition: opacity 180ms ease;
      &:disabled {
        opacity: 0.3;
      }
    }

    .bc-media-viewer--prev {
      left: 24px;
    }

    .bc-media-viewer--next {
      right: 24px;
    }

    .bc-media-viewer--flip {
      display: flex;
      transform: scaleX(-1);
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--bottom {
      padding-left: 120px;
      padding-right: 120px;
    }

    /* ---------- iPhone and iPad ---------- */
    :global(.bc-media-viewer--ios) .bc-media-viewer--top {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      padding: var(--f7-safe-area-top, 0px) 8px 0;
      min-height: 52px;
      box-sizing: content-box;
      background: rgb(30 30 32 / 55%);
      backdrop-filter: blur(20px);
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--bottom {
      padding: 0;
      background: none;
    }

    .bc-media-viewer--back {
      justify-self: start;
      min-width: 0;
      max-width: 100%;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      border: 0;
      background: none;
      color: #fff;
      font-size: 17px;
      padding: 0 6px;
    }

    /* A long place or species name stays on one line, cut short. */
    .bc-media-viewer--back-label {
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-media-viewer--ios-title {
      white-space: nowrap;
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 0;
    }

    .bc-media-viewer--ios-count {
      font-size: 16px;
      font-weight: 600;
    }

    .bc-media-viewer--ios-date {
      white-space: nowrap;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 11px;
      color: rgb(255 255 255 / 75%);
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--controls {
      margin: 0 16px 8px;
      padding: 8px 0;
    }

    .bc-media-viewer--toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 44px;
      padding: 0 8px var(--f7-safe-area-bottom, 0px);
      box-sizing: content-box;
      background: rgb(30 30 32 / 55%);
      backdrop-filter: blur(20px);
    }

    .bc-media-viewer--tool {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 0;
      background: none;
      color: #fff;
    }

    .bc-media-viewer--camera {
      font-size: 13px;
      color: rgb(255 255 255 / 85%);
    }

    /* ---------- Desktop ---------- */
    :global(.bc-media-viewer--desk) .bc-media-viewer--top {
      background: #0b0b0c;
      padding: 8px 12px 8px;
      gap: 8px;
    }

    .bc-media-viewer--desk-title {
      flex: 1;
      min-width: 0;
      padding-left: 8px;
      font-size: 15px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--track {
      top: 64px;
      bottom: 104px;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--bottom {
      padding: 12px 16px;
      background: #0b0b0c;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--controls {
      position: absolute;
      left: 50%;
      width: min(720px, calc(100% - 192px));
      transform: translateX(-50%);
      box-sizing: border-box;
      bottom: 124px;
      margin: 0;
      padding: 6px 12px;
      border-radius: 28px;
      background: rgb(0 0 0 / 60%);
    }

    .bc-media-viewer--strip {
      display: flex;
      justify-content: center;
      gap: 8px;
      overflow-x: auto;
      padding: 2px;
    }

    .bc-media-viewer--thumb {
      flex: none;
      width: 64px;
      height: 64px;
      border: 2px solid transparent;
      border-radius: 8px;
      padding: 0;
      overflow: hidden;
      background: #2a2b2e;
      opacity: 0.75;
    }

    .bc-media-viewer--thumb-on {
      border-color: #fff;
      opacity: 1;
    }

    .bc-media-viewer--thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    /* ---------- A trip's photos (inbox task 2026-12-23-659, *profil-voyage-photo*) ---------- */
    .bc-media-viewer--dive {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      width: auto;
      max-width: 100%;
      border: 0;
      background: none;
      padding: 0;
      color: var(--bc-viewer-on);
      font: inherit;
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
      text-align: start;
    }

    .bc-media-viewer--caption {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }

    .bc-media-viewer--framed .bc-media-viewer--step {
      top: calc(50% + (var(--bc-trip-photo-top) - var(--bc-trip-photo-bottom)) / 2 - var(--bc-trip-step-shift));
      background: var(--bc-viewer-step);
    }

    /* The photo's box, clear of the bars and of the ‹ › buttons. On the Android phone the photo starts 200 dp from the top
       (168 dp under the status bar) and keeps to the top of its box, above the caption. */
    .bc-media-viewer--framed {
      --bc-trip-photo-top: 0px;
      --bc-trip-photo-bottom: 0px;
      --bc-trip-photo-side: 0px;
      --bc-trip-step-shift: 0px;
    }

    :global(.bc-media-viewer--md:not(.bc-media-viewer--wide)) .bc-media-viewer--framed {
      --bc-trip-photo-top: calc(var(--f7-safe-area-top, 0px) + 168px);
      --bc-trip-photo-bottom: calc(var(--f7-safe-area-bottom, 0px) + 130px);
    }

    :global(.bc-media-viewer--md:not(.bc-media-viewer--wide)) .bc-media-viewer--framed .bc-media-viewer--media {
      object-position: center top;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--framed {
      --bc-trip-photo-top: calc(var(--f7-safe-area-top, 0px) + 64px);
      --bc-trip-photo-bottom: 160px;
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--ios) .bc-media-viewer--framed,
    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--framed {
      --bc-trip-photo-side: 104px;
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--framed {
      --bc-trip-photo-top: calc(var(--f7-safe-area-top, 0px) + 92px);
      --bc-trip-photo-bottom: 130px;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--framed {
      --bc-trip-photo-top: 88px;
      --bc-trip-photo-bottom: 216px;
      --bc-trip-photo-side: 120px;
    }

    .bc-media-viewer--framed .bc-media-viewer--track,
    :global(.bc-media-viewer--desk) .bc-media-viewer--framed .bc-media-viewer--track {
      top: var(--bc-trip-photo-top);
      bottom: var(--bc-trip-photo-bottom);
      left: var(--bc-trip-photo-side);
      right: var(--bc-trip-photo-side);
    }

    .bc-media-viewer--framed .bc-media-viewer--media {
      background: transparent;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--framed .bc-media-viewer--prev {
      left: 40px;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--framed .bc-media-viewer--next {
      right: 40px;
    }

    /* Android, phone and tablet: « 3 sur 22 » as a title, the caption at the bottom left. */
    :global(.bc-media-viewer--md) .bc-media-viewer--framed .bc-media-viewer--top {
      box-sizing: border-box;
      min-height: calc(var(--f7-safe-area-top, 0px) + 80px);
      padding: calc(var(--f7-safe-area-top, 0px) + 8px) 4px 0;
      background: linear-gradient(var(--bc-viewer-bar), transparent);
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--framed .bc-media-viewer--top {
      min-height: calc(var(--f7-safe-area-top, 0px) + 72px);
      padding: var(--f7-safe-area-top, 0px) 8px 0;
      gap: 8px;
      background: none;
    }

    :global(.bc-media-viewer--md) .bc-media-viewer--framed .bc-media-viewer--count {
      min-width: 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 400;
    }

    :global(.bc-media-viewer--md) .bc-media-viewer--framed .bc-media-viewer--bottom {
      padding: 16px 24px calc(var(--f7-safe-area-bottom, 0px) + 32px);
      background: linear-gradient(transparent, rgb(0 0 0 / 60%) 24px);
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--framed .bc-media-viewer--bottom {
      padding: 12px 120px calc(var(--f7-safe-area-bottom, 0px) + 24px);
      background: none;
    }

    .bc-media-viewer--framed .bc-media-viewer--caption .bc-media-viewer--line {
      margin: 0;
      text-align: start;
      color: var(--bc-viewer-caption);
    }

    /* iPhone and iPad: plain translucent bars, the caption between Partager and Télécharger. */
    :global(.bc-media-viewer--ios) .bc-media-viewer--framed .bc-media-viewer--top {
      min-height: 44px;
      background: var(--bc-viewer-bar);
      backdrop-filter: none;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--framed .bc-media-viewer--ios-count {
      font-size: 17px;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--framed .bc-media-viewer--ios-date {
      font-size: 12px;
      color: var(--bc-viewer-dim);
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--framed .bc-media-viewer--back {
      gap: 2px;
      padding: 0;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--framed .bc-media-viewer--toolbar {
      padding: 8px 16px max(34px, var(--f7-safe-area-bottom, 0px));
      background: var(--bc-viewer-bar);
      backdrop-filter: none;
    }

    .bc-media-viewer--ios-caption {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1px;
    }

    .bc-media-viewer--ios-caption .bc-media-viewer--dive {
      gap: 2px;
      font-size: 15px;
      line-height: 20px;
    }

    .bc-media-viewer--ios-caption .bc-media-viewer--camera {
      color: var(--bc-viewer-caption);
    }

    /* Desktop: « 3 sur 22 » then the dive (underlined), the date, the time and the camera, smaller. */
    :global(.bc-media-viewer--desk) .bc-media-viewer--framed .bc-media-viewer--top {
      height: 64px;
      box-sizing: border-box;
      padding: 0 12px 0 16px;
      background: var(--bc-viewer-desk);
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--framed .bc-media-viewer--desk-title {
      padding-left: 0;
      font-size: 18px;
    }

    .bc-media-viewer--desk-line {
      font-size: 14px;
      color: var(--bc-viewer-dim);
    }

    .bc-media-viewer--desk-dive {
      width: auto;
      border: 0;
      background: none;
      padding: 0;
      font: inherit;
      color: var(--bc-viewer-on);
      font-weight: 600;
      text-decoration: underline;
    }

    /* ---------- A species' photos (inbox task 2026-12-30-695, *profil-espece*-photo) ---------- */
    /* The photo's box: the trip's, narrower on the tablets, the iPad and the desktop; on the Android phone between the bar and
       the page dots, the photo centred in it. The ‹ › stay where the trip's are. */
    .bc-media-viewer--species {
      --bc-species-top: var(--bc-trip-photo-top);
      --bc-species-bottom: var(--bc-trip-photo-bottom);
      --bc-species-side: var(--bc-trip-photo-side);
    }

    :global(.bc-media-viewer--md:not(.bc-media-viewer--wide)) .bc-media-viewer--species {
      --bc-species-top: calc(var(--f7-safe-area-top, 0px) + 80px);
      --bc-species-bottom: calc(var(--f7-safe-area-bottom, 0px) + 264px);
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--md) .bc-media-viewer--species {
      --bc-species-side: 186px;
      --bc-species-bottom: 173px;
    }

    :global(.bc-media-viewer--wide.bc-media-viewer--ios) .bc-media-viewer--species {
      --bc-species-side: 186px;
      --bc-species-bottom: 253px;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--species {
      --bc-species-top: 80px;
      --bc-species-bottom: 266px;
      --bc-species-side: 260px;
    }

    :global(.bc-media-viewer) .bc-media-viewer--species .bc-media-viewer--track {
      top: var(--bc-species-top);
      bottom: var(--bc-species-bottom);
      left: var(--bc-species-side);
      right: var(--bc-species-side);
    }

    :global(.bc-media-viewer--md:not(.bc-media-viewer--wide)) .bc-media-viewer--species .bc-media-viewer--media {
      object-position: center;
    }

    /* The phone's page dots, under the photo's box. */
    .bc-media-viewer--species > .bc-media-viewer--dots {
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(var(--f7-safe-area-bottom, 0px) + 330px);
      padding: 0;
      pointer-events: none;
      transition: opacity 180ms ease;
    }

    .bc-media-viewer--hidden > .bc-media-viewer--dots {
      opacity: 0;
    }

    .bc-media-viewer--species .bc-media-viewer--dot {
      background: var(--bc-viewer-dot);
    }

    .bc-media-viewer--species .bc-media-viewer--dot-on {
      background: var(--bc-viewer-on);
    }

    /* The species' caption: the common name, the Latin name in italics, the photo's credit. */
    .bc-media-viewer--species-name {
      display: block;
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
      color: var(--bc-viewer-on);
    }

    .bc-media-viewer--species-sci {
      font-weight: 400;
      color: var(--bc-viewer-caption);
    }

    .bc-media-viewer--species-credit {
      display: block;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-viewer-caption);
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--species .bc-media-viewer--ios-caption {
      min-height: 44px;
      justify-content: center;
      gap: 0;
      text-align: center;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--species-name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
    }

    :global(.bc-media-viewer--ios) .bc-media-viewer--species-credit {
      font-size: 13px;
      line-height: 18px;
    }

    /* Desktop: the caption under the photo's box, the strip 24 px from the bottom, the current thumbnail ringed. */
    .bc-media-viewer--desk-caption {
      position: absolute;
      left: var(--bc-species-side);
      right: var(--bc-species-side);
      top: calc(100% - var(--bc-species-bottom) + 12px);
      transition: opacity 180ms ease;
    }

    :global(.bc-media-viewer--desk) .bc-media-viewer--species .bc-media-viewer--bottom {
      padding: 12px 16px 19px;
      background: var(--bc-viewer-desk);
    }

    .bc-media-viewer--species .bc-media-viewer--strip {
      padding: 5px;
    }

    .bc-media-viewer--species .bc-media-viewer--thumb {
      border: 0;
      border-radius: 6px;
      opacity: 0.6;
    }

    .bc-media-viewer--species .bc-media-viewer--thumb-on {
      outline: 3px solid var(--bc-viewer-on);
      outline-offset: 2px;
      opacity: 1;
    }
  }
</style>
