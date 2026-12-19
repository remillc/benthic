<script>
  // @ts-check
  // New or edited site (docs/mockups/sites-edition-android.dc.html): name;
  // position by moving the pin (the map can go full screen), by typing
  // coordinates or from the device; country and region looked up at each
  // change of position (OpenStreetMap, else the offline Natural Earth file),
  // a corrected value is never replaced; description and notes. A site
  // within 100 m is offered instead of a duplicate. With ?dive=<id>, the new
  // site is set on that dive (dives without a site). A new site next to a site of the world map (Benthic+,
  // task 2026-11-19-315, point 6; sites-edition-commun-android.dc.html) gets the teal banner « La carte mondiale a déjà
  // un site à 160 pi » with « Utiliser ce site »: its name and position fill the form and the saved site is linked to it.
  // A new site opened from a dive (?dive=, task 2026-11-27-412; nouveau-site-plongee-android, ios-nouveau-site-plongee): the
  // name typed in the chooser (?name=) and the dive's position are the opening values, the map shows the diver's sites
  // (pins) and, for Benthic+, the world map's sites around (dots; a tap on one reuses it), « Chercher un lieu », a legend
  // and the new site as a red cross. Country and region suggest values while typed and keep any value.
  // Every new site (to-do #202): the map shows the diver's sites and, for Benthic+ online, the world map's sites around the pin
  // (or the map's centre); a tap on a world map's site adds it to the diver's sites and uses it, as « Choisir un site » does.
  // « Nom » suggests the logbook's and the world map's sites whose name holds the typed text, nearest first
  // (lib/site-name-suggestions.js); a logbook site offers « Utiliser ce site », a world map's site is used as its dot is.
  import { onMount } from 'svelte';
  import { Page, Navbar, Link } from 'framework7-svelte';
  import { androidTabletLandscape, ios, layout } from '../lib/layout.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { BenthicCore } from 'benthic-core';
  import Icon from '../components/Icon.svelte';
  import TextField from '../components/TextField.svelte';
  import SiteMap from '../components/SiteMap.svelte';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import SuggestField from '../components/SuggestField.svelte';
  import MapPlaceSearch from '../components/MapPlaceSearch.svelte';
  import { cachedSites } from '../lib/core-cache.js';
  import { completions, countValues, regionsOfCountry, worldCountries } from '../lib/desktop-sites.js';
  import { deskSites, loadRegions } from '../lib/desktop-sites.svelte.js';
  import { logbook, saveDiveChanges } from '../lib/logbook.svelte.js';
  import { formatCoordinates, geocodeSite, parseCoordinates, siteChange } from '../lib/sites.svelte.js';
  import { placeAt } from '../lib/place-lookup.js';
  import { deliverSite } from '../lib/site-choice.js';
  import { currentLanguage, t } from '../lib/i18n.js';
  const language = $derived(currentLanguage());
  import { liveError } from '../lib/live-validation.svelte.js';
  import { confirmAction } from '../lib/dialogs.js';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { addBaseSite, linkSite, loadLinks, readWholeMap, sharedSites, withSession } from '../lib/shared-sites.svelte.js';
  import { nameSuggestions } from '../lib/site-name-suggestions.js';
  import { SUGGEST_RADIUS_M, inYourSites } from '../lib/shared-sites.js';
  import { distanceText as awayText } from '../lib/shared-sites-format.js';
  import { baseDivesText, distanceValue } from '../lib/shared-sites-format.js';
  import { connection } from '../lib/online.svelte.js';
  import { isDirty } from '../lib/leave-guard.js';

  /** @type {{ f7route: { params: { uuid?: string }, query: { dive?: string, name?: string, lat?: string, lon?: string, choose?: string } }, f7router: any }} */
  let { f7route, f7router } = $props();
  const editing = f7route.params.uuid ? Number(f7route.params.uuid) : 0;
  const forDive = f7route.query?.dive ? Number(f7route.query.dive) : 0;
  /** Opened from « Choisir un site » (?choose=1): the site saved, or the one nearby used, is given back. */
  const forChoice = f7route.query?.choose === '1';
  /** ?lat=&lon= (micro-degrees): the position recorded with the dive, where « Nouveau site » creates the site (task 2026-11-14-148). */
  const givenPosition =
    f7route.query?.lat && f7route.query?.lon ? { latUdeg: Number(f7route.query.lat), lonUdeg: Number(f7route.query.lon) } : null;

  let original = $state(/** @type {import('benthic-core').SiteDetail|null} */ (null));
  let name = $state(f7route.query?.name ?? '');
  let description = $state('');
  let notes = $state('');
  let country = $state('');
  let region = $state('');
  /** The values last filled in from the position: shown as "automatic". */
  let autoCountry = $state('');
  let autoRegion = $state('');
  let position = $state(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  let coordsText = $state('');
  let coordsError = $state(false);
  let nearby = $state(/** @type {import('benthic-core').SiteSummary|null} */ (null));
  /** The closest site of the world map, when the logbook has none close. */
  let commonNear = $state.raw(/** @type {import('../lib/shared-sites.js').BaseSite|null} */ (null));
  /** « Utiliser ce site »: the base site the new site is linked to when saved. */
  let useBase = $state(/** @type {string|null} */ (null));
  let saving = $state(false);
  let lookups = 0;
  let positionLookup = Promise.resolve(true);

  // The logbook's sites: the pins of the map (a new site from a dive) and the completions of Country and Region.
  let known = $state(/** @type {import('benthic-core').SiteSummary[]} */ ([]));
  cachedSites().then(
    (/** @type {import('benthic-core').SiteSummary[]} */ list) => {
      known = list;
      loadRegions(list, logbook.sitesVersion);
    },
    (/** @type {unknown} */ e) => console.error('Sites', e),
  );
  const worldNames = $derived(worldCountries(language));
  const countryCounts = $derived(countValues(known.map((x) => x.country), language));
  /** @param {string} text */
  const completeCountry = (text) => completions(text, countryCounts, worldNames);
  /** @param {string} text */
  const completeRegion = (text) => completions(text, regionsOfCountry(known, deskSites.regions, country, language), []);
  /** The map of a new site (from a dive or not, to-do #202): square on a phone (358 x 360), wide on a tablet (1128 x 400); other forms 2.1 : 1. */
  const mapRatio = $derived(!editing ? (layout.phone ? 1 : 2.8) : 2.1);
  /** A tablet in landscape: « Nouveau site »'s map is 320 px high, the width of the fields (task 2026-11-27-420). */
  const flatMap = $derived((!editing && !layout.phone && !layout.portrait) || androidTabletLandscape());
  /**
   * « Nouveau site » opened from a dive on an Android tablet in landscape (task 2026-12-19-629): no cards, the fields on the
   * page background under two section titles, the coordinates 320 dp wide at most, Pays and Région side by side. A trial on
   * this screen only (TODO #392).
   */
  const plainForm = $derived(!editing && forDive > 0 && androidTabletLandscape());
  const pins = $derived(!editing ? known.filter((x) => x.hasLocation) : []);
  /** Where the map looks: the world map's sites and the name suggestions start from it while there is no pin. */
  let mapCentre = $state.raw(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  /** @param {{ center: [number, number] }} v */
  const viewMoved = (v) => (mapCentre = { latUdeg: Math.round(v.center[1] * 1e6), lonUdeg: Math.round(v.center[0] * 1e6) });
  /** The world map may be read now (Benthic+, online). */
  const worldOn = $derived(!editing && benthicPlusAccount.signedIn && connection.online);

  /** The world map's sites around the position (Benthic+, online), for the map of a new site from a dive. */
  let around = $state.raw(/** @type {import('../lib/shared-sites.js').BaseSite[]} */ ([]));
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let aroundTimer;
  $effect(() => {
    const p = position ?? mapCentre;
    clearTimeout(aroundTimer);
    if (!p || !worldOn) {
      around = [];
      return;
    }
    aroundTimer = setTimeout(async () => {
      try {
        if (!sharedSites.linksLoaded) await loadLinks();
        const near = await withSession((api, token) => api.nearby(token, { lat: p.latUdeg / 1e6, lon: p.lonUdeg / 1e6, radiusM: 20000, limit: 40 }));
        around = near.filter((b) => !inYourSites(b.id, sharedSites.links));
      } catch {
        around = [];
      }
    }, 400);
    return () => clearTimeout(aroundTimer);
  });
  const baseLayer = $derived(
    around.length ? { sites: around.map((b) => ({ id: b.id, name: b.name, lat: b.lat, lon: b.lon, label: `${b.name}, ${b.distanceM !== undefined ? awayText(b.distanceM, logbook.prefs) : t('sharedSites.commonMapButton')}` })), clusters: [] } : null,
  );
  /** The whole world map, for the suggestions of « Nom » (read once per session, lib/shared-sites.svelte.js). */
  let worldSites = $state.raw(/** @type {import('../lib/shared-sites.js').BaseSite[]} */ ([]));
  $effect(() => {
    if (!worldOn) {
      worldSites = [];
      return;
    }
    let live = true;
    (sharedSites.linksLoaded ? Promise.resolve() : loadLinks())
      .then(() => readWholeMap())
      .then(
        (list) => { if (live) worldSites = list; },
        () => { if (live) worldSites = []; },
      );
    return () => { live = false; };
  });
  /** « Nom »'s suggestions: the sites whose name holds the typed text, nearest first. @param {string} text */
  const suggestName = (text) =>
    nameSuggestions(text, { logbook: known, world: worldSites, worldOn, links: sharedSites.links, from: position ?? mapCentre }).map((s) => ({
      value: s.name,
      key: s.key,
      detail: [s.kind === 'logbook' ? t('diveSite.inLogbook') : t('sharedSites.commonMapButton'), s.metres !== null ? awayText(s.metres, logbook.prefs) : ''].filter(Boolean).join(' · '),
      suggestion: s,
    }));
  /** The logbook site chosen in « Nom »'s suggestions: « Utiliser ce site » is offered while the name is its. */
  let picked = $state.raw(/** @type {{ uuid: number, name: string }|null} */ (null));
  const pickedShown = $derived(picked && name.trim() === picked.name ? picked : null);
  /** A suggestion of « Nom » chosen. @param {{ suggestion: import('../lib/site-name-suggestions.js').NameSuggestion }} p */
  function chooseName(p) {
    const s = p.suggestion;
    if (s.kind === 'world') {
      useShared(s.site.id);
      return;
    }
    name = s.name;
    picked = s.site;
  }
  /** A tap on a dot of the world map, or a world map's suggestion: the site is added to the diver's sites and used. @param {string} id */
  async function useShared(id) {
    if (saving) return;
    saving = true;
    try {
      const b = around.find((x) => x.id === id) ?? worldSites.find((x) => x.id === id);
      const uuid = await addBaseSite(id);
      await useSite({ uuid, name: b?.name ?? '' });
    } catch (e) {
      console.error('Use a world map site', e);
      showSnackbar(t('sharedSites.card.addFailed'));
    } finally {
      saving = false;
    }
  }
  /** The dive's number, for the note under the form. */
  const diveNumber = $derived(forDive ? (logbook.dives.find((d) => d.id === forDive)?.number ?? '') : '');
  /** The position still is the one the computer recorded. */
  const fromComputer = $derived(!!givenPosition && !!position && position.latUdeg === givenPosition.latUdeg && position.lonUdeg === givenPosition.lonUdeg);

  // Leaving with changes asks first (components/LeaveGuard.svelte): the fields
  // against those at opening. A new site opens at once; one being edited, when it
  // is read. The position the device finds by itself is not a change.
  const values = () => ({ name, description, notes, country, region, place: position ? `${position.latUdeg},${position.lonUdeg}` : '' });
  let opened = $state(/** @type {ReturnType<typeof values>|null} */ (editing ? null : values()));
  const dirty = () => opened !== null && isDirty(opened, values());
  let guard = /** @type {LeaveGuard|undefined} */ (undefined);

  onMount(async () => {
    if (!editing) {
      /** @param {{latUdeg: number, lonUdeg: number}} p */
      const start = (p) =>
        setPosition(p).then((ok) => {
          // The found position, country and region are the opening values; what was typed meanwhile stays a change.
          if (!ok || !opened || position?.latUdeg !== p.latUdeg || position?.lonUdeg !== p.lonUdeg) return;
          const now = values();
          const auto = (/** @type {string} */ typed, /** @type {string} */ found) => (found && typed === found ? typed : null);
          opened = {
            ...opened,
            place: now.place,
            country: auto(country, autoCountry) ?? opened.country,
            region: auto(region, autoRegion) ?? opened.region,
          };
        });
      // At the dive's recorded position, when there is one.
      if (givenPosition) {
        start(givenPosition);
        return;
      }
      // A new site starts where the diver is (often on the boat or the
      // shore); without a position, the map stays as it is, silently.
      navigator.geolocation?.getCurrentPosition(
        (pos) => {
          if (position) return;
          start({ latUdeg: Math.round(pos.coords.latitude * 1e6), lonUdeg: Math.round(pos.coords.longitude * 1e6) });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 15000 },
      );
      return;
    }
    const s = await BenthicCore.siteQuery({ kind: 'site', uuid: editing });
    original = s;
    name = s.name;
    description = s.description;
    notes = s.notes;
    country = s.country;
    region = s.region.value;
    autoCountry = s.countryTaxonomy.manual ? '' : s.country;
    autoRegion = s.region.manual ? '' : s.region.value;
    if (s.hasLocation) {
      position = { latUdeg: s.latUdeg, lonUdeg: s.lonUdeg };
      coordsText = formatCoordinates(s.latUdeg, s.lonUdeg);
    }
    opened = values();
  });

  /** @param {{latUdeg: number, lonUdeg: number}} p */
  function setPosition(p) {
    const asked = ++lookups;
    position = p;
    coordsText = formatCoordinates(p.latUdeg, p.lonUdeg);
    coordsError = false;
    positionLookup = (async () => {
      try {
        const near = await BenthicCore.siteQuery({ kind: 'nearby', lat: p.latUdeg, lon: p.lonUdeg, a: 100 });
        if (asked !== lookups) return true;
        nearby = near && near.uuid !== editing ? near : null;
        if (!editing) suggestCommon(p, asked);
        const place = await placeAt(p.latUdeg, p.lonUdeg, language);
        if (asked !== lookups || !place) return true;
        if (!country || country === autoCountry) country = autoCountry = place.country;
        if (!region || region === autoRegion) region = autoRegion = place.region;
        return true;
      } catch (e) {
        console.error('Site position lookup', e);
        showSnackbar(t('edit.failed'));
        return false;
      }
    })();
    return positionLookup;
  }

  /** A base site close to the new site's position (none when the logbook already has one close). @param {{latUdeg: number, lonUdeg: number}} p @param {number} asked */
  async function suggestCommon(p, asked) {
    if (nearby || !benthicPlusAccount.signedIn || !connection.online) {
      commonNear = null;
      return;
    }
    try {
      if (!sharedSites.linksLoaded) await loadLinks();
      const near = await withSession((api, token) => api.nearby(token, { lat: p.latUdeg / 1e6, lon: p.lonUdeg / 1e6, radiusM: SUGGEST_RADIUS_M, limit: 3 }));
      if (asked === lookups) commonNear = near.find((b) => !inYourSites(b.id, sharedSites.links)) ?? null;
    } catch {
      if (asked === lookups) commonNear = null;
    }
  }

  /** « Utiliser ce site »: the base site's name and position; the saved site is linked to it. */
  function useCommon() {
    const b = commonNear;
    if (!b) return;
    name = b.name;
    useBase = b.id;
    setPosition({ latUdeg: Math.round(b.lat * 1e6), lonUdeg: Math.round(b.lon * 1e6) });
  }

  // Coordinates that cannot be read are told as the diver types, after a pause (forms are
  // validated live); leaving the field then places the site (typedCoordinates).
  const coordsLive = liveError(() => coordsText, (text) => (parseCoordinates(text) ? '' : 'invalid'));
  const coordsBad = $derived(coordsError || !!coordsLive.error);

  function typedCoordinates() {
    if (!coordsText.trim()) {
      ++lookups;
      positionLookup = Promise.resolve(true);
      position = null;
      nearby = null;
      coordsError = false;
      return;
    }
    const p = parseCoordinates(coordsText);
    coordsError = !p;
    if (p) setPosition(p);
  }

  function useDevicePosition() {
    const failed = () => showSnackbar(t('sites.noDevicePosition'));
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(
      (pos) => setPosition({ latUdeg: Math.round(pos.coords.latitude * 1e6), lonUdeg: Math.round(pos.coords.longitude * 1e6) }),
      failed,
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function save() {
    if (saving) return;
    if (coordsText.trim() && !parseCoordinates(coordsText)) {
      coordsError = true;
      return;
    }
    saving = true;
    try {
      if (!(await positionLookup)) return;
      let uuid = editing;
      const lat = position?.latUdeg ?? 0;
      const lon = position?.lonUdeg ?? 0;
      let moved = false;
      if (!uuid) {
        const created = await siteChange({ action: 'create', value: name.trim(), lat, lon });
        uuid = created.site?.uuid ?? 0;
        moved = !!position;
        if (uuid && useBase) await linkSite(uuid, useBase);
      } else if (original) {
        if (name.trim() !== original.name) await siteChange({ action: 'edit', uuid, field: 'name', value: name.trim() });
        if (lat !== original.latUdeg || lon !== original.lonUdeg) {
          await siteChange({ action: 'edit', uuid, field: 'location', lat, lon });
          moved = !!position;
        }
      }
      if (description !== (original?.description ?? '')) await siteChange({ action: 'edit', uuid, field: 'description', value: description });
      if (notes !== (original?.notes ?? '')) await siteChange({ action: 'edit', uuid, field: 'notes', value: notes });
      // Country and region found from the position, then what the diver
      // typed where it differs (kept as a correction).
      if (moved) await geocodeSite(uuid);
      const now = await BenthicCore.siteQuery({ kind: 'site', uuid });
      if (country.trim() !== now.country) await siteChange({ action: 'edit', uuid, field: 'country', value: country.trim() });
      if (region.trim() !== now.region.value) await siteChange({ action: 'edit', uuid, field: 'region', value: region.trim() });
      if (forDive) {
        await saveDiveChanges(forDive, { site: uuid });
        // The site lists change once the dive has its site.
        logbook.sitesVersion++;
      }
      if (forChoice) deliverSite({ uuid, name: name.trim() });
      f7router.back();
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Save site', code);
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
    } finally {
      saving = false;
    }
  }

  /**
   * Edit mode: delete the site after a confirmation (DeleteDiveSites). Its
   * dives stay in the logbook without a site; undoable. Back to the list,
   * as the site's own sheet is gone.
   */
  function deleteSite() {
    const n = original?.diveList.length ?? 0;
    confirmAction({
      title: t('sites.deleteSiteTitle'),
      text: n ? t('sites.deleteSiteText', { n }) : t('sites.deleteSiteTextUnused'),
      action: t('sites.delete'),
      onConfirm: async () => {
        try {
          await siteChange({ action: 'deleteSite', uuid: editing });
          f7router.back('/sites/', { force: true });
        } catch (e) {
          const code = String(/** @type {any} */ (e)?.message ?? '');
          console.error('Delete site', code);
          showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
        }
      },
    });
  }

  /** @param {Event} e */
  function openMenu(e) {
    openPopupMenu(/** @type {HTMLElement} */ (e.currentTarget), [{ label: t('sites.deleteSite'), danger: true, onclick: deleteSite }], t('sites.editMenu'));
  }

  /** The existing site instead of a duplicate: the logbook site chosen in « Nom »'s suggestions, else the site nearby. */
  async function useNearby(/** @type {MouseEvent} */ e) {
    e.preventDefault();
    const site = pickedShown ?? nearby;
    if (site) await useSite(site);
  }

  /** A site of the logbook used in place of a new one. @param {{ uuid: number, name: string }} site */
  async function useSite(site) {
    if (forChoice) {
      // That site is the one chosen.
      deliverSite({ uuid: site.uuid, name: site.name });
      f7router.back();
    } else if (forDive) {
      await saveDiveChanges(forDive, { site: site.uuid });
      logbook.sitesVersion++;
      f7router.back();
    } else {
      f7router.navigate(`/sites/${site.uuid}`, { reloadCurrent: true });
    }
  }
</script>

<Page class="bc-site-edit">
  <Navbar title={editing ? t('sites.editTitle') : t('sites.newSite')}>
    {#snippet left()}
      {#if ios}
        <Link onClick={() => guard?.attempt()}>{t('dialog.cancel')}</Link>
      {:else}
        <Link iconOnly onClick={() => guard?.attempt()}><Icon name="close" /><span class="bc-sr-only">{t('sites.close')}</span></Link>
      {/if}
    {/snippet}
    {#snippet right()}
      <!-- A ⋮ with « Supprimer le site » beside Enregistrer (30 November 2026); the iPhone keeps its red row at the bottom. -->
      {#if editing && !ios}
        <Link iconOnly onClick={openMenu} class="bc-site-edit--more"><Icon name="more" /><span class="bc-sr-only">{t('sites.editMenu')}</span></Link>
      {/if}
      <Link onClick={save} class={saving ? 'disabled' : ''}>{t(ios ? 'dialog.ok' : 'edit.save')}</Link>
    {/snippet}
  </Navbar>
  <LeaveGuard bind:this={guard} noun="site" {dirty} {save} leave={() => f7router.back()} canStay={!!editing} />

  {#if editing}
    <TextField label={t('sites.name')} bind:value={name} />
  {:else}
    <SuggestField label={t('sites.name')} bind:value={name} suggest={suggestName} onchoose={chooseName} />
  {/if}

  <!-- Full screen (SiteMap's button): the pin still moves, and the new position is kept. -->
  <div class="bc-site-edit--map-card" class:bc-site-edit--map-card-plain={plainForm}>
    <SiteMap pin={position} editable cross={!editing} sites={pins} hideDiveCounts names="atZoom" namesFromZoom={12} base={baseLayer} onbaseselect={useShared} label={!editing ? t('diveSite.mapLabel') : undefined} onmove={setPosition} onview={viewMoved} ratio={flatMap ? 0 : mapRatio} height={flatMap ? '320px' : undefined}>
      {#snippet overlay(/** @type {boolean} */ full)}
        {#if !editing}
          <!-- No instruction over the map (task 2026-11-27-420). -->
          <MapPlaceSearch onpick={setPosition} wide={!layout.phone} />
          <div class="bc-site-edit--legend" role="group" aria-label={t('diveSite.legend')}>
            <span><svg width="12" height="16" viewBox="-11 -31 22 32" aria-hidden="true"><path d="M0 0c-7-8-11-13-11-19a11 11 0 0 1 22 0c0 6-4 11-11 19z" /></svg>{t('diveSite.legendYours')}</span>
            {#if benthicPlusAccount.signedIn}<span><i class="bc-site-edit--legend-dot" aria-hidden="true"></i>{t('sharedSites.commonMapButton')}<b class="bc-site-edit--legend-plus">B+</b></span>{/if}
          </div>
        {:else if editing}
          <span class="chip bc-site-edit--chip" class:bc-site-edit--full={full}>{t('sites.movePin')}</span>
        {/if}
        {#if full && coordsText}<span class="bc-site-edit--coords bc-value">{coordsText}</span>{/if}
      {/snippet}
    </SiteMap>
  </div>
  <!-- The world map's sources under the map: over it, they would hide the legend (to-do #202). -->

  {#if !editing && (pickedShown || nearby)}
    <div class="bc-site-edit--nearby" role="note">
      <span>{pickedShown ? t('sites.inLogbookShort', { site: pickedShown.name }) : t('sites.nearbyShort', { site: nearby?.name || t('sites.noName') })}</span>
      <button type="button" class="bc-text-button bc-site-edit--use" onclick={useNearby}>{t('sites.useNearby')}</button>
    </div>
  {/if}

  {#if !editing && !pickedShown && !nearby && commonNear && useBase !== commonNear.id}
    <div class="bc-site-edit--common" role="note">
      <span>{t('sharedSites.suggest', { distance: distanceValue(commonNear.distanceM ?? 0, logbook.prefs), name: commonNear.name, dives: baseDivesText(commonNear) })}</span>
      <button type="button" class="bc-text-button bc-site-edit--use" onclick={useCommon}>{t('sites.useNearby')}</button>
    </div>
  {/if}
  <!-- Position: coordinates, then country and region found from them. -->
  <section class={plainForm ? 'bc-site-edit--section' : 'bc-form-surface'} aria-labelledby={plainForm ? 'bc-site-edit-location' : undefined}>
    {#if plainForm}<h2 class="bc-site-edit--section-title" id="bc-site-edit-location">{t('sites.sectionLocation')}</h2>{/if}
    <div class:bc-site-edit--coords-field={plainForm}>
      <TextField
        label={t('sites.coordinates')}
        bind:value={coordsText}
        onchange={typedCoordinates}
        oninput={() => { ++lookups; }}
        invalid={coordsBad}
        supporting={coordsBad ? t('sites.coordinatesInvalid') : plainForm ? '' : '\u00a0'}
      >
        {#snippet trailing()}
          <button type="button" class="bc-icon-button" onclick={useDevicePosition}>
            <Icon name="locate" />
            <span class="bc-sr-only">{t('sites.useDevicePosition')}</span>
          </button>
        {/snippet}
      </TextField>
    </div>
    <div class:bc-site-edit--pair={plainForm}>
      <SuggestField label={t('sites.country')} bind:value={country} suggest={completeCountry} />
      <SuggestField label={t('sites.region')} bind:value={region} suggest={completeRegion} />
    </div>
    <!-- No hint under the fields, new site or edit (30 November 2026): the form keeps its height; the coordinates' error has its line reserved (except in the card-less form, task 629). -->
  </section>

  <section class={plainForm ? 'bc-site-edit--section' : 'bc-form-surface'} aria-labelledby={plainForm ? 'bc-site-edit-notes' : undefined}>
    {#if plainForm}<h2 class="bc-site-edit--section-title" id="bc-site-edit-notes">{t('sites.sectionDescriptionNotes')}</h2>{/if}
    <TextField label={t('sites.description')} bind:value={description} multiline />
    <TextField label={t('sites.notes')} bind:value={notes} multiline />
  </section>

  {#if forDive && diveNumber !== ''}
    <p class="bc-site-edit--explain">{t('diveSite.newNote', { action: t(ios ? 'dialog.ok' : 'edit.save'), number: diveNumber })}</p>
  {/if}

  <!-- The iPhone keeps its red row at the bottom (ios-sites-modifier); Android deletes from the ⋮ only (Christian, 30 November 2026). -->
  {#if editing && ios}
    <div class="bc-form-surface bc-site-edit--delete">
      <button type="button" class="bc-site-edit--delete-ios" onclick={deleteSite}>{t('sites.deleteSite')}</button>
      <p class="bc-site-edit--explain">{t('sites.deleteSiteHint')}</p>
    </div>
  {/if}
  <div class="bc-site-edit--end"></div>
</Page>

<style>
  @layer bc.components {
    .bc-site-edit--map-card {
      position: relative;
      margin: 8px 16px 0;
      border-radius: 16px;
      overflow: hidden;

      /* The credits stay inside the rounded corners. */
      --bc-map-credits-right: 12px;
      --bc-map-credits-bottom: 8px;
    }

    /* The card-less form (task 629): the map 18 dp under the name, as the fields' sections. */
    .bc-site-edit--map-card-plain {
      margin-top: 18px;
    }

    .bc-site-edit--chip {
      position: absolute;
      left: 12px;
      top: 12px;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--bc-surface);
      font-size: 13px;
      color: var(--bc-text-2);
      pointer-events: none;

      &.bc-site-edit--full {
        top: calc(12px + var(--bc-safe-top));
      }
    }

    .bc-site-edit--legend {
      position: absolute;
      left: 12px;
      bottom: 26px;
      padding: 6px 10px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--bc-surface) 94%, transparent);
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--bc-text);
      pointer-events: none;

      span {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      svg path {
        fill: var(--bc-secondary);
      }
    }
    .bc-site-edit--legend-dot {
      width: 10px;
      height: 10px;
      margin: 0 1px;
      border-radius: 5px;
      background: var(--bc-shared-site);
    }
    .bc-site-edit--legend-plus {
      font-family: Georgia, serif;
      font-size: 11px;
      font-weight: 700;
      color: var(--bc-alarm);
    }

    .bc-site-edit--coords {
      position: absolute;
      left: 50%;
      bottom: calc(40px + var(--bc-safe-bottom));
      transform: translateX(-50%);
      padding: 8px 14px;
      border-radius: 8px;
      background: var(--bc-surface);
      font-size: 15px;
      white-space: nowrap;
    }

    .bc-site-edit--explain {
      margin: 12px 16px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* iPhone: a red row at the bottom of the form (ios-sites-modifier.dc.html). */
    .bc-site-edit--delete-ios {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      border: none;
      border-radius: 10px;
      background: var(--bc-surface);
      color: var(--bc-alarm);
      font: inherit;
      font-size: 17px;
    }

    .bc-site-edit--delete {
      padding: 16px 12px;

      .bc-site-edit--explain {
        margin: 8px 4px 0;
      }
    }

    .bc-site-edit--nearby {
      margin: 18px 16px 0;
      padding: 12px 16px 4px;
      border-radius: 12px;
      background: var(--bc-surface-2);
      font-size: 14px;
      line-height: 20px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bc-site-edit--common {
      margin: 18px 16px 0;
      padding: 12px 16px 4px;
      border-radius: 12px;
      background: var(--bc-shared-site-container);
      color: var(--bc-on-shared-site-container);
      font-size: 14px;
      line-height: 20px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      & .bc-text-button {
        color: var(--bc-on-shared-site-container);
      }
    }

    .bc-site-edit--use {
      align-self: flex-end;
    }

    /* « Nouveau site » from a dive, Android tablet in landscape (android-tablette-site-nouveau-plongee-paysage, task 629):
       the fields on the page background under a section title, 12 dp inside the 16 dp margins, 10 dp apart. */
    .bc-site-edit--section {
      margin: 22px 16px 0;
      padding: 0 0 8px;
      --bc-field-margin: 12px;

      :global(.bc-text-field--field) {
        margin-top: 10px;
      }
    }
    .bc-site-edit--section-title {
      margin: 0 12px;
      padding-top: 6px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--bc-text-2);
    }
    .bc-site-edit--coords-field {
      max-width: calc(320px + 2 * var(--bc-field-margin));
    }
    .bc-site-edit--pair {
      display: flex;
      gap: 12px;
      margin: 0 12px;
      --bc-field-margin: 0;

      > :global(*) {
        flex: 1;
        min-width: 0;
      }
    }

    .bc-site-edit--end {
      height: 32px;
    }
  }
</style>
