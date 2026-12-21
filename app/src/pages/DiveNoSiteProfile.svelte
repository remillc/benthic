<script>
  // @ts-check
  // The profile of a dive without a site
  // (docs/mockups/sites-sans-site-profil-android.dc.html): its key figures, the
  // full profile, the computer, and the same two actions as its row in the
  // list; both end back on the list.
  import { onMount } from 'svelte';
  import { Page, Navbar, Link } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import DiveFigures from '../components/DiveFigures.svelte';
  import DiveProfile from '../components/DiveProfile.svelte';
  import ProfileFullscreen from '../components/ProfileFullscreen.svelte';
  import { profileView } from '../lib/profile-computers.js';
  import { DC_BRANDS } from '../lib/dc-images.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { setDiveSite } from '../lib/dive-site.js';
  import { chooseSite } from '../lib/site-choice.js';
  import { formatDateTime } from '../lib/format.js';
  import { t, tIfExists } from '../lib/i18n.js';
  import { liveDiveId } from '../lib/dive-ids.js';

  /** @type {{ f7route: { params: { diveId: string } }, f7router: any }} */
  let { f7route, f7router } = $props();
  const diveId = Number(f7route.params.diveId);

  let dive = $state(/** @type {import('benthic-core').DiveDetail|null} */ (null));
  /** The profile in full screen (task 2026-12-18-626). */
  let profileFull = $state(false);
  /** The computer whose profile is drawn (task 2026-12-21-641): the main one when the page opens. */
  let profileComputer = $state(0);
  const profile = $derived(dive ? profileView(dive, profileComputer, DC_BRANDS.vendors) : null);
  /** @param {number} index */
  const pickComputer = (index) => (profileComputer = index);
  /** @type {import('benthic-core').SiteSummary[]} */
  let sites = $state([]);

  onMount(async () => {
    try {
      dive = await BenthicCore.getDive({ id: liveDiveId(diveId) });
      sites = await BenthicCore.siteQuery({ kind: 'list' });
    } catch (e) {
      console.error('Dive without a site', e);
    }
  });

  const subtitle = $derived(
    dive ? t('sites.noSiteSubtitle', { mode: tIfExists(`detail.computerModes.${dive.divemode}`) ?? dive.divemode }) : '',
  );
  const facts = $derived.by(() => {
    if (!dive) return '';
    const computer = dive.diveComputers?.[0];
    const model = computer?.nickname || computer?.model;
    return [model && t('sites.profileComputer', { model }), !dive.siteCoordinates && t('sites.noGps')].filter(Boolean).join(' · ');
  });
</script>

<Page class="bc-dive-no-site-profile">
  <Navbar title={dive ? formatDateTime(dive.date) : ''} {subtitle}>
    {#snippet left()}
      <Link back iconOnly><i class="icon icon-back"></i><span class="bc-sr-only">{t('common.back')}</span></Link>
    {/snippet}
  </Navbar>

  {#if dive}
    <DiveFigures {dive} prefs={logbook.prefs} />
    <DiveProfile
      samples={profile?.samples ?? dive.samples}
      events={profile ? profile.computerEvents : dive.computerEvents}
      cylinders={dive.cylinders}
      divemode={profile?.divemode ?? dive.divemode}
      maxDepthMm={profile?.maxDepthMm ?? dive.maxDepthMm}
      durationSeconds={profile?.durationSeconds ?? dive.durationSeconds}
      startIso={dive.date}
      meanDepthMm={profile?.meanDepthMm ?? dive.meanDepthMm}
      computers={profile?.computers}
      computer={profile?.computer}
      onpickcomputer={pickComputer}
      others={profile?.others}
      prefs={logbook.prefs}
      onfullscreen={() => (profileFull = true)}
    />
    {#if profileFull}
      <ProfileFullscreen
        name={formatDateTime(dive.date)}
        number={dive.number}
        samples={profile?.samples ?? dive.samples}
        events={profile ? profile.computerEvents : dive.computerEvents}
        cylinders={dive.cylinders}
        divemode={profile?.divemode ?? dive.divemode}
        maxDepthMm={profile?.maxDepthMm ?? dive.maxDepthMm}
        durationSeconds={profile?.durationSeconds ?? dive.durationSeconds}
        startIso={dive.date}
        meanDepthMm={profile?.meanDepthMm ?? dive.meanDepthMm}
        computers={profile?.computers}
        computer={profile?.computer}
        onpickcomputer={pickComputer}
        others={profile?.others}
        prefs={logbook.prefs}
        onclose={() => (profileFull = false)}
      />
    {/if}
    {#if facts}<p class="bc-dive-no-site-profile--facts">{facts}</p>{/if}
    <div class="bc-dive-no-site-profile--end"></div>
  {/if}

  {#snippet fixedContent()}
    {#if dive}
      <div class="bc-dive-no-site-profile--bar">
        <button type="button" class="bc-dive-no-site-profile--action bc-dive-no-site-profile--filled" onclick={() => chooseSite(f7router, async (site) => {
          // Back to the list once the dive has its site (« Choisir un site » has gone back first).
          if (await setDiveSite(diveId, site.uuid)) setTimeout(() => f7router.back(), 400);
        })}>{t('sites.chooseSite')}</button>
        <!-- Replaces this screen, so that saving the new site ends on the list. -->
        <button type="button" class="bc-dive-no-site-profile--action" onclick={() => f7router.navigate(`/sites/new?dive=${diveId}`, { reloadCurrent: true })}>{t('sites.newSite')}</button>
      </div>
    {/if}
  {/snippet}
</Page>

<style>
  @layer bc.components {
    .bc-dive-no-site-profile--facts {
      margin: 14px 20px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* Room for the fixed bar. */
    .bc-dive-no-site-profile--end {
      height: 104px;
    }

    .bc-dive-no-site-profile--bar {
      position: absolute;
      inset-inline: 0;
      bottom: 0;
      z-index: 10;
      padding: 12px 16px calc(24px + var(--f7-safe-area-bottom, 0px));
      display: flex;
      gap: 8px;
      border-top: 1px solid var(--bc-separator);
      background: var(--bc-background);
    }

    .bc-dive-no-site-profile--action {
      flex: 1;
      width: auto;
      height: 48px;
      border: var(--bc-outline-width) solid var(--bc-text-2);
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;

      &.bc-dive-no-site-profile--filled {
        border: none;
        background: var(--bc-primary-action);
        color: var(--bc-on-primary-action);
      }

      :global(.ios) & {
        height: 50px;
        border-radius: 12px;
        font-size: 17px;
      }
    }
  }
</style>
