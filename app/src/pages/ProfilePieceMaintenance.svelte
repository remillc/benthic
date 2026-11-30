<script>
  // @ts-check
  // The maintenance of one piece (task 2026-11-18-274): the page; its content is components/PieceMaintenance.svelte.
  import { Page, Navbar, Link } from 'framework7-svelte';
  import PieceMaintenance from '../components/PieceMaintenance.svelte';
  import { loadInventory } from '../lib/inventory.svelte.js';
  import { t } from '../lib/i18n.js';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';

  /** @type {{ f7route: { params: Record<string, string> }, f7router: any }} */
  let { f7route, f7router } = $props();

  const id = f7route.params.id;
</script>

<Page class="bc-piece-maintenance" onPageBeforeIn={loadInventory}>
  <Navbar title={t('maintenance.piece.title')}>
    {#snippet left()}
      <Link back iconOnly>
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('maintenance.back')}</span>
      </Link>
    {/snippet}
  </Navbar>
  {#if profileWide()}
    <ProfileFrame section="maintenance" list="maintenance" selected={id}><PieceMaintenance {id} {f7router} /></ProfileFrame>
  {:else}
    <PieceMaintenance {id} {f7router} />
  {/if}
</Page>

<style>
  @layer bc.components {
    /* Fluid layout: the content keeps a readable width on a tablet. */
    :global(.bc-piece-maintenance .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }
  }
</style>
