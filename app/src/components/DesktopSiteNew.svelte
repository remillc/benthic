<script>
  // @ts-check
  // « Nouveau site » on the desktop (task 2026-11-15-177, mock-up bureau-sites-nouveau): an
  // exception to automatic saving, a form that is valid once it has a name, with « Annuler » and
  // « Ajouter le site ». The position by a click on the map (the crosshair), by dragging, or typed;
  // country and region are filled from it (a value typed is kept) and complete as the diver types.
  // A site already within 100 m is offered instead of a duplicate.
  // Opened from a dive (`dive`, task 2026-11-27-412; bureau-site-nouveau-plongee): the name typed in the chooser and the dive's
  // position are the opening values, the map adds « Chercher un lieu », the legend, the diver's sites and (Benthic+) the
  // world map's sites around, one of which a click reuses, and the button reads « Ajouter et associer ».
  // Every new site (to-do #202): for Benthic+ online, the world map's sites around the position (or the map's centre) are on
  // the map (the card's are on the page's map, given by `onshared`); a click on one adds it to the diver's sites and uses it,
  // as « Choisir un site » does. « Nom » suggests the logbook's and the world map's sites whose name holds the typed text,
  // nearest first (lib/site-name-suggestions.js): a logbook site offers « Utiliser ce site », a world map's site is used.
  import { onMount, untrack } from 'svelte';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import DesktopSiteField from './DesktopSiteField.svelte';
  import DesktopSitePosMap from './DesktopSitePosMap.svelte';
  import { formatCoordinates, parseCoordinates, siteChange } from '../lib/sites.svelte.js';
  import { deskSites, fillPlace } from '../lib/desktop-sites.svelte.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { addBaseSite, linkSite, loadLinks, readWholeMap, sharedSites, withSession } from '../lib/shared-sites.svelte.js';
  import { nameSuggestions } from '../lib/site-name-suggestions.js';
  import { distanceText as awayText } from '../lib/shared-sites-format.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { inYourSites } from '../lib/shared-sites.js';
  import { connection } from '../lib/online.svelte.js';
  import { completions, countValues, regionsOfCountry, worldCountries } from '../lib/desktop-sites.js';
  import { placeAt } from '../lib/place-lookup.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { currentLanguage, t } from '../lib/i18n.js';
  const language = $derived(currentLanguage());

  /**
   * @type {{
   *   sites: import('benthic-core').SiteSummary[],
   *   at?: { latUdeg: number, lonUdeg: number }|null,
   *   name?: string,
   *   dive?: { number: number|string }|null,
   *   card?: boolean,
   *   onpin?: (position: { latUdeg: number, lonUdeg: number }|null) => void,
   *   centre?: { latUdeg: number, lonUdeg: number }|null,
   *   onshared?: (sites: import('../lib/shared-sites.js').BaseSite[]) => void,
   *   oncreated: (site: { uuid: number, name: string }) => void,
   *   onuse: (site: import('benthic-core').SiteSummary) => void,
   *   oncancel: () => void,
   * }}
   * at: where the site starts (the position recorded with a dive without a site).
   * name: the name it starts with; dive: the dive the site is made for (its number is told under the form).
   * card: the form is the card at the bottom right of the Sites map (task 2026-11-29-437): the map is the page's, its pin
   * (`onpin` says where it is, `place` moves it) and a click on it set the position; a ✕ closes the card.
   * centre: the centre of the page's map (card), where the world map's sites and the suggestions start without a position.
   * onshared: the world map's sites around, for the page's map (card).
   * oncreated: the site was added; onuse: the diver chose a site of the logbook (nearby, suggested, or the world map's
   * one just added).
   */
  let { sites, at = null, name: given = '', dive = null, card = false, onpin, centre = null, onshared, oncreated, onuse, oncancel } = $props();

  let name = $state(untrack(() => given));
  let description = $state('');
  let notes = $state('');
  let country = $state('');
  let region = $state('');
  /** The values last filled from the position: shown as automatic, replaced by the next position. */
  let autoCountry = $state('');
  let autoRegion = $state('');
  let position = $state(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  let preview = $state(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  let coordsText = $state('');
  let nearby = $state(/** @type {import('benthic-core').SiteSummary|null} */ (null));
  /** The base site chosen on the map: the new site is linked to it when saved. */
  let useBase = $state(/** @type {string|null} */ (null));
  /** The world map's sites around the position (Benthic+, online), for the map of a site made for a dive. */
  let around = $state.raw(/** @type {import('../lib/shared-sites.js').BaseSite[]} */ ([]));
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let aroundTimer;
  /** The centre of the form's own map (not the card). */
  let ownCentre = $state.raw(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  /** Where the world map's sites and the suggestions start: the position, else the map's centre. */
  const from = $derived(position ?? (card ? centre : ownCentre));
  /** The world map may be read now (Benthic+, online). */
  const worldOn = $derived(benthicPlusAccount.signedIn && connection.online);
  $effect(() => {
    const p = from;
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
  // The card's world map's sites are drawn by the page's map.
  $effect(() => {
    onshared?.(around);
  });
  $effect(() => () => onshared?.([]));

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
    nameSuggestions(text, { logbook: sites, world: worldSites, worldOn, links: sharedSites.links, from }).map((x) => ({
      value: x.name,
      key: x.key,
      detail: [x.kind === 'logbook' ? t('diveSite.inLogbook') : t('sharedSites.commonMapButton'), x.metres !== null ? awayText(x.metres, logbook.prefs) : ''].filter(Boolean).join(' · '),
      suggestion: x,
    }));
  /** The logbook site chosen in « Nom »'s suggestions: « Utiliser ce site » is offered while the name is its. */
  let picked = $state.raw(/** @type {import('benthic-core').SiteSummary|null} */ (null));
  const pickedShown = $derived(picked && name.trim() === picked.name ? picked : null);
  /** A suggestion of « Nom » chosen. @param {{ suggestion: import('../lib/site-name-suggestions.js').NameSuggestion }} p */
  function chooseName(p) {
    const x = p.suggestion;
    if (x.kind === 'world') {
      useShared(x.site.id);
      return;
    }
    name = x.name;
    picked = sites.find((s) => s.uuid === x.site.uuid) ?? null;
  }
  /** A click on a green dot, or a world map's suggestion: the site is added to the diver's sites and used. @param {string} id */
  export async function useShared(id) {
    if (saving) return;
    saving = true;
    try {
      const b = around.find((x) => x.id === id) ?? worldSites.find((x) => x.id === id);
      const uuid = await addBaseSite(id);
      onuse(/** @type {import('benthic-core').SiteSummary} */ (/** @type {unknown} */ ({ uuid, name: b?.name ?? '' })));
    } catch (e) {
      console.error('Use a world map site', e);
      showSnackbar(t('sharedSites.card.addFailed'));
    } finally {
      saving = false;
    }
  }
  /** The position still is the one the dive's computer recorded. */
  const fromComputer = $derived(!!at && !!position && position.latUdeg === at.latUdeg && position.lonUdeg === at.lonUdeg);
  let saving = $state(false);
  let lookups = 0;
  let positionLookup = Promise.resolve(true);
  /** @type {DesktopSiteField|undefined} */
  let nameField = $state();

  onMount(() => {
    nameField?.edit();
    if (at) setPosition(at);
  });

  /** @param {{latUdeg: number, lonUdeg: number}} p */
  function setPosition(p) {
    const asked = ++lookups;
    position = p;
    preview = null;
    coordsText = formatCoordinates(p.latUdeg, p.lonUdeg);
    positionLookup = (async () => {
      try {
        const near = await BenthicCore.siteQuery({ kind: 'nearby', lat: p.latUdeg, lon: p.lonUdeg, a: 100 });
        if (asked !== lookups) return true;
        nearby = near ?? null;
        const found = await placeAt(p.latUdeg, p.lonUdeg, language);
        if (asked !== lookups || !found) return true;
        if (!country || country === autoCountry) country = autoCountry = found.country;
        if (!region || region === autoRegion) region = autoRegion = found.region;
        return true;
      } catch (e) {
        console.error('Site position lookup', e);
        showSnackbar(t('edit.failed'));
        return false;
      }
    })();
    return positionLookup;
  }

  // The pin leaves the map with the card.
  $effect(() => () => onpin?.(null));

  /** The pin to drag on the page's map (card): the typed position, else the chosen one. */
  $effect(() => {
    onpin?.(preview ?? position);
  });

  /** The page's map moved the pin or was clicked (card). @param {{latUdeg: number, lonUdeg: number}} p */
  export function place(p) {
    setPosition(p);
  }

  /** The refresh button of Pays and Région: both are filled again from the position (card). */
  function refreshPlace() {
    if (!position) return;
    country = autoCountry = '';
    region = autoRegion = '';
    setPosition(position);
  }

  /** @param {string} text */
  const coordsError = (text) => (text.trim() === '' || parseCoordinates(text) ? '' : t('sites.coordinatesInvalid'));

  /** @param {string} text */
  function typedCoordinates(text) {
    const p = parseCoordinates(text);
    if (p) setPosition(p);
    else if (!text.trim()) {
      ++lookups;
      positionLookup = Promise.resolve(true);
      position = null;
      preview = null;
      coordsText = '';
      nearby = null;
    }
  }

  const worldNames = $derived(worldCountries(language));
  const countryCounts = $derived(countValues(sites.map((s) => s.country), language));
  /** @param {string} text */
  const completeCountry = (text) => completions(text, countryCounts, worldNames);
  /** @param {string} text */
  const completeRegion = (text) => completions(text, regionsOfCountry(sites, deskSites.regions, country, language), []);
  /** @param {number} n */
  const siteCount = (n) => t('desktopSites.sitesInLogbook', { n });

  const valid = $derived(name.trim() !== '');

  async function add() {
    if (!valid || saving) return;
    saving = true;
    try {
      if (!(await positionLookup)) return;
      const lat = position?.latUdeg ?? 0;
      const lon = position?.lonUdeg ?? 0;
      const created = await siteChange({ action: 'create', value: name.trim(), lat, lon });
      const uuid = created.site?.uuid ?? 0;
      if (uuid && useBase) await linkSite(uuid, useBase);
      if (description) await siteChange({ action: 'edit', uuid, field: 'description', value: description });
      if (notes) await siteChange({ action: 'edit', uuid, field: 'notes', value: notes });
      // Country and region from the position, then what the diver typed where it differs.
      if (position) await fillPlace(uuid);
      const now = await BenthicCore.siteQuery({ kind: 'site', uuid });
      if (country.trim() !== now.country) await siteChange({ action: 'edit', uuid, field: 'country', value: country.trim() });
      if (region.trim() !== now.region.value) await siteChange({ action: 'edit', uuid, field: 'region', value: region.trim() });
      oncreated({ uuid, name: name.trim() });
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Add a site', code);
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
    } finally {
      saving = false;
    }
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      oncancel();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="bc-site-form" class:bc-site-form--card={card} data-bc-scroll aria-label={t('sites.newSite')} onkeydown={keydown}>
  {#if card}
    <!-- bureau-sites-nouveau: ✕ before the title, the instruction under it. -->
    <header class="bc-site-form--card-head">
      <button type="button" class="bc-site-form--close" aria-label={t('sites.close')} title={t('sites.close')} onclick={oncancel}><Icon name="close" size={22} /></button>
      <div class="bc-site-form--heading">
        <h2 class="bc-site-form--title">{t('sites.newSite')}</h2>
        <p class="bc-site-form--subtitle">{t('desktopSites.newSubtitle')}</p>
      </div>
    </header>
  {:else}
    <h2 class="bc-site-form--title">{t('sites.newSite')}</h2>
  {/if}
  <div class="bc-site-form--body">
    {#if !card}
    <div class="bc-site-form--left">
      <DesktopSitePosMap position={preview ?? position} others={sites.filter((s) => s.hasLocation)} placeOnClick search={!!dive} legend={!!dive} shared={around} onshared={useShared} onmove={setPosition} oncentre={(p) => (ownCentre = p)} />
      <!-- No instruction over the map and no supporting text under the fields (task 2026-11-27-420). -->
    </div>
    {/if}
    <div class="bc-site-form--right">
      <div class="bc-site-form--fields">
        <label for="bc-new-name">{t('sites.name')}</label>
        <DesktopSiteField id="bc-new-name" form soft={card} quiet={card} bind:this={nameField} value={name} complete={suggestName} onchoose={chooseName} oninput={(v) => (name = v)} onkeep={(v) => (name = v)} />

        <label for="bc-new-coords">{t('sites.coordinates')}</label>
        <DesktopSiteField id="bc-new-coords" form soft={card} quiet={card} value={coordsText} error={coordsError} oninput={(text) => (preview = parseCoordinates(text))} onkeep={typedCoordinates} oncancel={() => (preview = null)} />

        <label for="bc-new-country">{t('sites.country')}</label>
        <DesktopSiteField id="bc-new-country" form soft={card} quiet={card} value={country} onrefresh={card && position ? refreshPlace : undefined} refreshLabel={t('desktopSites.refreshPlace')} complete={completeCountry} countText={siteCount} oninput={(v) => (country = v)} onkeep={(v) => (country = v)} />

        <label for="bc-new-region">{t('sites.region')}</label>
        <DesktopSiteField id="bc-new-region" form soft={card} quiet={card} value={region} onrefresh={card && position ? refreshPlace : undefined} refreshLabel={t('desktopSites.refreshPlace')} complete={completeRegion} countText={siteCount} oninput={(v) => (region = v)} onkeep={(v) => (region = v)} />

        <label for="bc-new-description">{t('sites.description')}</label>
        <DesktopSiteField id="bc-new-description" form soft={card} quiet={card} multiline placeholder={card ? t('desktopSites.addDescription') : ''} value={description} oninput={(v) => (description = v)} onkeep={(v) => (description = v)} />

        <label for="bc-new-notes">{t('sites.notes')}</label>
        <DesktopSiteField id="bc-new-notes" form soft={card} quiet={card} multiline placeholder={card ? t('desktopSites.addNotes') : ''} value={notes} oninput={(v) => (notes = v)} onkeep={(v) => (notes = v)} />
      </div>

      {#if pickedShown || nearby}
        {@const existing = pickedShown ?? nearby}
        <div class="bc-site-form--notice" role="status">
          {#if !card}<Icon name="warning" size={22} />{/if}
          <p>{pickedShown ? t('sites.inLogbookShort', { site: pickedShown.name }) : t('sites.nearbyShort', { site: nearby?.name || t('sites.noName') })}</p>
          <button type="button" class="bc-site-form--text" onclick={() => existing && onuse(existing)}>{t('sites.useNearby')}</button>
        </div>
      {/if}

      {#if dive}<p class="bc-site-form--explain">{t('diveSite.newNote', { action: t('diveSite.addAndLink'), number: dive.number })}</p>{/if}

      <div class="bc-site-form--actions">
        <button type="button" class="bc-site-form--text" onclick={oncancel}>{t('desktopSites.cancel')}</button>
        <button type="button" class="bc-site-form--filled" class:bc-site-form--filled-blue={card} disabled={!valid || saving} onclick={add}>{t(dive ? 'diveSite.addAndLink' : 'desktopSites.addSite')}</button>
      </div>
    </div>
  </div>
</section>

<style>
  @layer bc.components {
    .bc-site-form {
      box-sizing: border-box;
      height: 100%;
      overflow: auto;
      container-type: inline-size;
      padding: 4px 12px 24px 4px;
    }
    .bc-site-form--title {
      margin: 0 0 12px;
      font-family: var(--bc-title-font);
      font-size: 24px;
      line-height: 30px;
      font-weight: 500;
    }
    .bc-site-form--body {
      display: grid;
      grid-template-columns: minmax(280px, 330px) minmax(300px, 1fr);
      gap: 20px;
      align-items: start;
    }
    @container (max-width: 639px) {
      .bc-site-form--body {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    /* The card at the bottom right of the Sites map: white, 16 dp corners, a shadow, 500 px wide. */
    .bc-site-form--card {
      position: absolute;
      z-index: 4;
      right: 24px;
      bottom: 24px;
      height: auto;
      width: min(500px, calc(100% - 48px));
      max-height: calc(100% - 48px);
      padding: 16px 20px 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2), 0 4px 12px rgb(0 0 0 / 0.12);
      & .bc-site-form--body {
        grid-template-columns: minmax(0, 1fr);
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid var(--bc-separator);
      }
      & .bc-site-form--fields {
        grid-template-columns: 112px minmax(0, 1fr);
        gap: 10px 12px;
        /* bureau-sites-nouveau: 13 px labels in the secondary text colour, on the first line of their field. */
        & > label {
          padding-top: 11px;
          font-size: 13px;
        }
      }
      & .bc-site-form--title {
        margin: 0;
        font-size: 20px;
        line-height: 26px;
      }
      /* bureau-sites-nouveau: Description 60 px, Notes 80 px high. */
      & :global(#bc-new-description) {
        min-height: 60px;
      }
      & :global(#bc-new-notes) {
        min-height: 80px;
      }
      /* The banner of a site that exists: pale yellow, no icon, the action in the secondary blue. */
      & .bc-site-form--notice {
        gap: 10px;
        background: var(--bc-site-notice);
        color: var(--bc-text);
        & .bc-site-form--text {
          height: 32px;
          border-radius: 16px;
          color: var(--bc-secondary);
        }
      }
    }
    .bc-site-form--filled.bc-site-form--filled-blue {
      padding: 0 20px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
    }
    .bc-site-form--card-head {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .bc-site-form--heading {
      flex: 1;
      min-width: 0;
    }
    .bc-site-form--subtitle {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
    .bc-site-form--close {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      margin: -6px 0 -6px -10px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
    }
    .bc-site-form--explain {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-site-form--fields {
      display: grid;
      grid-template-columns: 110px minmax(0, 1fr);
      gap: 8px 12px;
      align-items: start;
      & > label {
        padding-top: 10px;
        font-size: 15px;
        color: var(--bc-text-2);
      }
    }
    .bc-site-form--notice {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);
      & p {
        flex: 1;
        margin: 0;
        font-size: 14px;
      }
    }
    .bc-site-form--actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
    }
    .bc-site-form--text {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: 0;
      border-radius: 20px;
      background: none;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-on-table-selected);
      cursor: pointer;
    }
    .bc-site-form--notice .bc-site-form--text {
      color: var(--bc-on-tertiary-container);
    }
    .bc-site-form--text:hover {
      background: color-mix(in srgb, currentColor 8%, transparent);
    }
    .bc-site-form--filled {
      width: auto;
      height: 40px;
      padding: 0 24px;
      border: 0;
      border-radius: 20px;
      background: var(--bc-primary-action);
      color: var(--bc-on-primary-action);
      font: inherit;
      font-size: 15px;
      cursor: pointer;
      &:disabled {
        opacity: 0.38;
        cursor: default;
      }
    }
  }
</style>
