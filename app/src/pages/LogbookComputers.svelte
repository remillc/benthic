<script>
  // @ts-check
  // "Ordinateurs du carnet" (reglages-ordinateurs-android.dc.html; spec, "Settings, logbook dive computers"): the
  // computers the dives come from. The list itself is components/LogbookComputersList.svelte.
  import { Page, Navbar } from 'framework7-svelte';
  import BackLink from '../components/BackLink.svelte';
  import LogbookComputersList from '../components/LogbookComputersList.svelte';
  import { t } from '../lib/i18n.js';
</script>

<Page class="bc-logbook-computers">
  <Navbar class="bc-flat-bar" title={t('settings.logbookComputers.title')}>
    {#snippet left()}
      <BackLink label={t('settings.sections.download')} name={t('detail.back')} />
    {/snippet}
  </Navbar>
  <LogbookComputersList />
</Page>
