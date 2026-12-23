<script>
  // @ts-check
  // « Nouvelle espèce » (task 2026-12-22-653; android-tablette-faune-saisie-paysage): the photo (from the dive's photos or the
  // gallery), Nom, Nom scientifique (facultatif), Notes (facultatif), and the line that says the species will be offered again. The
  // fields are bound to the caller, which saves (the dialog's « Enregistrer »).
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{ diveId: string, name: string, scientificName: string, notes: string, photo: import('../lib/species.js').OwnPhoto|null }}
   */
  let { diveId, name = $bindable(''), scientificName = $bindable(''), notes = $bindable(''), photo = $bindable(null) } = $props();
  // Live validation: the name is asked for once the diver has typed in it and emptied it (« Enregistrer » waits for a name).
  let touched = $state(false);
  const nameMissing = $derived(touched && !name.trim());
</script>

<div class="bc-species-new">
  <div class="bc-species-new--photo-row">
    {#if photo}
      <SpeciesThumb speciesId="own:new" own={photo} size={140} radius={20} badge={false} />
    {:else}
      <div class="bc-species-new--empty" role="img" aria-label={t('species.noPhoto')}><Icon name="leaf" size={40} weight={1.4} /></div>
    {/if}
    <SpeciesPhotoChoice {diveId} onchosen={(p) => (photo = p)} />
  </div>
  <div class="bc-species-new--fields">
    <label class="bc-species-new--field" class:bc-species-new--invalid={nameMissing}>
      <span class="bc-species-new--label">{t('species.name')}</span>
      <input class="bc-species-new--input" type="text" autocomplete="off" bind:value={name} aria-invalid={nameMissing} oninput={() => (touched = true)} />
    </label>
    {#if nameMissing}<span class="bc-species-new--error" role="alert">{t('species.nameRequired')}</span>{/if}
    <label class="bc-species-new--field">
      <span class="bc-species-new--label">{t('species.scientificName')}</span>
      <input class="bc-species-new--input bc-species-new--sci" type="text" autocomplete="off" spellcheck="false" placeholder={t('species.scientificExample')} bind:value={scientificName} />
    </label>
    <label class="bc-species-new--field bc-species-new--notes">
      <span class="bc-species-new--label">{t('species.notes')}</span>
      <textarea class="bc-species-new--input bc-species-new--area" rows="2" bind:value={notes}></textarea>
    </label>
  </div>
  <p class="bc-species-new--hint">{t('species.newHint')}</p>
</div>

<style>
  @layer bc.components {
    .bc-species-new--photo-row {
      margin: 0 24px;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .bc-species-new--empty {
      flex: none;
      width: 140px;
      height: 140px;
      box-sizing: border-box;
      border: 1px dashed var(--bc-outline);
      border-radius: 20px;
      background: var(--bc-surface);
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-new--fields {
      margin: 16px 24px 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .bc-species-new--field {
      min-height: 56px;
      box-sizing: border-box;
      padding: 8px 16px;
      border-radius: 4px 4px 0 0;
      border-bottom: 1px solid var(--bc-outline);
      background: var(--bc-surface-2);
      display: flex;
      flex-direction: column;

      &:focus-within {
        border-bottom: 2px solid var(--bc-species-accent);
      }
    }

    .bc-species-new--invalid {
      border-bottom: 2px solid var(--bc-species-danger);
    }

    .bc-species-new--notes {
      min-height: 88px;
    }

    .bc-species-new--label {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-new--input {
      width: 100%;
      padding: 0;
      border: none;
      outline: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      line-height: 24px;

      &::placeholder {
        color: var(--bc-outline);
      }
    }

    .bc-species-new--area {
      resize: none;
    }

    .bc-species-new--error {
      margin: -8px 16px 0;
      font-size: 12px;
      color: var(--bc-species-danger);
    }

    .bc-species-new--hint {
      margin: 10px 28px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
  }
</style>
