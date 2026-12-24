<script>
  // @ts-check
  // « Espèces observées » in the profile (task 2026-12-22-653, Benthic+): `/profile/species/` the list, `/profile/species/<id>` a
  // species' page. A wide screen (a tablet in landscape, the desktop; android-tablette-profil-especes-paysage) shows the profile,
  // the list and the species side by side, the most seen species when none is chosen; a phone or a tablet in portrait shows one
  // page at a time. Resizing only swaps the layout.
  import { Page, Navbar } from 'framework7-svelte';
  import BackLink from '../components/BackLink.svelte';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import SpeciesList from '../components/SpeciesList.svelte';
  import SpeciesPage from '../components/SpeciesPage.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import { deviceStore } from '../lib/device-store.js';
  import { ensureSpecies, summaries, summaryOf } from '../lib/species.svelte.js';
  import { SPECIES_SORTS, sortSpecies, speciesIdOfParam } from '../lib/species.js';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { speciesLook } from '../lib/species-look.js';

  /** @type {{ f7router: any, f7route: { params: { id?: string } } }} */
  let { f7router, f7route } = $props();

  ensureSpecies();

  const chosen = $derived(f7route.params.id ? speciesIdOfParam(f7route.params.id) : null);
  /** Beside the list with none chosen: the first species of the list, in the sort the list shows. */
  const first = $derived.by(() => {
    const stored = deviceStore.getItem('bc.speciesSort');
    const sort = /** @type {import('../lib/species.js').SpeciesSort} */ (SPECIES_SORTS.includes(/** @type {any} */ (stored)) ? stored : 'most');
    return sortSpecies(summaries(), sort, currentLanguage())[0]?.speciesId ?? null;
  });
  const shownId = $derived(chosen ?? (profileWide() ? first : null));
  const summary = $derived(shownId ? summaryOf(shownId) : null);
  /** iPhone (ios-profil-especes, ios-profil-espece): the Back button reads « ‹ Profil », « ‹ Espèces ». */
  const iosPhone = $derived(speciesLook() === 'ios-phone');
</script>

<Page class="bc-species-screen" onPageBeforeIn={ensureSpecies}>
  <Navbar>
    {#snippet left()}
      <BackLink label={chosen ? (iosPhone ? t('species.backShort') : t('species.title')) : iosPhone ? t('tabs.profile') : t('gear.profile.short')} name={summary?.name ?? t('species.title')} />
    {/snippet}
  </Navbar>
  {#if profileWide()}
    {#if summary}
      <ProfileFrame section="species" list="species" selected={summary.speciesId} bar="none">
        {#key summary.speciesId}<SpeciesPage {summary} {f7router} />{/key}
      </ProfileFrame>
    {:else}
      <ProfileFrame section="species" bar="none"><SpeciesList /></ProfileFrame>
    {/if}
  {:else if chosen}
    {#if summary}<SpeciesPage {summary} {f7router} />{/if}
  {:else}
    <SpeciesList />
  {/if}
</Page>
