<script>
  // @ts-check
  // The desktop site card (task 2026-11-29-437; mock-ups bureau-sites, bureau-sites-fiche, bureau-sites-modifier,
  // bureau-sites-modifier-pays): a white card at the bottom right of the map, replacing the old sheet in the right pane.
  // Read: the name, the stats line, « Itinéraire », then each field that has a value (Coordonnées with its copy icon, Pays,
  // Région, Description, Notes) and « Modifier ». Edit, in the same card, which grows upward: a back arrow, every field
  // (the empty ones too), « Chaque champ est enregistré dès qu’on le quitte. » and « Terminé ». A field is saved when it loses
  // the focus; « Terminé » and the back arrow only change the mode. « Voir les plongées » (and, while editing, the ⋮ menu) sit at
  // the top right of the map. When the position changes (the pin dragged on the map, typed coordinates), country and region
  // are filled again from it; what the diver corrected is kept (task 2026-11-15-177).
  import { tick } from 'svelte';
  import { BenthicCore } from 'benthic-core';
  import ExternalMark from './ExternalMark.svelte';
  import Icon from './Icon.svelte';
  import DesktopSiteField from './DesktopSiteField.svelte';
  import DesktopContextMenu from './DesktopContextMenu.svelte';
  import SiteShare from './SiteShare.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { formatCoordinates, parseCoordinates, siteChange } from '../lib/sites.svelte.js';
  import { deskSites, fillPlace, showSiteDives } from '../lib/desktop-sites.svelte.js';
  import { completions, countValues, regionsOfCountry, worldCountries } from '../lib/desktop-sites.js';
  import { siteGpx, siteGpxName } from '../lib/site-gpx.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { offerUndo } from '../lib/undo.js';
  import { currentLanguage, t } from '../lib/i18n.js';
  const language = $derived(currentLanguage());

  /**
   * @type {{
   *   uuid: number,
   *   sites: import('benthic-core').SiteSummary[],
   *   line: string,
   *   editing: boolean,
   *   onedit: (editing: boolean) => void,
   *   onclose: () => void,
   *   ondeleted: () => void,
   *   onpin: (position: {latUdeg: number, lonUdeg: number}|null) => void,
   * }}
   * line: the stats line under the name. onedit: « Modifier » (true), « Terminé » and the back arrow (false).
   * onpin: where the pin to drag is (the site's position or the proposal), null when not editing.
   */
  let { uuid, sites, line, editing, onedit, onclose, ondeleted, onpin } = $props();

  let site = $state(/** @type {import('benthic-core').SiteDetail|null} */ (null));
  /** The position proposed by the pin or typed coordinates, not kept yet. */
  let pending = $state(/** @type {{latUdeg: number, lonUdeg: number}|null} */ (null));
  /** Country and region are being filled from the position. */
  let updating = $state(false);
  /** Country and region were just filled from the position: the note says so. */
  let updated = $state(false);
  /** @type {DesktopSiteField|undefined} */
  let coordsField = $state();
  /** @type {DesktopSiteField|undefined} */
  let nameField = $state();
  /** @type {HTMLElement|undefined} */
  let card = $state();

  async function load() {
    try {
      const s = await BenthicCore.siteQuery({ kind: 'site', uuid });
      site = s?.uuid ? s : null;
    } catch (e) {
      console.error('Site card', e);
    }
  }

  $effect(() => {
    logbook.sitesVersion;
    uuid;
    load();
  });

  // Another site: nothing of the previous one stays.
  $effect(() => {
    uuid;
    pending = null;
    updating = false;
    updated = false;
  });

  /** @param {unknown} e */
  function failed(e) {
    const code = String(/** @type {any} */ (e)?.message ?? '');
    console.error('Site change', code);
    showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
  }

  /** @param {string} field @param {string} value */
  async function edit(field, value) {
    try {
      await siteChange({ action: 'edit', uuid, field, value });
      if (field === 'country' || field === 'region') updated = false;
    } catch (e) {
      failed(e);
    }
  }

  const coordsText = $derived(site?.hasLocation ? formatCoordinates(site.latUdeg, site.lonUdeg) : '');
  const saved = $derived(site?.hasLocation ? { latUdeg: site.latUdeg, lonUdeg: site.lonUdeg } : null);
  /** Where the pin is: the proposal, else the site. */
  const position = $derived(pending ?? saved);

  // The pin leaves the map with the card.
  $effect(() => () => onpin?.(null));

  // The map shows the pin while the card is edited.
  $effect(() => {
    onpin(editing ? position : null);
  });

  /** The pin was dragged or the map clicked: the coordinates field shows the new position, to keep. @param {{latUdeg: number, lonUdeg: number}} p */
  export function place(p) {
    if (!editing) return;
    pending = p;
    coordsField?.propose(formatCoordinates(p.latUdeg, p.lonUdeg));
  }

  /** The first editable field takes the focus (Ctrl/⌘+E). */
  export async function focusFirst() {
    await tick();
    nameField?.edit();
  }

  /** Coordinates typed: the pin follows once they read. @param {string} text */
  function typedCoordinates(text) {
    const p = parseCoordinates(text);
    if (p) pending = p;
  }

  /** @param {string} text */
  const coordsError = (text) => (text.trim() === '' || parseCoordinates(text) ? '' : t('sites.coordinatesInvalid'));

  /** Keeps the position, then refills country and region from it. @param {string} text */
  async function keepCoordinates(text) {
    // The pin's own position is exact; the text shows four decimals.
    const p = pending && formatCoordinates(pending.latUdeg, pending.lonUdeg) === text ? pending : parseCoordinates(text);
    if (!p) {
      pending = null;
      return;
    }
    pending = p;
    updating = true;
    try {
      await siteChange({ action: 'edit', uuid, field: 'location', lat: p.latUdeg, lon: p.lonUdeg });
      // The pin stays where it is until the site has its new position.
      await load();
      pending = null;
      updated = await fillPlace(uuid);
    } catch (e) {
      pending = null;
      failed(e);
    } finally {
      updating = false;
    }
  }

  function cancelCoordinates() {
    pending = null;
  }

  /** The refresh button of Pays and Région: both are filled again from the site's position. */
  async function refreshPlace() {
    updating = true;
    try {
      updated = await fillPlace(uuid);
      await load();
    } catch (e) {
      failed(e);
    } finally {
      updating = false;
    }
  }

  // --- Completions of Country and Region. ---
  const worldNames = $derived(worldCountries(language));
  const countryCounts = $derived(countValues(sites.map((s) => s.country), language));
  /** @param {string} text */
  const completeCountry = (text) => completions(text, countryCounts, worldNames);
  /** @param {string} text */
  const completeRegion = (text) => completions(text, regionsOfCountry(sites, deskSites.regions, site?.country ?? '', language), []);
  /** @param {number} n */
  const siteCount = (n) => t('desktopSites.sitesInLogbook', { n });

  // --- Read card: copy the coordinates, directions. ---
  /** On the desktop, the map web page (OpenStreetMap, the maps' own data), as the shared sites' card does. */
  const webMap = $derived(site?.hasLocation ? `https://www.openstreetmap.org/?mlat=${site.latUdeg / 1e6}&mlon=${site.lonUdeg / 1e6}#map=15/${site.latUdeg / 1e6}/${site.lonUdeg / 1e6}` : '');

  async function copyCoordinates() {
    try {
      await navigator.clipboard.writeText(coordsText);
      showSnackbar(t('desktopDetail.coordinatesCopied'));
    } catch {
      showSnackbar(t('desktopDetail.copyFailed'));
    }
  }

  async function exportGpx() {
    if (!site?.hasLocation) return;
    const name = siteGpxName(site.name, 'site');
    try {
      const bytes = new TextEncoder().encode(siteGpx(site));
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      const { uri } = await BenthicCore.writeShareFile({ name, base64: btoa(binary) });
      await /** @type {any} */ (window).benthicDesktop.saveAs({ path: uri, name });
    } catch (e) {
      console.error('Site export', e);
      showSnackbar(t('desktopSites.gpxFailed'));
    }
  }

  /** « Partager le site » open (task 2026-12-08-555): no desktop mock-up shows its button; it sits before ✕. */
  let sharing = $state(false);

  // --- The ⋮ menu at the top right of the map (edit mode). ---
  /** @type {{x: number, y: number}|null} */
  let menuAt = $state(null);
  /** @param {MouseEvent} e */
  function openMenu(e) {
    const r = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
    menuAt = { x: r.right - 280, y: r.bottom + 4 };
  }
  const menuEntries = $derived(
    /** @type {import('../lib/desktop-table.js').MenuEntry[]} */ ([
      { key: 'copy', label: '', text: t('desktopDetail.copyCoordinates'), icon: 'copy', disabled: !site?.hasLocation },
      { key: 'gpx', label: '', text: t('desktopSites.exportGpx'), icon: 'export', disabled: !site?.hasLocation },
      { key: 'separator' },
      { key: 'delete', label: '', text: t('desktopSites.deleteSiteMenu'), icon: 'delete', danger: true },
    ]),
  );
  /** @param {string} key */
  function menuChoose(key) {
    if (key === 'copy') copyCoordinates();
    else if (key === 'gpx') exportGpx();
    else if (key === 'delete') deleteSite();
  }

  function deleteSite() {
    const n = site?.diveList.length ?? 0;
    confirmAction({
      title: t('sites.deleteSiteTitle'),
      text: n ? t('sites.deleteSiteText', { n }) : t('sites.deleteSiteTextUnused'),
      action: t('sites.delete'),
      onConfirm: async () => {
        try {
          await siteChange({ action: 'deleteSite', uuid });
          ondeleted();
          offerUndo(t('desktopSites.deleted'));
        } catch (e) {
          failed(e);
        }
      },
    });
  }

  // --- The card grows upward from its bottom edge, and shrinks back, in 450 ms (MD3 emphasized easing). ---
  let animating = false;
  /** @param {boolean} next */
  async function setMode(next) {
    const el = card;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduce || animating) {
      onedit(next);
      if (next) focusFirst();
      return;
    }
    animating = true;
    const from = el.getBoundingClientRect().height;
    onedit(next);
    await tick();
    el.style.transition = 'none';
    el.style.height = 'auto';
    const to = el.getBoundingClientRect().height;
    el.style.height = `${from}px`;
    el.style.overflow = 'hidden';
    void el.offsetHeight;
    el.style.transition = 'height 450ms cubic-bezier(0.2, 0, 0, 1)';
    el.style.height = `${to}px`;
    const done = () => {
      el.removeEventListener('transitionend', done);
      clearTimeout(timer);
      el.style.transition = '';
      el.style.height = '';
      el.style.overflow = '';
      animating = false;
    };
    const timer = setTimeout(done, 520);
    el.addEventListener('transitionend', done);
    if (next) focusFirst();
  }

  const hasText = (/** @type {string|undefined} */ v) => !!v && v.trim() !== '';
