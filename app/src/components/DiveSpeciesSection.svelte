<script>
  // @ts-check
  // « Faune et flore » of a dive (task 2026-12-22-653, Benthic+; android-tablette-detail-onglet-notes-faune-paysage): after « Photos
  // et vidéos », a card with the leaf, its title and « Ajouter », then a grid of cards, one per species seen (task 2026-12-26-682):
  // its picture across the card (a camera badge when the photo is the diver's own), the common name, the scientific name in italics
  // (or « Ajoutée par vous ») and the note on two lines at most. As many 150 px columns as the width holds. A card opens
  // « Observation »; « Ajouter » opens « Ajouter une espèce », whose last row opens « Nouvelle espèce ». Dialogs on a tablet and a
  // computer. The free version and the demo logbook never get this component (pages/DiveDetail.svelte).
  // Task 2026-12-24-673 (replaces point 2 of 670): a result opens « Espèce », the species' page, over « Ajouter une espèce », which stays
  // mounted under it, hidden, so that its ← returns to the same query and scroll position; « + Ajouter à la plongée » adds the
  // observation with the notes and photo entered there, closes the search and returns to the dive. « Observation » (opened from the
  // dive's list) has no « Enregistrer »: a changed photo is saved at once, the notes as they are typed (a short pause) and when it
  // closes, whatever closes it (✕, Escape, the system Back, the scrim, the page leaving).
  import { onDestroy } from 'svelte';
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesDialog from './SpeciesDialog.svelte';
  import SpeciesAddBody from './SpeciesAddBody.svelte';
  import SpeciesNewBody from './SpeciesNewBody.svelte';
  import SpeciesObservationBody from './SpeciesObservationBody.svelte';
  import SpeciesPreviewBody from './SpeciesPreviewBody.svelte';
  import { t } from '../lib/i18n.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import { speciesLook } from '../lib/species-look.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { addObservation, addOwnSpecies, changeObservation, ensureSpecies, removeObservation, speciesState } from '../lib/species.svelte.js';
  import { diveObservations, isOwnSpecies } from '../lib/species.js';

  /** `siteCoordinates`: the dive site's position, which orders « Ajouter une espèce » (the species living there first). */
  /** @type {{ diveId: string, readOnly?: boolean, siteCoordinates?: { latUdeg: number, lonUdeg: number }|null }} */
  let { diveId, readOnly = false, siteCoordinates = null } = $props();

  ensureSpecies();

  const list = $derived(diveObservations(speciesState.observations, diveId));
  /** iPad (tablette-plongee-notes-faune): an iOS grouped section, its uppercase header with « Ajouter », then the rows. */
  const look = $derived(speciesLook());
  const iosPad = $derived(look === 'ios-pad');

  /** @type {'add'|'new'|null} */
  let dialog = $state(null);
  /** The observation open in « Observation ». @type {import('../lib/species.js').Observation|null} */
  let open = $state(null);
  let busy = $state(false);
  /** The result open in « Espèce », over the results. @type {import('../lib/species.js').ResultRow|null} */
  let preview = $state(null);
  let previewNotes = $state('');
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let previewPhoto = $state(null);
  /** Phones and iOS: « + Ajouter »; tablets and computers: « + Ajouter à la plongée ». */
  const addLabel = $derived(layout.phone || ios ? t('species.add') : t('species.addToDive'));

  // « Nouvelle espèce »
  let newName = $state('');
  let newSci = $state('');
  let newNotes = $state('');
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let newPhoto = $state(null);
  /** @type {string|null} */
  let newDrawing = $state(null);

  // « Observation »
  let obsNotes = $state('');
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let obsPhoto = $state(null);

  /** What « Observation » last wrote (or read): a change is written only when it differs. */
  let savedNotes = '';
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let savedPhoto = null;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let notesTimer = null;

  /** @param {import('../lib/species.js').Observation} o */
  function openObservation(o) {
    open = o;
    obsNotes = o.notes ?? '';
    obsPhoto = o.ownPhoto ?? null;
    savedNotes = obsNotes.trim();
    savedPhoto = obsPhoto;
  }

  /** Writes the open observation's changes, if any (the notes trimmed, as the file keeps them). */
  function flushObservation() {
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = null;
    const o = open;
    if (!o) return;
    /** @type {{ notes?: string, ownPhoto?: import('../lib/species.js').OwnPhoto|null }} */
    const changes = {};
    if (obsNotes.trim() !== savedNotes) changes.notes = obsNotes;
    if (obsPhoto?.hash !== savedPhoto?.hash) changes.ownPhoto = obsPhoto;
    if (!Object.keys(changes).length) return;
    savedNotes = obsNotes.trim();
    savedPhoto = obsPhoto;
    changeObservation(o.id, changes).catch((e) => {
      console.error('Faune et flore', e);
      showSnackbar(t('species.saveFailed'));
    });
  }

  // The notes are written after a short pause in the typing; the photo at once.
  $effect(() => {
    if (!open) return;
    const notes = obsNotes;
    if (notes.trim() === savedNotes) return;
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = setTimeout(flushObservation, 700);
  });
  $effect(() => {
    if (open && obsPhoto?.hash !== savedPhoto?.hash) flushObservation();
  });
  onDestroy(flushObservation);

  /** @param {() => Promise<void>} work */
  async function run(work) {
    busy = true;
    try {
      await work();
    } catch (e) {
      console.error('Faune et flore', e);
      showSnackbar(t('species.saveFailed'));
    } finally {
      busy = false;
    }
  }

  /** A result opens its page; nothing is added yet. @param {import('../lib/species.js').ResultRow} row */
  function picked(row) {
    preview = row;
    previewNotes = '';
    previewPhoto = null;
  }

  /** « Ajouter à la plongée »: the observation, with the notes and photo of the page; the search closes, back to the dive. */
  function addPreview() {
    const row = preview;
    if (!row) return;
    run(async () => {
      await addObservation({ diveId, species: row.species, own: row.own, notes: previewNotes, ownPhoto: previewPhoto });
      preview = null;
      dialog = null;
    });
  }

  /** « Observation » closes, its changes written. */
  function closeObservation() {
    flushObservation();
    open = null;
  }

  /** @param {string} text */
  function ownStarted(text) {
    newName = text;
    newSci = '';
    newNotes = '';
    newPhoto = null;
    newDrawing = null;
    dialog = 'new';
  }

  function saveNew() {
    if (!newName.trim()) return;
    run(async () => {
      await addOwnSpecies({ diveId, name: newName, scientificName: newSci, notes: newNotes, photo: newPhoto, drawing: newPhoto ? null : newDrawing });
      dialog = null;
    });
  }

  function removeOpen() {
    const o = open;
    if (!o) return;
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = null;
    run(async () => {
      await removeObservation(o.id);
      open = null;
      showSnackbar(t('species.removed'));
    });
  }
