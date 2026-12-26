<script>
  // @ts-check
  // The sheet of a piece (task 2026-11-17-267, docs/mockups-release/profil-piece-android.dc.html): the model's image
  // (a type icon until the catalogue of dive computer images exists, to-do #65), the type, the name, three
  // figures (dives, hours under water, deepest), the details, the last dive. ✎ Modifier and ⋮ (Partager la
  // fiche, Archiver, Supprimer) in the top bar. The firmware of a computer is read only: it is filled at each
  // download (« 91 · lu au téléchargement du 3 novembre 2026 »), and hidden for a computer never downloaded.
  import BackLink from '../components/BackLink.svelte';
  import { onMount } from 'svelte';
  import { Page, Navbar, Link } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import GearIcon from '../components/GearIcon.svelte';
  import DcTile from '../components/DcTile.svelte';
  import PieceHistory from '../components/PieceHistory.svelte';
  import RetirePieceDialog from '../components/RetirePieceDialog.svelte';
  import ReadOnlyNotice from '../components/ReadOnlyNotice.svelte';
  import PairLogbookDialog from '../components/PairLogbookDialog.svelte';
  import Md3Dialog from '../components/Md3Dialog.svelte';
  import { gear, loadInventory, change, figuresOf, computerFigures, suitFigures, computerDiveCounts, kitsOf, evaluations, readPhoto } from '../lib/inventory.svelte.js';
  import { computerPhotoModels } from '../lib/inventory.js';
  import { tagText } from '../lib/maintenance-text.js';
  import { hasReminders, suggestionsFor, ownLeadDays } from '../lib/maintenance.js';
  import MaintenanceRuleSheet from '../components/MaintenanceRuleSheet.svelte';
  import TipBubble from '../components/TipBubble.svelte';
  import { offerTip, featureUsed, onScreen } from '../lib/tips.svelte.js';
  import { settings } from '../lib/settings.svelte.js';
  import { afterReminderSaved } from '../lib/maintenance-notify.js';
  import { detailRows } from '../lib/gear-fields.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { formatDepth, formatDate, formatNumber, formatHours } from '../lib/format.js';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t, tValue } from '../lib/i18n.js';
  import { serviceTime, serviceText } from '../lib/service-time.js';
  import { historyRows, exportHistory } from '../lib/maintenance-export.js';
  import { letterPaper } from '../lib/share.js';
  import { desktopApp } from '../lib/layout.svelte.js';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';

  /** @type {{ f7route: { params: Record<string, string> }, f7router: any }} */
  let { f7route, f7router } = $props();

  const id = f7route.params.id;
  let loaded = $state(false);
  let confirmRetire = $state(false);
  let confirmForever = $state(false);
  let pairing = $state(false);
  /** The figures read from the logbook: a computer's dives, a suit's dives by its « Combinaison » texts. @type {{ dives: number, seconds: number, deepestMm: number, last: string }|null} */
  let tiedStats = $state(null);

  const piece = $derived(gear.pieces.find((g) => g.id === id));
  /** The piece's photo, when it has one. */
  let photoUrl = $state('');
  $effect(() => {
    const photoId = piece?.photoId;
    if (!photoId) photoUrl = '';
    else readPhoto(photoId).then((u) => (photoUrl = u));
  });
  /** The piece's reminders, for the « Entretien » row: the number overdue and the soonest tag. */
  const reminders = $derived(evaluations().filter((e) => e.item.gearId === id && e.active));
  const worst = $derived([...reminders].sort((a, b) => (a.sortDays ?? 9999) - (b.sortDays ?? 9999))[0]);

  // A piece with no reminder (task 2026-12-26-680, astuce-rappel-*): « Aucun rappel programmé », « Noter un entretien » and
  // « Ajouter un rappel », which opens the rule sheet with the type's first suggestion; the tip points to that button.
  /** @type {{ task: import('../lib/maintenance.js').Task, months: number|null, dives: number|null }|null} */
  let adding = $state(null);
  /** @type {HTMLElement|null} */
  let addReminderButton = $state(null);
  function addReminder() {
    if (gear.readOnly) return refused();
    const s = suggestionsFor(piece?.type ?? '', piece?.details ?? {})[0];
    adding = { task: s?.task ?? 'service', months: s ? (s.months ?? null) : 24, dives: s?.dives ?? null };
  }
  /** @param {{ months: number|null, dives: number|null, notifyDays: 14|30|60, warnInDive: boolean }} rule */
  async function saveReminder(rule) {
    const a = adding;
    adding = null;
    if (!a) return;
    try {
      await change((inv) => inv.saveMaintenance({ gearId: id, task: a.task, intervalMonths: rule.months, intervalDives: rule.dives, notifyDays: ownLeadDays(rule.notifyDays, settings.maintenanceLeadDays), warnInDive: rule.warnInDive }));
      featureUsed('reminder');
      showSnackbar(t('maintenance.ruleSheet.saved'));
      afterReminderSaved();
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'maintenance.ruleSheet.failed'));
    }
  }
  $effect(() => {
    // A diver who already set a reminder on any piece knows the feature.
    const button = addReminderButton;
    if (!button) return;
    const ready = !evaluations().some((e) => e.active);
    const timer = setTimeout(() => onScreen(button) && offerTip('reminder', 'piece', ready), 700);
    return () => clearTimeout(timer);
  });

  onMount(async () => {
    await loadInventory();
    loaded = true;
    await readFigures();
  });

  /** The figures of a computer (from its dives) and of a suit tied to the logbook's suit texts. */
  async function readFigures() {
    const g = gear.pieces.find((x) => x.id === id);
    if (g?.type === 'computer') {
      const counts = await computerDiveCounts();
      const found = await computerFigures(g);
      const fromRecords = figuresOf(g, counts);
      tiedStats = found ? { ...found, dives: Math.max(found.dives, fromRecords.dives) } : fromRecords;
    } else if (g?.suitNames?.length) {
      tiedStats = await suitFigures(g);
    }
  }
  const figures = $derived(piece ? (tiedStats ?? figuresOf(piece)) : { dives: 0, seconds: 0, deepestMm: 0, last: '' });
  const lastDive = $derived(figures.last ? logbook.dives.find((d) => d.date === figures.last) : undefined);
  // Years of service on a retired piece, from its purchase to its retirement (task 479).
  const serviceLine = $derived(piece?.retired ? serviceText(serviceTime(piece.purchasedOn, piece.retiredOn), t) : '');
  /** A dive computer has its own edit screen (task 2026-11-19-303). */
  const editPath = $derived(`/profile/gear/${id}/${piece?.type === 'computer' ? 'edit-computer' : 'edit'}`);
  const kitNames = $derived(piece ? kitsOf(piece.id).map((k) => k.name).join(', ') : '');

  /** The details, in the order of the mock-up; a row without a value is left out. */
  const details = $derived(
    piece
      ? [
          { label: t('gear.piece.brand'), value: piece.brand },
          { label: t('gear.piece.model'), value: piece.model },
          { label: t('gear.piece.serial'), value: piece.serial },
          // Read only, from the download; hidden when the computer was never downloaded.
          { label: t('gear.piece.firmware'), value: piece.firmware && piece.firmwareReadAt ? t('gear.piece.firmwareRead', { version: piece.firmware, date: formatDate(piece.firmwareReadAt) }) : '' },
          ...detailRows(piece.type, piece.details, { label: (key) => t(`gear.field.${key}`), option: (key, id) => t(`gear.fieldOption.${key}.${id}`), yes: t('gear.piece.yes'), date: formatDate }),
          { label: t('gear.piece.purchasedOn'), value: piece.purchasedOn ? formatDate(piece.purchasedOn) : '' },
          { label: t('gear.piece.inKits'), value: kitNames },
        ].filter((row) => row.value)
      : [],
  );

  /** The next maintenance of the piece in words, for the history's PDF: « 12 décembre 2026 ou dans 18 plongées ». */
  const nextText = $derived.by(() => {
    const e = worst;
    if (!e) return '';
    const date = e.dueDate ? formatDate(e.dueDate) : '';
    if (date && e.divesLeft != null) return t('maintenance.export.nextBoth', { date, n: e.divesLeft });
    if (date) return date;
    return e.divesLeft != null ? t('maintenance.export.nextDives', { n: e.divesLeft }) : '';
  });
  /** « Noter un entretien » from the history: the note dialog of the reminder the sheet's line shows, else a plain service. */
  const notePath = $derived(`/profile/gear/${id}/maintenance/note${worst ? `?item=${worst.item.id}` : ''}`);
  function noteService() {
    if (gear.readOnly) refused();
    else f7router.navigate(notePath);
  }

  function refused() {
    showSnackbar(t('gear.inventory.readOnlyRefused'));
  }

  /** « Retirer de l'équipement » (task 2026-11-19-308): history and dives stay. @param {'sold'|'lost'|'worn'|'other'|undefined} reason */
  async function retire(reason) {
    confirmRetire = false;
    try {
      await change((inv) => inv.retireGear(id, reason));
      showSnackbar(t('gear.retire.done'));
    } catch {
      refused();
    }
  }

  async function restore() {
    try {
      await change((inv) => inv.restoreGear(id));
      showSnackbar(t('gear.retire.restored'));
    } catch {
      refused();
    }
  }

  let exporting = $state(false);

  /** « Exporter l’historique » of a retired piece: the PDF of its maintenance history, as PieceHistory exports it (task 479). */
  async function exportPieceHistory() {
    if (exporting || !piece) return;
    exporting = true;
    try {
      const items = gear.maintenance.filter((m) => m.gearId === piece.id);
      await exportHistory(
        { name: piece.name, typeLabel: tValue('gear.inventory.type', piece.type, 'other'), note: piece.note, serial: piece.serial, purchasedOn: piece.purchasedOn, dives: figures.dives, next: '', rows: historyRows(items) },
        { letter: letterPaper(), readPhoto, desktop: desktopApp },
      );
    } catch (e) {
      console.error('Export the maintenance history', e);
      showSnackbar(t('maintenance.export.failed'));
    } finally {
      exporting = false;
    }
  }

  /** Deletes the piece and its inventory associations; the dives stay in the logbook. */
  async function removeForGood() {
    confirmForever = false;
    if (!piece) return;
    try {
      await change((inv) => inv.deleteGear(id));
      showSnackbar(t('gear.piece.deleted'));
      // One page to undo: back to where the piece was opened from (the list, a dive's detail…). A forced back to the
      // URL of the previous page left Framework7's history ending on the deleted piece (error report of 26 Nov 2026).
      if (f7router.history.length > 1) f7router.back();
      else f7router.navigate('/profile/gear/', { reloadCurrent: true });
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'gear.inventory.saveFailed'));
    }
  }

  /** « Dupliquer » (Christian, 30 November 2026: every piece has it): the copy opens in its form, ready to be changed. */
  async function duplicate() {
    if (!piece) return;
    try {
      const copy = await change((inv) => inv.duplicateGear(/** @type {{ id: string }} */ (piece).id));
      showSnackbar(t('gear.piece.duplicated'));
      f7router.navigate(`/profile/gear/${copy.id}/${copy.type === 'computer' ? 'edit-computer' : 'edit'}`);
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'gear.inventory.saveFailed'));
    }
  }

  /** @param {MouseEvent} e */
  function more(e) {
    if (!piece) return;
    const retired = piece.retired;
    openPopupMenu(
      /** @type {HTMLElement} */ (e.currentTarget),
      [
        { label: t('gear.piece.duplicate'), onclick: () => (gear.readOnly ? refused() : duplicate()) },
        ...(!retired && ((piece.type === 'computer' && !piece.computerModel) || piece.type === 'suit') ? [{ label: t(piece.type === 'suit' ? 'gear.pair.menuSuit' : 'gear.pair.menu'), onclick: () => (gear.readOnly ? refused() : (pairing = true)) }] : []),
        retired
          ? { label: t('gear.retire.restore'), onclick: () => (gear.readOnly ? refused() : restore()) }
          : { label: t('gear.retire.button'), onclick: () => (gear.readOnly ? refused() : (confirmRetire = true)) },
        { label: t('gear.piece.delete'), onclick: () => (gear.readOnly ? refused() : (confirmForever = true)), danger: true },
      ],
      t('gear.piece.more'),
    );
  }
