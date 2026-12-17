<script>
  // @ts-check
  // A trip without Benthic+ (task 2026-12-17-615): the logbook's trip page, what a trip has in Subsurface (its place, its notes,
  // the dates of its dives, its dives) and what is computed from its dives (docs/mockups/voyage-android-plongees,
  // ios-voyage-plongees, android-tablette-voyage-plongees-paysage, bureau-voyage-plongees; with no site and no photo:
  // voyage-android, android-tablette-voyage-paysage, bureau-voyage). From the top: the header (dates, place), the figures, the
  // map of the sites joined in dive order, the photos of the dives, « Le voyage » (Lieu, Notes) and the dives. A section with
  // nothing to show is not shown. Nothing here reads or writes the trip's Benthic file (pages/Trip.svelte is Benthic+'s
  // sheet; App.svelte chooses one when the trip opens).
  // Layouts: one column on a phone; two in a wide pane (Android tablet, iPad): figures, Sites and Photos on the left, Le voyage
  // and Plongées on the right; on the desktop, Sites and Photos side by side under the figures.
  // The trip's steps, each one undoable as Subsurface's trip commands: Lieu and Notes; « Ajouter des plongées », merge with
  // another trip and ungroup (⋮ on Android and the desktop, « + » and « … » on iOS); a dive's menu (⋮ on Android, a right click
  // on the desktop) takes it out of the trip or splits the trip there; on iOS a swipe to the left takes it out. The trip id is
  // that of the current load: never stored.
  import { onMount, tick } from 'svelte';
  import { Page, Navbar, Link, List, Popover, f7, theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import MenuItem from '../components/MenuItem.svelte';
  import Icon from '../components/Icon.svelte';
  import SiteMap from '../components/SiteMap.svelte';
  import MediaViewer from '../components/MediaViewer.svelte';
  import DesktopEditField from '../components/DesktopEditField.svelte';
  import DesktopContextMenu from '../components/DesktopContextMenu.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { diveParamOf } from '../lib/dive-id.js';
  import { horizontalSwipe, settle } from '../lib/swipe.js';
  import { logbook, tripChange } from '../lib/logbook.svelte.js';
  import { formatDate, formatDateTime, formatDuration, formatHours, formatNumber, depthUnit, formatDepth } from '../lib/format.js';
  import { t } from '../lib/i18n.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { offerUndo } from '../lib/undo.js';
  import { tripFigures, tripSitePoints, tripSiteNames, tripsOf } from '../lib/trips.js';
  import { tripPhotos } from '../lib/trips.svelte.js';
  import { logDates, logDatesLine } from '../lib/trip-text.js';
  import { mediaState, openOriginal } from '../lib/dive-media.svelte.js';
  import { shareMedia } from '../lib/media-share.js';

  /** @type {{ f7route: { params: { id: string } }, f7router: any }} */
  let { f7route, f7router } = $props();
  const uid = $props.id();
  const menuClass = `bc-trip-free-menu-${uid}`;
  const diveMenuClass = `bc-trip-free-dive-menu-${uid}`;

  const ios = theme.ios;
  const desk = $derived(layout.desktop);
  let tripId = $state(Number(f7route.params.id));

  /** The core's trip: its notes (the dives and the place come from the logbook's list). */
  let detail = $state(/** @type {import('benthic-core').TripDetail|null} */ (null));
  const readDetail = async () => {
    detail = Number.isFinite(tripId) ? await BenthicCore.getTrip({ tripId }).catch(() => null) : null;
  };
  onMount(readDetail);

  // After an undo of a trip step, the trip again.
  $effect(() => {
    const changed = logbook.editedTrip;
    if (changed && changed.tripId && (changed.tripId === tripId || !logbook.dives.some((d) => d.trip?.id === tripId))) {
      tripId = changed.tripId;
      detail = changed;
    }
  });

  const trip = $derived(tripsOf(/** @type {any} */ (logbook.dives)).find((x) => x.key === tripId) ?? null);
  const figures = $derived(trip ? tripFigures(trip.dives) : null);
  const notes = $derived(detail && detail.tripId === tripId ? detail.notes : '');
  const dates = $derived(trip ? logDates(trip.start, trip.end) : '');

  /** « 31 m »: whole metres (feet are whole already); the desktop writes a decimal (« 28,7 m », bureau-voyage-plongees). @param {number} mm */
  const depth = (mm) => (desk || logbook.prefs.length === 'ft' ? formatDepth(mm, logbook.prefs) : `${formatNumber(Math.round(mm / 1000), 0)} ${depthUnit(logbook.prefs)}`);

  /** A dive's line: « Palancar Gardens · 52 min · 24 m », or « 45 min · 24 m · site à préciser ». @param {import('../lib/trips.js').LogDive} d */
  function diveLine(d) {
    const figs = [formatDuration(d.durationSeconds ?? 0, 'minutes'), d.maxDepthMm ? depth(d.maxDepthMm) : ''].filter(Boolean);
    return (d.site ? [d.site, ...figs] : [...figs, t('tripScreen.siteNotSetLine')]).join(' · ');
  }

  // ---- The sites, in dive order (read from the dives, as Benthic+'s sheet) ----
  /** @type {{ n: number, name: string, latUdeg: number, lonUdeg: number }[]} */
  let points = $state([]);
  let pointsFor = '';
  $effect(() => {
    const ids = trip?.dives.map((d) => d.id) ?? [];
    const key = ids.join(',');
    if (key === pointsFor) return;
    pointsFor = key;
    (async () => {
      const details = [];
      for (const id of ids) {
        const d = await BenthicCore.getDive({ id }).catch(() => null);
        if (d) details.push({ site: d.site, siteCoordinates: d.siteCoordinates });
      }
      if (pointsFor === key) points = tripSitePoints(details);
    })();
  });
  const siteNames = $derived(trip ? tripSiteNames(trip.dives) : []);
  /** @type {any} */
  let map = $state();

  // ---- The photos of its dives ----
  /** @type {Awaited<ReturnType<typeof tripPhotos>>} */
  let photos = $state([]);
  $effect(() => {
    mediaState.rev;
    const tr = trip;
    (async () => {
      photos = tr ? await tripPhotos(null, tr).catch(() => []) : [];
    })();
  });
  /** Three thumbnails and « +N »; four when there are four. */
  const PHOTO_ROW = 3;
  const shownPhotos = $derived(photos.slice(0, photos.length > PHOTO_ROW + 1 ? PHOTO_ROW : PHOTO_ROW + 1));
  let viewer = $state(/** @type {number|null} */ (null));
  /** @param {string[]} hashes */
  async function sharePhotos(hashes) {
    try {
      await shareMedia(photos.filter((p) => hashes.includes(p.hash)).map((p) => p.item), openOriginal);
    } catch (e) {
      if (!/cancel|abort|dismiss/i.test(String(/** @type {any} */ (e)?.message))) showSnackbar(t('detail.mediaShareFailed'));
    }
  }

  // ---- The dives: the first ones, then « Voir les N plongées » ----
  /** Four on a phone and the desktop, three in a tablet's pane (android-tablette-voyage-plongees-paysage). */
  const diveRows = $derived(!desk && layout.split ? 3 : 4);
  let allDives = $state(false);
  const shownDives = $derived(trip ? (allDives ? trip.dives : trip.dives.slice(0, diveRows)) : []);

  // ---- The trip's steps (the logbook's) ----
  /** @param {Parameters<typeof tripChange>[0]} options */
  async function change(options) {
    try {
      const result = await tripChange(options);
      const next = result.trip;
      if (!next || next.tripId === 0) {
        f7router.back(); // the trip no longer exists (ungrouped)
      } else {
        tripId = next.tripId;
        detail = next;
      }
      offerUndo(t('tripScreen.done'), (undone) => {
        if (undone?.trip && undone.trip.tripId) {
          tripId = undone.trip.tripId;
          detail = undone.trip;
        }
      });
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Trip change', code);
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
    }
  }

  /** Lieu or Notes, in a dialog (phone, tablet). @param {'location'|'notes'} field */
  function editField(field) {
    if (!trip) return;
    const current = field === 'location' ? trip.location : notes;
    f7.dialog.prompt(
      field === 'location' ? t('tripScreen.placePrompt') : t('tripScreen.notesPrompt'),
      field === 'location' ? t('tripScreen.place') : t('tripScreen.notes'),
      (/** @type {string} */ value) => change({ action: field, tripId, value: value.trim() }),
      undefined,
      current,
    );
  }

  /** Lieu or Notes, in place (desktop). @param {'location'|'notes'} field @param {string|string[]|number} value */
  async function saveField(field, value) {
    const text = String(value).trim();
    if (text === (field === 'location' ? (trip?.location ?? '') : notes)) return true;
    await change({ action: field, tripId, value: text });
    return true;
  }

  /** Trips of the logbook other than this one, the closest in time first. */
  function otherTrips() {
    if (!trip) return [];
    const start = new Date(trip.start).getTime();
    /** @type {Map<number, {id: number, location: string, date: string}>} */
    const trips = new Map();
    for (const d of logbook.dives) {
      if (!d.trip || d.trip.id === tripId) continue;
      const e = trips.get(d.trip.id) ?? { id: d.trip.id, location: d.trip.location, date: d.date };
      if (d.date < e.date) e.date = d.date;
      trips.set(d.trip.id, e);
    }
    return [...trips.values()].sort((a, b) => Math.abs(new Date(a.date).getTime() - start) - Math.abs(new Date(b.date).getTime() - start)).slice(0, 8);
  }

  /** Dives in no trip, the closest in time first. */
  function looseDives() {
    if (!trip) return [];
    const start = new Date(trip.start).getTime();
    return logbook.dives
      .filter((d) => !d.trip)
      .sort((a, b) => Math.abs(new Date(a.date).getTime() - start) - Math.abs(new Date(b.date).getTime() - start))
      .slice(0, 8);
  }

  function chooseTripToMerge() {
    const trips = otherTrips();
    if (!trips.length) return showSnackbar(t('tripScreen.noOtherTrip'));
    f7.actions
      .create({
        buttons: [
          [
            { text: t('tripScreen.mergeWith'), label: true },
            ...trips.map((other) => ({
              text: `${other.location || t('tripScreen.placeToSpecify')} · ${formatDate(other.date)}`,
              onClick: () => change({ action: 'merge', tripId, otherId: other.id }),
            })),
          ],
          [{ text: t('logbook.cancel'), bold: true }],
        ],
      })
      .open();
  }

  function chooseDiveToAdd() {
    const dives = looseDives();
    if (!dives.length) return showSnackbar(t('tripScreen.noLooseDive'));
    f7.actions
      .create({
        buttons: [
          [
            { text: t('tripScreen.addDive'), label: true },
            ...dives.map((d) => ({
              text: `${formatDateTime(d.date)} · ${d.site || t('dive.siteNotSet')}`,
              onClick: () => change({ action: 'add', tripId, diveIds: [d.id] }),
            })),
          ],
          [{ text: t('logbook.cancel'), bold: true }],
        ],
      })
      .open();
  }

  function confirmUngroup() {
    confirmAction({
      title: t('tripScreen.ungroupTitle'),
      text: t('tripScreen.ungroupText'),
      action: t('tripScreen.ungroupConfirm'),
      onConfirm: () => change({ action: 'ungroup', tripId }),
    });
  }

  /** @param {number} id */
  const openDive = (id) => f7router.navigate(`/trips/${tripId}/dives/${diveParamOf(id)}`);

  // ---- A dive's menu: ⋮ on Android ----
  /** @type {{ id: number, index: number }|null} */
  let menuDive = $state(null);
  /** @param {MouseEvent} e @param {{ id: number }} dive @param {number} index */
  async function diveMenu(e, dive, index) {
    e.preventDefault();
    e.stopPropagation();
    const target = /** @type {HTMLElement} */ (e.currentTarget);
    menuDive = { id: dive.id, index };
    await tick();
    f7.popover.open(`.${diveMenuClass}`, target);
  }

  // ---- The desktop: the trip's ⋮ under its button, a dive's menu at the pointer ----
  let deskMenu = $state(/** @type {{ x: number, y: number, align: 'start'|'end', dive: { id: number, index: number }|null }|null} */ (null));
  /** @type {HTMLElement|undefined} */
  let deskMoreButton = $state();
  function openDeskMore() {
    if (!deskMoreButton) return;
    const r = deskMoreButton.getBoundingClientRect();
    deskMenu = { x: r.right, y: r.bottom + 4, align: 'end', dive: null };
  }
  /** @param {MouseEvent} e @param {{ id: number }} dive @param {number} index */
  function deskDiveMenu(e, dive, index) {
    if (!desk) return;
    e.preventDefault();
    deskMenu = { x: e.clientX, y: e.clientY, align: 'start', dive: { id: dive.id, index } };
  }
  function closeDeskMenu() {
    const fromButton = deskMenu && !deskMenu.dive;
    deskMenu = null;
    if (fromButton) deskMoreButton?.focus();
  }
  const deskEntries = $derived(
    /** @type {import('../lib/desktop-table.js').MenuEntry[]} */ (
      deskMenu?.dive
        ? [
            { key: 'open', label: 'tripScreen.openDive', icon: 'arrowRight' },
            { key: 'remove', label: 'tripScreen.removeDive', icon: 'remove' },
            ...(deskMenu.dive.index > 0 ? [{ key: 'split', label: 'tripScreen.splitHere', icon: 'split' }] : []),
          ]
        : [
            { key: 'add', label: 'tripScreen.addDives', icon: 'plus' },
            { key: 'separator' },
            { key: 'merge', label: 'tripScreen.merge', icon: 'merge' },
            { key: 'ungroup', label: 'tripScreen.ungroup', icon: 'ungroup' },
          ]
    ),
  );
  /** @param {string} key */
  function deskChoose(key) {
    const dive = deskMenu?.dive;
    deskMenu = null;
    if (key === 'add') chooseDiveToAdd();
    else if (key === 'merge') chooseTripToMerge();
    else if (key === 'ungroup') confirmUngroup();
    else if (dive && key === 'open') openDive(dive.id);
    else if (dive && key === 'remove') change({ action: 'remove', diveId: dive.id });
    else if (dive && key === 'split') change({ action: 'split', diveId: dive.id });
  }

  // ---- iOS: a swipe to the left on a dive shows « Retirer du voyage » ----
  const SWIPE_ACTION = 96;
  /** The dive whose row is open, and how far. */
  let swiped = $state(/** @type {number|null} */ (null));
  let swipeX = $state(0);
  let dragging = $state(/** @type {number|null} */ (null));
  /**
   * @param {HTMLElement} node
   * @param {number} id
   */
  function swipeRow(node, id) {
    if (!ios || desk) return;
    let start = 0;
    horizontalSwipe(node, {
      accept: () => true,
      move(dx) {
        if (dragging !== id) {
          dragging = id;
          start = swiped === id ? -SWIPE_ACTION : 0;
          if (swiped !== id) swiped = null;
        }
        swipeX = Math.min(0, Math.max(-SWIPE_ACTION * 1.5, start + dx));
      },
      end(dx, velocity) {
        const x = Math.min(0, start + dx);
        const open = x < -SWIPE_ACTION / 2 || velocity < -0.3;
        const target = open ? -SWIPE_ACTION : 0;
        const { ms } = settle(x, target, velocity);
        dragging = null;
        swipeX = target;
        swiped = open ? id : null;
        setTimeout(() => {
          if (!open && swiped === null) swipeX = 0;
        }, ms);
      },
      cancel() {
        dragging = null;
        swiped = null;
        swipeX = 0;
      },
    });
  }
  /** @param {MouseEvent} e @param {number} id */
  function rowClick(e, id) {
    e.preventDefault();
    if (swiped !== null) {
      swiped = null;
      swipeX = 0;
      return;
    }
    openDive(id);
  }
</script>

{#snippet header()}
  {#if trip}
    {#if desk}
      <header class="bc-trip-free--desk-head">
        <span class="bc-trip-free--desk-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 8h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"></path><path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8"></path></svg></span>
        <h2 class="bc-trip-free--desk-title">{trip.location || t('trip.startingOn', { date: formatDate(trip.start) })}</h2>
        <button type="button" class="bc-trip-free--desk-more" aria-label={t('detail.moreOptions')} title={t('detail.moreOptions')} aria-haspopup="menu" aria-expanded={!!deskMenu && !deskMenu.dive} bind:this={deskMoreButton} onclick={openDeskMore}><Icon name="more" size={22} /></button>
      </header>
      <p class="bc-trip-free--desk-line">
        {[trip.location ? t('tripScreen.kickerDesktop', { dates }) : logDatesLine(trip.start, trip.end), trip.autogen ? t('tripScreen.divesAuto', { n: trip.dives.length }) : ''].filter(Boolean).join(' · ')}
      </p>
    {:else}
      <header class="bc-trip-free--head">
        <p class="bc-trip-free--kicker bc-value">{ios ? logDatesLine(trip.start, trip.end) : t('tripScreen.kicker', { range: dates })}</p>
        <h1 class="bc-trip-free--place">{trip.location || t('tripScreen.placeToSpecify')}</h1>
        {#if trip.autogen}<p class="bc-trip-free--sub">{t('tripScreen.divesAuto', { n: trip.dives.length })}</p>{/if}
      </header>
    {/if}
  {/if}
{/snippet}

{#snippet figuresCard()}
  {#if figures}
    <div class="bc-trip-free--figures">
      <span class="bc-trip-free--figure"><span class="bc-trip-free--figure-value">{formatNumber(figures.count, 0)}</span><span class="bc-trip-free--figure-label">{t('trips.figureDives', { n: figures.count })}</span></span>
      <span class="bc-trip-free--figure"><span class="bc-trip-free--figure-value">{formatHours(figures.seconds)}</span><span class="bc-trip-free--figure-label">{t('trips.underWater')}</span></span>
      <span class="bc-trip-free--figure"><span class="bc-trip-free--figure-value">{depth(figures.maxDepthMm)}</span><span class="bc-trip-free--figure-label">{t('trips.deepest')}</span></span>
    </div>
  {/if}
{/snippet}

{#snippet sitesTitle()}<h2 class="bc-trip-free--title">{t('trips.sites')}</h2>{/snippet}
{#snippet sitesCard()}
  <div class="bc-trip-free--card bc-trip-free--map-card">
    <SiteMap bind:this={map} {points} linked names="atZoom" height={desk ? '150px' : '180px'} label={t('trips.mapLabel')} credits={false}>
      {#snippet overlay(/** @type {boolean} */ full)}
        {#if !full}<span class="bc-trip-free--map-chip">{t('trips.sitesCount', { n: points.length })}</span>{/if}
      {/snippet}
    </SiteMap>
    <button type="button" class="bc-trip-free--map-link" onclick={() => map?.enterFullScreen()}>
      <span>{siteNames.join(', ')}</span><Icon name="chevron" size={desk ? 18 : 20} />
    </button>
  </div>
{/snippet}

{#snippet photosTitle()}<h2 class="bc-trip-free--title">{t('trips.photos')}</h2>{/snippet}
{#snippet photosList()}
  <div class="bc-trip-free--photos">
    {#each shownPhotos as p, i (p.hash)}
      <button type="button" class="bc-trip-free--photo" aria-label={t('trips.photo')} onclick={() => (viewer = i)}><img src={p.thumbSrc} alt="" /></button>
    {/each}
    {#if photos.length > PHOTO_ROW + 1}
      <button type="button" class="bc-trip-free--photo bc-trip-free--photo-more" aria-label={t('trips.morePhotos', { n: photos.length - PHOTO_ROW })} onclick={() => (viewer = PHOTO_ROW)}>+{formatNumber(photos.length - PHOTO_ROW, 0)}</button>
    {/if}
  </div>
{/snippet}

{#snippet sitesSection()}
  {#if points.length}
    <section class="bc-trip-free--section">{@render sitesTitle()}{@render sitesCard()}</section>
  {/if}
{/snippet}

{#snippet photosSection()}
  {#if photos.length}
    <section class="bc-trip-free--section">{@render photosTitle()}{@render photosList()}</section>
  {/if}
{/snippet}

{#snippet tripSection()}
  {#if trip}
    <section class="bc-trip-free--section">
      <h2 class="bc-trip-free--title">{t('tripScreen.trip')}</h2>
      {#if desk}
        <div class="bc-trip-free--desk-fields">
          <DesktopEditField name="tripLocation" kind="text" label={t('tripScreen.place')} value={trip.location} invitation={t('tripScreen.addPlace')} onsave={(v) => saveField('location', v)} />
          <DesktopEditField name="tripNotes" kind="multiline" label={t('tripScreen.notes')} value={notes} invitation={t('tripScreen.addNotes')} onsave={(v) => saveField('notes', v)} />
        </div>
      {:else}
        <div class="bc-trip-free--card">
          <button type="button" class="bc-trip-free--row" onclick={() => editField('location')}>
            <span class="bc-trip-free--texts"><span class="bc-trip-free--label">{t('tripScreen.place')}</span><span class="bc-trip-free--value">{trip.location || t('tripScreen.addPlace')}</span></span>
            <span class="bc-trip-free--chevron"><Icon name="chevron" size={ios ? 14 : 20} weight={ios ? 2.6 : 2} /></span>
          </button>
          <button type="button" class="bc-trip-free--row" onclick={() => editField('notes')}>
            <span class="bc-trip-free--texts"><span class="bc-trip-free--label">{t('tripScreen.notes')}</span><span class="bc-trip-free--value bc-trip-free--notes">{notes || t('tripScreen.addNotes')}</span></span>
            <span class="bc-trip-free--chevron"><Icon name="chevron" size={ios ? 14 : 20} weight={ios ? 2.6 : 2} /></span>
          </button>
        </div>
      {/if}
    </section>
  {/if}
{/snippet}

{#snippet divesSection()}
  {#if trip}
    <section class="bc-trip-free--section">
      <h2 class="bc-trip-free--title">{t('tripScreen.divesTitle')}</h2>
      <div class="bc-trip-free--card">
        {#each shownDives as dive, i (dive.id)}
          <div class="bc-trip-free--dive-wrap" class:bc-trip-free--swiped={swiped === dive.id}>
            {#if ios && !desk}
              <button type="button" class="bc-trip-free--swipe-action" tabindex={swiped === dive.id ? 0 : -1} aria-hidden={swiped !== dive.id} onclick={() => ((swiped = null), (swipeX = 0), change({ action: 'remove', diveId: dive.id }))}>{t('tripScreen.removeDive')}</button>
            {/if}
            <div
              class="bc-trip-free--dive"
              style:translate={ios && (swiped === dive.id || dragging === dive.id) ? `${swipeX}px 0` : undefined}
              style:transition={dragging === dive.id ? 'none' : undefined}
              use:swipeRow={dive.id}
            >
              <a href={`/trips/${tripId}/dives/${diveParamOf(dive.id)}`} class="bc-trip-free--dive-link" onclick={(e) => rowClick(e, dive.id)} oncontextmenu={(e) => deskDiveMenu(e, dive, i)}>
                <span class="bc-trip-free--texts">
                  <span class="bc-trip-free--dive-date bc-value">{formatDateTime(dive.date)}</span>
                  <span class="bc-trip-free--dive-line">{diveLine(dive)}</span>
                </span>
                {#if ios || desk}<span class="bc-trip-free--chevron"><Icon name="chevron" size={ios ? 14 : 20} weight={ios ? 2.6 : 2} /></span>{/if}
              </a>
              {#if !ios && !desk}
                <button type="button" class="bc-trip-free--dive-more" aria-label={t('detail.moreOptions')} onclick={(e) => diveMenu(e, dive, i)}><Icon name="more" weight={4} /></button>
              {/if}
            </div>
          </div>
        {/each}
        {#if trip.dives.length > diveRows && !allDives}
          <button type="button" class="bc-trip-free--see-all" onclick={() => (allDives = true)}>
            <span>{t('trips.seeAll', { n: trip.dives.length })}</span>
            {#if !ios}<span class="bc-trip-free--chevron"><Icon name="chevron" size={20} /></span>{/if}
          </button>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet body()}
  {#if trip}
    <div class="bc-trip-free--body" class:bc-trip-free--desk={desk}>
      {@render header()}
      {#if desk}
        {@render figuresCard()}
        {#if points.length || photos.length}
          <div class="bc-trip-free--pair">
            {#if points.length}<section class="bc-trip-free--section bc-trip-free--pair-map">{@render sitesTitle()}{@render sitesCard()}</section>{/if}
            {#if photos.length}<section class="bc-trip-free--section bc-trip-free--pair-photos">{@render photosTitle()}{@render photosList()}</section>{/if}
          </div>
        {/if}
        {@render tripSection()}
        {@render divesSection()}
      {:else}
        <div class="bc-trip-free--columns">
          <div class="bc-trip-free--column">
            {@render figuresCard()}
            {@render sitesSection()}
            {@render photosSection()}
          </div>
          <div class="bc-trip-free--column">
            {@render tripSection()}
            {@render divesSection()}
          </div>
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

<Page class="bc-trip-free{ios ? ' bc-trip-free--ios' : ''}">
  {#if !desk}
    <Navbar title={ios ? t('detail.trip') : undefined}>
      {#snippet left()}
        {#if ios && layout.phone}
          <Link back><i class="icon icon-back"></i><span>{t('tabs.logbook')}</span></Link>
        {:else}
          <Link back iconOnly><i class="icon icon-back"></i><span class="bc-sr-only">{t('detail.back')}</span></Link>
        {/if}
      {/snippet}
      {#snippet right()}
        {#if trip}
          {#if ios}
            <Link iconOnly onClick={chooseDiveToAdd}><Icon name="plus" size={24} weight={2.2} /><span class="bc-sr-only">{t('tripScreen.addDives')}</span></Link>
            <Link iconOnly popoverOpen={`.${menuClass}`}><Icon name="ellipsis" size={28} /><span class="bc-sr-only">{t('tripScreen.moreOptionsList')}</span></Link>
          {:else}
            <Link iconOnly popoverOpen={`.${menuClass}`}><Icon name="more" size={24} weight={4} /><span class="bc-sr-only">{t('detail.moreOptions')}</span></Link>
          {/if}
        {/if}
      {/snippet}
    </Navbar>
  {/if}

  {@render body()}

  <!-- The trip's menu (⋮ on Android, … on iOS) and a dive's (Android). -->
  <Popover class="bc-menu bc-trip-free-menu {menuClass}" backdrop={false}>
    <List noChevron>
      {#if !ios}
        <MenuItem icon="plus" text={t('tripScreen.addDives')} onclick={chooseDiveToAdd} />
        <li class="bc-menu-divider" role="separator"></li>
      {/if}
      <MenuItem icon="merge" text={t('tripScreen.merge')} onclick={chooseTripToMerge} />
      <MenuItem icon="ungroup" text={t('tripScreen.ungroup')} destructive onclick={confirmUngroup} />
    </List>
  </Popover>
  <Popover class="bc-menu bc-trip-free-dive-menu {diveMenuClass}" backdrop={false}>
    <List noChevron>
      {#if menuDive}
        {@const d = menuDive}
        <MenuItem icon="arrowRight" text={t('tripScreen.openDive')} onclick={() => openDive(d.id)} />
        <MenuItem icon="remove" text={t('tripScreen.removeDive')} onclick={() => change({ action: 'remove', diveId: d.id })} />
        {#if d.index > 0}
          <MenuItem icon="split" text={t('tripScreen.splitHere')} onclick={() => change({ action: 'split', diveId: d.id })} />
        {/if}
      {/if}
    </List>
  </Popover>
</Page>

{#if deskMenu}
  <DesktopContextMenu x={deskMenu.x} y={deskMenu.y} heading="" entries={deskEntries} align={deskMenu.align} onchoose={deskChoose} onclose={closeDeskMenu} />
{/if}
<MediaViewer open={viewer !== null} start={viewer ?? 0} items={photos.map((p) => p.item)} readOnly load={openOriginal} onclose={() => (viewer = null)} onshare={sharePhotos} onremove={() => {}} onreplace={() => {}} />

<style>
  @layer bc.components {
    :global(.page.bc-trip-free) {
      background: var(--bc-background);
      --bc-trip-free-radius: 16px;
      --bc-trip-free-gutter: 16px;
    }

    :global(.page.bc-trip-free.bc-trip-free--ios) {
      --bc-trip-free-radius: 20px;
    }

    .bc-trip-free--body {
      container-type: inline-size;
      padding-bottom: 32px;
    }

    /* ---- The header (voyage-android-plongees: the dates, then the place in 32 px; iOS: 34 px) ---- */
    .bc-trip-free--head {
      padding: 16px 20px 0;
    }

    .bc-trip-free--kicker,
    .bc-trip-free--sub {
      margin: 0;
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trip-free--sub {
      margin-top: 4px;
    }

    .bc-trip-free--place {
      margin: 2px 0 0;
      font-size: 32px;
      line-height: 38px;
      font-weight: 800;
      overflow-wrap: anywhere;
    }

    :global(.bc-trip-free--ios) {
      .bc-trip-free--kicker,
      .bc-trip-free--sub {
        color: var(--bc-ios-secondary-label);
      }

      .bc-trip-free--place {
        font-size: 34px;
        line-height: 41px;
        font-weight: 700;
      }
    }

    /* ---- The figures ---- */
    .bc-trip-free--figures {
      margin: 20px var(--bc-trip-free-gutter) 0;
      padding: 16px;
      border-radius: var(--bc-trip-free-radius);
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      background: var(--bc-surface);
    }

    .bc-trip-free--figure {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .bc-trip-free--figure-value {
      font-size: 22px;
      line-height: 28px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .bc-trip-free--figure-label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* ---- Sections ---- */
    .bc-trip-free--title {
      margin: 22px var(--bc-trip-free-gutter) 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    :global(.bc-trip-free--ios) .bc-trip-free--title {
      margin: 24px 32px 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      text-transform: uppercase;
      color: var(--bc-ios-secondary-label);
    }

    .bc-trip-free--card {
      margin: 0 var(--bc-trip-free-gutter);
      border-radius: var(--bc-trip-free-radius);
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-trip-free--map-card {
      position: relative;
    }

    .bc-trip-free--map-chip {
      position: absolute;
      right: 12px;
      bottom: 10px;
      z-index: 2;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      line-height: 16px;
      background: var(--bc-surface);
      color: var(--bc-text);
      pointer-events: none;
    }

    .bc-trip-free--map-link {
      width: 100%;
      min-height: 48px;
      padding: 0 16px;
      border: none;
      display: flex;
      align-items: center;
      gap: 12px;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-align: start;
      cursor: pointer;

      span {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      :global(svg) {
        color: var(--bc-text-2);
      }
    }

    .bc-trip-free--photos {
      display: flex;
      gap: 8px;
      padding: 0 var(--bc-trip-free-gutter);
    }

    .bc-trip-free--photo {
      flex: none;
      width: 80px;
      height: 80px;
      padding: 0;
      border: none;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bc-trip-doc);
      color: var(--bc-text);
      cursor: pointer;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .bc-trip-free--photo-more {
      font: inherit;
      font-size: 15px;
      font-weight: 600;
    }

    /* ---- Rows: Lieu, Notes, the dives ---- */
    .bc-trip-free--row,
    .bc-trip-free--dive {
      box-sizing: border-box;
      width: 100%;
      min-height: 56px;
      padding: 10px 16px;
      border: none;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      text-decoration: none;
      position: relative;
      cursor: pointer;
    }

    .bc-trip-free--row + .bc-trip-free--row,
    .bc-trip-free--dive-wrap + .bc-trip-free--dive-wrap,
    .bc-trip-free--see-all {
      border-top: 1px solid var(--bc-separator);
    }

    .bc-trip-free--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-trip-free--label,
    .bc-trip-free--dive-date {
      font-size: 16px;
      line-height: 22px;
      color: var(--bc-text);
    }

    .bc-trip-free--value,
    .bc-trip-free--dive-line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trip-free--notes {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      white-space: pre-line;
    }

    .bc-trip-free--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-trip-free--dive-wrap {
      position: relative;
      overflow: hidden;
    }

    .bc-trip-free--dive {
      padding-top: 0;
      padding-bottom: 0;
      transition: translate 250ms ease-out;
      cursor: default;
    }

    /* The whole row opens the dive, but for ⋮ (Android). */
    .bc-trip-free--dive-link {
      flex: 1;
      min-width: 0;
      align-self: stretch;
      padding: 10px 0;
      display: flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }

    .bc-trip-free--dive-more {
      flex: none;
      width: 48px;
      height: 48px;
      margin-right: -12px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-trip-free--swipe-action {
      position: absolute;
      inset: 0 0 0 auto;
      width: 96px;
      border: none;
      background: var(--bc-trip-swipe-remove);
      color: var(--bc-on-trip-swipe-remove);
      font: inherit;
      font-size: 15px;
    }

    .bc-trip-free--see-all {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      padding: 0 16px;
      border-left: none;
      border-right: none;
      border-bottom: none;
      display: flex;
      align-items: center;
      gap: 12px;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-align: start;
      cursor: pointer;

      span:first-child {
        flex: 1;
      }
    }

    /* iOS (ios-voyage-plongees): 60 px rows in 17/15 px, hairlines inset from the left, a small grey chevron. */
    :global(.bc-trip-free--ios) {
      .bc-trip-free--row,
      .bc-trip-free--dive {
        min-height: 60px;
      }

      .bc-trip-free--row {
        padding: 8px 16px;
      }

      .bc-trip-free--dive-link {
        padding: 8px 0;
      }

      .bc-trip-free--texts {
        gap: 0;
      }

      .bc-trip-free--label,
      .bc-trip-free--dive-date {
        font-size: 17px;
        line-height: 22px;
      }

      .bc-trip-free--value,
      .bc-trip-free--dive-line {
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-ios-secondary-label);
      }

      .bc-trip-free--chevron {
        color: var(--bc-trip-ios-hint);
      }

      .bc-trip-free--row + .bc-trip-free--row,
      .bc-trip-free--dive-wrap + .bc-trip-free--dive-wrap,
      .bc-trip-free--see-all {
        border-top: none;

        &::before {
          content: '';
          position: absolute;
          z-index: 1;
          top: 0;
          left: 16px;
          right: 0;
          border-top: 0.5px solid var(--bc-separator);
        }
      }

      .bc-trip-free--see-all {
        position: relative;
      }

      .bc-trip-free--see-all {
        min-height: 44px;
        font-size: 17px;
        font-weight: 400;
      }
    }

    /* ---- A wide pane (Android tablet, iPad): two columns under the header ---- */
    @container (min-width: 600px) {
      .bc-trip-free--columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0;
        align-items: start;
      }

      .bc-trip-free--column:last-child > .bc-trip-free--section:first-child > .bc-trip-free--title {
        margin-top: 20px;
      }
    }

    /* ---- The desktop (bureau-voyage-plongees): the pane's own header, Sites and Photos side by side, fields in place ---- */
    .bc-trip-free--desk {
      --bc-trip-free-gutter: 0px;
      padding: 20px 24px 32px;
    }

    .bc-trip-free--desk-head {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .bc-trip-free--desk-icon {
      display: flex;

      svg {
        fill: none;
        stroke: var(--bc-secondary);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-trip-free--desk-title {
      flex: 1;
      min-width: 0;
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .bc-trip-free--desk-more {
      flex: none;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text);
      cursor: pointer;

      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }

      &[aria-expanded='true'] {
        background: color-mix(in srgb, var(--bc-table-selected) 95%, transparent);
      }
    }

    .bc-trip-free--desk-line {
      margin: 4px 0 0 36px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trip-free--desk {
      .bc-trip-free--figures {
        margin-top: 16px;
        padding: 14px 0;
        text-align: center;
      }

      .bc-trip-free--figure {
        gap: 0;
      }

      .bc-trip-free--title {
        margin: 16px 4px 8px;
        font-weight: 600;
      }

      .bc-trip-free--dive-link {
        padding: 8px 0;
      }

      .bc-trip-free--dive-date {
        font-size: 15px;
        line-height: 20px;
      }

      .bc-trip-free--dive-line {
        font-size: 13px;
        line-height: 18px;
      }

      .bc-trip-free--dive-wrap + .bc-trip-free--dive-wrap {
        border-top: none;

        &::before {
          content: '';
          position: absolute;
          z-index: 1;
          top: 0;
          left: 16px;
          right: 0;
          border-top: 1px solid var(--bc-row-divider);
        }
      }

      .bc-trip-free--dive:hover {
        background: color-mix(in srgb, var(--bc-text) 4%, var(--bc-surface));
      }
    }

    .bc-trip-free--pair {
      display: flex;
      gap: 16px;
      align-items: flex-start;

      .bc-trip-free--map-link {
        min-height: 40px;
        padding: 0 14px;
        gap: 10px;
      }
    }

    .bc-trip-free--pair-map {
      flex: 1.4;
      min-width: 0;
    }

    .bc-trip-free--pair-photos {
      flex: 1;
      min-width: 0;

      .bc-trip-free--photos {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }

      .bc-trip-free--photo {
        width: 100%;
        height: 91px;
      }
    }

    .bc-trip-free--desk-fields {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  }
</style>
