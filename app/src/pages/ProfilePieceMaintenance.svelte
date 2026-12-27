<script>
  // @ts-check
  // The maintenance of one piece (task 2026-11-18-274): the page; its content is components/PieceMaintenance.svelte. On a phone
  // (ent-piece-android, astuce-rappel-android) the bar has no title, the pencil that edits the piece and the ⋮ menu, and the
  // piece's type and name stand in large type under it. On iPad (task 2026-12-27-685, tablette-profil-entretien) the pane has no
  // bar: it draws the piece's name and « Modifier » itself.
  import { Page, Navbar, Link } from 'framework7-svelte';
  import PieceMaintenance from '../components/PieceMaintenance.svelte';
  import { loadInventory } from '../lib/inventory.svelte.js';
  import { t } from '../lib/i18n.js';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import Icon from '../components/Icon.svelte';
  import { gear, figuresOf, readPhoto } from '../lib/inventory.svelte.js';
  import { historyRows, exportHistory } from '../lib/maintenance-export.js';
  import { letterPaper } from '../lib/share.js';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { tValue } from '../lib/i18n.js';
  import { ipad } from '../lib/layout.svelte.js';

  /** @type {{ f7route: { params: Record<string, string> }, f7router: any }} */
  let { f7route, f7router } = $props();

  const id = f7route.params.id;
  const phone = $derived(!profileWide());
  const piece = $derived(gear.pieces.find((g) => g.id === id));
  const editPath = $derived(`/profile/gear/${id}/${piece?.type === 'computer' ? 'edit-computer' : 'edit'}`);

  function edit() {
    if (gear.readOnly) showSnackbar(t('gear.inventory.readOnlyRefused'));
    else f7router.navigate(editPath);
  }

  let exporting = false;
  /** « Exporter l’historique »: the PDF of the piece's maintenance history, as PieceHistory exports it. */
  async function exportPieceHistory() {
    if (exporting || !piece) return;
    exporting = true;
    try {
      const items = gear.maintenance.filter((m) => m.gearId === piece.id);
      await exportHistory(
        { name: piece.name, typeLabel: tValue('gear.inventory.type', piece.type, 'other'), note: piece.note, serial: piece.serial, purchasedOn: piece.purchasedOn, dives: figuresOf(piece).dives, next: '', rows: historyRows(items) },
        { letter: letterPaper(), readPhoto, desktop: false },
      );
    } catch (e) {
      console.error('Export the maintenance history', e);
      showSnackbar(t('maintenance.export.failed'));
    } finally {
      exporting = false;
    }
  }

  /** @param {MouseEvent} e */
  function more(e) {
    openPopupMenu(/** @type {HTMLElement} */ (e.currentTarget), [{ label: t('maintenance.export.button'), onclick: () => void exportPieceHistory() }], t('gear.piece.more'));
  }
</script>

<Page class="bc-piece-maintenance" onPageBeforeIn={loadInventory}>
  <Navbar title={phone ? '' : t('maintenance.piece.title')}>
    {#snippet left()}
      <Link back iconOnly>
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('maintenance.back')}</span>
      </Link>
    {/snippet}
    {#snippet right()}
      {#if phone && piece}
        {#if !piece.retired}
          <a href={editPath} class="link icon-only external bc-piece-maintenance--edit" role="button" onclick={(e) => (e.preventDefault(), edit())}>
            <Icon name="edit" /><span class="bc-sr-only">{t('gear.piece.edit')}</span>
          </a>
        {/if}
        <a href="#more" class="link icon-only external" role="button" aria-haspopup="menu" onclick={(e) => (e.preventDefault(), more(e))}>
          <Icon name="more" weight={4} /><span class="bc-sr-only">{t('gear.piece.more')}</span>
        </a>
      {/if}
    {/snippet}
  </Navbar>
  {#if profileWide()}
    <ProfileFrame section="maintenance" list="maintenance" selected={id} bar={ipad() ? 'none' : 'main'}><PieceMaintenance {id} {f7router} onedit={ipad() ? edit : undefined} /></ProfileFrame>
  {:else}
    <PieceMaintenance {id} {f7router} hero />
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
