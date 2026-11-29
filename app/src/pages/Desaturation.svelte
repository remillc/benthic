<script>
  // @ts-check
  // Desaturation on a phone (docs/ui-specification.md, section 1, "Tools"; docs/mockups/outils-desaturation-android.dc.html):
  // a page with its navigation bar; the body is components/DesaturationPanel.svelte, which a tablet's Outils shows in its
  // right pane.
  import { Page, Navbar, Link } from 'framework7-svelte';
  import DesaturationPanel from '../components/DesaturationPanel.svelte';
  import { t } from '../lib/i18n.js';
</script>

<Page class="bc-desaturation">
  <Navbar title={t('desaturation.title')}>
    {#snippet left()}
      <Link back iconOnly>
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('common.back')}</span>
      </Link>
    {/snippet}
  </Navbar>

  <DesaturationPanel />
</Page>
