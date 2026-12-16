<script>
  // @ts-check
  // « Voyages » in the profile (task 2026-12-06-523; docs/mockups/profil-voyages-android.dc.html, ios-profil-voyages,
  // tablette-profil-voyages, android-tablette-profil-voyages-paysage, bureau-profil-voyages): the trips of the logbook by year,
  // the newest first (components/TripList.svelte). « Nouveau voyage » (task 2026-12-16-610) makes a trip before its dives: an
  // extended FAB on Android and the desktop, a « + » at the top right on iPhone and iPad.
  // A wide desktop window (task 2026-12-13-592; bureau-profil-voyage-large): the list in one column and the most recent trip
  // beside it; choosing another opens its own page, which shows the same list (pages/Trip.svelte). Resizing only swaps the
  // layout.
  import { onMount } from 'svelte';
  import { Page, Navbar, Link, theme } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import BackLink from '../components/BackLink.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import TripList from '../components/TripList.svelte';
  import Trip from './Trip.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { profileWide } from '../lib/profile-frame.js';
  import { isEmptyTrip, tripsByYear } from '../lib/trips.js';
  import { loadTrips, logTrips, tripsState } from '../lib/trips.svelte.js';
  import { gear } from '../lib/inventory.svelte.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ f7router: any }} */
  let { f7router } = $props();

  onMount(loadTrips);

  const ios = theme.ios;
  const latest = $derived(layout.tripPanes ? (tripsByYear(logTrips(), new Map(), tripsState.files.filter(isEmptyTrip))[0]?.trips[0]?.trip.key ?? null) : null);
</script>

<Page class="bc-trips" onPageBeforeIn={loadTrips}>
  <Navbar>
    {#snippet left()}
      <BackLink label={t('gear.profile.short')} name={t('trips.title')} />
    {/snippet}
    {#snippet right()}
      {#if ios && !profileWide() && !gear.readOnly}<Link href="/trips/new" iconOnly class="bc-trips--new-ios"><Icon name="plus" /><span class="bc-sr-only">{t('trips.newTrip')}</span></Link>{/if}
    {/snippet}
  </Navbar>
  {#if profileWide() && latest !== null}
    <ProfileFrame section="trips" list="trips" selected={String(latest)} bar="none" onpick={(path) => f7router.navigate(path, { animate: false })}>
      {#key latest}<Trip embedded f7route={{ params: { id: String(latest) } }} {f7router} />{/key}
    </ProfileFrame>
  {:else if profileWide()}
    <ProfileFrame section="trips" bar="none"><TripList add={ios && !gear.readOnly} /></ProfileFrame>
  {:else}
    <TripList />
  {/if}
  {#snippet fixedContent()}
    {#if !ios && !gear.readOnly}
      <div class="fab fab-right-bottom fab-extended bc-fab-add bc-trips--fab">
        <a href="/trips/new">
          <i class="icon"><Icon name="plus" /></i>
          <div class="fab-text">{t('trips.newTrip')}</div>
        </a>
      </div>
    {/if}
  {/snippet}
</Page>

<style>
  @layer bc.components {
    :global(.bc-trips .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    /* « Nouveau voyage » (profil-voyages-android): a tonal extended FAB, 56 px, the last card scrolls clear of it. */
    :global(.md .bc-trips .page-content) {
      padding-bottom: 88px;
    }

    .bc-trips--fab {
      --f7-fab-bg-color: var(--bc-secondary-container);
      --f7-fab-text-color: var(--bc-on-secondary-container);
    }

    :global(.md) .bc-trips--fab > a {
      box-sizing: border-box;
      gap: 12px;
      padding-inline: 16px 20px;

      i {
        position: static;
        transform: none;
        display: flex;
      }
    }

    :global(.md) .bc-trips--fab .fab-text {
      padding: 0;
      font-size: 15px;
      font-weight: 600;
    }
  }
</style>