</script>

{#if site}
  <section class="bc-site-card" class:bc-site-card--editing={editing} bind:this={card} data-bc-scroll aria-label={site.name || t('sites.noName')}>
    {#if editing}
      <header class="bc-site-card--head">
        <button type="button" class="bc-site-card--icon" aria-label={t('desktopSites.backToSite')} title={t('desktopSites.backToSite')} onclick={() => setMode(false)}><Icon name="arrowBack" size={22} /></button>
        <div class="bc-site-card--titles">
          <h2 class="bc-site-card--title">{site.name || t('sites.noName')}</h2>
          {#if line}<p class="bc-site-card--line bc-value">{line}</p>{/if}
        </div>
      </header>
      <div class="bc-site-card--fields">
        <label for="bc-card-name">{t('sites.name')}</label>
        <DesktopSiteField id="bc-card-name" form soft quiet bind:this={nameField} value={site.name} placeholder={t('desktopSites.addName')} onkeep={(v) => edit('name', v.trim())} />

        <label for="bc-card-coords">{t('sites.coordinates')}</label>
        <DesktopSiteField
          id="bc-card-coords"
          form
          soft
          quiet
          bind:this={coordsField}
          value={coordsText}
          placeholder={t('desktopSites.addCoordinates')}
          error={coordsError}
          oninput={typedCoordinates}
          onkeep={keepCoordinates}
          oncancel={cancelCoordinates}
        />

        <label for="bc-card-country">{t('sites.country')}</label>
        <DesktopSiteField
          id="bc-card-country"
          form
          soft
          quiet
          value={site.country}
          placeholder={t('desktopSites.addCountry')}
          {updating}
          complete={completeCountry}
          countText={siteCount}
          onrefresh={site.hasLocation ? refreshPlace : undefined}
          refreshLabel={t('desktopSites.refreshPlace')}
          onkeep={(v) => edit('country', v.trim())}
        />

        <label for="bc-card-region">{t('sites.region')}</label>
        <DesktopSiteField
          id="bc-card-region"
          form
          soft
          quiet
          value={site.region.value}
          placeholder={t('desktopSites.addRegion')}
          {updating}
          complete={completeRegion}
          countText={siteCount}
          onrefresh={site.hasLocation ? refreshPlace : undefined}
          refreshLabel={t('desktopSites.refreshPlace')}
          onkeep={(v) => edit('region', v.trim())}
        />

        <label for="bc-card-description">{t('sites.description')}</label>
        <DesktopSiteField id="bc-card-description" form soft quiet multiline value={site.description} placeholder={t('desktopSites.addDescription')} onkeep={(v) => edit('description', v)} />

        <label for="bc-card-notes">{t('sites.notes')}</label>
        <DesktopSiteField id="bc-card-notes" form soft quiet multiline value={site.notes} placeholder={t('desktopSites.addNotes')} onkeep={(v) => edit('notes', v)} />
      </div>
      <!-- No note about saving on leave (Christian, 30 November 2026): « Terminé » alone, at the right. -->
      <footer class="bc-site-card--foot bc-site-card--foot-read">
        <button type="button" class="bc-site-card--text" onclick={() => setMode(false)}>{t('desktopSites.done')}</button>
      </footer>
    {:else}
      <header class="bc-site-card--head">
        <div class="bc-site-card--titles">
          <h2 class="bc-site-card--title">{site.name || t('sites.noName')}</h2>
          {#if line}<p class="bc-site-card--line bc-value">{line}</p>{/if}
          {#if webMap}
            <a class="bc-site-card--directions external" href={webMap} target="_blank" rel="noopener"><Icon name="directions" size={18} />{t('sharedSites.card.directions')}<ExternalMark /></a>
          {/if}
        </div>
        <button type="button" class="bc-site-card--icon bc-site-card--share" aria-label={t('siteShare.title')} title={t('siteShare.title')} onclick={() => (sharing = true)}><Icon name="share" size={22} /></button>
        <button type="button" class="bc-site-card--icon bc-site-card--close" aria-label={t('sites.close')} title={t('sites.close')} onclick={onclose}><Icon name="close" size={22} /></button>
      </header>
      {#if coordsText || hasText(site.country) || hasText(site.region.value) || hasText(site.description) || hasText(site.notes)}
        <dl class="bc-site-card--facts">
          {#if coordsText}
            <dt>{t('sites.coordinates')}</dt>
            <dd class="bc-value bc-site-card--coordinates">
              <span>{coordsText}</span>
              <button type="button" class="bc-site-card--icon bc-site-card--copy" aria-label={t('desktopDetail.copyCoordinates')} title={t('desktopDetail.copyCoordinates')} onclick={copyCoordinates}><Icon name="copy" size={18} /></button>
            </dd>
          {/if}
          {#if hasText(site.country)}<dt>{t('sites.country')}</dt><dd>{site.country}</dd>{/if}
          {#if hasText(site.region.value)}<dt>{t('sites.region')}</dt><dd>{site.region.value}</dd>{/if}
          {#if hasText(site.description)}<dt>{t('sites.description')}</dt><dd class="bc-site-card--text-block">{site.description}</dd>{/if}
          {#if hasText(site.notes)}<dt>{t('sites.notes')}</dt><dd class="bc-site-card--text-block">{site.notes}</dd>{/if}
        </dl>
      {/if}
      <footer class="bc-site-card--foot bc-site-card--foot-read">
        <button type="button" class="bc-site-card--outlined" onclick={() => setMode(true)}>{t('desktopSites.modify')}</button>
      </footer>
    {/if}
  </section>

  <!-- Top right of the map, in both modes (decision of 29 November 2026): the site's dives; the menu only while editing. They never sit under the card. -->
  <div class="bc-site-card-tools">
    <button type="button" class="bc-site-card-tools--dives" onclick={() => showSiteDives(site?.name ?? '')}>{t('desktopSites.seeDives')}</button>
    {#if editing}
      <button type="button" class="bc-site-card-tools--more" aria-label={t('sites.actions')} title={t('sites.actions')} aria-haspopup="menu" onclick={openMenu}><Icon name="more" size={22} /></button>
    {/if}
  </div>
  {#if sharing && site}
    <SiteShare {site} onclose={() => (sharing = false)} />
  {/if}
  {#if menuAt}
    <DesktopContextMenu x={menuAt.x} y={menuAt.y} heading="" entries={menuEntries} onchoose={menuChoose} onclose={() => (menuAt = null)} />
  {/if}
{/if}

<style>
  @layer bc.components {
    .bc-site-card {
      position: absolute;
      z-index: 4;
      right: 24px;
      bottom: 24px;
      box-sizing: border-box;
      width: min(500px, calc(100% - 48px));
      /* Never under the buttons at the top right of the map (16 + 48 px, and 8 px of air). */
      max-height: calc(100% - 96px);
      overflow: auto;
      padding: 16px 20px 12px;
      border-radius: 16px;
      background: var(--bc-surface);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2), 0 4px 12px rgb(0 0 0 / 0.12);
    }

    .bc-site-card--head {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }

    .bc-site-card--titles {
      flex: 1;
      min-width: 0;
    }

    .bc-site-card--title {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 20px;
      line-height: 26px;
      font-weight: 500;
      color: var(--bc-text);
    }

    .bc-site-card--line {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-site-card--icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 40px;
      height: 40px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
      }
    }

    .bc-site-card--close {
      margin: -8px -12px 0 0;
    }

    .bc-site-card--share {
      margin: -8px -4px 0 0;
    }

    .bc-site-card--directions {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 36px;
      margin-top: 8px;
      padding: 0 16px 0 12px;
      border: 1px solid var(--bc-outline);
      border-radius: 18px;
      color: var(--bc-secondary);
      font-size: 14px;
      text-decoration: none;
      &:hover {
        background: color-mix(in srgb, var(--bc-secondary) 8%, transparent);
      }

      /* It leaves the app (task 2026-12-01-471): its mark 6 px after the text, the 8 px gap less 2. */
      :global(.bc-external-mark) {
        margin-inline-start: -2px;
      }
    }

    /* The fields with a value: a label column and the value, under a thin line. */
    .bc-site-card--facts {
      display: grid;
      grid-template-columns: 112px minmax(0, 1fr);
      gap: 6px 12px;
      margin: 12px 0 0;
      padding-top: 12px;
      border-top: 1px solid var(--bc-separator);
      font-size: 15px;
      line-height: 22px;
      & dt {
        font-size: 14px;
        color: var(--bc-text-2);
      }
      & dd {
        margin: 0;
        min-width: 0;
        overflow-wrap: anywhere;
      }
    }

    .bc-site-card--coordinates {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .bc-site-card--copy {
      width: 28px;
      height: 28px;
      margin: -3px 0;
      color: var(--bc-text-2);
    }

    .bc-site-card--text-block {
      white-space: pre-wrap;
    }

    .bc-site-card--foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 12px;
    }

    .bc-site-card--foot-read {
      justify-content: flex-end;
    }

    .bc-site-card--outlined,
    .bc-site-card--text {
      flex: none;
      width: auto;
      height: 40px;
      font: inherit;
      font-size: 15px;
      cursor: pointer;
    }

    .bc-site-card--outlined {
      padding: 0 20px;
      border: 1px solid var(--bc-outline);
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
    }

    .bc-site-card--text {
      padding: 0 16px;
      border: 0;
      border-radius: 20px;
      background: none;
      color: var(--bc-secondary);
      font-weight: 600;
      &:hover {
        background: color-mix(in srgb, var(--bc-secondary) 8%, transparent);
      }
    }

    /* The edit form: a label column, the fields. */
    .bc-site-card--fields {
      display: grid;
      grid-template-columns: 112px minmax(0, 1fr);
      align-items: start;
      gap: 10px 12px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid var(--bc-separator);
      & label {
        padding-top: 10px;
        font-size: 14px;
        color: var(--bc-text-2);
      }
    }

    .bc-site-card-tools {
      position: absolute;
      z-index: 5;
      top: 16px;
      right: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-site-card-tools--dives,
    .bc-site-card-tools--more {
      height: 40px;
      border: 0;
      border-radius: 20px;
      font: inherit;
      font-size: 15px;
      cursor: pointer;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
    }

    .bc-site-card-tools--dives {
      width: auto;
      padding: 0 20px;
      background: var(--bc-primary-action);
      color: var(--bc-on-primary-action);
    }

    .bc-site-card-tools--more {
      display: grid;
      place-items: center;
      width: 40px;
      padding: 0;
      background: var(--bc-surface);
      color: var(--bc-text);
    }
  }
</style>
