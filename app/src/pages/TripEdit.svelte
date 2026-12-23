<script>
  // @ts-check
  // « Modifier le voyage » (task 2026-12-06-523; docs/mockups/profil-voyage-modifier-android.dc.html, ios-profil-voyage-modifier,
  // android-tablette-profil-voyage-modifier-paysage, tablette-profil-voyage-modifier, bureau-profil-voyage-modifier). Android:
  // a full-screen form with X and « Enregistrer »; iPhone and iPad: grouped rows with « Annuler » and « OK »; wide in the
  // profile (Android tablet, iPad, desktop; task 2026-12-07-530): a screen in the detail pane, the profile list beside it, the
  // fields in two columns. « J’y retournerais » is a toggle button with a thumb up (aria-pressed). Leaving with unsaved
  // changes asks first (LeaveGuard). « Lieu » and « Notes » are the logbook's trip (each change one undoable step, as
  // before); every other field is the trip's Benthic file. Photos added here go to the trip's own photos at once (as the dive
  // photos); documents are sealed when the form is saved.
  // « Nouveau voyage » (task 2026-12-16-610; profil-voyage-nouveau-android, ios-profil-voyage-nouveau, tablette-, android-tablette-
  // and bureau-profil-voyage-nouveau), route « /trips/new »: the cover, Lieu (required: « Créer » waits for it), Région, Pays,
  // then Organisation and the dates. The trip is a file with no dive (lib/trips.js); its dates take the dives in no trip at once
  // (lib/trip-joins.svelte.js). A trip with no dive yet (« /trips/f-<id>/edit ») is changed with the same form.
  import { onMount } from 'svelte';
  import { Page, Navbar, f7, theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import Icon from '../components/Icon.svelte';
  import TextField from '../components/TextField.svelte';
  import SelectField from '../components/SelectField.svelte';
  import DateField from '../components/DateField.svelte';
  import DatePickerDialog from '../components/DatePickerDialog.svelte';
  import { partsOf, isoOf } from '../lib/profile-format.js';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import StarsInput from '../components/StarsInput.svelte';
  import TripDocTile from '../components/TripDocTile.svelte';
  import TripCoverSheet from '../components/TripCoverSheet.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import { desktopApp, layout } from '../lib/layout.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmActionSheet } from '../lib/dialogs.js';
  import { logbook, tripChange } from '../lib/logbook.svelte.js';
  import { diver, loadProfile } from '../lib/profile.svelte.js';
  import { kindLabel, documentTitle } from '../lib/documents-text.js';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { tripKindOptions, countryCodeOf, countryNamer, countryOptions, cleanList, emptyTripKey, fileIdOfKey, wildlifeIntoNotes } from '../lib/trips.js';
  import { joinDatedDives } from '../lib/trip-joins.svelte.js';
  import SuggestField from '../components/SuggestField.svelte';
  import { completions, countValues } from '../lib/desktop-sites.js';
  import { deskSites, loadRegions } from '../lib/desktop-sites.svelte.js';
  import { cachedSites } from '../lib/core-cache.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { loadTrips, tripsState, tripWithFile, saveTrip, tripPhotos, tripPhotosEnabled, addTripPhotos, deleteTripPhoto, restoreTripPhoto, forgetTripPhoto } from '../lib/trips.svelte.js';
  import { zoneOptions } from '../lib/trip-text.js';
  import { mediaState } from '../lib/dive-media.svelte.js';
  import { gear } from '../lib/inventory.svelte.js';
  import { isDirty } from '../lib/leave-guard.js';

  /** @type {{ f7route: { params: { id?: string } }, f7router: any }} */
  let { f7route, f7router } = $props();

  const ios = theme.ios;
  const MAX_BYTES = 10 * 1024 * 1024;
  /** « Nouveau voyage »: no trip and no file yet. */
  const creating = !f7route.params.id;
  /** A trip with no dive yet: the id of its file. */
  const emptyId = fileIdOfKey(f7route.params.id ?? '');
  /** The form of a trip that lives in its file only (no logbook trip): « Nouveau voyage » and a trip with no dive yet. */
  const fileOnly = creating || !!emptyId;
  let tripId = Number(f7route.params.id);
  const entry = tripWithFile(tripId);
  const trip = entry.trip;
  const file = entry.file ?? (emptyId ? (tripsState.files.find((f) => f.id === emptyId) ?? null) : null);
  const year = new Date().getFullYear();

  // ---- The draft ----
  let location = $state(trip?.location ?? file?.location ?? '');
  let notes = $state('');
  let startNotes = '';
  let region = $state(file?.region ?? '');
  let country = $state(file?.country ?? '');
  let kind = $state(file?.kind ?? '');
  let centre = $state(file?.centre ?? '');
  let centreContact = $state(file?.centreContact ?? '');
  let accommodation = $state(file?.accommodation ?? '');
  let arrivesOn = $state(file?.arrivesOn ?? '');
  let leavesOn = $state(file?.leavesOn ?? '');
  let timeZone = $state(file?.timeZone ?? '');
  let wildlife = $state([...(file?.wildlife ?? [])]);
  let favoriteDiveId = $state(file?.favoriteDiveId ?? '');
  let rating = $state(file?.rating ?? 0);
  let wouldReturn = $state(!!file?.wouldReturn);
  let companions = $state([...(file?.companions ?? [])]);
  let certificationId = $state(file?.certificationIds?.[0] ?? '');
  let rentedGear = $state(file?.rentedGear ?? '');
  let documents = $state([...(file?.documents ?? [])]);
  /** @type {{ key: string, bytes: Uint8Array, mime: string, name: string }[]} */
  let added = $state([]);
  let emergencyNumber = $state(file?.emergencyNumber ?? '');
  let chamber = $state(file?.chamber ?? '');
  let insuranceLine = $state(file?.insuranceLine ?? '');
  let coverHash = $state(file?.coverHash ?? '');
  let fileId = $state(file?.id ?? '');
  let saving = $state(false);
  /** The iOS date row whose picker is open. @type {''|'arrives'|'leaves'} */
  let picking = $state('');

  onMount(async () => {
    loadProfile();
    const detail = trip ? await BenthicCore.getTrip({ tripId }).catch(() => null) : null;
    notes = startNotes = detail?.notes ?? '';
    // Task 653: the older « Faune observée » words move into the notes; saving writes them there and drops the field.
    if (trip && wildlife.length) notes = wildlifeIntoNotes(notes, wildlife, (list) => t('species.wildlifeNote', { list }));
    opened = snapshot();
  });

  /** The values the form compares to know whether something changed (lib/leave-guard.js). */
  const snapshot = () => ({
    location, notes, region, country, countryDraft: countryDraft ?? '', kind, centre, centreContact, accommodation, arrivesOn, leavesOn, timeZone, wildlife, favoriteDiveId,
    rating, wouldReturn, companions, certificationId, rentedGear, documents: documents.map((d) => d.hash), added: added.map((d) => d.key),
    emergencyNumber, chamber, insuranceLine, coverHash,
  });
  /** Taken once the notes are read (the only value loaded after opening). @type {ReturnType<typeof snapshot>|null} */
  let opened = $state(null);
  /** @type {any} */
  let guard = $state();
  const dirty = () => !!opened && isDirty(opened, snapshot());
  // A wide desktop window keeps the list of trips beside the form (task 2026-12-13-592): another trip chosen there opens once
  // the form is left, asking first as the ✕ does.
  const panes = $derived(inProfile && layout.tripPanes);
  /** The trip chosen in the list, opened when the form is left. */
  let next = '';
  /** @param {string} path */
  function pickTrip(path) {
    next = path;
    guard?.attempt();
  }
  function leave() {
    const path = next;
    next = '';
    if (!path) return f7router.back();
    // The trip's own page gives its place to the one chosen; opened from the list, the trip goes over the list.
    const before = f7router.history.at(-2) ?? '';
    const reloadCurrent = before.startsWith('/trips/');
    f7router.once('pageAfterIn', () => setTimeout(() => f7router.navigate(path, { animate: false, reloadCurrent })));
    f7router.back({ animate: false });
  }

  const order = $derived(!!(arrivesOn && leavesOn && leavesOn < arrivesOn));
  const canSave = $derived((!!trip || fileOnly) && !saving && !order && countryValid && (!fileOnly || location.trim() !== ''));
  const inProfile = profileWide() && navigation.section === 'profile';

  // ---- Choices ----
  // « Aucun » or « Aucune »: each menu says it in its field's gender.
  const none = (key) => ({ value: '', label: t(`trips.edit.${key}`) });
  const worldCountries = $derived(countryOptions(currentLanguage()));
  const countries = $derived([none('noneCountry'), ...worldCountries]);
  // Desktop: the country is typed, completed from the trips' countries first, then the world's. The trip keeps its code: a text
  // that names no country is an error and cannot be saved.
  /** The text typed in Pays while it is not exactly a country's name; null: the field shows the name of `country`. */
  let countryDraft = $state(/** @type {string|null} */ (null));
  const countryText = $derived(countryDraft ?? countryNamer(currentLanguage())(country));
  /** @param {string} text */
  function typeCountry(text) {
    country = countryCodeOf(text, worldCountries);
    countryDraft = worldCountries.some((o) => o.label === text) ? null : text;
  }
  const countryKnown = (/** @type {string} */ text) => !text.trim() || countryDraft === null || countryCodeOf(text, worldCountries) !== '';
  const countryError = liveError(() => countryText, (text) => (countryKnown(text) ? '' : t('trips.edit.countryUnknown')));
  const countryValid = $derived(!desktopApp || countryKnown(countryText));
  const countryCounts = $derived(countValues(tripsState.files.map((x) => worldCountries.find((o) => o.value === x.country)?.label ?? ''), currentLanguage()));
  const completeCountry = (/** @type {string} */ text) => completions(text, countryCounts, worldCountries.map((o) => o.label));
  // Desktop: the regions of the other trips first (their count shown), then those of the logbook's sites.
  const regionCounts = $derived(countValues(tripsState.files.map((x) => (x.region ?? '').trim()), currentLanguage()));
  const siteRegions = $derived(countValues([...deskSites.regions.values()], currentLanguage()).map((x) => x.value));
  const completeRegion = (/** @type {string} */ text) => completions(text, regionCounts, siteRegions);
  if (desktopApp) cachedSites().then((/** @type {any[]} */ list) => loadRegions(list, logbook.sitesVersion)).catch((/** @type {unknown} */ e) => console.error('Sites', e));
  const kinds = $derived([none('noneKind'), ...tripKindOptions((k) => t(`trips.kinds.${k}`), currentLanguage())]);
  const zones = $derived([none('noneTimeZone'), ...zoneOptions(trip?.start ?? arrivesOn)]);
  const dives = $derived([none('noneDive'), ...(trip?.dives ?? []).filter((d) => d.benthicId).map((d) => ({ value: d.benthicId, label: [d.site || t('dive.siteNotSet'), d.number ? t('detail.number', { number: d.number }) : ''].filter(Boolean).join(' · ') }))]);
  const certs = $derived([{ value: '', label: t('trips.edit.noCert') }, ...diver.certs.filter((c) => c.kind === 'certification').map((c) => ({ value: c.id, label: `${kindLabel(c)} ${documentTitle(c)}`.trim() }))]);

  // ---- Photos and the cover ----
  /** @type {Awaited<ReturnType<typeof tripPhotos>>} */
  let photos = $state([]);
  let photosOn = $state(false);
  $effect(() => {
    mediaState.rev;
    fileId;
    (async () => {
      photosOn = await tripPhotosEnabled();
      const f = fileId ? { ...(file ?? {}), id: fileId } : null;
      photos = trip || f ? await tripPhotos(/** @type {any} */ (f), trip).catch(() => []) : [];
    })();
  });
  const ownPhotos = $derived(photos.filter((p) => p.own));
  /** « Nouveau voyage »: the cover chosen on the device, added to the trip's photos once it is made. @type {File|null} */
  let pendingCover = $state(null);
  const pendingSrc = $derived(pendingCover ? URL.createObjectURL(pendingCover) : '');
  const cover = $derived(pendingSrc || (coverHash ? (photos.find((p) => p.hash === coverHash)?.fullSrc ?? '') : ''));
  let choosingCover = $state(false);
  /** @type {HTMLInputElement|undefined} */
  let photoInput = $state();
  let photoForCover = false;

  /** The trip's file, made when the trip has none yet (its photos need its id). */
  async function ensureFile() {
    if (fileId || !trip) return fileId;
    // (A trip with no dive yet always has its file; « Nouveau voyage » keeps its cover until it is made.)
    const saved = await saveTrip({ trip, fields: {} });
    fileId = saved.id;
    return fileId;
  }

  /** @param {Event} e */
  async function addPhotos(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const chosen = [...(input.files ?? [])];
    input.value = '';
    if (creating && !fileId) {
      if (chosen[0]) pendingCover = chosen[0];
      return;
    }
    if (!chosen.length || !(trip || fileId)) return;
    try {
      const id = await ensureFile();
      const before = new Set(photos.map((p) => p.hash));
      await addTripPhotos(id, chosen);
      if (photoForCover) {
        const after = await tripPhotos(/** @type {any} */ ({ id }), trip ?? null);
        const fresh = after.find((p) => p.own && !before.has(p.hash));
        if (fresh) coverHash = fresh.hash;
      }
    } catch (err) {
      console.error('Trip photos', err);
      showSnackbar(t('detail.mediaAddFailed'));
    }
  }
  /**
   * « Supprimer la photo » (tasks 2026-12-22-644 and 645): the photo leaves the trip at once, and the cover if it was; its copy
   * in Benthic is deleted once « Annuler » is gone. The original stays in the device's gallery or the desktop folder.
   * @param {string} hash
   */
  async function deletePhoto(hash) {
    if (!fileId) return;
    /** @type {Awaited<ReturnType<typeof deleteTripPhoto>>} */
    let deleted;
    try {
      deleted = await deleteTripPhoto(fileId, hash);
    } catch (err) {
      console.error('Deleting a trip photo', err);
      return showSnackbar(t('trips.edit.photoDeleteFailed'));
    }
    // The cover chosen in the form goes too; the photo's deletion is saved already, so it does not count as a change to save.
    const formCover = coverHash === hash;
    const openedCover = opened?.coverHash === hash;
    if (formCover) coverHash = '';
    if (openedCover && opened) opened = { ...opened, coverHash: '' };
    let undone = false;
    showSnackbar(t('trips.edit.photoDeleted'), {
      action: t('edit.undo'),
      timeout: 6000,
      onAction: async () => {
        undone = true;
        try {
          await restoreTripPhoto(deleted);
          if (formCover) coverHash = hash;
          if (openedCover && opened) opened = { ...opened, coverHash: hash };
        } catch (err) {
          console.error('Restoring a trip photo', err);
        }
      },
      onClosed: () => {
        if (!undone) forgetTripPhoto(deleted).catch((err) => console.error('Deleting the copy of a trip photo', err));
      },
    });
  }
  /** @param {boolean} forCover */
  function pickPhotos(forCover) {
    photoForCover = forCover;
    photoInput?.click();
  }

  // ---- Documents ----
  /** @type {HTMLInputElement|undefined} */
  let docInput = $state();
  let seed = 0;
  /** @param {Event} e */
  async function addDocument(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    if (chosen.size > MAX_BYTES) return showSnackbar(t('trips.edit.tooLarge'));
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      const mime = chosen.type || (/\.pdf$/i.test(chosen.name) ? 'application/pdf' : 'image/jpeg');
      const base = chosen.name.replace(/\.[^.]+$/, '');
      f7.dialog.prompt(
        t('trips.edit.documentName'),
        t('trips.edit.addDocument'),
        (/** @type {string} */ name) => {
          added = [...added, { key: `d${++seed}`, bytes, mime, name: name.trim() || base }];
        },
        undefined,
        base,
      );
    } catch {
      showSnackbar(t('trips.edit.fileFailed'));
    }
  }

  // ---- Chips ----
  let wildlifeDraft = $state('');
  let companionDraft = $state('');
  let addingWildlife = $state(false);
  let addingCompanion = $state(false);
  /** @param {'wildlife'|'companions'} which */
  function commitChip(which) {
    if (which === 'wildlife') {
      wildlife = cleanList([...wildlife, wildlifeDraft]);
      wildlifeDraft = '';
      addingWildlife = false;
    } else {
      companions = cleanList([...companions, companionDraft]);
      companionDraft = '';
      addingCompanion = false;
    }
  }
  /** @param {'wildlife'|'companions'} which @param {string} c */
  function removeChip(which, c) {
    if (which === 'wildlife') wildlife = wildlife.filter((x) => x !== c);
    else companions = companions.filter((x) => x !== c);
  }
  /** iOS: the chip has no ×; a tap asks in an action sheet. @param {'wildlife'|'companions'} which @param {string} c */
  function askRemoveChip(which, c) {
    confirmActionSheet({ text: c, action: t('trips.edit.remove', { name: c }), onConfirm: () => removeChip(which, c) });
  }
  /** @param {KeyboardEvent} e @param {'wildlife'|'companions'} which */
  function chipKey(e, which) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitChip(which);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (which === 'wildlife') addingWildlife = false;
      else addingCompanion = false;
    }
  }
  /** @param {HTMLInputElement} node */
  const focusOnMount = (node) => {
    node.focus();
  };

  // ---- Saving ----
  /** The Benthic fields of the form. */
  const fieldsOf = () => ({
    ...(file ?? {}),
    coverHash, region, country, kind, centre, centreContact, accommodation, arrivesOn, leavesOn, timeZone,
    // Another zone: the offer is made again for every dive.
    timeZoneChecked: timeZone === (file?.timeZone ?? '') ? !!file?.timeZoneChecked : false,
    zoneCheckedDives: timeZone === (file?.timeZone ?? '') ? (file?.zoneCheckedDives ?? []) : [],
    // Task 653: a trip of the logbook keeps its older words in its notes; a trip with no dive keeps them until it has notes.
    wildlife: trip ? [] : wildlife, favoriteDiveId, rating, wouldReturn, companions,
    certificationIds: certificationId ? [certificationId] : [],
    rentedGear, documents, emergencyNumber, chamber, insuranceLine,
  });

  /** « Créer », or « Enregistrer » on a trip with no dive yet: its file, then the dives its dates hold join it. */
  async function saveFileOnly() {
    const empty = { dives: [] };
    let saved = await saveTrip({ id: fileId || null, trip: empty, fields: { ...fieldsOf(), location: location.trim() }, files: added.map(({ bytes, mime, name }) => ({ bytes, mime, name })) });
    fileId = saved.id;
    if (pendingCover) {
      await addTripPhotos(saved.id, [pendingCover]);
      const own = (await tripPhotos(saved, null)).find((p) => p.own);
      if (own) saved = await saveTrip({ id: saved.id, trip: empty, fields: { ...saved, coverHash: own.hash } });
      pendingCover = null;
    }
    const datesChanged = saved.arrivesOn && (saved.arrivesOn !== file?.arrivesOn || saved.leavesOn !== file?.leavesOn);
    const joined = datesChanged ? await joinDatedDives([saved]) : [];
    return joined.find((j) => j.fileId === saved.id)?.tripKey ?? null;
  }

  async function save() {
    if (!canSave) return;
    saving = true;
    try {
      if (fileOnly) {
        const key = await saveFileOnly();
        opened = snapshot();
        showSnackbar(t(creating ? 'trips.edit.created' : 'trips.edit.saved'));
        if (creating) f7router.navigate(`/trips/${key ?? emptyTripKey(fileId)}`, { reloadCurrent: true });
        else leave();
        return;
      }
      if (!trip) return;
      if (location.trim() !== trip.location) {
        const r = await tripChange({ action: 'location', tripId, value: location.trim() });
        if (r.trip?.tripId) tripId = r.trip.tripId;
      }
      if (notes.trim() !== startNotes.trim()) {
        const r = await tripChange({ action: 'notes', tripId, value: notes.trim() });
        if (r.trip?.tripId) tripId = r.trip.tripId;
      }
      if (!gear.readOnly) {
        const saved = await saveTrip({
          id: fileId || null,
          trip,
          fields: fieldsOf(),
          files: added.map(({ bytes, mime, name }) => ({ bytes, mime, name })),
        });
        // New dates take the dives in no trip that they hold (task 2026-12-16-610).
        if (saved.arrivesOn && (saved.arrivesOn !== file?.arrivesOn || saved.leavesOn !== file?.leavesOn)) await joinDatedDives([saved]);
      }
      opened = snapshot();
      showSnackbar(t('trips.edit.saved'));
      leave();
    } catch (e) {
      next = '';
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Save trip', code);
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : code === 'DOCUMENT_TOO_LARGE' ? t('trips.edit.tooLarge') : t('trips.edit.saveFailed'));
    } finally {
      saving = false;
      loadTrips();
    }
  }
