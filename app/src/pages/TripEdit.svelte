<script>
  // @ts-check
  // « Modifier le voyage » (task 2026-12-06-523; docs/mockups/profil-voyage-modifier-android.dc.html, ios-profil-voyage-modifier,
  // android-tablette-profil-voyage-modifier-paysage, tablette-profil-voyage-modifier, bureau-profil-voyage-modifier). Android:
  // a full-screen form with X and « Enregistrer »; iPhone and iPad: grouped rows with « Annuler » and « OK »; wide in the
  // profile: a centred dialog over the panes. « Lieu » and « Notes » are the logbook's trip (each change one undoable step, as
  // before); every other field is the trip's Benthic file. Photos added here go to the trip's own photos at once (as the dive
  // photos); documents are sealed when the form is saved.
  import { onMount } from 'svelte';
  import { Page, Navbar, f7, theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import Icon from '../components/Icon.svelte';
  import TextField from '../components/TextField.svelte';
  import SelectField from '../components/SelectField.svelte';
  import DateField from '../components/DateField.svelte';
  import DatePickerDialog from '../components/DatePickerDialog.svelte';
  import { formatFieldDate, partsOf, isoOf } from '../lib/profile-format.js';
  import SwitchField from '../components/SwitchField.svelte';
  import StarsInput from '../components/StarsInput.svelte';
  import TripDocTile from '../components/TripDocTile.svelte';
  import TripCoverSheet from '../components/TripCoverSheet.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { tripChange } from '../lib/logbook.svelte.js';
  import { diver, loadProfile } from '../lib/profile.svelte.js';
  import { kindLabel, documentTitle } from '../lib/documents-text.js';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { TRIP_KINDS, countryOptions, cleanList } from '../lib/trips.js';
  import { loadTrips, tripWithFile, saveTrip, tripPhotos, tripPhotosEnabled, addTripPhotos } from '../lib/trips.svelte.js';
  import { zoneOptions } from '../lib/trip-text.js';
  import { mediaState } from '../lib/dive-media.svelte.js';
  import { gear } from '../lib/inventory.svelte.js';

  /** @type {{ f7route: { params: { id: string } }, f7router: any }} */
  let { f7route, f7router } = $props();

  const ios = theme.ios;
  const MAX_BYTES = 10 * 1024 * 1024;
  let tripId = Number(f7route.params.id);
  const entry = tripWithFile(tripId);
  const trip = entry.trip;
  const file = entry.file;
  const year = new Date().getFullYear();

  // ---- The draft ----
  let location = $state(trip?.location ?? '');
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
    const detail = await BenthicCore.getTrip({ tripId }).catch(() => null);
    notes = startNotes = detail?.notes ?? '';
  });

  const order = $derived(!!(arrivesOn && leavesOn && leavesOn < arrivesOn));
  const canSave = $derived(!!trip && !saving && !order);
  const inProfile = profileWide() && navigation.section === 'profile';

  // ---- Choices ----
  const none = $derived({ value: '', label: t('trips.edit.none') });
  const countries = $derived([none, ...countryOptions(currentLanguage())]);
  const kinds = $derived([none, ...TRIP_KINDS.map((k) => ({ value: k, label: t(`trips.kinds.${k}`) }))]);
  const zones = $derived([none, ...zoneOptions(trip?.start ?? '')]);
  const dives = $derived([none, ...(trip?.dives ?? []).filter((d) => d.benthicId).map((d) => ({ value: d.benthicId, label: [d.site || t('dive.siteNotSet'), d.number ? t('detail.number', { number: d.number }) : ''].filter(Boolean).join(' · ') }))]);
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
      photos = trip ? await tripPhotos(/** @type {any} */ (f), trip).catch(() => []) : [];
    })();
  });
  const ownPhotos = $derived(photos.filter((p) => p.own));
  const cover = $derived(coverHash ? (photos.find((p) => p.hash === coverHash)?.fullSrc ?? '') : '');
  let choosingCover = $state(false);
  /** @type {HTMLInputElement|undefined} */
  let photoInput = $state();
  let photoForCover = false;

  /** The trip's file, made when the trip has none yet (its photos need its id). */
  async function ensureFile() {
    if (fileId || !trip) return fileId;
    const saved = await saveTrip({ trip, fields: {} });
    fileId = saved.id;
    return fileId;
  }

  /** @param {Event} e */
  async function addPhotos(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const chosen = [...(input.files ?? [])];
    input.value = '';
    if (!chosen.length || !trip) return;
    try {
      const id = await ensureFile();
      const before = new Set(photos.map((p) => p.hash));
      await addTripPhotos(id, chosen);
      if (photoForCover) {
        const after = await tripPhotos(/** @type {any} */ ({ id }), trip);
        const fresh = after.find((p) => p.own && !before.has(p.hash));
        if (fresh) coverHash = fresh.hash;
      }
    } catch (err) {
      console.error('Trip photos', err);
      showSnackbar(t('detail.mediaAddFailed'));
    }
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
  async function save() {
    if (!canSave || !trip) return;
    saving = true;
    try {
      if (location.trim() !== trip.location) {
        const r = await tripChange({ action: 'location', tripId, value: location.trim() });
        if (r.trip?.tripId) tripId = r.trip.tripId;
      }
      if (notes.trim() !== startNotes.trim()) {
        const r = await tripChange({ action: 'notes', tripId, value: notes.trim() });
        if (r.trip?.tripId) tripId = r.trip.tripId;
      }
      if (!gear.readOnly) {
        await saveTrip({
          id: fileId || null,
          trip,
          fields: {
            ...(file ?? {}),
            coverHash, region, country, kind, centre, centreContact, accommodation, arrivesOn, leavesOn, timeZone,
            timeZoneChecked: timeZone === (file?.timeZone ?? '') ? !!file?.timeZoneChecked : false,
            wildlife, favoriteDiveId, rating, wouldReturn, companions,
            certificationIds: certificationId ? [certificationId] : [],
            rentedGear, documents, emergencyNumber, chamber, insuranceLine,
          },
          files: added.map(({ bytes, mime, name }) => ({ bytes, mime, name })),
        });
      }
      showSnackbar(t('trips.edit.saved'));
      f7router.back();
    } catch (e) {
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
  <div class="bc-trip-edit--cover">
    {#if cover}<img src={cover} alt="" />{/if}
  </div>
  {#if photosOn}
    <button type="button" class="bc-trip-edit--cover-button" onclick={() => (choosingCover = true)}>
      {#if !ios}<Icon name="camera" size={18} />{/if}{t('trips.changeCover')}
    </button>
  {/if}
{/snippet}

{#snippet chipsEditor(/** @type {'wildlife'|'companions'} */ which)}
  {@const list = which === 'wildlife' ? wildlife : companions}
  {@const adding = which === 'wildlife' ? addingWildlife : addingCompanion}
  <div class="bc-trip-edit--chips">
    {#each list as c (c)}
      <span class="bc-trip-edit--chip">
        {c}
        <button type="button" aria-label={t('trips.edit.remove', { name: c })} onclick={() => (which === 'wildlife' ? (wildlife = wildlife.filter((x) => x !== c)) : (companions = companions.filter((x) => x !== c)))}><Icon name="close" size={16} /></button>
      </span>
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
      {#each ownPhotos as p (p.hash)}<span class="bc-trip-edit--photo"><img src={p.thumbSrc} alt="" /></span>{/each}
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
    <span class="bc-trip-edit--ios-input">{value ? formatFieldDate(value) : ''}</span>
  </button>
{/snippet}

{#snippet iosForm()}
  <div class="bc-trip-edit--ios">
    {@render coverBlock()}
    <h2 class="bc-trip-edit--ios-title">{t('trips.edit.place')}</h2>
    <div class="bc-trip-edit--ios-group">
      {@render iosText(t('trips.edit.place'), location, (v) => (location = v))}
      {@render iosText(t('trips.edit.region'), region, (v) => (region = v))}
      {@render iosSelect(t('trips.edit.country'), country, countries, (v) => (country = v))}
    </div>
    <p class="bc-trip-edit--ios-note">{t('trips.edit.placeHelperIos')}</p>
    {#if photosOn}
      <h2 class="bc-trip-edit--ios-title">{t('trips.edit.tripPhotos')}</h2>
      <div class="bc-trip-edit--ios-group bc-trip-edit--ios-pad">{@render photosBlock()}</div>
      <p class="bc-trip-edit--ios-note">{t('trips.edit.tripPhotosHelper')}</p>
    {/if}
    <h2 class="bc-trip-edit--ios-title">{t('trips.organisation')}</h2>
    <div class="bc-trip-edit--ios-group">
      {@render iosSelect(t('trips.edit.kindIos'), kind, kinds, (v) => (kind = v))}
      {@render iosText(t('trips.edit.centreIos'), centre, (v) => (centre = v))}
      {@render iosText(t('trips.edit.contactIos'), centreContact, (v) => (centreContact = v), t('trips.edit.contactHint'))}
      {@render iosText(t('trips.accommodation'), accommodation, (v) => (accommodation = v))}
      {@render iosDate(t('trips.edit.arrives'), arrivesOn, 'arrives')}
      {@render iosDate(t('trips.edit.leaves'), leavesOn, 'leaves')}
      {@render iosSelect(t('trips.edit.timeZone'), timeZone, zones, (v) => (timeZone = v))}
    </div>
    {#if order}<p class="bc-trip-edit--ios-note bc-trip-edit--error" role="alert">{t('trips.edit.order')}</p>{/if}
    <h2 class="bc-trip-edit--ios-title">{t('trips.memories')}</h2>
    <div class="bc-trip-edit--ios-group">
      <div class="bc-trip-edit--ios-block"><span class="bc-trip-edit--ios-sub">{t('trips.wildlife')}</span>{@render chipsEditor('wildlife')}</div>
      {@render iosSelect(t('trips.favorite'), favoriteDiveId, dives, (v) => (favoriteDiveId = v))}
      <div class="bc-trip-edit--ios-row"><span class="bc-trip-edit--ios-label">{t('trips.rating')}</span><span class="bc-trip-edit--stars"><StarsInput value={rating} label={t('trips.rating')} onchange={(v) => (rating = v)} /></span></div>
      <div class="bc-trip-edit--ios-row bc-trip-edit--ios-switch"><SwitchField label={t('trips.wouldReturn')} bind:checked={wouldReturn} /></div>
      <div class="bc-trip-edit--ios-block"><span class="bc-trip-edit--ios-sub">{t('trips.companions')}</span>{@render chipsEditor('companions')}</div>
    </div>
    <h2 class="bc-trip-edit--ios-title">{t('trips.onSite')}</h2>
    <div class="bc-trip-edit--ios-group">
      {@render iosSelect(t('trips.certs'), certificationId, certs, (v) => (certificationId = v))}
      {@render iosText(t('trips.rented'), rentedGear, (v) => (rentedGear = v))}
      <div class="bc-trip-edit--ios-block"><span class="bc-trip-edit--ios-sub">{t('trips.documents')}</span>{@render documentsBlock()}</div>
    </div>
    <h2 class="bc-trip-edit--ios-title">{t('trips.safety')}</h2>
    <div class="bc-trip-edit--ios-group">
      {@render iosText(t('trips.edit.emergencyNumberIos'), emergencyNumber, (v) => (emergencyNumber = v))}
      {@render iosText(t('trips.chamber'), chamber, (v) => (chamber = v))}
      {@render iosText(t('trips.edit.insuranceIos'), insuranceLine, (v) => (insuranceLine = v))}
    </div>
    <h2 class="bc-trip-edit--ios-title">{t('trips.notes')}</h2>
    <div class="bc-trip-edit--ios-group">
      <textarea class="bc-trip-edit--ios-notes" bind:value={notes} aria-label={t('trips.notes')} rows="3"></textarea>
    </div>
  </div>
{/snippet}

{#snippet mdForm()}
  <div class="bc-trip-edit--md">
    {#if !inProfile}<h1 class="bc-trip-edit--heading">{t('trips.edit.title')}</h1>{/if}
    {@render coverBlock()}
    <h2 class="bc-trip-edit--title">{t('trips.edit.place')}</h2>
    <div class="bc-trip-edit--fields">
      <TextField label={t('trips.edit.place')} bind:value={location} supporting={t('trips.edit.placeHelper')} />
      <!-- Wide (bureau- and tablette-profil-voyage-modifier): Région and Pays side by side. -->
      <div class:bc-trip-edit--pair={inProfile}>
        <TextField label={t('trips.edit.region')} bind:value={region} />
        <SelectField label={t('trips.edit.country')} bind:value={country} options={countries} searchLabel={t('trips.edit.countrySearch')} />
      </div>
    </div>
    {#if photosOn}
      <h2 class="bc-trip-edit--title">{t('trips.edit.tripPhotos')}</h2>
      {@render photosBlock()}
      <p class="bc-trip-edit--helper">{t('trips.edit.tripPhotosHelper')}</p>
    {/if}
    <h2 class="bc-trip-edit--title">{t('trips.organisation')}</h2>
    <div class="bc-trip-edit--fields">
      <SelectField label={t('trips.edit.kind')} bind:value={kind} options={kinds} />
      <TextField label={t('trips.edit.centre')} bind:value={centre} />
      <TextField label={t('trips.edit.contact')} bind:value={centreContact} supporting={centreContact ? '' : t('trips.edit.contactHint')} />
      <TextField label={t('trips.accommodation')} bind:value={accommodation} />
      <div class="bc-trip-edit--pair">
        <DateField label={t('trips.edit.arrives')} bind:value={arrivesOn} minYear={1950} maxYear={year + 5} />
        <DateField label={t('trips.edit.leaves')} bind:value={leavesOn} minYear={1950} maxYear={year + 5} supporting={order ? t('trips.edit.order') : ''} />
      </div>
      <SelectField label={t('trips.edit.timeZone')} bind:value={timeZone} options={zones} searchLabel={t('trips.edit.timeZoneSearch')} supporting={t('trips.edit.timeZoneHelper')} />
    </div>
    <h2 class="bc-trip-edit--title">{t('trips.memories')}</h2>
    <div class="bc-trip-edit--fields">
      <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.wildlife')}</span>{@render chipsEditor('wildlife')}</div>
      <SelectField label={t('trips.favorite')} bind:value={favoriteDiveId} options={dives} />
      <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.rating')}</span><span class="bc-trip-edit--stars"><StarsInput value={rating} label={t('trips.rating')} onchange={(v) => (rating = v)} /></span></div>
      <SwitchField label={t('trips.wouldReturn')} bind:checked={wouldReturn} />
      <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.companions')}</span>{@render chipsEditor('companions')}</div>
    </div>
    <h2 class="bc-trip-edit--title">{t('trips.onSite')}</h2>
    <div class="bc-trip-edit--fields">
      <SelectField label={t('trips.certs')} bind:value={certificationId} options={certs} />
      <TextField label={t('trips.rented')} bind:value={rentedGear} />
      <div class="bc-trip-edit--block"><span class="bc-trip-edit--sub">{t('trips.documents')}</span>{@render documentsBlock()}</div>
    </div>
    <h2 class="bc-trip-edit--title">{t('trips.safety')}</h2>
    <div class="bc-trip-edit--fields">
      <TextField label={t('trips.edit.emergencyNumber')} bind:value={emergencyNumber} />
      <TextField label={t('trips.chamber')} bind:value={chamber} />
      <TextField label={t('trips.insuranceLine')} bind:value={insuranceLine} />
    </div>
    <h2 class="bc-trip-edit--title">{t('trips.notes')}</h2>
    <div class="bc-trip-edit--fields">
      <TextField label={t('trips.notes')} bind:value={notes} multiline />
    </div>
  </div>
{/snippet}

{#snippet body()}
  {#if trip}
    {#if ios}{@render iosForm()}{:else}{@render mdForm()}{/if}
    <div class="bc-trip-edit--bottom"></div>
  {/if}
{/snippet}

<Page class="bc-trip-edit{ios ? ' bc-trip-edit--sheet' : ''}">
  <Navbar>
    {#snippet left()}
      {#if ios}
        <a href="#cancel" class="link external" role="button" onclick={(e) => (e.preventDefault(), f7router.back())}>{t('trips.edit.cancel')}</a>
      {:else}
        <a href="#close" class="link icon-only external" role="button" onclick={(e) => (e.preventDefault(), f7router.back())}>
          <Icon name="close" /><span class="bc-sr-only">{t('trips.edit.close')}</span>
        </a>
      {/if}
    {/snippet}
    {#snippet title()}{#if ios || inProfile}{t('trips.edit.title')}{/if}{/snippet}
    {#snippet right()}
      {#if ios}
        <a href="#ok" class="link external bc-trip-edit--ok" role="button" aria-disabled={!canSave} onclick={(e) => (e.preventDefault(), save())}>{t('trips.edit.ok')}</a>
      {:else}
        <button type="button" class="bc-trip-edit--save" disabled={!canSave} onclick={save}>{t('trips.edit.save')}</button>
      {/if}
    {/snippet}
  </Navbar>
  {#if inProfile}
    <ProfileFrame section="trips" bar="dialog" size="l">{@render body()}</ProfileFrame>
  {:else}
    {@render body()}
  {/if}
</Page>

<input bind:this={photoInput} class="bc-trip-edit--file" type="file" accept="image/*" multiple tabindex="-1" aria-hidden="true" onchange={addPhotos} />
<input bind:this={docInput} class="bc-trip-edit--file" type="file" accept="application/pdf,image/*" tabindex="-1" aria-hidden="true" onchange={addDocument} />
{#if picking}
  {@const parts = partsOf((picking === 'arrives' ? arrivesOn : leavesOn) || (trip?.start ?? '').slice(0, 10), year + 5)}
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

    .bc-trip-edit--md :global(.bc-switch-field) {
      margin: 0 16px;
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

    .bc-trip-edit--photos {
      padding: 0 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .bc-trip-edit--photo {
      width: 80px;
      height: 80px;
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

    .bc-trip-edit--dashed {
      box-sizing: border-box;
      padding: 0;
      border: 1.5px dashed var(--bc-text-2);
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
        border: none;
        border-radius: 16px;
        background: var(--bc-trip-doc);
      }

      .bc-trip-edit--chip-add {
        border-radius: 16px;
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
      & + .bc-trip-edit--ios-block::before,
      .bc-trip-edit--ios-block + &::before {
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

    .bc-trip-edit--ios-switch :global(.bc-switch-field) {
      flex: 1;
      min-height: 46px;
      padding: 0;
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
