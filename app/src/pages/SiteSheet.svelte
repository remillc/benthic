<script>
  // @ts-check
  // Site sheet (docs/mockups/sites-fiche-android.dc.html): name and country,
  // map, coordinates with "Open in Maps", description, notes, region and city
  // found from the position, then the dives at this site.
  import { diveUrl } from '../lib/dive-id.js';
  import { ios, ipad } from '../lib/layout.svelte.js';
  import BackLink from '../components/BackLink.svelte';
  import { Page, Navbar, Link, List, Popover, f7, theme } from 'framework7-svelte';
  import FloatingToolbar from '../components/FloatingToolbar.svelte';
  import ChoiceDialog from '../components/ChoiceDialog.svelte';
  import ShareSheet from '../components/ShareSheet.svelte';
  import { shareLink } from '../lib/share.js';
  import { siteLink } from '../lib/deep-link.js';
  import MenuItem from '../components/MenuItem.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { offerUndo } from '../lib/undo.js';
  import { BenthicCore } from 'benthic-core';
  import ExternalMark from '../components/ExternalMark.svelte';
  import Icon from '../components/Icon.svelte';
  import SiteMap from '../components/SiteMap.svelte';
  import ProfileThumbnail from '../components/ProfileThumbnail.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { diveLines, formatCoordinates, mapsLink, openInMapsApp, siteChange } from '../lib/sites.svelte.js';
  import { formatDateTime } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ f7route: { params: { uuid: string } }, f7router: any }} */
  let { f7route, f7router } = $props();
  const uuid = Number(f7route.params.uuid);

  let site = $state(/** @type {import('benthic-core').SiteDetail|null} */ (null));
  /** Second line of each dive, by dive id. */
  let lines = $state(/** @type {Record<number, string>} */ ({}));

  $effect(() => {
    logbook.sitesVersion;
    BenthicCore.siteQuery({ kind: 'site', uuid }).then((s) => {
      site = s;
      if (s?.diveList) diveLines(s.diveList, (l) => (lines = l));
    });
  });

  const menuId = `bc-site-menu-${Math.random().toString(36).slice(2, 9)}`;
  /** The "Merge with another site" choice is open; `others`: the sites it offers. */
  let choosingOther = $state(false);
  let others = $state(/** @type {{ uuid: number, name: string, dives: number }[]} */ ([]));

  /** "Share" open: the sheet, then the system's share sheet (one row for now: the link). */
  let sharing = $state(false);

  async function shareSiteLink() {
    sharing = false;
    if (!site) return;
    try {
      await shareLink(siteLink(site.uuid), site.name || t('sites.title'));
    } catch (e) {
      // Closing the system's share sheet without choosing is not an error.
      if (/cancel/i.test(String(/** @type {any} */ (e)?.message ?? ''))) return;
      console.error('Share a site', e);
      showSnackbar(t('share.siteFailed'));
    }
  }

  function edit() {
    f7router.navigate(`/sites/${uuid}/edit`);
  }

  /** "Open in Maps" from the toolbar: the same system link as the text button, opened by a click on it. */
  function openInMaps() {
    if (!site) return;
    openInMapsApp(site.latUdeg, site.lonUdeg, site.name);
  }

  // As the Sites list's "Merge sites": the other site's dives come to this one,
  // which is kept; one undoable step.
  async function chooseOtherSite() {
    f7.popover.close(`#${menuId}`);
    const list = await BenthicCore.siteQuery({ kind: 'list' });
    others = list
      .filter((/** @type {any} */ s) => s.uuid !== uuid)
      .sort((/** @type {any} */ a, /** @type {any} */ b) => (a.name || '').localeCompare(b.name || ''));
    if (!others.length) return showSnackbar(t('sites.noOtherSite'));
    choosingOther = true;
  }

  /** @param {string} value uuid of the site merged into this one */
  async function mergeOther(value) {
    choosingOther = false;
    try {
      await siteChange({ action: 'merge', uuid, other: Number(value) });
      offerUndo(t('sites.done'));
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Merge sites', code);
      showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
    }
  }

  /** As the editor's "Delete the site": confirmation, undoable, its dives stay without a site. */
  function deleteSite() {
    const n = site?.diveList.length ?? 0;
    confirmAction({
      title: t('sites.deleteSiteTitle'),
      text: n ? t('sites.deleteSiteText', { n }) : t('sites.deleteSiteTextUnused'),
      action: t('sites.delete'),
      onConfirm: async () => {
        try {
          await siteChange({ action: 'deleteSite', uuid });
          f7router.back('/sites/', { force: true });
        } catch (e) {
          const code = String(/** @type {any} */ (e)?.message ?? '');
          console.error('Delete site', code);
          showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('edit.failed'));
        }
      },
    });
  }

  /** iPhone (ios-sites-fiche, task 479): the map edge to edge under the bar, then the name; « Modifier » in the bar. */
  const iphone = ios && !ipad();
  const place = $derived(site ? [site.city.value, site.region.value].filter(Boolean).join(', ') : '');
  /** The latest dive first, as in the logbook. */
  const latestFirst = $derived(site ? [...site.diveList].sort((a, b) => b.date.localeCompare(a.date)) : []);
  const anyManual = $derived(!!site && (site.city.manual || site.region.manual));
  /** The logbook's dives, for the profile thumbnails. */
  const byId = $derived(new Map(logbook.dives.map((d) => [d.id, d])));