</script>

{#snippet coverBlock()}
  <!-- A trip that lives in its file only, without a photo: a photo icon on grey-blue, pale on a phone, deep in a pane. -->
  <div class="bc-trip-edit--cover" class:bc-trip-edit--cover-pale={fileOnly && !cover && !inProfile} class:bc-trip-edit--cover-none={fileOnly && !cover && inProfile}>
    {#if cover}<img src={cover} alt="" />{:else if fileOnly}<Icon name="coverPhoto" size={inProfile ? 44 : 40} weight={1.6} />{/if}
  </div>
  {#if photosOn}
    <button type="button" class="bc-trip-edit--cover-button" onclick={() => (creating && !fileId ? pickPhotos(true) : (choosingCover = true))}>
      {#if !ios}<Icon name="camera" size={18} />{/if}{fileOnly && !cover ? t('trips.addCover') : t('trips.changeCover')}
    </button>
  {/if}
{/snippet}

<!-- « Nouveau voyage » and a trip with no dive yet (task 2026-12-16-610): Lieu, required, then Organisation and the dates. -->
{#snippet newIosPlace()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.edit.place')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosText(t('trips.edit.place'), location, (v) => (location = v))}
    {@render iosText(t('trips.edit.region'), region, (v) => (region = v))}
    {@render iosSelect(t('trips.edit.country'), country, countries, (v) => (country = v))}
  </div>
  <p class="bc-trip-edit--ios-note">{t('trips.edit.requiredIos')}</p>
{/snippet}

{#snippet newIosPlan()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.organisation')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosSelect(t('trips.edit.kindIos'), kind, kinds, (v) => (kind = v))}
    {@render iosText(t('trips.edit.centreIos'), centre, (v) => (centre = v), t('trips.edit.centreIos'))}
    {@render iosText(t('trips.edit.contactIos'), centreContact, (v) => (centreContact = v), t('trips.edit.contactHintIos'))}
    {@render iosText(t('trips.accommodation'), accommodation, (v) => (accommodation = v), t('trips.accommodation'))}
  </div>
  <h2 class="bc-trip-edit--ios-title">{t('trips.edit.dates')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosDate(t('trips.edit.arrives'), arrivesOn, 'arrives')}
    {@render iosDate(t('trips.edit.leaves'), leavesOn, 'leaves')}
    {@render iosSelect(t('trips.edit.timeZone'), timeZone, zones, (v) => (timeZone = v))}
  </div>
  {#if order}<p class="bc-trip-edit--ios-note bc-trip-edit--error" role="alert">{t('trips.edit.order')}</p>{/if}
  <p class="bc-trip-edit--ios-note">{t('trips.edit.datesHelper')}</p>
  <p class="bc-trip-edit--later">{t('trips.edit.later')}</p>
{/snippet}

{#snippet newMdPlace()}
  <h2 class="bc-trip-edit--title">{t('trips.edit.place')}</h2>
  <div class="bc-trip-edit--fields">
    <TextField label={t('trips.edit.place')} bind:value={location} supporting={t('trips.edit.required')} />
    <div class:bc-trip-edit--pair={inProfile}>
      {#if desktopApp}
        <SuggestField label={t('trips.edit.region')} bind:value={region} suggest={completeRegion} />
        <SuggestField label={t('trips.edit.country')} bind:value={() => countryText, typeCountry} suggest={completeCountry} invalid={!!countryError.error} supporting={countryError.error} />
      {:else}
        <TextField label={t('trips.edit.region')} bind:value={region} />
        <SelectField label={t('trips.edit.country')} bind:value={country} options={countries} searchLabel={t('trips.edit.countrySearch')} />
      {/if}
    </div>
  </div>
{/snippet}

{#snippet newMdPlan()}
  <h2 class="bc-trip-edit--title">{t('trips.organisation')}</h2>
  <div class="bc-trip-edit--fields">
    <SelectField label={t('trips.edit.kind')} bind:value={kind} options={kinds} />
    <TextField label={t('trips.edit.centre')} bind:value={centre} placeholder={t('trips.edit.centre')} />
    <TextField label={t('trips.edit.contact')} bind:value={centreContact} placeholder={t('trips.edit.contactHint')} />
    <TextField label={t('trips.accommodation')} bind:value={accommodation} placeholder={t('trips.accommodation')} />
  </div>
  <!-- Wide: the dates under their own title (android-tablette- and bureau-profil-voyage-nouveau); a phone runs on. -->
  {#if inProfile}<h2 class="bc-trip-edit--title">{t('trips.edit.dates')}</h2>{/if}
  <div class="bc-trip-edit--fields">
    <div class="bc-trip-edit--dates">
      <div class="bc-trip-edit--pair">
        <DateField label={t('trips.edit.arrives')} bind:value={arrivesOn} minYear={1950} maxYear={year + 5} plain />
        <DateField label={t('trips.edit.leaves')} bind:value={leavesOn} minYear={1950} maxYear={year + 5} plain supporting={order ? t('trips.edit.order') : ''} />
      </div>
      <p class="bc-trip-edit--dates-helper">{t('trips.edit.datesHelper')}</p>
    </div>
    <SelectField label={t('trips.edit.timeZone')} bind:value={timeZone} options={zones} searchLabel={t('trips.edit.timeZoneSearch')} supporting={t('trips.edit.timeZoneHelper')} />
  </div>
  <p class="bc-trip-edit--later">{t('trips.edit.later')}</p>
{/snippet}

{#snippet chipsEditor(/** @type {'wildlife'|'companions'} */ which)}
  {@const list = which === 'wildlife' ? wildlife : companions}
  {@const adding = which === 'wildlife' ? addingWildlife : addingCompanion}
  <div class="bc-trip-edit--chips">
    {#each list as c (c)}
      {#if ios}
        <!-- iPhone and iPad: a plain pill (ios-profil-voyage-modifier); a tap offers « Retirer » in an action sheet. -->
        <button type="button" class="bc-trip-edit--chip" aria-haspopup="menu" onclick={() => askRemoveChip(which, c)}>{c}</button>
      {:else}
        <span class="bc-trip-edit--chip">
          {c}
          <button type="button" aria-label={t('trips.edit.remove', { name: c })} onclick={() => removeChip(which, c)}><Icon name="close" size={16} /></button>
        </span>
      {/if}
    {/each}
    {#if adding}
      {#if which === 'wildlife'}
        <input class="bc-trip-edit--chip-input" bind:value={wildlifeDraft} aria-label={t('trips.edit.addWildlife')} use:focusOnMount onkeydown={(e) => chipKey(e, which)} onblur={() => commitChip(which)} />
      {:else}
        <input class="bc-trip-edit--chip-input" bind:value={companionDraft} aria-label={t('trips.edit.addCompanion')} use:focusOnMount onkeydown={(e) => chipKey(e, which)} onblur={() => commitChip(which)} />
      {/if}
    {:else}
      <button type="button" class="bc-trip-edit--chip-add" aria-label={which === 'wildlife' ? t('trips.edit.addWildlife') : t('trips.edit.addCompanion')} onclick={() => (which === 'wildlife' ? (addingWildlife = true) : (addingCompanion = true))}>
        <Icon name="plus" size={16} />{t('trips.edit.add')}
      </button>
    {/if}
  </div>
{/snippet}

{#snippet photosBlock()}
  {#if photosOn}
    <div class="bc-trip-edit--photos">
      {#each ownPhotos as p (p.hash)}
        <span class="bc-trip-edit--photo"><img src={p.thumbSrc} alt="" /><button type="button" class="bc-trip-edit--photo-delete" aria-label={t('trips.edit.deletePhoto')} onclick={() => deletePhoto(p.hash)}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></span>
      {/each}
      <button type="button" class="bc-trip-edit--photo bc-trip-edit--dashed" aria-label={t('trips.edit.addPhotos')} onclick={() => pickPhotos(false)}><Icon name="plus" size={28} /></button>
    </div>
  {/if}
{/snippet}

{#snippet documentsBlock()}
  <div class="bc-trip-edit--docs">
    {#each documents as doc (doc.hash)}
      <TripDocTile name={doc.name} mime={doc.mime} onremove={() => (documents = documents.filter((d) => d.hash !== doc.hash))} />
    {/each}
    {#each added as doc (doc.key)}
      <TripDocTile name={doc.name} mime={doc.mime} onremove={() => (added = added.filter((d) => d.key !== doc.key))} />
    {/each}
    <div class="bc-trip-edit--doc-add">
      <button type="button" class="bc-trip-edit--dashed bc-trip-edit--doc-tile" aria-label={t('trips.edit.addDocument')} onclick={() => docInput?.click()}><Icon name="plus" size={28} /></button>
      <span>{t('trips.edit.add')}</span>
    </div>
  </div>
{/snippet}

<!-- iPhone and iPad: one row of a grouped list. -->
{#snippet iosText(/** @type {string} */ label, /** @type {string} */ value, /** @type {(v: string) => void} */ set, /** @type {string} */ placeholder = '')}
  <label class="bc-trip-edit--ios-row">
    <span class="bc-trip-edit--ios-label">{label}</span>
    <input class="bc-trip-edit--ios-input" {value} {placeholder} oninput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
  </label>
{/snippet}

{#snippet iosSelect(/** @type {string} */ label, /** @type {string} */ value, /** @type {{ value: string, label: string }[]} */ options, /** @type {(v: string) => void} */ set)}
  <label class="bc-trip-edit--ios-row">
    <span class="bc-trip-edit--ios-label">{label}</span>
    <select class="bc-trip-edit--ios-input" {value} onchange={(e) => set(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
      {#each options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
    </select>
    <Icon name="chevron" size={16} />
  </label>
{/snippet}

{#snippet iosDate(/** @type {string} */ label, /** @type {string} */ value, /** @type {'arrives'|'leaves'} */ which)}
  <button type="button" class="bc-trip-edit--ios-row bc-trip-edit--ios-button" onclick={() => (picking = which)}>
    <span class="bc-trip-edit--ios-label">{label}</span>
    <!-- The date as the mock-ups write it (2026-03-11), as on Android and the desktop. -->
    <span class="bc-trip-edit--ios-input">{value}</span>
  </button>
{/snippet}

<!-- « J’y retournerais » (task 2026-12-07-530): a toggle button with a thumb up. Android and desktop: a tonal pill with the
     words; iPhone and iPad: a round button at the end of the row, the row keeps the words. -->
{#snippet returnPill()}
  <div class="bc-trip-edit--return-row">
    <button type="button" class="bc-trip-edit--return" aria-pressed={wouldReturn} onclick={() => (wouldReturn = !wouldReturn)}>
      <Icon name="thumbUp" size={20} />{t('trips.wouldReturn')}
    </button>
  </div>
{/snippet}

{#snippet returnRound()}
  <div class="bc-trip-edit--ios-row">
    <span class="bc-trip-edit--ios-label bc-trip-edit--ios-grow">{t('trips.wouldReturn')}</span>
    <button type="button" class="bc-trip-edit--return-round" aria-pressed={wouldReturn} aria-label={t('trips.wouldReturn')} onclick={() => (wouldReturn = !wouldReturn)}>
      <Icon name="thumbUp" size={20} />
    </button>
  </div>
{/snippet}

<!-- iPhone and iPad: grouped rows, one snippet per section (the iPad's two columns put them side by side). -->
{#snippet iosPlace()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.edit.place')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosText(t('trips.edit.place'), location, (v) => (location = v))}
    {@render iosText(t('trips.edit.region'), region, (v) => (region = v))}
    {@render iosSelect(t('trips.edit.country'), country, countries, (v) => (country = v))}
  </div>
{/snippet}

{#snippet iosPhotos()}
  {#if photosOn}
    <h2 class="bc-trip-edit--ios-title">{t('trips.edit.tripPhotos')}</h2>
    <div class="bc-trip-edit--ios-group bc-trip-edit--ios-pad">{@render photosBlock()}</div>
    <p class="bc-trip-edit--ios-note">{t('trips.edit.tripPhotosHelper')}</p>
  {/if}
{/snippet}

{#snippet iosOrganisation()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.organisation')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosSelect(t('trips.edit.kindIos'), kind, kinds, (v) => (kind = v))}
    {@render iosText(t('trips.edit.centreIos'), centre, (v) => (centre = v))}
    {@render iosText(t('trips.edit.contactIos'), centreContact, (v) => (centreContact = v), t('trips.edit.contactHintIos'))}
    {@render iosText(t('trips.accommodation'), accommodation, (v) => (accommodation = v))}
    {@render iosDate(t('trips.edit.arrives'), arrivesOn, 'arrives')}
    {@render iosDate(t('trips.edit.leaves'), leavesOn, 'leaves')}
    {@render iosSelect(t('trips.edit.timeZone'), timeZone, zones, (v) => (timeZone = v))}
  </div>
  {#if order}<p class="bc-trip-edit--ios-note bc-trip-edit--error" role="alert">{t('trips.edit.order')}</p>{/if}
{/snippet}

{#snippet iosMemories()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.memories')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosSelect(t('trips.favorite'), favoriteDiveId, dives, (v) => (favoriteDiveId = v))}
    <div class="bc-trip-edit--ios-row"><span class="bc-trip-edit--ios-label">{t('trips.rating')}</span><span class="bc-trip-edit--stars"><StarsInput value={rating} label={t('trips.rating')} onchange={(v) => (rating = v)} size={26} step={28} /></span></div>
    {@render returnRound()}
    <div class="bc-trip-edit--ios-block"><span class="bc-trip-edit--ios-sub">{t('trips.companions')}</span>{@render chipsEditor('companions')}</div>
  </div>
{/snippet}

{#snippet iosOnSite()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.onSite')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosSelect(t('trips.certs'), certificationId, certs, (v) => (certificationId = v))}
    {@render iosText(t('trips.rented'), rentedGear, (v) => (rentedGear = v))}
    <div class="bc-trip-edit--ios-block"><span class="bc-trip-edit--ios-sub">{t('trips.documents')}</span>{@render documentsBlock()}</div>
  </div>
{/snippet}

{#snippet iosSafety()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.safety')}</h2>
  <div class="bc-trip-edit--ios-group">
    {@render iosText(t('trips.edit.emergencyNumberIos'), emergencyNumber, (v) => (emergencyNumber = v))}
    {@render iosText(t('trips.chamber'), chamber, (v) => (chamber = v))}
    {@render iosText(t('trips.edit.insuranceIos'), insuranceLine, (v) => (insuranceLine = v))}
  </div>
{/snippet}

{#snippet iosNotes()}
  <h2 class="bc-trip-edit--ios-title">{t('trips.notes')}</h2>
  <div class="bc-trip-edit--ios-group">
    <textarea class="bc-trip-edit--ios-notes" bind:value={notes} aria-label={t('trips.notes')} rows="3"></textarea>
  </div>
{/snippet}

<!-- Android and desktop: filled fields under section titles, one snippet per section. -->
{#snippet mdPlace()}
  <h2 class="bc-trip-edit--title">{t('trips.edit.place')}</h2>
  <div class="bc-trip-edit--fields">
    <TextField label={t('trips.edit.place')} bind:value={location} />
    <!-- Wide (bureau- and tablette-profil-voyage-modifier): Région and Pays side by side. -->
    <div class:bc-trip-edit--pair={inProfile}>
      {#if desktopApp}
        <SuggestField label={t('trips.edit.region')} bind:value={region} suggest={completeRegion} />
        <SuggestField label={t('trips.edit.country')} bind:value={() => countryText, typeCountry} suggest={completeCountry} invalid={!!countryError.error} supporting={countryError.error} />
      {:else}
        <TextField label={t('trips.edit.region')} bind:value={region} />
        <SelectField label={t('trips.edit.country')} bind:value={country} options={countries} searchLabel={t('trips.edit.countrySearch')} />
      {/if}
    </div>
  </div>
{/snippet}

{#snippet mdPhotos()}
  {#if photosOn}
    <h2 class="bc-trip-edit--title">{t('trips.edit.tripPhotos')}</h2>
    {@render photosBlock()}
    <p class="bc-trip-edit--helper">{t('trips.edit.tripPhotosHelper')}</p>
  {/if}
{/snippet}

{#snippet mdOrganisation()}
  <h2 class="bc-trip-edit--title">{t('trips.organisation')}</h2>
  <div class="bc-trip-edit--fields">
    <SelectField label={t('trips.edit.kind')} bind:value={kind} options={kinds} />
    <TextField label={t('trips.edit.centre')} bind:value={centre} />
    <TextField label={t('trips.edit.contact')} bind:value={centreContact} placeholder={t('trips.edit.contactHint')} />
    <TextField label={t('trips.accommodation')} bind:value={accommodation} />
    <div class="bc-trip-edit--pair">
      <DateField label={t('trips.edit.arrives')} bind:value={arrivesOn} minYear={1950} maxYear={year + 5} plain />
      <DateField label={t('trips.edit.leaves')} bind:value={leavesOn} minYear={1950} maxYear={year + 5} plain supporting={order ? t('trips.edit.order') : ''} />
    </div>
    <SelectField label={t('trips.edit.timeZone')} bind:value={timeZone} options={zones} searchLabel={t('trips.edit.timeZoneSearch')} supporting={t('trips.edit.timeZoneHelper')} />
  </div>
{/snippet}

{#snippet mdMemories()}
  <h2 class="bc-trip-edit--title">{t('trips.memories')}</h2>
  <div class="bc-trip-edit--fields">
    <SelectField label={t('trips.favorite')} bind:value={favoriteDiveId} options={dives} />
    <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.rating')}</span><span class="bc-trip-edit--stars"><StarsInput value={rating} label={t('trips.rating')} onchange={(v) => (rating = v)} size={32} step={36} /></span></div>
    {@render returnPill()}
    <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.companions')}</span>{@render chipsEditor('companions')}</div>
  </div>
{/snippet}

{#snippet mdOnSite()}
  <h2 class="bc-trip-edit--title">{t('trips.onSite')}</h2>
  <div class="bc-trip-edit--fields">
    <SelectField label={t('trips.certs')} bind:value={certificationId} options={certs} />
    <TextField label={t('trips.rented')} bind:value={rentedGear} />
    <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.documents')}</span>{@render documentsBlock()}</div>
  </div>
{/snippet}

{#snippet mdSafety()}
  <h2 class="bc-trip-edit--title">{t('trips.safety')}</h2>
  <div class="bc-trip-edit--fields">
    <TextField label={t('trips.edit.emergencyNumber')} bind:value={emergencyNumber} />
    <TextField label={t('trips.chamber')} bind:value={chamber} />
    <TextField label={t('trips.insuranceLine')} bind:value={insuranceLine} />
  </div>
{/snippet}

{#snippet mdNotes()}
  <h2 class="bc-trip-edit--title">{t('trips.notes')}</h2>
  <div class="bc-trip-edit--fields">
    <TextField label={t('trips.notes')} bind:value={notes} multiline />
  </div>
{/snippet}

{#snippet body()}
  {#if fileOnly}
    {#if inProfile}
      <div class="bc-trip-edit--wide bc-trip-edit--new" class:bc-trip-edit--ios={ios} class:bc-trip-edit--md={!ios}>
        <div class="bc-trip-edit--column">
          {@render coverBlock()}
          {#if ios}{@render newIosPlace()}{:else}{@render newMdPlace()}{/if}
        </div>
        <div class="bc-trip-edit--column bc-trip-edit--column-plan">
          {#if ios}{@render newIosPlan()}{:else}{@render newMdPlan()}{/if}
        </div>
      </div>
    {:else if ios}
      <div class="bc-trip-edit--ios bc-trip-edit--new">
        {@render coverBlock()}
        {@render newIosPlace()}{@render newIosPlan()}
      </div>
    {:else}
      <div class="bc-trip-edit--md">
        <h1 class="bc-trip-edit--heading">{creating ? t('trips.newTrip') : t('trips.edit.title')}</h1>
        {@render coverBlock()}
        {@render newMdPlace()}{@render newMdPlan()}
      </div>
    {/if}
    <div class="bc-trip-edit--bottom"></div>
  {:else if trip}
    {#if inProfile}
      <!-- Wide: two columns in the detail pane (bureau-, android-tablette- and tablette-profil-voyage-modifier). -->
      <div class="bc-trip-edit--wide" class:bc-trip-edit--ios={ios} class:bc-trip-edit--md={!ios}>
        <div class="bc-trip-edit--column">
          {@render coverBlock()}
          {#if ios}{@render iosPlace()}{@render iosPhotos()}{@render iosOrganisation()}{:else}{@render mdPlace()}{@render mdPhotos()}{@render mdOrganisation()}{/if}
        </div>
        <div class="bc-trip-edit--column">
          {#if ios}{@render iosMemories()}{@render iosOnSite()}{@render iosSafety()}{@render iosNotes()}{:else}{@render mdMemories()}{@render mdOnSite()}{@render mdSafety()}{@render mdNotes()}{/if}
        </div>
      </div>
    {:else if ios}
      <div class="bc-trip-edit--ios">
        {@render coverBlock()}
        {@render iosPlace()}{@render iosPhotos()}{@render iosOrganisation()}{@render iosMemories()}{@render iosOnSite()}{@render iosSafety()}{@render iosNotes()}
      </div>
    {:else}
      <div class="bc-trip-edit--md">
        <h1 class="bc-trip-edit--heading">{t('trips.edit.title')}</h1>
        {@render coverBlock()}
        {@render mdPlace()}{@render mdPhotos()}{@render mdOrganisation()}{@render mdMemories()}{@render mdOnSite()}{@render mdSafety()}{@render mdNotes()}
      </div>
    {/if}
    <div class="bc-trip-edit--bottom"></div>
  {/if}
{/snippet}

<Page class="bc-trip-edit{ios ? ' bc-trip-edit--sheet' : ''}{inProfile ? ' bc-trip-edit--in-pane' : ''}">
  <Navbar>
    {#snippet left()}
      {#if ios}
        <a href="#cancel" class="link external bc-trip-edit--pane-close" role="button" onclick={(e) => (e.preventDefault(), guard?.attempt())}>{t('trips.edit.cancel')}</a>
      {:else}
        <a href="#close" class="link icon-only external bc-trip-edit--pane-close" role="button" onclick={(e) => (e.preventDefault(), guard?.attempt())}>
          <Icon name="close" /><span class="bc-sr-only">{t('trips.edit.close')}</span>
        </a>
      {/if}
    {/snippet}
    {#snippet title()}{#if ios || inProfile}{creating ? t('trips.newTrip') : t('trips.edit.title')}{/if}{/snippet}
    {#snippet right()}
      {#if ios}
        <a href="#ok" class="link external bc-trip-edit--ok" role="button" aria-disabled={!canSave} onclick={(e) => (e.preventDefault(), save())}>{creating ? t('trips.edit.create') : t('trips.edit.ok')}</a>
      {:else}
        <button type="button" class="bc-trip-edit--save" disabled={!canSave} onclick={save}>{creating ? t('trips.edit.create') : t('trips.edit.save')}</button>
      {/if}
    {/snippet}
  </Navbar>
  {#if inProfile}
    <ProfileFrame section="trips" list={panes ? 'trips' : null} selected={fileOnly ? (f7route.params.id ?? null) : String(tripId)} onpick={pickTrip} bar="main">{@render body()}</ProfileFrame>
  {:else}
    {@render body()}
  {/if}
  <LeaveGuard bind:this={guard} noun="trip" {dirty} save={() => save()} {leave} canSave={() => canSave} onstay={() => (next = '')} />
</Page>

<input bind:this={photoInput} class="bc-trip-edit--file" type="file" accept="image/*" multiple tabindex="-1" aria-hidden="true" onchange={addPhotos} />
<input bind:this={docInput} class="bc-trip-edit--file" type="file" accept="application/pdf,image/*" tabindex="-1" aria-hidden="true" onchange={addDocument} />
{#if picking}
  {@const parts = partsOf((picking === 'arrives' ? arrivesOn : leavesOn) || (trip?.start ?? arrivesOn).slice(0, 10), year + 5)}
  <DatePickerDialog
    year={parts.year}
    month={parts.month}
    day={parts.day}
    minYear={1950}
    maxYear={year + 5}
    oncancel={() => (picking = '')}
    onconfirm={(d) => {
      if (picking === 'arrives') arrivesOn = isoOf(d);
      else leavesOn = isoOf(d);
      picking = '';
    }}
  />
{/if}
<TripCoverSheet
  opened={choosingCover}
  {photos}
  current={coverHash}
  onchoose={(h) => {
    coverHash = h;
    choosingCover = false;
  }}
  ondevice={() => {
    choosingCover = false;
    pickPhotos(true);
  }}
  onclose={() => (choosingCover = false)}
/>

<style>
  @layer bc.components {
    :global(.bc-trip-edit .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    .bc-trip-edit--file {
      display: none;
    }

    /* iPhone and iPad (task 2026-12-07-530, ios- and tablette-profil-voyage-modifier): a flat bar with plain blue « Annuler »
       and « OK », no glass, a line under it. The iPhone's bar has its light grey; in the iPad's pane it is the page's colour. */
    :global(html.ios .bc-trip-edit--sheet > .navbar .navbar-bg) {
      background: var(--bc-ios-bar);
      border-bottom: 0.5px solid var(--bc-separator);
    }
    :global(html.ios .bc-trip-edit--sheet.bc-trip-edit--in-pane > .navbar .navbar-bg) {
      background: var(--bc-background);
    }
    :global(html.ios .bc-trip-edit--sheet > .navbar .navbar-bg::before),
    :global(html.ios .bc-trip-edit--sheet > .navbar .navbar-bg::after) {
      display: none;
    }
    :global(html.ios .bc-trip-edit--sheet > .navbar .navbar-inner) {
      padding-bottom: 0;
      padding-top: var(--f7-safe-area-top);
    }
    :global(html.ios .bc-trip-edit--sheet > .navbar :is(.left, .right)) {
      background: none;
      box-shadow: none;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
    :global(html.ios .bc-trip-edit--sheet > .navbar :is(.left, .right) a.link) {
      padding: 0;
      color: var(--bc-secondary);
      font-size: 17px;
    }

    .bc-trip-edit--save {
      height: 40px;
      margin-inline-end: 8px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;

      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-trip-edit--ok {
      font-weight: 600;

      &[aria-disabled='true'] {
        opacity: 0.38;
      }
    }

    .bc-trip-edit--heading {
      margin: 0 20px 16px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
    }

    .bc-trip-edit--cover {
      height: 176px;
      margin: 0 16px;
      border-radius: 20px;
      overflow: hidden;
      background: var(--bc-trip-cover-light), var(--bc-trip-cover);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .bc-trip-edit--cover-pale,
    .bc-trip-edit--cover-none {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-trip-edit--cover-pale {
      background: var(--bc-trip-cover-pale);
      color: var(--bc-trip-on-cover-pale);
    }

    .bc-trip-edit--cover-none {
      background: var(--bc-trip-cover-none);
      color: var(--bc-trip-on-cover-none);
    }

    /* The dates of « Nouveau voyage »: 12 px apart, the helper under both, 16 px in (profil-voyage-nouveau-android). */
    .bc-trip-edit--dates {
      margin-top: 18px;

      .bc-trip-edit--pair {
        column-gap: 12px;

        :global(.bc-button-field--field) {
          margin-top: 0;
        }
      }
    }

    .bc-trip-edit--wide .bc-trip-edit--later {
      margin-inline: 16px;
    }

    .bc-trip-edit--md:not(.bc-trip-edit--wide) .bc-trip-edit--dates {
      --bc-field-margin: 0px;
      padding-inline: 16px;
    }

    /* iOS: the values in the text's colour, an empty row's hint pale (ios-profil-voyage-nouveau). */
    .bc-trip-edit--new .bc-trip-edit--ios-input {
      color: var(--bc-text);

      &::placeholder {
        color: var(--bc-trip-ios-hint);
      }
    }

    .bc-trip-edit--dates-helper {
      margin: 8px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    /* « Souvenirs, documents et sécurité sur place se remplissent ensuite… »: the form's last words. */
    .bc-trip-edit--later {
      margin: 24px 32px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--cover-button {
      width: fit-content;
      height: 40px;
      margin: 12px auto 0;
      padding: 0 20px;
      border: 1px solid var(--bc-trip-chip-line);
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 8px;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    /* A section's first field sits 8 px under its title (profil-voyage-modifier-android, bureau-profil-voyage-modifier). */
    .bc-trip-edit--title + .bc-trip-edit--fields > :global(:first-child) {
      margin-top: 0;
    }

    /* Android and desktop: the first star lines up with the words above it (its 48 px touch target stays). */
    .bc-trip-edit--md .bc-trip-edit--stars {
      display: block;
      margin-inline-start: -2px;
    }

    .bc-trip-edit--title {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--fields {
      display: flex;
      flex-direction: column;
      gap: 0;
    }

    .bc-trip-edit--block {
      margin: 8px 16px;
    }

    /* « J’y retournerais », Android and desktop: a tonal pill when on, outlined when off (40 px high). */
    .bc-trip-edit--return-row {
      margin: 8px 16px;
      display: flex;
    }

    .bc-trip-edit--return {
      flex: none;
      width: auto;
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

      /* On: the thumb filled (task 2026-12-21-643). */
      &[aria-pressed='true'] {
        border-color: transparent;
        background: var(--bc-trip-return-container);
        color: var(--bc-trip-return);

        :global(svg) {
          fill: currentColor;
        }
      }
    }

    /* iPhone and iPad: a 36 px round button with the thumb, filled when on, empty when off. */
    .bc-trip-edit--return-round {
      box-sizing: border-box;
      width: 36px;
      height: 36px;
      padding: 0;
      border: 1px solid var(--bc-trip-return-off-line);
      border-radius: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      color: var(--bc-trip-return-off-text);

      /* On: the thumb filled (task 2026-12-21-643). */
      &[aria-pressed='true'] {
        border-color: transparent;
        background: var(--bc-trip-return-container);
        color: var(--bc-trip-return);

        :global(svg) {
          fill: currentColor;
        }
      }

      :global(svg) {
        color: inherit;
      }
    }

    .bc-trip-edit--ios-label.bc-trip-edit--ios-grow {
      flex: 1;
    }

    /* iPhone and iPad: the stars at the end of the « Note » row (ios-profil-voyage-modifier). */
    .bc-trip-edit--ios-row .bc-trip-edit--stars {
      margin-inline-start: auto;
      margin-inline-end: -1px;
    }

    /* Wide (in the profile's detail pane): two columns; the fields fill each column, 12 px between the fields of a pair. */
    .bc-trip-edit--wide {
      --bc-field-margin: 0px;
      padding: 24px 24px 0;

      .bc-trip-edit--pair {
        column-gap: 12px;
      }

      .bc-trip-edit--block,
      .bc-trip-edit--return-row {
        margin-inline: 0;
      }

      .bc-trip-edit--photos {
        padding: 0;
      }

      .bc-trip-edit--helper {
        margin-inline: 0;
      }

      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 32px;
      align-items: start;

      .bc-trip-edit--column {
        min-width: 0;

        .bc-trip-edit--cover {
          margin: 0;
          height: 200px;
        }

        > .bc-trip-edit--title,
        > .bc-trip-edit--ios-title {
          margin-inline: 4px;
        }

        > :first-child {
          margin-top: 0;
        }

        .bc-trip-edit--ios-title,
        .bc-trip-edit--ios-note {
          margin-inline: 16px;
        }

        .bc-trip-edit--ios-group {
          margin-inline: 0;
        }
      }
    }

    .bc-trip-edit--wide.bc-trip-edit--ios {
      padding-top: 24px;
    }

    /* Android tablet and desktop: the pane's bar sits 10 px lower (ProfileFrame); the cover 20 px under it. */
    .bc-trip-edit--wide.bc-trip-edit--md {
      padding-top: 10px;
    }

    .bc-trip-edit--stars :global(path.bc-stars-input--filled) {
      fill: var(--bc-trip-star);
      stroke: var(--bc-trip-star-line);
    }

    .bc-trip-edit--pair {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    .bc-trip-edit--helper {
      margin: 8px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--sub {
      display: block;
      margin-bottom: 8px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* The trip's own photos in three equal columns, « Ajouter des photos » last (task 2026-12-22-644). */
    .bc-trip-edit--photos {
      padding: 0 16px;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }

    .bc-trip-edit--photo {
      position: relative;
      aspect-ratio: 1;
      min-width: 0;
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-doc);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    /* « Supprimer la photo »: a 28 px round button at the top right, its touch area 44 px (task 2026-12-22-645). */
    .bc-trip-edit--photo-delete {
      position: absolute;
      top: 6px;
      right: 6px;
      width: 28px;
      height: 28px;
      padding: 0;
      border: none;
      border-radius: 14px;
      background: var(--bc-trip-photo-delete);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      /* 44 px to touch, kept inside the photo (which clips): 6 px past the button at the top and right, 10 px elsewhere. */
      &::before {
        content: '';
        position: absolute;
        inset: -6px -6px -10px -10px;
      }

      svg {
        fill: none;
        stroke: var(--bc-on-trip-photo-delete);
        stroke-width: 2.4;
        stroke-linecap: round;
      }
    }

    .bc-trip-edit--dashed {
      box-sizing: border-box;
      padding: 0;
      border: 1px dashed var(--bc-trip-photo-add-line);
      border-radius: 12px;
      background: none;
      color: var(--bc-secondary);
    }

    .bc-trip-edit--chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .bc-trip-edit--chip {
      box-sizing: border-box;
      height: 32px;
      padding: 0 4px 0 12px;
      border: 1px solid var(--bc-trip-chip-line);
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 14px;

      button {
        width: 24px;
        height: 24px;
        padding: 0;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        background: none;
        color: var(--bc-text);
      }
    }

    .bc-trip-edit--chip-add {
      flex: none;
      width: auto;
      height: 32px;
      padding: 0 12px 0 8px;
      border: none;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: var(--bc-tonal);
      color: var(--bc-on-secondary-container);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-trip-edit--chip-input {
      box-sizing: border-box;
      height: 32px;
      min-width: 140px;
      padding: 0 12px;
      border: 1px solid var(--bc-secondary);
      border-radius: 8px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
    }

    .bc-trip-edit--docs {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .bc-trip-edit--doc-add {
      width: 96px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: var(--bc-secondary);
    }

    .bc-trip-edit--doc-tile {
      width: 96px;
      height: 112px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-trip-edit--bottom {
      height: 48px;
    }

    /* ---- iPhone and iPad (ios-profil-voyage-modifier): grouped rows ---- */
    .bc-trip-edit--ios {
      padding-top: 16px;

      .bc-trip-edit--cover {
        height: 150px;
        border-radius: 12px;
      }

      /* iOS: the chips are filled pills. */
      .bc-trip-edit--chip {
        height: 30px;
        padding: 0 12px;
        border: none;
        border-radius: 15px;
        background: var(--bc-trip-doc);
        color: var(--bc-text);
        font: inherit;
        font-size: 15px;
      }

      .bc-trip-edit--chip-add {
        height: 30px;
        border-radius: 15px;
        font-size: 15px;
        font-weight: 600;
      }

      .bc-trip-edit--cover-button {
        border: none;
        font-size: 17px;
        font-weight: 400;
      }
    }

    .bc-trip-edit--ios-title {
      margin: 20px 32px 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      text-transform: uppercase;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--ios-group {
      margin: 0 16px;
      border-radius: 10px;
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-trip-edit--ios-pad {
      padding: 12px 0;

      .bc-trip-edit--photos {
        padding: 0 16px;
      }

      /* iPhone and iPad (ios-profil-voyage-modifier, tablette-profil-voyage-modifier): rounder by iOS's 10 px, its grey line. */
      .bc-trip-edit--photo {
        border-radius: 10px;
      }

      .bc-trip-edit--dashed {
        border-color: var(--bc-trip-photo-add-line-ios);
      }
    }

    .bc-trip-edit--ios-row,
    .bc-trip-edit--ios-block {
      position: relative;
      box-sizing: border-box;
      min-height: 46px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 17px;
      color: var(--bc-text);

      & + &::before,
      & + .bc-trip-edit--ios-block::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        border-top: 0.5px solid var(--bc-separator);
      }
    }

    .bc-trip-edit--ios-block {
      padding: 10px 16px 12px;
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }

    .bc-trip-edit--ios-button {
      width: 100%;
      border: none;
      background: none;
      font: inherit;
      font-size: 17px;
      text-align: start;
    }

    .bc-trip-edit--ios-label {
      flex: none;
    }

    .bc-trip-edit--ios-sub {
      font-size: 15px;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--ios-input {
      flex: 1;
      min-width: 0;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-text-2);
      font: inherit;
      text-align: end;
      text-align-last: end;
      outline: none;
      appearance: none;
    }

    .bc-trip-edit--ios-row :global(svg) {
      flex: none;
      color: var(--bc-text-2);
    }

    /* The « J’y retournerais » round button's thumb keeps the button's colour (ios-profil-voyage-modifier). */
    .bc-trip-edit--ios-row .bc-trip-edit--return-round :global(svg) {
      color: inherit;
    }

    .bc-trip-edit--ios-notes {
      box-sizing: border-box;
      width: 100%;
      padding: 12px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 17px;
      resize: vertical;
    }

    .bc-trip-edit--ios-note {
      margin: 6px 32px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-trip-edit--error {
      color: var(--bc-alarm);
    }
  }
</style>