</script>

{#snippet genericIcon()}
  <GearIcon type="computer" size={72} />
{/snippet}

{#snippet body()}

  <ReadOnlyNotice />

  {#if piece}
    <div class="bc-piece-page--image" role="img" aria-label={t('gear.piece.image')}>
      {#if piece.type === 'computer'}<DcTile model={computerPhotoModels(piece)} size={150} radius={16} photo={photoUrl} fallback={genericIcon} />{:else if photoUrl}<img class="bc-piece-page--photo" src={photoUrl} alt="" />{:else}<GearIcon type={piece.type} name={piece.name} size={72} {piece} />{/if}
    </div>
    <p class="bc-piece-page--type">{tValue('gear.inventory.type', piece.type, 'other')}</p>
    <h2 class="bc-piece-page--name">{piece.name}</h2>
    {#if piece.retired}
      <!-- A retired piece (profil-piece-retiree-android, android-tablette-profil-piece-retiree-paysage, bureau-profil-piece-retiree;
           task 479): a grey card with the archive icon, when, the years of service and why, then « Remettre en service » and
           « Exporter l’historique » side by side; no pencil. -->
      <div class="bc-piece-page--retired-card">
        <div class="bc-piece-page--retired-head">
          <svg class="bc-piece-page--retired-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5"></rect><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"></path><path d="M10 13h4"></path></svg>
          <span class="bc-piece-page--retired-texts">
            <span class="bc-piece-page--retired">{piece.retiredOn ? t('gear.retire.retiredOn', { date: formatDate(piece.retiredOn) }) : t('gear.retire.retired')}</span>
            {#if serviceLine}<span class="bc-piece-page--service"><b>{serviceLine}</b>, {t('gear.retire.serviceSince', { date: formatDate(piece.purchasedOn) })}</span>{/if}
            <span class="bc-piece-page--retired-line">{[piece.retiredReason ? tValue('gear.retire.reasonLine', piece.retiredReason, 'other') : '', t('gear.retire.noReminders')].filter(Boolean).join('. ')}</span>
          </span>
        </div>
        <div class="bc-piece-page--retired-buttons">
          <button type="button" class="bc-piece-page--filled" disabled={gear.readOnly} onclick={restore}>{t('gear.retire.restore')}</button>
          <button type="button" class="bc-piece-page--outlined" disabled={exporting} onclick={exportPieceHistory}>{t('maintenance.export.button')}</button>
        </div>
      </div>
    {/if}

    <div class="bc-piece-page--figures">
      <span class="bc-piece-page--figure"><span class="bc-piece-page--value">{formatNumber(figures.dives, 0)}</span><span class="bc-piece-page--legend">{t('gear.piece.dives')}</span></span>
      <span class="bc-piece-page--figure"><span class="bc-piece-page--value">{figures.seconds ? formatHours(figures.seconds) : '–'}</span><span class="bc-piece-page--legend">{t('gear.piece.hours')}</span></span>
      <span class="bc-piece-page--figure"><span class="bc-piece-page--value">{figures.deepestMm ? formatDepth(figures.deepestMm, logbook.prefs) : '–'}</span><span class="bc-piece-page--legend">{t('gear.piece.deepest')}</span></span>
    </div>

    <!-- With no reminder, the phone keeps this row to its maintenance page, where the card with « Ajouter un rappel » and its tip
         stand (astuce-rappel-android); a tablet and a desktop show the card here (android-tablette-astuce-rappel-paysage,
         bureau-astuce-rappel), its head opening the same page. -->
    {#if !piece.retired && hasReminders(piece.type, piece.details) && (worst || !profileWide())}
    <a href={`/profile/gear/${id}/maintenance`} class="bc-piece-page--maintenance" aria-label={t('maintenance.piece.openAria', { name: piece.name })}>
      <Icon name="clock" size={22} />
      <span class="bc-piece-page--maintenance-texts">
        <span class="bc-piece-page--maintenance-title">{t('maintenance.piece.title')}</span>
        <span class="bc-piece-page--maintenance-line" class:bc-piece-page--late={worst?.status === 'overdue'}>{worst ? tagText(worst) : t('maintenance.piece.noRuleLine')}</span>
      </span>
      <Icon name="chevron" size={20} />
    </a>
    {/if}

    {#if details.length}
      <h3 class="bc-piece-page--title">{t('gear.piece.details')}</h3>
      <dl class="bc-piece-page--details">
        {#each details as row (row.label)}
          <div class="bc-piece-page--detail"><dt>{row.label}</dt><dd>{row.value}</dd></div>
        {/each}
      </dl>
    {/if}

    {#if !piece.retired && hasReminders(piece.type, piece.details) && !worst && profileWide()}
      <h3 class="bc-piece-page--title">{t('maintenance.piece.title')}</h3>
      <section class="bc-piece-page--reminder" aria-label={t('maintenance.piece.title')}>
        <a href={`/profile/gear/${id}/maintenance`} class="bc-piece-page--reminder-head bc-piece-page--reminder-open" aria-label={t('maintenance.piece.openAria', { name: piece.name })}>
          <span class="bc-piece-page--reminder-tile"><svg class="bc-piece-page--reminder-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.19 8.17 L20.06 7.28 L19.78 6.48 L17.33 8.93 L15.07 6.67 L17.52 4.22 L16.39 3.87 L15.15 3.82 L13.94 4.11 L12.95 4.64 L12.35 5.15 L11.84 5.75 L11.44 6.43 L11.14 7.28 L11.01 8.06 L11.02 8.85 L11.17 9.63 L11.49 10.46 L4.08 17.88 L3.86 18.25 L3.76 18.66 L3.81 19.22 L3.99 19.61 L4.39 20.01 L4.92 20.22 L5.48 20.22 L6.12 19.92 L13.54 12.51 L14.70 12.91 L15.94 12.99 L17.15 12.73 L18.25 12.16 L19.08 11.40 L19.71 10.47 L20.09 9.41Z"></path></svg></span>
          <span class="bc-piece-page--maintenance-texts">
            <span class="bc-piece-page--reminder-title">{t('maintenance.piece.title')}</span>
            <span class="bc-piece-page--maintenance-line">{t('maintenance.piece.noReminder')}</span>
          </span>
        </a>
        <div class="bc-piece-page--reminder-buttons">
          <button type="button" class="bc-piece-page--filled" disabled={gear.readOnly} onclick={noteService}><Icon name="plus" size={18} />{t('maintenance.piece.note')}</button>
          <button type="button" class="bc-piece-page--outlined" disabled={gear.readOnly} bind:this={addReminderButton} onclick={addReminder}>{t('maintenance.piece.addReminder')}</button>
        </div>
      </section>
      <!-- The arrow 85 px into the bubble on a desktop, 184 px on a tablet (bureau-astuce-rappel, android-tablette-astuce-rappel-paysage). -->
      <TipBubble id="reminder" anchor={addReminderButton} text={t('tips.reminder')} arrowAt={desktopApp ? 85 : 184} />
    {/if}

    {#if hasReminders(piece.type, piece.details)}
      <PieceHistory {piece} dives={figures.dives} next={nextText} noteHref={notePath} onnote={noteService} />
    {/if}

    <p class="bc-piece-page--last">
      {#if lastDive}
        {lastDive.site ? t('gear.piece.lastDive', { date: formatDate(lastDive.date), site: lastDive.site }) : t('gear.piece.lastDiveNoSite', { date: formatDate(lastDive.date) })}
      {:else if figures.last}
        {t('gear.piece.lastDiveNoSite', { date: formatDate(figures.last) })}
      {:else}
        {t('gear.piece.noDive')}
      {/if}
    </p>

    {#if piece.retired}
      <button type="button" class="bc-piece-page--forever" disabled={gear.readOnly} onclick={() => (confirmForever = true)}>{t('gear.forever.button')}</button>
    {/if}
  {:else if loaded}
    <p class="bc-piece-page--last">{t('gear.inventory.noResults')}</p>
  {/if}
{/snippet}

<Page class="bc-piece-page">
  <Navbar>
    {#snippet left()}
      <BackLink label={t('gear.profile.equipment')} name={t('gear.piece.back')} />
    {/snippet}
    {#snippet right()}
      {#if piece && !piece.retired}
        <a
          href={editPath}
          class="link icon-only external"
          role="button"
          onclick={(e) => {
            if (gear.readOnly) {
              e.preventDefault();
              refused();
            } else {
              e.preventDefault();
              f7router.navigate(editPath);
            }
          }}
        >
          <Icon name="edit" /><span class="bc-sr-only">{t('gear.piece.edit')}</span>
        </a>
      {/if}
      <!-- Every piece, retired too, has the ⋮ menu with « Dupliquer » (Christian, 30 November 2026). -->
      {#if piece}
        <a href="#more" class="link icon-only external" role="button" aria-haspopup="menu" onclick={(e) => (e.preventDefault(), more(e))}>
          <Icon name="more" weight={4} /><span class="bc-sr-only">{t('gear.piece.more')}</span>
        </a>
      {/if}
    {/snippet}
  </Navbar>
  {#if profileWide()}
    <ProfileFrame section="gear" list="gear" selected={id}>{@render body()}</ProfileFrame>
  {:else}
    {@render body()}
  {/if}
</Page>

<MaintenanceRuleSheet
  opened={!!adding}
  name={piece?.name ?? ''}
  initial={{ months: adding?.months ?? null, dives: adding?.dives ?? null, notifyDays: settings.maintenanceLeadDays, warnInDive: true }}
  removable={false}
  onclose={() => (adding = null)}
  onsave={saveReminder}
  onremove={() => (adding = null)}
/>

{#if confirmRetire && piece}
  <RetirePieceDialog name={piece.name} computer={piece.type === 'computer'} oncancel={() => (confirmRetire = false)} onconfirm={retire} />
{/if}
{#if pairing && piece}
  <PairLogbookDialog {piece} onclose={() => ((pairing = false), readFigures())} />
{/if}
{#if confirmForever && piece}
  <Md3Dialog class="bc-piece-forever" title={t('gear.forever.title')} text={t('gear.forever.text', { name: piece.name })} role="alertdialog" oncancel={() => (confirmForever = false)}>
    <span></span>
    {#snippet actions()}
      <button type="button" onclick={() => (confirmForever = false)}>{t('gear.retire.cancel')}</button>
      <button type="button" class="bc-piece-page--forever-confirm" onclick={removeForGood}>{t('gear.forever.confirm')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    /* Fluid layout: the content keeps a readable width on a tablet. */
    :global(.bc-piece-page .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    .bc-piece-page--photo {
      width: 100%;
      height: 100%;
      border-radius: 20px;
      /* Shown whole, whatever the proportions of the photo (task 253). */
      object-fit: contain;
      /* The diver's own photo sits on the pale blue of its tile, around it where the proportions leave room (Christian,
         30 November 2026); only the catalog's product photos keep their white ground (--bc-photo-ground). */
      background: transparent;
    }

    .bc-piece-page--maintenance {
      margin: 12px 16px 0;
      min-height: 56px;
      padding: 8px 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-surface);
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-piece-page--maintenance-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-page--maintenance-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-piece-page--maintenance-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-page--late {
      color: var(--bc-alarm);
    }

    .bc-piece-page--image {
      overflow: hidden;
      margin: 8px 16px 0;
      height: 160px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-release-tile);
      color: var(--bc-text);
    }

    .bc-piece-page--type {
      margin: 16px 20px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* The retired piece's card (profil-piece-retiree-android and its tablet and desktop versions). */
    .bc-piece-page--retired-card {
      margin: 12px 16px 0;
      padding: 16px;
      border-radius: 20px;
      background: var(--bc-chip-fill);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .bc-piece-page--retired-head {
      display: flex;
      gap: 12px;
      align-items: center;
    }

    .bc-piece-page--retired-icon {
      flex: none;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-piece-page--retired-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-page--retired {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-piece-page--service {
      margin-top: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text);
    }

    .bc-piece-page--retired-line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* The two buttons share the card's width. */
    .bc-piece-page--retired-buttons {
      display: flex;
      gap: 8px;

      & button {
        flex: 1;
        min-width: 0;
        justify-content: center;
        padding: 0 12px;
      }
    }

    /* No reminder yet (astuce-rappel-android): a white card, its tile and two lines, then the two buttons. */
    .bc-piece-page--reminder-icon {
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-piece-page--reminder {
      margin: 0 16px;
      padding: 16px;
      border-radius: 20px;
      background: var(--bc-surface);
    }

    .bc-piece-page--reminder-head {
      display: flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }

    .bc-piece-page--reminder-tile {
      width: 40px;
      height: 40px;
      flex: none;
      border-radius: 14px;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-piece-page--reminder-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-piece-page--reminder-buttons {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      & button {
        padding: 0 16px;
        gap: 6px;
      }

      & .bc-piece-page--filled {
        padding-left: 12px;
      }
    }

    .bc-piece-page--filled,
    .bc-piece-page--outlined {
      width: auto;
      height: 40px;
      border-radius: 20px;
      display: inline-flex;
      align-items: center;
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-piece-page--outlined {
      border: 1px solid var(--bc-outline);
      background: transparent;
      color: var(--bc-text);
      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-piece-page--filled {
      border: none;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      &:disabled {
        opacity: 0.38;
      }
    }

    /* Only from a retired piece, at the bottom: red text, no fill. */
    .bc-piece-page--forever {
      width: auto;
      margin: 0 12px 32px;
      height: 48px;
      padding: 0 16px;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-alarm);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    :global(.bc-md3-dialog--actions button.bc-piece-page--forever-confirm) {
      color: var(--bc-alarm);
    }

    .bc-piece-page--name {
      margin: 0 20px;
      font-size: 24px;
      line-height: 30px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .bc-piece-page--figures {
      margin: 16px 16px 0;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }

    .bc-piece-page--figure {
      padding: 12px 8px;
      border-radius: 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      background: var(--bc-surface);
      text-align: center;
    }

    .bc-piece-page--value {
      font-size: 20px;
      line-height: 26px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .bc-piece-page--legend {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-piece-page--title {
      margin: 24px 20px 8px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
    }

    .bc-piece-page--details {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-piece-page--detail {
      padding: 12px 16px;
      display: flex;
      justify-content: space-between;
      gap: 16px;

      & + & {
        border-top: 1px solid var(--bc-separator);
      }

      dt {
        flex: none;
        font-size: 14px;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        min-width: 0;
        font-size: 15px;
        text-align: end;
        overflow-wrap: anywhere;
      }
    }

    .bc-piece-page--last {
      margin: 16px 20px 32px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