</script>

<Page class="bc-site-sheet">
  <Navbar>
    {#snippet left()}
      <BackLink label={t('sites.title')} name={t('common.back')} />
    {/snippet}
    <!-- Android: the actions are in the floating toolbar; the top bar keeps only ←. -->
    {#snippet right()}
      {#if theme.ios}
        {#if iphone}
          <!-- ios-sites-fiche: « Modifier » as text; the mock-up has no share button. -->
          <Link href="/sites/{uuid}/edit" class="bc-site-sheet--edit" aria-label={t('sites.edit')}>{t('detail.edit')}</Link>
        {:else}
          <Link iconOnly onClick={() => (sharing = true)}><Icon name="share" weight={2.2} /><span class="bc-sr-only">{t('share.title')}</span></Link>
          <Link iconOnly href="/sites/{uuid}/edit"><Icon name="edit" weight={2.2} /><span class="bc-sr-only">{t('sites.edit')}</span></Link>
        {/if}
      {/if}
    {/snippet}
  </Navbar>

  {#if !theme.ios}
    <Popover id={menuId} class="bc-menu" backdrop={false}>
      <List noChevron>
        <MenuItem icon="merge" text={t('sites.mergeWithOther')} onclick={chooseOtherSite} />
        <li class="bc-menu-divider" role="separator"></li>
        <MenuItem icon="delete" text={t('sites.deleteSite')} destructive onclick={deleteSite} />
      </List>
    </Popover>
  {/if}

  {#if choosingOther}
    <ChoiceDialog
      title={t('sites.mergeOtherTitle')}
      note={t('sites.mergeOtherNote')}
      options={others.map((s) => ({ value: String(s.uuid), label: s.name || t('sites.noName'), example: t('sites.diveCount', { n: s.dives }) }))}
      value={String(others[0]?.uuid ?? '')}
      onselect={mergeOther}
      oncancel={() => (choosingOther = false)}
    />
  {/if}

  {#if site && site.uuid}
    {#if iphone && site.hasLocation}
      <div class="bc-site-sheet--map bc-site-sheet--map-flat">
        <SiteMap pin={{ latUdeg: site.latUdeg, lonUdeg: site.lonUdeg }} ratio={1.95} />
      </div>
    {/if}
    <header class="bc-site-sheet--head" class:bc-site-sheet--head-ios={iphone}>
      <h1>{site.name || t('sites.noName')}</h1>
      {#if site.country}<p class="bc-site-sheet--sub">{site.country}</p>{/if}
    </header>

    {#if site.hasLocation}
      <!-- Inside the margins, 16 dp corners, aspect ratio 2.1 : 1 (tasks 2026-11-07-24, 2026-11-19-314). -->
      {#if !iphone}
        <div class="bc-site-sheet--map">
          <SiteMap pin={{ latUdeg: site.latUdeg, lonUdeg: site.lonUdeg }} ratio={2.1} />
        </div>
      {/if}
      {#if ios}
        <!-- iPhone (docs/mockups/ios-sites-fiche): the coordinates and « Ouvrir dans Plans » in one grouped card. -->
        <ul class="bc-site-sheet--surface bc-site-sheet--ios-coords">
          <li class="bc-site-sheet--row">
            <span class="bc-site-sheet--headline bc-value">{formatCoordinates(site.latUdeg, site.lonUdeg)}</span>
            <span class="bc-site-sheet--supporting">{t('sites.coordinates')}</span>
          </li>
          <li>
            <a class="bc-site-sheet--row bc-site-sheet--ios-open external" href={mapsLink(site.latUdeg, site.lonUdeg, site.name)} onclick={(e) => (e.preventDefault(), openInMapsApp(site.latUdeg, site.lonUdeg, site.name))}>
              <span class="bc-site-sheet--text-column">
                <span class="bc-site-sheet--headline">{t('sites.openInPlans')}</span>
                <span class="bc-site-sheet--supporting">{t('sites.opensInPlans')}</span>
              </span>
              <span class="bc-site-sheet--chevron"><ExternalMark size={16} row /></span>
            </a>
          </li>
        </ul>
      {:else}
        <div class="bc-site-sheet--coords">
          <span class="bc-value">{formatCoordinates(site.latUdeg, site.lonUdeg)}</span>
          <a class="external bc-text-button" href={mapsLink(site.latUdeg, site.lonUdeg, site.name)} onclick={ios ? (e) => (e.preventDefault(), openInMapsApp(site.latUdeg, site.lonUdeg, site.name)) : undefined}>
            {t(ios ? 'sites.openInPlans' : 'sites.openInMaps')}<ExternalMark size={18} />
          </a>
        </div>
      {/if}
    {/if}

    <h2 class="bc-site-sheet--title">{t('sites.about')}</h2>
    <ul class="bc-site-sheet--surface">
      {#if iphone}
        <!-- ios-sites-fiche: one-line iOS rows, the label left, the text (one line) or « Aucune » right, a chevron to « Modifier ». -->
        {#each [['description', site.description], ['notes', site.notes]] as [key, value] (key)}
          <li>
            <a class="bc-site-sheet--ios-row" href="/sites/{uuid}/edit">
              <span class="bc-site-sheet--ios-label">{t(`sites.${key}`)}</span>
              <span class="bc-site-sheet--ios-value">{value || t('sites.noneShort')}</span>
              <span class="bc-site-sheet--ios-chevron"><Icon name="chevron" size={14} /></span>
            </a>
          </li>
        {/each}
      {:else}
        <li class="bc-site-sheet--row">
          <span class="bc-site-sheet--headline">{t('sites.description')}</span>
          <span class="bc-site-sheet--supporting bc-site-sheet--text">{site.description || t('sites.noDescription')}</span>
        </li>
        <li class="bc-site-sheet--row">
          <span class="bc-site-sheet--headline">{t('sites.notes')}</span>
          <span class="bc-site-sheet--supporting bc-site-sheet--text">{site.notes || t('sites.noNotes')}</span>
        </li>
      {/if}
      {#if place}
        <li class="bc-site-sheet--row">
          <span class="bc-site-sheet--headline">{t('sites.regionCity')}</span>
          <span class="bc-site-sheet--supporting">{place}<br />{anyManual ? t('sites.corrected') : t('sites.foundAutomatically')}</span>
        </li>
      {/if}
    </ul>

    {#if site.diveList.length}
      <h2 class="bc-site-sheet--title">{t('sites.divesHere')}</h2>
      <ul class="bc-site-sheet--surface bc-site-sheet--dives bc-list-paper">
        {#each latestFirst as dive (dive.id)}
          {@const listed = byId.get(dive.id)}
          <li>
            <a href={diveUrl(dive)} class="bc-site-sheet--row bc-site-sheet--dive">
              {#if listed && !ios}
                <ProfileThumbnail profile={listed.profile} maxDepthMm={listed.maxDepthMm} prefs={logbook.prefs} />
              {/if}
              <span class="bc-site-sheet--text-column">
                <span class="bc-site-sheet--date bc-value">{dive.number ? t('sites.diveNumberDate', { number: dive.number, date: formatDateTime(dive.date) }) : formatDateTime(dive.date)}</span>
                <span class="bc-site-sheet--supporting bc-value">{lines[dive.id] ?? ''}</span>
              </span>
              <span class="bc-site-sheet--chevron"><Icon name="chevron" size={20} /></span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}

  {#snippet fixedContent()}
    {#if !theme.ios && site && site.uuid}
      <FloatingToolbar
        label={t('sites.actions')}
        clearFab={layout.split && !layout.rail && navigation.section === 'logbook'}
        actions={[
          { key: 'edit', icon: 'edit', label: t('sites.edit'), text: t('detail.edit'), onclick: edit },
          ...(site.hasLocation ? [{ key: 'maps', icon: /** @type {const} */ ('map'), label: t(ios ? 'sites.openInPlans' : 'sites.openInMaps'), onclick: openInMaps }] : []),
          { key: 'share', icon: 'share', label: t('share.title'), onclick: () => (sharing = true) },
          { key: 'more', icon: 'more', label: t('sites.moreOptionsList'), menu: `#${menuId}` },
        ]}
      />
    {/if}
  {/snippet}
</Page>

{#if sharing}
  <ShareSheet
    rows={[{ id: 'link', icon: 'link', title: t('share.link'), text: t('share.siteLinkText'), onclick: shareSiteLink }]}
    onclose={() => (sharing = false)}
  />
{/if}

<style>
  @layer bc.components {
    .bc-site-sheet--head {
      padding: 0 20px;

      h1 {
        margin: 0;
        font-size: 32px;
        line-height: 38px;
        font-weight: 800;
        letter-spacing: -0.3px;
      }
    }

    .bc-site-sheet--sub {
      margin: 2px 0 0;
      font-size: 15px;
      color: var(--bc-text-2);
    }

    .bc-site-sheet--map {
      margin: 14px 16px 0;
      border-radius: 16px;
      overflow: hidden;
      /* The credits stay inside the rounded corners (task 2026-11-14-147). */
      --bc-map-credits-right: 12px;
      --bc-map-credits-bottom: 8px;
    }

    /* « Modifier » in the iPhone bar, in the bars' tint (ios-sites-fiche). */
    :global(.navbar .right a.bc-site-sheet--edit) {
      color: var(--bc-secondary);
      font-size: 17px;
    }

    /* iPhone (ios-sites-fiche): edge to edge, square corners, right under the bar. */
    .bc-site-sheet--map-flat {
      margin: 0;
      border-radius: 0;
      --bc-map-credits-right: 8px;
      --bc-map-credits-bottom: 6px;
    }

    .bc-site-sheet--head-ios {
      padding: 14px 16px 0;

      h1 {
        font-size: 28px;
        line-height: 34px;
        font-weight: 700;
        letter-spacing: 0;
      }
    }

    /* iPhone (ios-sites-fiche): Description and Notes as one-line rows. */
    .bc-site-sheet--ios-row {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      padding: 0 16px;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-site-sheet--ios-label {
      flex: none;
      font-size: 17px;
      line-height: 22px;
    }

    .bc-site-sheet--ios-value {
      flex: 1;
      min-width: 0;
      text-align: right;
      font-size: 17px;
      line-height: 22px;
      color: var(--bc-ios-secondary-label);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-site-sheet--ios-chevron {
      flex: none;
      display: flex;
      color: var(--bc-ios-chevron);
    }

    .bc-site-sheet--coords {
      margin: 4px 8px 0 20px;
      min-height: 48px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    /* Section titles of the sheet: 14 medium, as in the mock-up. */
    .bc-site-sheet--title {
      margin: 22px 16px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    .bc-site-sheet--surface {
      margin: 0 16px;
      padding: 0;
      list-style: none;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;

      li + li,
      > li + li {
        border-top: 1px solid var(--bc-separator);
      }
    }

    /* iPhone (docs/mockups/ios-sites-fiche): grouped cards with 10 px corners, small capitals titles. */
    :global(.ios) .bc-site-sheet--title {
      margin: 22px 32px 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      text-transform: uppercase;
    }

    :global(.ios) .bc-site-sheet--surface {
      border-radius: 10px;
    }

    /* The paper of the dives at this site: 20 px corners on iPhone too (decision of 29 November 2026). */
    :global(.ios) .bc-site-sheet--surface.bc-site-sheet--dives {
      border-radius: 20px;
    }

    .bc-site-sheet--ios-coords {
      margin-top: 12px;
    }

    .bc-site-sheet--row.bc-site-sheet--ios-open {
      flex-direction: row;
      align-items: center;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-site-sheet--row {
      min-height: 56px;
      padding: 10px 16px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
    }

    .bc-site-sheet--headline {
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text);
    }

    .bc-site-sheet--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-site-sheet--text {
      white-space: pre-line;
    }

    /* A dive: the profile thumbnail, the long date, then minutes, buddies, mode. */
    .bc-site-sheet--chevron {
      flex: none;
      margin-left: auto;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-site-sheet--dive {
      min-height: 64px;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 12px;
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-site-sheet--text-column {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-site-sheet--date {
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
    }
  }
</style>
