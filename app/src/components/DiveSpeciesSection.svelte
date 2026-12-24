<script>
  // @ts-check
  // « Faune et flore » of a dive (task 2026-12-22-653, Benthic+; android-tablette-detail-onglet-notes-faune-paysage): after « Photos
  // et vidéos », a card with the leaf, its title and « Ajouter », then each species seen: its picture (a camera badge when the photo
  // is the diver's own), the common name, the scientific name in italics (or « Ajoutée par vous ») and the note. A row opens
  // « Observation »; « Ajouter » opens « Ajouter une espèce », whose last row opens « Nouvelle espèce ». Dialogs on a tablet and a
  // computer. The free version and the demo logbook never get this component (pages/DiveDetail.svelte).
  // An observation opened from the results (task 2026-12-24-670) keeps « Ajouter une espèce » mounted under it, hidden, and gets a
  // ← back to it: the same query and scroll position. Opened from the dive's list, it has no ←.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesDialog from './SpeciesDialog.svelte';
  import SpeciesAddBody from './SpeciesAddBody.svelte';
  import SpeciesNewBody from './SpeciesNewBody.svelte';
  import SpeciesObservationBody from './SpeciesObservationBody.svelte';
  import { t } from '../lib/i18n.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { addObservation, addOwnSpecies, changeObservation, ensureSpecies, removeObservation, speciesState } from '../lib/species.svelte.js';
  import { diveObservations, isOwnSpecies } from '../lib/species.js';

  /** @type {{ diveId: string, readOnly?: boolean }} */
  let { diveId, readOnly = false } = $props();

  ensureSpecies();

  const list = $derived(diveObservations(speciesState.observations, diveId));

  /** @type {'add'|'new'|null} */
  let dialog = $state(null);
  /** The observation open in « Observation ». @type {import('../lib/species.js').Observation|null} */
  let open = $state(null);
  let busy = $state(false);
  /** « Observation » was opened from the search results, which wait under it. */
  let fromResults = $state(false);

  // « Nouvelle espèce »
  let newName = $state('');
  let newSci = $state('');
  let newNotes = $state('');
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let newPhoto = $state(null);

  // « Observation »
  let obsNotes = $state('');
  /** @type {import('../lib/species.js').OwnPhoto|null} */
  let obsPhoto = $state(null);

  /** @param {import('../lib/species.js').Observation} o */
  function openObservation(o) {
    open = o;
    obsNotes = o.notes ?? '';
    obsPhoto = o.ownPhoto ?? null;
  }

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

  /** @param {import('../lib/species.js').ResultRow} row */
  function picked(row) {
    run(async () => {
      const o = await addObservation({ diveId, species: row.species, own: row.own });
      fromResults = true;
      openObservation(o);
    });
  }

  /** « Observation » and the results under it close: back to the dive. */
  function closeAll() {
    open = null;
    if (fromResults) dialog = null;
    fromResults = false;
  }

  /** The ← of an observation opened from the results: back to them, its unsaved changes dropped (as the ✕ does). */
  function backToResults() {
    open = null;
    fromResults = false;
  }

  /** @param {string} text */
  function ownStarted(text) {
    newName = text;
    newSci = '';
    newNotes = '';
    newPhoto = null;
    dialog = 'new';
  }

  function saveNew() {
    if (!newName.trim()) return;
    run(async () => {
      await addOwnSpecies({ diveId, name: newName, scientificName: newSci, notes: newNotes, photo: newPhoto });
      dialog = null;
    });
  }

  function saveObservation() {
    const o = open;
    if (!o) return;
    run(async () => {
      await changeObservation(o.id, { notes: obsNotes, ownPhoto: obsPhoto });
      closeAll();
    });
  }

  function removeOpen() {
    const o = open;
    if (!o) return;
    run(async () => {
      await removeObservation(o.id);
      closeAll();
      showSnackbar(t('species.removed'));
    });
  }
</script>

<section class="bc-dive-species" aria-labelledby="bc-dive-species-title-{diveId}">
  <div class="bc-dive-species--head">
    <span class="bc-dive-species--icon" aria-hidden="true"><Icon name="leaf" size={22} weight={1.8} /></span>
    <h3 class="bc-dive-species--title" id="bc-dive-species-title-{diveId}">{t('species.section')}</h3>
    {#if !readOnly}
      <button type="button" class="bc-dive-species--add" aria-label={t('species.addLabel')} onclick={() => (dialog = 'add')}><Icon name="plus" size={20} weight={2} />{t('species.add')}</button>
    {/if}
  </div>
  {#if list.length}
    <div class="bc-dive-species--list">
      {#each list as o (o.id)}
        <button type="button" class="bc-dive-species--row" disabled={readOnly} onclick={() => openObservation(o)}>
          <SpeciesThumb speciesId={o.speciesId} photo={o.photo ?? null} own={o.ownPhoto ?? null} drawing={o.drawing ?? null} size={48} />
          <span class="bc-dive-species--texts">
            <span class="bc-dive-species--name">{o.name}<SpeciesNameTag source={o.nameSource} /></span>
            {#if o.scientificName}<span class="bc-dive-species--sci">{o.scientificName}</span>
            {:else if isOwnSpecies(o.speciesId)}<span class="bc-dive-species--sci">{t('species.addedByYou')}</span>{/if}
            {#if o.notes}<span class="bc-dive-species--note">{o.notes}</span>{/if}
          </span>
          {#if !readOnly}<span class="bc-dive-species--chevron" aria-hidden="true"><Icon name="chevron" size={20} /></span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</section>

{#if dialog === 'add'}
  <SpeciesDialog title={t('species.addTitle')} hidden={!!open && fromResults} onclose={() => (dialog = null)}>
    <SpeciesAddBody {busy} onpick={picked} onown={ownStarted} />
  </SpeciesDialog>
{:else if dialog === 'new'}
  <SpeciesDialog title={t('species.newTitle')} onclose={() => (dialog = null)} onsave={saveNew} saveDisabled={busy || !newName.trim()}>
    <SpeciesNewBody {diveId} bind:name={newName} bind:scientificName={newSci} bind:notes={newNotes} bind:photo={newPhoto} />
  </SpeciesDialog>
{/if}

{#if open}
  <SpeciesDialog title={t('species.observation')} width={620} onclose={closeAll} onback={fromResults ? backToResults : null} onsave={saveObservation} saveDisabled={busy}>
    <SpeciesObservationBody observation={open} bind:notes={obsNotes} bind:ownPhoto={obsPhoto} onremove={removeOpen} {busy} />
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

    .bc-dive-species--list {
      margin-top: 8px;
      display: flex;
      flex-direction: column;
    }

    .bc-dive-species--row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 0;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      text-align: start;

      & + .bc-dive-species--row {
        border-top: 1px solid var(--bc-separator);
      }

      &:disabled {
        opacity: 1;
      }
    }

    .bc-dive-species--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-dive-species--name {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-dive-species--sci {
      font-size: 13px;
      line-height: 18px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-dive-species--note {
      font-size: 14px;
      line-height: 20px;
    }

    .bc-dive-species--chevron {
      display: flex;
      color: var(--bc-text-2);
    }
  }
</style>
