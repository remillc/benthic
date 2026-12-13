<script>
  // @ts-check
  // « Voyages » in the profile (task 2026-12-06-523; docs/mockups/profil-voyages-android.dc.html, ios-profil-voyages,
  // tablette-profil-voyages, android-tablette-profil-voyages-paysage, bureau-profil-voyages): the trips of the logbook by year,
  // the newest first (components/TripList.svelte). A trip is made in the Logbook, by grouping dives: no « new trip » here.
  // A wide desktop window (task 2026-12-13-592; bureau-profil-voyage-large): the list in one column and the most recent trip
  // beside it; choosing another opens its own page, which shows the same list (pages/Trip.svelte). Resizing only swaps the
  // layout.
  import { onMount } from 'svelte';
  import { Page, Navbar } from 'framework7-svelte';
  import BackLink from '../components/BackLink.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import TripList from '../components/TripList.svelte';
  import Trip from './Trip.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { profileWide } from '../lib/profile-frame.js';
  import { tripsByYear } from '../lib/trips.js';
  import { loadTrips, logTrips } from '../lib/trips.svelte.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ f7router: any }} */
  let { f7router } = $props();

  onMount(loadTrips);

  const latest = $derived(layout.tripPanes ? (tripsByYear(logTrips(), new Map())[0]?.trips[0]?.trip.key ?? null) : null);
</script>

<Page class="bc-trips" onPageBeforeIn={loadTrips}>
  <Navbar>
    {#snippet left()}
      <BackLink label={t('gear.profile.short')} name={t('trips.title')} />
    {/snippet}
  </Navbar>
  {#if profileWide() && latest !== null}
    <ProfileFrame section="trips" list="trips" selected={String(latest)} bar="none" onpick={(path) => f7router.navigate(path, { animate: false })}>
      {#key latest}<Trip embedded f7route={{ params: { id: String(latest) } }} {f7router} />{/key}
    </ProfileFrame>
  {:else if profileWide()}
    <ProfileFrame section="trips" bar="none"><TripList /></ProfileFrame>
  {:else}
    <TripList />
  {/if}
</Page>

<style>
  @layer bc.components {
    :global(.bc-trips .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }
  }
</style>