</script>

<section class="bc-dive-species" class:bc-dive-species--ios-pad={iosPad} class:bc-dive-species--ios-phone={look === 'ios-phone'} class:bc-dive-species--desk={desktopApp} aria-labelledby="bc-dive-species-title-{diveId}">
  <div class="bc-dive-species--head">
    {#if iosPad}
      <h3 class="bc-dive-species--title" id="bc-dive-species-title-{diveId}"><Icon name="leaf" size={15} weight={2.2} />{t('species.section')}</h3>
    {:else}
      <span class="bc-dive-species--icon" aria-hidden="true"><Icon name="leaf" size={22} weight={1.8} /></span>
      <h3 class="bc-dive-species--title" id="bc-dive-species-title-{diveId}">{t('species.section')}</h3>
    {/if}
    {#if !readOnly}
      <button type="button" class="bc-dive-species--add" aria-label={t('species.addLabel')} onclick={() => (dialog = 'add')}>{#if !iosPad}<Icon name="plus" size={20} weight={2} />{/if}{t('species.add')}</button>
    {/if}
  </div>
  {#if list.length}
    <div class="bc-dive-species--list">
      {#each list as o (o.id)}
        <button type="button" class="bc-dive-species--card" disabled={readOnly} onclick={() => openObservation(o)}>
          <SpeciesThumb speciesId={o.speciesId} photo={o.photo ?? null} own={o.ownPhoto ?? null} drawing={o.drawing ?? null} size={150} height={112} radius={0} stretch drawn={52} class="bc-dive-species--image" />
          <span class="bc-dive-species--texts">
            <span class="bc-dive-species--name">{o.name}<SpeciesNameTag source={o.nameSource} /></span>
            {#if o.scientificName}<span class="bc-dive-species--sci">{o.scientificName}</span>
            {:else if isOwnSpecies(o.speciesId)}<span class="bc-dive-species--sci">{t('species.addedByYou')}</span>{/if}
            {#if o.notes}<span class="bc-dive-species--note">{o.notes}</span>{/if}
          </span>
        </button>
      {/each}
    </div>
  {/if}
</section>

{#if dialog === 'add'}
  <SpeciesDialog title={t('species.addTitle')} hidden={!!preview} lead="chevron" onclose={() => (dialog = null)}>
    <SpeciesAddBody {busy} near={siteCoordinates} onpick={picked} onown={ownStarted} />
  </SpeciesDialog>
{:else if dialog === 'new'}
  <SpeciesDialog title={t('species.newTitle')} onclose={() => (dialog = null)} onaction={saveNew} actionLabel={t('species.add')} actionPlus actionDisabled={busy || !newName.trim()}>
    <SpeciesNewBody {diveId} bind:name={newName} bind:scientificName={newSci} bind:notes={newNotes} bind:photo={newPhoto} bind:drawing={newDrawing} />
  </SpeciesDialog>
{/if}

{#if preview && dialog === 'add'}
  <SpeciesDialog title={t('species.speciesTitle')} width={620} onclose={() => { preview = null; dialog = null; }} onback={() => (preview = null)} backLabel={t('species.backToResults')} iosBackLabel={t('species.resultsShort')} iosActionLabel={t('species.add')} onaction={addPreview} actionLabel={addLabel} actionPlus actionDisabled={busy}>
    <SpeciesPreviewBody row={preview} {diveId} near={siteCoordinates} bind:notes={previewNotes} bind:ownPhoto={previewPhoto} />
  </SpeciesDialog>
{/if}

{#if open}
  <SpeciesDialog title={t('species.observation')} width={620} done onclose={closeObservation}>
    <SpeciesObservationBody observation={open} near={siteCoordinates} bind:notes={obsNotes} bind:ownPhoto={obsPhoto} onremove={removeOpen} {busy} />
  </SpeciesDialog>
{/if}

<style>
  @layer bc.components {
    .bc-dive-species {
      margin: 12px 16px 0;
      padding: 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      color: var(--bc-text);
    }

    .bc-dive-species--head {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
    }

    .bc-dive-species--icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-species-icon-circle);
      color: var(--bc-species-accent);
    }

    .bc-dive-species--title {
      flex: 1;
      margin: 0;
      font-family: inherit;
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
    }

    .bc-dive-species--add {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    /* The cards (task 2026-12-26-682; detail3-android-notes, detail3-ios-notes, bureau-carnet-onglet-notes-faune): as many
       150 px columns as the width holds, 12 px apart. */
    .bc-dive-species--list {
      margin-top: 12px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 12px;
    }

    .bc-dive-species--card {
      min-width: 0;
      width: auto;
      height: auto;
      padding: 0;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      border: none;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bc-species-card);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:disabled {
        opacity: 1;
        cursor: default;
      }

      /* The diver's own photo: a 22 px badge, 6 px from the corner. */
      & :global(.bc-species-thumb--badge) {
        right: 6px;
        bottom: 6px;
        width: 22px;
        height: 22px;
        border-radius: 11px;
      }
    }

    .bc-dive-species--texts {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 8px 10px 10px;
      overflow-wrap: anywhere;
    }

    .bc-dive-species--name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
    }

    .bc-dive-species--sci {
      font-size: 13px;
      line-height: 18px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-dive-species--note {
      margin-top: 4px;
      font-size: 13px;
      line-height: 18px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    /* iPhone (detail3-ios-notes): the name 16 px medium. */
    .bc-dive-species--ios-phone {
      & .bc-dive-species--name {
        font-size: 16px;
        line-height: 22px;
        font-weight: 500;
      }

      & .bc-dive-species--note {
        margin-top: 3px;
      }
    }

    /* The computer (bureau-carnet-onglet-notes-faune). */
    .bc-dive-species--desk {
      & .bc-dive-species--name {
        font-weight: 500;
      }

      & .bc-dive-species--note {
        margin-top: 0;
        font-size: 14px;
        line-height: 20px;
      }
    }

    /* ---- iPad (tablette-plongee-notes-faune): an iOS grouped section ---- */
    .bc-dive-species--ios-pad {
      margin: 28px 16px 0;
      padding: 0;
      border-radius: 0;
      background: transparent;

      & .bc-dive-species--head {
        min-height: 18px;
        margin: 0 16px 8px;
        gap: 6px;
      }

      & .bc-dive-species--title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 600;
        color: var(--bc-species-accent);
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      & .bc-dive-species--add {
        height: 18px;
        padding: 0;
        border-radius: 0;
        font-size: 15px;
        line-height: 18px;
        font-weight: 400;
      }

      /* The cards white on the grey page, as the grouped lists. */
      & .bc-dive-species--list {
        margin-top: 0;
      }

      & .bc-dive-species--card {
        background: var(--bc-surface);
      }

      & .bc-dive-species--name {
        font-size: 17px;
        line-height: 22px;
        font-weight: 400;
      }

      & .bc-dive-species--sci {
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-dive-species--note {
        margin-top: 0;
        font-size: 15px;
        line-height: 20px;
      }
    }
  }
</style>
