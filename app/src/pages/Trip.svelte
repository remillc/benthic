<script>
  // @ts-check
  // A trip (task 2026-12-06-523, with 524 and 525; docs/mockups/profil-voyage-android.dc.html, profil-voyage-menu-android,
  // ios-profil-voyage, android-tablette-profil-voyage-paysage, tablette-profil-voyage, bureau-profil-voyage), opened from the
  // Logbook and from « Voyages » in the profile. From the top: the cover (type, place, region and country, dates), the figures,
  // the map of the sites joined in dive order, the photos, Souvenirs, Organisation, Sur place, Sécurité sur place, Notes and
  // the dives. A row without a value is not shown. Wide (a tablet in landscape, the desktop): two columns under the cover.
  // The place and the notes are the logbook's (Subsurface's trip); every other field is the trip's Benthic file
  // (lib/trips.svelte.js). The trip's steps of the old screen stay, each one undoable: remove a dive or split the trip there (a
  // long press or a right click on a dive), add dives, merge with another trip, ungroup. The trip id is that of the current
  // load: never stored.
  // A trip with no dive yet (task 2026-12-16-610; profil-voyage-vide-android, ios-profil-voyage-vide, …-voyage-vide): its route
  // is « /trips/f-<file id> »; the sheet shows the cover, a card that says which dives will join, and Organisation, each row
  // with « Non indiqué » when empty. Once dives join, the same page shows the trip they made. No floating toolbar (task 610):
  // the actions are at the top right, « Ajouter des plongées » first in the ⋮ menu, which opens under its button.
  import { onDestroy, onMount } from 'svelte';
  import { Page, Link, List, Popover, f7, theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import MenuItem from '../components/MenuItem.svelte';
  import Icon from '../components/Icon.svelte';
  import SiteMap from '../components/SiteMap.svelte';
  import MediaViewer from '../components/MediaViewer.svelte';
  import TripDocTile from '../components/TripDocTile.svelte';
  import TripCoverSheet from '../components/TripCoverSheet.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { profileWide } from '../lib/profile-frame.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { diveParamOf } from '../lib/dive-id.js';
  import { logbook, shiftDives, tripChange } from '../lib/logbook.svelte.js';
  import { diver, loadProfile } from '../lib/profile.svelte.js';
  import { kindLabel, documentTitle } from '../lib/documents-text.js';
  import { formatDate, formatDateTime, formatDuration, formatHours, formatNumber, depthUnit, formatDepth } from '../lib/format.js';
  import { t, tValue, currentLanguage } from '../lib/i18n.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { gear } from '../lib/inventory.svelte.js';
  import { fillEmptyTrip } from '../lib/trip-joins.svelte.js';
  import { signalAccountData } from '../lib/account-sync-signal.js';
  import { offerUndo } from '../lib/undo.js';
  import { tripFigures, tripSitePoints, tripSiteNames, zoneShiftOffer, zoneUnchecked, fileIdOfKey, isEmptyTrip, emptyTripKey, photoTiles, photoDiveOf, wildlifeIntoNotes } from '../lib/trips.js';
  import { tripsState, loadTrips, tripWithFile, filesByTrip, tripStore, saveTrip, tripPhotos, tripPhotosEnabled, addTripPhotos, openTripDocument } from '../lib/trips.svelte.js';
  import { tripPlace, tripDates, regionLine, dayRange, diveLine, zoneLabel, shiftText } from '../lib/trip-text.js';
  import { mediaState, openOriginal } from '../lib/dive-media.svelte.js';
  import { shareMedia, downloadPhoto } from '../lib/media-share.js';
  import { Share } from '@capacitor/share';
  import SpeciesThumb from '../components/SpeciesThumb.svelte';
  import SpeciesNameTag from '../components/SpeciesNameTag.svelte';
  import { diveKeyOf } from '../lib/inventory.js';
  import { tripSpecies, speciesParam } from '../lib/species.js';
  import { speciesPlus, ensureSpecies, summaries } from '../lib/species.svelte.js';

  // `embedded`: no page of its own, the trip shown beside the desktop's list of trips (pages/Trips.svelte, task
  // 2026-12-13-592).
  /** @type {{ f7route: { params: { id: string } }, f7router: any, embedded?: boolean }} */
  let { f7route, f7router, embedded = false } = $props();
  /** Two trips can be in the page stack (the list's, then the one chosen): each has its own menus. */
  const uid = $props.id();
  const menuClass = `bc-trip-menu-${uid}`;
  const diveMenuClass = `bc-trip-dive-menu-${uid}`;

  const ios = theme.ios;
  /** A trip with no dive yet: the id of its file (« /trips/f-<id> »). */
  const fileKey = fileIdOfKey(f7route.params.id);
  let tripId = $state(fileKey ? NaN : Number(f7route.params.id));

  /** The core's trip: its notes (the dives and the place come from the logbook's list). @type {import('benthic-core').TripDetail|null} */
  let detail = $state(null);
  const readDetail = async () => {
    detail = Number.isNaN(tripId) ? null : await BenthicCore.getTrip({ tripId }).catch(() => null);
  };
  onMount(() => {
    readDetail();
    loadTrips();
    loadProfile();
    if (speciesPlus()) ensureSpecies();
  });

  // After an undo of a trip step, the trip again.
  $effect(() => {
    const changed = logbook.editedTrip;
    if (changed && changed.tripId) {
      if (changed.tripId === tripId || !logbook.dives.some((d) => d.trip?.id === tripId)) {
        tripId = changed.tripId;
        detail = changed;
      }
    }
  });

  // A trip with no dive yet: its file; once dives joined it, the trip they made, in place.
  const emptyFile = $derived(fileKey && Number.isNaN(tripId) ? (tripsState.files.find((f) => f.id === fileKey) ?? null) : null);
  $effect(() => {
    if (!fileKey || !Number.isNaN(tripId)) return;
    const f = tripsState.files.find((x) => x.id === fileKey);
    if (!f || isEmptyTrip(f)) return;
    for (const [key, x] of filesByTrip()) if (x.id === fileKey) tripId = key;
    if (!Number.isNaN(tripId)) readDetail();
  });
  const empty = $derived(!!emptyFile && isEmptyTrip(emptyFile));
  const entry = $derived(tripWithFile(tripId));
  const trip = $derived(entry.trip);
  const file = $derived(entry.file ?? emptyFile);
  const figures = $derived(trip ? tripFigures(trip.dives) : null);
  const region = $derived(regionLine(file));
  /** The trip's notes; older « Faune observée » words show at their end until the trip is next saved (task 653). */
  const notes = $derived(
    wildlifeIntoNotes(detail && detail.tripId === tripId ? detail.notes : '', file?.wildlife, (list) => t('species.wildlifeNote', { list })),
  );
  /** Task 653 (Benthic+): the species of the trip's dives, each once, the most seen first. */
  const species = $derived(trip && speciesPlus() ? tripSpecies(summaries(), trip.dives.map((d) => diveKeyOf(/** @type {any} */ (d))), currentLanguage()) : []);
  /** The species shown before « Voir les N espèces ». */
  const SPECIES_SHOWN = 4;

  /** Wide in the profile: the profile's panes, the trip in the right one. */
  const inProfile = $derived(profileWide() && navigation.section === 'profile');
  const wide = $derived(profileWide() || layout.desktop);
  /** A wide desktop window: the list of trips beside the trip, no Back arrow. */
  const panes = $derived(embedded || (inProfile && layout.tripPanes));
  /** Another trip of the list, in place of this one. @param {string} path */
  const pickTrip = (path) => f7router.navigate(path, { reloadCurrent: true, animate: false });

  // ---- The sites, in dive order ----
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

  // ---- Photos and the cover ----
  /** @type {Awaited<ReturnType<typeof tripPhotos>>} */
  let photos = $state([]);
  let photosOn = $state(false);
  $effect(() => {
    mediaState.rev;
    const f = file;
    const tr = trip;
    tripsState.files;
    (async () => {
      photosOn = await tripPhotosEnabled();
      photos = tr || f ? await tripPhotos(f, tr).catch(() => []) : [];
    })();
  });
  const cover = $derived(file?.coverHash ? (photos.find((p) => p.hash === file.coverHash)?.fullSrc ?? '') : '');
  /** Up to six photos all show; more show five, then « +N » (lib/trips.js, photoTiles). */
  const tiles = $derived(photoTiles(photos.length));
  let viewer = $state(/** @type {number|null} */ (null));
  /** @param {string[]} hashes */
  async function sharePhotos(hashes) {
    try {
      await shareMedia(photos.filter((p) => hashes.includes(p.hash)).map((p) => p.item), openOriginal);
    } catch (e) {
      if (!/cancel|abort|dismiss/i.test(String(/** @type {any} */ (e)?.message))) showSnackbar(t('detail.mediaShareFailed'));
    }
  }

  /** The dive of a photo in full screen (« Palancar Gardens · N° 298 »), null for the trip's own photos. @param {{ hash: string }} item */
  const diveOfPhoto = (item) => {
    const p = photos.find((x) => x.hash === item.hash);
    return p && trip ? photoDiveOf(p, trip.dives) : null;
  };
  /** @param {{ hash: string }} item */
  function photoDiveLabel(item) {
    const d = diveOfPhoto(item);
    if (!d) return '';
    const site = d.site || t('dive.siteNotSet');
    return d.number ? t('trips.photoDive', { site, number: d.number }) : site;
  }
  /** The caption's dive, tapped: the viewer closes and the dive opens over the trip. @param {{ hash: string }} item */
  function openPhotoDive(item) {
    const d = diveOfPhoto(item);
    if (!d) return;
    viewer = null;
    f7router.navigate(`/trips/${tripId}/dives/${diveParamOf(d.id)}`);
  }

  // ---- Rows ----
  const favorite = $derived(file?.favoriteDiveId ? (trip?.dives.find((d) => d.benthicId === file.favoriteDiveId) ?? null) : null);
  const certs = $derived((file?.certificationIds ?? []).map((id) => diver.certs.find((c) => c.id === id)).filter((c) => !!c));
  const stay = $derived(file?.arrivesOn ? dayRange(file.arrivesOn, file.leavesOn || file.arrivesOn, { year: true }) : '');
  const organisation = $derived(!!(file?.centre || file?.accommodation || stay || file?.timeZone));
  const onSite = $derived(!!(certs.length || file?.rentedGear || file?.documents?.length));
  const safety = $derived(!!(file?.emergencyNumber || file?.chamber || file?.insuranceLine));
  let allDives = $state(false);
  const DIVE_ROWS = 3;
  const shownDives = $derived(trip ? (allDives ? trip.dives : trip.dives.slice(0, DIVE_ROWS)) : []);

  /** « 31 m »: whole metres (feet are whole already). @param {number} mm */
  const deepest = (mm) => (logbook.prefs.length === 'ft' ? formatDepth(mm, logbook.prefs) : `${formatNumber(Math.round(mm / 1000), 0)} ${depthUnit(logbook.prefs)}`);
  /** @param {number} mm */
  const diveDepth = (mm) => deepest(mm);

  // ---- The time zone ----
  const homeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // The offer is made once per dive: for the dives it was not made for yet (the ones downloaded since), and only them.
  const unchecked = $derived(trip && file ? zoneUnchecked(trip.dives, file) : []);
  const shift = $derived(trip && file?.timeZone ? zoneShiftOffer({ dives: unchecked, timeZone: file.timeZone, homeZone }) : null);
  let shifting = $state(false);
  /** The offer was taken or dismissed for these dives (default: the ones it is made for now). @param {readonly { benthicId?: string }[]} [dives] */
  async function markZoneChecked(dives = unchecked) {
    if (!trip || !file) return;
    const ids = [...(file.zoneCheckedDives ?? []), ...dives.map((d) => d.benthicId ?? '').filter(Boolean)];
    await saveTrip({ id: file.id, trip, fields: { ...file, timeZoneChecked: false, zoneCheckedDives: ids } }).catch(() => null);
  }
  async function applyShift() {
    if (!trip || !shift || shifting) return;
    shifting = true;
    const dives = unchecked;
    try {
      const steps = await shiftDives(dives.map((d) => d.id), shift.seconds);
      await markZoneChecked(dives);
      offerUndo(t('trips.shift.done'), undefined, 6000, steps);
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('trips.shift.failed'));
    } finally {
      shifting = false;
    }
  }

  // ---- A trip with no dive yet ----
  /** « Les plongées du 12 au 19 avril 2027 s’y ajouteront… », or the call to give its dates. */
  const emptyText = $derived(emptyFile?.arrivesOn ? t('trips.emptyDated', { range: dayRange(emptyFile.arrivesOn, emptyFile.leavesOn || emptyFile.arrivesOn, { year: true }) }) : t('trips.emptyUndated'));
  const emptyLine = $derived(emptyFile ? [region, emptyFile.arrivesOn ? tripDates(emptyFile.arrivesOn, emptyFile.leavesOn || emptyFile.arrivesOn) : ''].filter(Boolean).join(' · ') : '');

  /** Dives in no trip, the closest to the trip's arrival (else today) first. */
  function looseNear(/** @type {string} */ day) {
    const start = new Date(day || Date.now()).getTime();
    return logbook.dives
      .filter((d) => !d.trip && d.benthicId)
      .sort((a, b) => Math.abs(new Date(a.date).getTime() - start) - Math.abs(new Date(b.date).getTime() - start))
      .slice(0, 8);
  }

  /** « Ajouter des plongées » on a trip with no dive yet: the chosen dive makes the logbook's trip, with the trip's place. */
  function chooseFirstDive() {
    const f = emptyFile;
    if (!f) return;
    const dives = looseNear(f.arrivesOn ?? '');
    if (!dives.length) return showSnackbar(t('tripScreen.noLooseDive'));
    f7.actions
      .create({
        buttons: [
          [
            { text: t('tripScreen.addDive'), label: true },
            ...dives.map((d) => ({
              text: `${formatDateTime(d.date)} · ${d.site || t('dive.siteNotSet')}`,
              onClick: async () => {
                try {
                  tripId = await fillEmptyTrip(f, [d.id]);
                  readDetail();
                } catch (e) {
                  const code = String(/** @type {any} */ (e)?.message ?? '');
                  console.error('First dive of a trip', code);
                  showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
                }
              },
            })),
          ],
          [{ text: t('logbook.cancel'), bold: true }],
        ],
      })
      .open();
  }

  function confirmDelete() {
    const f = emptyFile;
    if (!f) return;
    confirmAction({
      title: t('trips.deleteTitle'),
      text: t('trips.deleteText'),
      action: t('trips.deleteConfirm'),
      danger: true,
      onConfirm: async () => {
        try {
          await tripStore().removeEmpty(f.id);
          await loadTrips();
          signalAccountData('edit');
          showSnackbar(t('trips.deleted'));
          if (!embedded) f7router.back();
        } catch {
          showSnackbar(t('trips.edit.saveFailed'));
        }
      },
    });
  }

  // ---- The trip's steps (the logbook's) ----
  /** @param {Parameters<typeof tripChange>[0]} options */
  async function change(options) {
    try {
      const result = await tripChange(options);
      const next = result.trip;
      if (!next || next.tripId === 0) {
        if (!embedded) f7router.back();
      } else {
        tripId = next.tripId;
        detail = next;
      }
      offerUndo(t('tripScreen.done'), (undone) => {
        if (undone.trip && undone.trip.tripId) {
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
    if (empty) return chooseFirstDive();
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

  // ---- A dive's menu: a long press, or a right click ----
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let pressTimer;
  let pressed = false;
  /** @type {{ id: number, index: number }|null} */
  let menuDive = $state(null);
  /** @param {HTMLElement} target @param {{ id: number }} dive @param {number} index */
  function openDiveMenu(target, dive, index) {
    menuDive = { id: dive.id, index };
    queueMicrotask(() => f7.popover.open(`.${diveMenuClass}`, target));
  }
  /** @param {PointerEvent} e @param {{ id: number }} dive @param {number} index */
  function pressStart(e, dive, index) {
    if (e.pointerType === 'mouse') return;
    pressed = false;
    const target = /** @type {HTMLElement} */ (e.currentTarget);
    pressTimer = setTimeout(() => {
      pressed = true;
      openDiveMenu(target, dive, index);
    }, 500);
  }
  const pressEnd = () => clearTimeout(pressTimer);
  /** @param {MouseEvent} e @param {{ id: number }} dive @param {number} index */
  function contextMenu(e, dive, index) {
    e.preventDefault();
    clearTimeout(pressTimer);
    pressed = true;
    openDiveMenu(/** @type {HTMLElement} */ (e.currentTarget), dive, index);
  }
  /** @param {MouseEvent} e @param {{ id: number }} dive */
  function openDive(e, dive) {
    e.preventDefault();
    if (pressed) {
      pressed = false;
      return;
    }
    f7router.navigate(`/trips/${tripId}/dives/${diveParamOf(dive.id)}`);
  }
  onDestroy(() => clearTimeout(pressTimer));

  // ---- The cover and sharing ----
  let choosingCover = $state(false);
  /** @type {HTMLInputElement|undefined} */
  let coverInput = $state();
  /**
   * « J’y retournerais » switched from the trip screen (task 2026-12-21-643): saved at once, without the edit form; « Annuler »
   * puts the former state back.
   * @param {boolean} to the state to save
   * @param {boolean} [undo] the former state put back: no new offer
   */
  async function setReturn(to, undo = false) {
    const owner = trip ?? (empty ? { dives: [] } : null);
    if (!owner) return;
    try {
      await saveTrip({ id: file?.id ?? null, trip: /** @type {any} */ (owner), fields: { ...(file ?? {}), wouldReturn: to } });
    } catch {
      return showSnackbar(t('trips.edit.saveFailed'));
    }
    if (undo) return;
    showSnackbar(t(to ? 'trips.returnOn' : 'trips.returnOff'), { action: t('edit.undo'), timeout: 6000, onAction: () => setReturn(!to, true) });
  }

  /** @param {string} hash */
  async function setCover(hash) {
    choosingCover = false;
    const owner = trip ?? (empty ? { dives: [] } : null);
    if (!owner) return;
    try {
      await saveTrip({ id: file?.id ?? null, trip: /** @type {any} */ (owner), fields: { ...(file ?? {}), coverHash: hash } });
    } catch {
      showSnackbar(t('trips.edit.saveFailed'));
    }
  }
  /** @param {Event} e */
  async function coverFromDevice(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const chosen = [...(input.files ?? [])];
    input.value = '';
    const owner = /** @type {any} */ (trip ?? (empty ? { dives: [] } : null));
    if (!chosen.length || !owner) return;
    try {
      const saved = file ?? (await saveTrip({ trip: owner, fields: {} }));
      const before = new Set(photos.map((p) => p.hash));
      await addTripPhotos(saved.id, chosen);
      const after = await tripPhotos(saved, trip);
      const added = after.find((p) => p.own && !before.has(p.hash));
      if (added) await saveTrip({ id: saved.id, trip: owner, fields: { ...saved, coverHash: added.hash } });
    } catch (err) {
      console.error('Trip cover', err);
      showSnackbar(t('detail.mediaAddFailed'));
    }
  }
  function changeCover() {
    if (!photosOn) return;
    choosingCover = true;
  }

  async function shareTrip() {
    if (!trip || !figures) return;
    const text = [tripPlace(trip), region, tripDates(trip.start, trip.end), t('trips.dives', { n: figures.count })].filter(Boolean).join('\n');
    try {
      await Share.share({ title: tripPlace(trip), text, dialogTitle: t('trips.share') });
    } catch (e) {
      if (!/cancel|abort|dismiss/i.test(String(/** @type {any} */ (e)?.message))) console.error('Share trip', e);
    }
  }

  /** @param {import('../lib/trips.js').TripDocument} doc */
  async function openDocument(doc) {
    try {
      await openTripDocument(doc);
    } catch (e) {
      if (!/cancel|abort|dismiss/i.test(String(/** @type {any} */ (e)?.message))) showSnackbar(t('docs.share.failed'));
    }
  }

  const editPath = $derived(Number.isNaN(tripId) && fileKey ? `/trips/${emptyTripKey(fileKey)}/edit` : `/trips/${tripId}/edit`);
</script>

{#snippet coverButtons()}
  <div class="bc-trip--buttons">
    {#if !panes}<Link back class="bc-trip--round" iconOnly>
      {#if ios}<span class="bc-trip--back-ios"><Icon name="chevron" size={24} weight={2.4} /></span>{:else}<Icon name="arrowBack" size={24} />{/if}<span class="bc-sr-only">{t('detail.back')}</span>
    </Link>{/if}
    <span class="bc-trip--spacer"></span>
    {#if ios || wide}
      <Link href={editPath} class="bc-trip--pill"><span>{#if !ios}<Icon name="edit" size={18} />{/if}{t('detail.edit')}</span></Link>
      {#if wide && !ios}
        <Link class="bc-trip--round" iconOnly onClick={chooseDiveToAdd}><Icon name="plus" size={24} /><span class="bc-sr-only">{t('tripScreen.addDives')}</span></Link>
      {/if}
      <Link class="bc-trip--round" iconOnly popoverOpen={`.${menuClass}`}>
        <Icon name={ios ? 'ellipsis' : 'more'} size={24} weight={ios ? 2 : 4} /><span class="bc-sr-only">{empty ? t('trips.moreOptionsEmpty') : ios ? t('trips.moreOptionsIos') : t('trips.moreOptions')}</span>
      </Link>
    {:else}
      <Link href={editPath} class="bc-trip--round" iconOnly><Icon name="edit" size={22} /><span class="bc-sr-only">{t('tripScreen.edit')}</span></Link>
      <Link class="bc-trip--round" iconOnly popoverOpen={`.${menuClass}`}>
        <Icon name="more" size={24} weight={4} /><span class="bc-sr-only">{empty ? t('trips.moreOptionsEmpty') : t('trips.moreOptions')}</span>
      </Link>
    {/if}
  </div>
{/snippet}

{#snippet row(/** @type {string} */ label, /** @type {string} */ value, /** @type {string} */ cls = '')}
  {#if value}
    <div class="bc-trip--row {cls}"><span class="bc-trip--label">{label}</span><span class="bc-trip--value">{value}</span></div>
  {/if}
{/snippet}

{#snippet linkRow(/** @type {string} */ label, /** @type {string} */ value, /** @type {() => void} */ onclick)}
  <button type="button" class="bc-trip--row bc-trip--row-link" {onclick}>
    <span class="bc-trip--texts"><span class="bc-trip--label">{label}</span><span class="bc-trip--value">{value}</span></span>
    <Icon name="chevron" size={20} />
  </button>
{/snippet}

{#snippet chips(/** @type {string[]} */ list)}
  <div class="bc-trip--chips">{#each list as c (c)}<span class="bc-trip--chip">{c}</span>{/each}</div>
{/snippet}

{#snippet figuresCard()}
  {#if figures}
    <div class="bc-trip--figures bc-trip--o1">
      <span class="bc-trip--figure"><span class="bc-trip--figure-value">{formatNumber(figures.count, 0)}</span><span class="bc-trip--figure-label">{t('trips.figureDives', { n: figures.count })}</span></span>
      <span class="bc-trip--figure"><span class="bc-trip--figure-value">{formatHours(figures.seconds)}</span><span class="bc-trip--figure-label">{t('trips.underWater')}</span></span>
      <span class="bc-trip--figure"><span class="bc-trip--figure-value">{deepest(figures.maxDepthMm)}</span><span class="bc-trip--figure-label">{t('trips.deepest')}</span></span>
    </div>
  {/if}
{/snippet}

{#snippet sitesCard()}
  {#if points.length}
    <section class="bc-trip--section bc-trip--o2">
      <h2 class="bc-trip--title">{t('trips.sites')}</h2>
      <div class="bc-trip--card bc-trip--map-card">
        <SiteMap bind:this={map} {points} linked names="atZoom" height="180px" label={t('trips.mapLabel')} credits={false}>
          {#snippet overlay(/** @type {boolean} */ full)}
            {#if !full}<span class="bc-trip--map-chip">{t('trips.sitesCount', { n: points.length })}</span>{/if}
          {/snippet}
        </SiteMap>
        <button type="button" class="bc-trip--map-link" onclick={() => map?.enterFullScreen()}>
          <span>{siteNames.join(', ')}</span><Icon name="chevron" size={20} />
        </button>
      </div>
    </section>
  {/if}
{/snippet}

{#snippet photosRow()}
  {#if photosOn && photos.length}
    <section class="bc-trip--section bc-trip--o3">
      <h2 class="bc-trip--title">{t('trips.photos')}</h2>
      <div class="bc-trip--photos">
        {#each photos.slice(0, tiles.shown) as p, i (p.hash)}
          <button type="button" class="bc-trip--photo" aria-label={t('trips.photo')} onclick={() => (viewer = i)}><img src={p.thumbSrc} alt="" /></button>
        {/each}
        {#if tiles.more}
          <button type="button" class="bc-trip--photo bc-trip--photo-more" aria-label={t('trips.morePhotos', { n: tiles.more })} onclick={() => (viewer = tiles.shown)}>+{formatNumber(tiles.more, 0)}</button>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet memoriesCard()}
  <!-- Always shown (Christian, 21 December 2026), even before the trip has a Benthic file: with no souvenir, the « J’y
       retournerais » toggle sits alone on its row. -->
  {#if trip || file}
    <section class="bc-trip--section bc-trip--o4">
      <h2 class="bc-trip--title">{t('trips.memories')}</h2>
      <div class="bc-trip--card">
        {#if species.length}
          <div class="bc-trip--row bc-trip--species">
            <span class="bc-trip--label">{t('species.section')} · {t('species.tripLine', { n: species.length })}</span>
            {#each species.slice(0, SPECIES_SHOWN) as { summary, count } (summary.speciesId)}
              <a href={`/profile/species/${speciesParam(summary.speciesId)}`} class="bc-trip--species-row">
                <SpeciesThumb speciesId={summary.speciesId} photo={summary.photo} own={summary.ownPhotos[0] ?? null} drawing={summary.drawing} size={layout.phone ? 55 : 50} radius={12} />
                <span class="bc-trip--texts">
                  <span class="bc-trip--species-name">{summary.name}<SpeciesNameTag source={summary.nameSource} /></span>
                  <span class="bc-trip--species-line">{#if summary.scientificName}<i>{summary.scientificName}</i>{:else}{t('species.addedByYou')}{/if} · {t('species.countDives', { n: count })}</span>
                </span>
              </a>
            {/each}
            {#if species.length > SPECIES_SHOWN}
              <a href="/profile/species/" class="bc-trip--species-all">{t('species.seeAll', { n: species.length })}</a>
            {/if}
          </div>
        {/if}
        {#if favorite}
          {@const fav = favorite}
          {@render linkRow(t('trips.favorite'), [fav.site || t('dive.siteNotSet'), fav.number ? t('detail.number', { number: fav.number }) : ''].filter(Boolean).join(' · '), () => f7router.navigate(`/trips/${tripId}/dives/${diveParamOf(fav.id)}`))}
        {/if}
        <!-- The rating's row ends with the « J’y retournerais » toggle (task 2026-12-21-643): it stays when off, alone without a rating. -->
        <div class="bc-trip--row bc-trip--row-note">
          <span class="bc-trip--texts">
            {#if file?.rating}
              <span class="bc-trip--label">{t('trips.rating')}</span>
              <span class="bc-trip--stars" role="img" aria-label={t('trips.ratingLabel', { n: file?.rating })}>
                {#each [1, 2, 3, 4, 5] as n (n)}<span class="bc-trip--star" class:bc-trip--star-on={n <= (file?.rating ?? 0)}>★</span>{/each}
              </span>
            {/if}
          </span>
          <button type="button" class="bc-trip--return" aria-pressed={!!file?.wouldReturn} onclick={() => setReturn(!file?.wouldReturn)}>
            <Icon name="thumbUp" size={20} />{t('trips.wouldReturn')}
          </button>
        </div>
        {#if file?.companions?.length}
          <div class="bc-trip--row"><span class="bc-trip--label">{t('trips.companions')}</span>{@render chips(file?.companions)}</div>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet organisationCard()}
  {#if file && organisation}
    <section class="bc-trip--section bc-trip--o5">
      <h2 class="bc-trip--title">{t('trips.organisation')}</h2>
      <div class="bc-trip--card">
        <!-- Task 524: the centre's row shows its name only, no chevron and no action (its contact is for later, TODO #325). -->
        {@render row(t('trips.centre'), file.centre ?? '', 'bc-trip--centre')}
        {@render row(t('trips.accommodation'), file.accommodation ?? '')}
        {@render row(t('trips.stay'), stay)}
        {@render row(t('trips.timeZone'), file.timeZone ? zoneLabel(file.timeZone, trip?.start ?? '') : '')}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet onSiteCard()}
  {#if file && onSite}
    <section class="bc-trip--section bc-trip--o6">
      <h2 class="bc-trip--title">{t('trips.onSite')}</h2>
      <div class="bc-trip--card">
        {#each certs as c (c.id)}
          {@render linkRow(t('trips.certs'), `${kindLabel(c)} ${documentTitle(c)}`.trim(), () => f7router.navigate(`/profile/certs/${c.id}`))}
        {/each}
        {@render row(t('trips.rented'), file.rentedGear ?? '')}
        {#if file.documents?.length}
          <div class="bc-trip--row">
            <span class="bc-trip--label">{t('trips.documents')}</span>
            <div class="bc-trip--docs">
              {#each file.documents as doc (doc.hash)}<TripDocTile name={doc.name} mime={doc.mime} onclick={() => openDocument(doc)} />{/each}
            </div>
          </div>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet safetyCard()}
  {#if file && safety}
    <section class="bc-trip--section bc-trip--o7">
      <h2 class="bc-trip--title">{t('trips.safety')}</h2>
      <div class="bc-trip--card">
        {@render row(t('trips.emergencyNumber'), file.emergencyNumber ?? '')}
        {@render row(t('trips.chamber'), file.chamber ?? '')}
        {@render row(t('trips.insuranceLine'), file.insuranceLine ?? '')}
      </div>
      <p class="bc-trip--note">{t('trips.safetyNote')}</p>
    </section>
  {/if}
{/snippet}

{#snippet notesCard()}
  {#if notes}
    <section class="bc-trip--section bc-trip--o8">
      <h2 class="bc-trip--title">{t('trips.notes')}</h2>
      <div class="bc-trip--card bc-trip--notes">{notes}</div>
    </section>
  {/if}
{/snippet}

{#snippet divesCard()}
  {#if trip}
    <section class="bc-trip--section bc-trip--o9">
      <h2 class="bc-trip--title">{t('trips.divesTitle')}</h2>
      <div class="bc-trip--card">
        {#each shownDives as dive, i (dive.id)}
          <a
            href={`/trips/${tripId}/dives/${diveParamOf(dive.id)}`}
            class="bc-trip--dive"
            onclick={(e) => openDive(e, dive)}
            oncontextmenu={(e) => contextMenu(e, dive, i)}
            onpointerdown={(e) => pressStart(e, dive, i)}
            onpointerup={pressEnd}
            onpointercancel={pressEnd}
            onpointerleave={pressEnd}
          >
            <span class="bc-trip--texts">
              <span class="bc-trip--dive-site">{dive.site || t('dive.siteNotSet')}</span>
              <span class="bc-trip--dive-line">{diveLine(dive)}</span>
            </span>
            <span class="bc-trip--dive-figures">
              <span class="bc-trip--dive-depth">{diveDepth(dive.maxDepthMm ?? 0)}</span>
              <span class="bc-trip--dive-time">{formatDuration(dive.durationSeconds ?? 0, 'minutes')}</span>
            </span>
          </a>
        {/each}
        {#if trip.dives.length > DIVE_ROWS && !allDives}
          <button type="button" class="bc-trip--more-dives" onclick={() => (allDives = true)}>{t('trips.seeAll', { n: trip.dives.length })}</button>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet body()}
  {#if trip && figures}
    <div class="bc-trip--body" class:bc-trip--wide={wide}>
      <header class="bc-trip--cover" class:bc-trip--cover-photo={!!cover}>
        {#if cover}<img class="bc-trip--cover-image" src={cover} alt={t('trips.coverLabel', { place: tripPlace(trip) })} />{/if}
        {@render coverButtons()}
        <div class="bc-trip--cover-text">
          {#if file?.kind}<p class="bc-trip--kind">{tValue('trips.kinds', file.kind)}</p>{/if}
          <h1 class="bc-trip--place" class:bc-trip--not-set={!trip.location}>{tripPlace(trip)}</h1>
          <p class="bc-trip--line">{[region, tripDates(trip.start, trip.end)].filter(Boolean).join(' · ')}</p>
        </div>
      </header>

      {#if shift}
        <div class="bc-trip--shift" role="status">
          <p>{t('trips.shift.offer', { shift: shiftText(shift.seconds) })}</p>
          <div class="bc-trip--shift-actions">
            <button type="button" class="bc-trip--shift-dismiss" onclick={() => markZoneChecked()}>{t('trips.shift.dismiss')}</button>
            <button type="button" class="bc-trip--shift-apply" disabled={shifting} onclick={applyShift}>{t('trips.shift.action')}</button>
          </div>
        </div>
      {/if}

      <div class="bc-trip--columns">
        <div class="bc-trip--column">
          {@render figuresCard()}
          {@render sitesCard()}
          {@render photosRow()}
          {@render divesCard()}
        </div>
        <div class="bc-trip--column">
          {@render memoriesCard()}
          {@render organisationCard()}
          {@render onSiteCard()}
          {@render safetyCard()}
          {@render notesCard()}
        </div>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet emptyOrganisation()}
  {@const f = emptyFile}
  {#if f}
    <section class="bc-trip--section bc-trip--o5 bc-trip--given">
      <h2 class="bc-trip--title">{t('trips.organisation')}</h2>
      <div class="bc-trip--card">
        {@render givenRow(ios ? t('trips.edit.centreIos') : t('trips.centre'), f.centre ?? '')}
        {@render givenRow(t('trips.accommodation'), f.accommodation ?? '')}
        {@render givenRow(ios ? t('trips.edit.dates') : t('trips.stay'), stay)}
        {@render givenRow(t('trips.timeZone'), f.timeZone ? zoneLabel(f.timeZone, f.arrivesOn ?? '') : '')}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet givenRow(/** @type {string} */ label, /** @type {string} */ value)}
  <div class="bc-trip--row"><span class="bc-trip--label">{label}</span><span class="bc-trip--value" class:bc-trip--not-given={!value}>{value || t('trips.notGiven')}</span></div>
{/snippet}

{#snippet emptyBody()}
  {@const f = emptyFile}
  {#if f}
    <div class="bc-trip--body bc-trip--empty-trip" class:bc-trip--wide={wide}>
      <header class="bc-trip--cover" class:bc-trip--cover-photo={!!cover} class:bc-trip--cover-none={!cover}>
        {#if cover}<img class="bc-trip--cover-image" src={cover} alt={t('trips.coverLabel', { place: f.location ?? '' })} />{:else}<span class="bc-trip--cover-icon"><Icon name="coverPhoto" size={44} weight={1.6} /></span>{/if}
        {@render coverButtons()}
        <div class="bc-trip--cover-text">
          {#if f.kind}<p class="bc-trip--kind">{tValue('trips.kinds', f.kind)}</p>{/if}
          <h1 class="bc-trip--place" class:bc-trip--not-set={!f.location}>{f.location || t('tripScreen.placeToSpecify')}</h1>
          {#if emptyLine}<p class="bc-trip--line">{emptyLine}</p>{/if}
        </div>
      </header>
      <div class="bc-trip--columns">
        <div class="bc-trip--column">
          <div class="bc-trip--card bc-trip--no-dives bc-trip--o1">
            <span class="bc-trip--no-dives-icon"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15q2.25-2 4.5 0t4.5 0 4.5 0 4.5 0 M3 19q2.25-2 4.5 0t4.5 0 4.5 0 4.5 0 M12 4v7 M9 8l3 3 3-3" /></svg></span>
            <p class="bc-trip--no-dives-title">{t('trips.emptyTitle')}</p>
            <p class="bc-trip--no-dives-text">{emptyText}</p>
          </div>
        </div>
        <div class="bc-trip--column">
          {@render emptyOrganisation()}
        </div>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet menus()}
  <!-- The trip's menu (⋮ on Android, ⋯ on iOS), and a dive's. -->
  <Popover class="bc-menu bc-trip-menu {menuClass}" backdrop={false}>
    <List noChevron>
      <!-- « Ajouter des plongées » first (task 610, profil-voyage-menu-android), but where the cover has its own « + ». -->
      {#if ios || !wide}<MenuItem icon="plus" text={t('tripScreen.addDives')} onclick={chooseDiveToAdd} />{/if}
      {#if photosOn}<MenuItem icon="camera" text={t('trips.changeCover')} onclick={changeCover} />{/if}
      {#if empty}
        {#if !gear.readOnly}<MenuItem icon="delete" text={t('trips.delete')} destructive onclick={confirmDelete} />{/if}
      {:else}
        <MenuItem icon="share" text={t('trips.share')} onclick={shareTrip} />
        <li class="bc-menu-divider" role="separator"></li>
        <MenuItem icon="merge" text={t('tripScreen.merge')} onclick={chooseTripToMerge} />
        <MenuItem icon="ungroup" text={t('tripScreen.ungroup')} onclick={confirmUngroup} />
      {/if}
    </List>
  </Popover>
  <Popover class="bc-menu bc-trip-dive-menu {diveMenuClass}" backdrop={false}>
    <List noChevron>
      {#if menuDive}
        {@const d = menuDive}
        <MenuItem icon="arrowRight" text={t('tripScreen.openDive')} onclick={() => f7router.navigate(`/trips/${tripId}/dives/${diveParamOf(d.id)}`)} />
        <MenuItem icon="remove" text={t('tripScreen.removeDive')} onclick={() => change({ action: 'remove', diveId: d.id })} />
        {#if d.index > 0}
          <MenuItem icon="split" text={t('tripScreen.splitHere')} onclick={() => change({ action: 'split', diveId: d.id })} />
        {/if}
      {/if}
    </List>
  </Popover>
{/snippet}

{#snippet content()}
  {#if empty}{@render emptyBody()}{:else}{@render body()}{/if}
{/snippet}

{#if embedded}
  <div class="bc-trip--embedded">{@render content()}</div>
  {@render menus()}
{:else}
<Page class="bc-trip{ios ? ' bc-trip--ios' : ''}">
  {#if inProfile}
    <ProfileFrame section="trips" list={panes ? 'trips' : null} selected={Number.isNaN(tripId) ? f7route.params.id : String(tripId)} onpick={pickTrip} bar="none">{@render content()}</ProfileFrame>
  {:else}
    {@render content()}
  {/if}

  {@render menus()}

</Page>
{/if}

<input bind:this={coverInput} class="bc-sr-only" type="file" accept="image/*" tabindex="-1" aria-hidden="true" onchange={coverFromDevice} />
<TripCoverSheet
  opened={choosingCover}
  photos={photos}
  current={file?.coverHash ?? ''}
  onchoose={setCover}
  ondevice={() => {
    choosingCover = false;
    coverInput?.click();
  }}
  onclose={() => (choosingCover = false)}
/>
<MediaViewer
  open={viewer !== null}
  start={viewer ?? 0}
  items={photos.map((p) => p.item)}
  readOnly
  load={openOriginal}
  onclose={() => (viewer = null)}
  onshare={sharePhotos}
  onremove={() => {}}
  onreplace={() => {}}
  ondownload={(item) => downloadPhoto(item, openOriginal, { show: (text, options) => showSnackbar(text, { ...options, placement: 'viewer' }) })}
  diveOf={photoDiveLabel}
  onopendive={openPhotoDive}
  back={trip ? tripPlace(trip) : (file?.location ?? '')}
/>

<style>
  @layer bc.components {
    :global(.page.bc-trip),
    .bc-trip--embedded {
      --bc-trip-card-radius: 20px;
      --bc-trip-gutter: 16px;
    }

    :global(.page.bc-trip.bc-trip--ios) {
      --bc-trip-card-radius: 12px;
    }

    :global(.page.bc-trip > .page-content) {
      padding-top: 0;
    }

    .bc-trip--body {
      container-type: inline-size;
      padding-bottom: 120px;
    }

    /* ---- The cover: 300 px on an Android phone, the text 22 px from its bottom edge (task 525) ---- */
    .bc-trip--cover {
      position: relative;
      box-sizing: border-box;
      height: 300px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-radius: 0 0 28px 28px;
      overflow: hidden;
      color: var(--bc-trip-on-cover);
      background: var(--bc-trip-cover-light), var(--bc-trip-cover);
    }

    /* A trip without a cover photo and no dive yet (profil-voyage-vide-android): grey-blue, a photo in the middle (task 2026-12-23-656). */
    .bc-trip--cover-none {
      background: var(--bc-trip-cover-none);
    }

    .bc-trip--cover-icon {
      position: absolute;
      left: 50%;
      top: calc(var(--f7-safe-area-top, var(--bc-safe-top, 0px)) + 82px);
      z-index: 1;
      transform: translateX(-50%);
      display: flex;
      color: var(--bc-trip-on-cover-none);
    }

    /* « Aucune plongée pour l’instant »: a white card, the waves with their arrow in a pale disc, the text centred. */
    .bc-trip--card.bc-trip--no-dives {
      margin-top: 24px;
      padding: 28px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      text-align: center;

      p {
        margin: 0;
      }
    }

    .bc-trip--no-dives-icon {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-empty-disc);

      svg {
        fill: none;
        stroke: var(--bc-trip-on-empty-disc);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-trip--no-dives-title {
      font-size: 18px;
      line-height: 24px;
      font-weight: 600;
    }

    .bc-trip--no-dives-text {
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-trip--value.bc-trip--not-given {
      color: var(--bc-field-placeholder);
    }

    /* Task 2026-12-27-684: over the photo, or the colour when there is none, under the buttons and the texts (z-index 1). */
    .bc-trip--cover::after {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--bc-trip-cover-shade);
      pointer-events: none;
    }

    .bc-trip--cover-image {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .bc-trip--buttons {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: calc(var(--f7-safe-area-top, var(--bc-safe-top, 0px)) + 8px) 8px 0;
    }

    .bc-trip--spacer {
      flex: 1;
    }

    .bc-trip--buttons :global(.bc-trip--round) {
      width: 48px;
      height: 48px;
      min-width: 48px;
      padding: 0;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-cover-button);
      color: var(--bc-trip-on-cover);
    }

    .bc-trip--buttons :global(.bc-trip--pill) {
      height: 40px;
      padding: 0 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      background: var(--bc-trip-cover-button);
      color: var(--bc-trip-on-cover);
      font-size: 15px;
      font-weight: 600;

      span {
        display: flex;
        align-items: center;
        gap: 6px;
      }
    }

    .bc-trip--cover-text {
      position: relative;
      z-index: 1;
      padding: 0 20px 22px;
    }

    .bc-trip--cover-none .bc-trip--cover-text {
      padding-bottom: 16px;
    }

    .bc-trip--kind {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
    }

    .bc-trip--place {
      margin: 2px 0 0;
      font-size: 30px;
      line-height: 36px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .bc-trip--not-set {
      font-style: italic;
    }

    .bc-trip--line {
      margin: 2px 0 0;
      font-size: 15px;
      line-height: 20px;
    }

    /* ---- Shift offer ---- */
    .bc-trip--shift {
      margin: 20px var(--bc-trip-gutter) 0;
      padding: 16px;
      border-radius: var(--bc-trip-card-radius);
      background: var(--bc-site-notice);

      p {
        margin: 0;
        font-size: 14px;
        line-height: 20px;
      }
    }

    .bc-trip--shift-actions {
      margin-top: 12px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;

      button {
        min-height: 40px;
        padding: 0 16px;
        border: none;
        border-radius: 20px;
        font-size: 14px;
        font-weight: 600;
      }
    }

    .bc-trip--shift-dismiss {
      background: none;
      color: var(--bc-text);
    }

    .bc-trip--shift-apply {
      background: var(--bc-text);
      color: var(--bc-surface);
    }

    /* ---- One column (a phone), in the order of the mock-up ---- */
    .bc-trip--columns {
      display: flex;
      flex-direction: column;
    }

    .bc-trip--column {
      display: contents;
    }

    .bc-trip--o1 { order: 1; }
    .bc-trip--o2 { order: 2; }
    .bc-trip--o3 { order: 3; }
    .bc-trip--o4 { order: 4; }
    .bc-trip--o5 { order: 5; }
    .bc-trip--o6 { order: 6; }
    .bc-trip--o7 { order: 7; }
    .bc-trip--o8 { order: 8; }
    .bc-trip--o9 { order: 9; }

    .bc-trip--figures {
      margin: 20px var(--bc-trip-gutter) 0;
      padding: 16px;
      border-radius: var(--bc-trip-card-radius);
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      background: var(--bc-surface);
    }

    .bc-trip--figure {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .bc-trip--figure-value {
      font-size: 22px;
      line-height: 28px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .bc-trip--figure-label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip--title {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-trip--card {
      margin: 0 var(--bc-trip-gutter);
      border-radius: var(--bc-trip-card-radius);
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-trip--map-card {
      position: relative;
    }

    .bc-trip--map-chip {
      position: absolute;
      right: 12px;
      bottom: 12px;
      z-index: 2;
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 12px;
      line-height: 20px;
      background: var(--bc-surface);
      color: var(--bc-text);
      pointer-events: none;
    }

    .bc-trip--map-link {
      width: 100%;
      min-height: 48px;
      padding: 0 16px;
      border: none;
      display: flex;
      align-items: center;
      gap: 12px;
      background: none;
      color: var(--bc-secondary);
      font-size: 14px;
      font-weight: 600;
      text-align: start;

      span {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      :global(svg) {
        color: var(--bc-text);
      }
    }

    /* Three equal columns, two rows: six photos, or five then « +N » (task 2026-12-22-644); square tiles that grow with the column. */
    .bc-trip--photos {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      padding: 0 var(--bc-trip-gutter);
    }

    .bc-trip--photo {
      aspect-ratio: 1;
      min-width: 0;
      padding: 0;
      border: none;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bc-trip-doc);
      color: var(--bc-text);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .bc-trip--photo-more {
      font-size: 15px;
      font-weight: 600;
    }

    .bc-trip--row {
      box-sizing: border-box;
      min-height: 56px;
      padding: 10px 16px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      position: relative;

      & + .bc-trip--row::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        border-top: 1px solid var(--bc-trip-line);
      }
    }

    .bc-trip--species {
      gap: 4px;
      padding-bottom: 8px;
    }

    .bc-trip--species-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 6px 0;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-trip--species-name {
      font-size: 16px;
      line-height: 21px;
    }

    .bc-trip--species-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip--species-all {
      padding: 6px 0 4px;
      font-size: 14px;
      font-weight: 500;
      color: var(--bc-secondary);
      text-decoration: none;
    }

    .bc-trip--row-link,
    .bc-trip--row-note {
      width: 100%;
      border: none;
      flex-direction: row;
      align-items: center;
      gap: 12px;
      background: none;
      color: var(--bc-text);
      text-align: start;
      font: inherit;
    }

    .bc-trip--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-trip--label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip--value {
      font-size: 16px;
      line-height: 22px;
      color: var(--bc-text);
      overflow-wrap: anywhere;
    }

    .bc-trip--chips {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .bc-trip--chip {
      box-sizing: border-box;
      height: 32px;
      padding: 0 12px;
      border: 1px solid var(--bc-trip-chip-line);
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      font-size: 14px;
    }

    .bc-trip--stars {
      display: flex;
      gap: 4px;
      font-size: 22px;
      line-height: 24px;
    }

    .bc-trip--star {
      color: transparent;
      -webkit-text-stroke: 1px var(--bc-trip-star-line);
    }

    .bc-trip--star-on {
      color: var(--bc-trip-star);
    }

    /* « J’y retournerais » (task 2026-12-21-643): the edit form's toggle, a pill 40 px high (36 px on iPhone and iPad), tonal
       with a filled thumb when on, outlined when off. */
    .bc-trip--return {
      flex: none;
      width: auto;
      margin-inline-start: auto;
      box-sizing: border-box;
      height: 40px;
      padding: 0 16px 0 12px;
      border: 1px solid var(--bc-trip-return-off-line);
      border-radius: 20px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: none;
      color: var(--bc-trip-return-off-text);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      &[aria-pressed='true'] {
        border-color: transparent;
        background: var(--bc-trip-return-container);
        color: var(--bc-trip-return);

        :global(svg) {
          fill: currentColor;
        }
      }
    }

    :global(.bc-trip--ios) .bc-trip--return {
      height: 36px;
      border-radius: 18px;
    }

    .bc-trip--docs {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .bc-trip--note {
      margin: 8px 32px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip--notes {
      padding: 16px;
      font-size: 16px;
      line-height: 24px;
      white-space: pre-line;
    }

    .bc-trip--dive {
      box-sizing: border-box;
      min-height: 64px;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      position: relative;
      color: var(--bc-text);
      text-decoration: none;
      -webkit-touch-callout: none;
      user-select: none;

      & + .bc-trip--dive::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        border-top: 1px solid var(--bc-trip-line);
      }
    }

    .bc-trip--dive-site {
      font-size: 16px;
      line-height: 22px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-trip--dive-line,
    .bc-trip--dive-time {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip--dive-figures {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }

    .bc-trip--dive-depth {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-trip--more-dives {
      width: 100%;
      min-height: 48px;
      padding: 0 16px;
      border: none;
      border-top: 1px solid var(--bc-trip-line);
      background: none;
      color: var(--bc-secondary);
      font-size: 14px;
      font-weight: 600;
      text-align: start;
    }

    /* ---- iPhone (ios-profil-voyage): a cover 320 px, the text 18 px from its edge, 44 px buttons ---- */
    :global(.bc-trip--ios) {
      .bc-trip--cover {
        height: 320px;
        border-radius: 0 0 24px 24px;
      }

      .bc-trip--cover-text {
        padding: 0 24px 18px;
      }

      .bc-trip--buttons {
        padding: var(--f7-safe-area-top, var(--bc-safe-top, 0px)) 16px 0;
      }

      .bc-trip--back-ios {
        display: flex;
        transform: scaleX(-1);
      }

      .bc-trip--buttons :global(.bc-trip--round) {
        width: 44px;
        height: 44px;
        min-width: 44px;
      }

      .bc-trip--title {
        margin: 20px 32px 8px;
      }

      /* A trip with no dive yet (ios-profil-voyage-vide): the text a little higher, the card close under the cover, and
         Organisation as grouped rows, the label on the left and the value on the right. */
      .bc-trip--cover-none .bc-trip--cover-text {
        padding-bottom: 30px;
      }

      .bc-trip--cover-icon {
        top: calc(var(--f7-safe-area-top, var(--bc-safe-top, 0px)) + 72px);
      }

      .bc-trip--card.bc-trip--no-dives {
        margin-top: 6px;
      }

      .bc-trip--given {
        .bc-trip--title {
          font-size: 13px;
          line-height: 18px;
          font-weight: 400;
          text-transform: uppercase;
        }

        .bc-trip--row {
          min-height: 44px;
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .bc-trip--label {
          flex: none;
          font-size: 17px;
          line-height: 22px;
          color: var(--bc-text);
        }

        .bc-trip--value {
          font-size: 17px;
          line-height: 22px;
          color: var(--bc-text-2);
          text-align: end;
        }

        .bc-trip--value.bc-trip--not-given {
          color: var(--bc-trip-ios-hint);
        }
      }
    }

    /* ---- Wide: the cover in the pane, then two columns (tablette-profil-voyage, bureau-profil-voyage) ---- */
    .bc-trip--wide {
      --bc-trip-gutter: 0px;
      padding: 12px 20px 24px;

      .bc-trip--cover {
        height: 240px;
        border-radius: 24px;
      }

      .bc-trip--cover-text {
        padding: 0 24px 18px;
      }

      .bc-trip--buttons {
        padding: 16px 16px 0;
      }

      .bc-trip--cover-icon {
        top: 64px;
      }

      .bc-trip--title {
        margin: 20px 16px 8px;
      }

      .bc-trip--note {
        margin: 8px 16px 0;
      }
    }

    @container (min-width: 700px) {
      .bc-trip--columns {
        flex-direction: row;
        align-items: flex-start;
        gap: 16px;
      }

      .bc-trip--column {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }

      .bc-trip--column > :first-child {
        margin-top: 16px;
      }

      .bc-trip--column > section:first-child .bc-trip--title {
        margin-top: 0;
      }
    }
  }
</style>
