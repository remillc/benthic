<script>
  // @ts-check
  // « Observation » (task 2026-12-22-653; android-tablette-faune-observation-paysage): the photo (the catalogue's, or the diver's for
  // this dive only: « Changer la photo », « Reprendre celle du catalogue »), the names, family and habitats, Notes, the species'
  // « Description » (task 2026-12-24-662: the start of its Wikipedia lead, « Lire la suite » opening it in place; none without an
  // article), and « Retirer de cette plongée ». No count field. The notes and the photo are bound to the caller, which saves.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDescription from './SpeciesDescription.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { descriptionLines, habitatsText, isOwnSpecies } from '../lib/species.js';
  import { speciesDescription } from '../lib/species.svelte.js';
  import { phoneDevice } from '../lib/layout.svelte.js';

  /**
   * @type {{ observation: import('../lib/species.js').Observation, notes: string, ownPhoto: import('../lib/species.js').OwnPhoto|null, onremove: () => void, busy?: boolean }}
   */
  let { observation, notes = $bindable(''), ownPhoto = $bindable(null), onremove, busy = false } = $props();

  const lang = $derived(currentLanguage());
  const own = $derived(isOwnSpecies(observation.speciesId));
  /** @type {import('../lib/species.js').SpeciesDescription|null} */
  let description = $state(null);
  $effect(() => {
    const id = observation.speciesId;
    description = null;
    speciesDescription(id).then((d) => {
      if (observation.speciesId === id) description = d;
    });
  });
  const detail = $derived([observation.family ?? '', habitatsText(observation.habitats ?? [], (h) => t(`species.habitat.${h}`), lang).toLocaleLowerCase(lang)].filter(Boolean).join(' · '));
</script>

<div class="bc-species-obs">
  <div class="bc-species-obs--top">
    <SpeciesThumb speciesId={observation.speciesId} photo={observation.photo ?? null} own={ownPhoto} drawing={observation.drawing ?? null} size={240} radius={20} full label badge={false} />
    <div class="bc-species-obs--texts">
      <div class="bc-species-obs--name">{observation.name}<SpeciesNameTag source={observation.nameSource} /></div>
      {#if observation.scientificName}<div class="bc-species-obs--sci">{observation.scientificName}</div>
      {:else if own}<div class="bc-species-obs--sci">{t('species.addedByYou')}</div>{/if}
      {#if detail}<div class="bc-species-obs--detail">{detail}</div>{/if}
      <div class="bc-species-obs--photo-buttons">
        <SpeciesPhotoChoice diveId={observation.diveId} change onchosen={(p) => (ownPhoto = p)} />
        {#if ownPhoto && observation.photo}
          <button type="button" class="bc-species-obs--text-button" onclick={() => (ownPhoto = null)}>{t('species.cataloguePhoto')}</button>
        {/if}
      </div>
      <p class="bc-species-obs--hint">{t('species.photoThisDive')}</p>
    </div>
  </div>
  <label class="bc-species-obs--field">
    <span class="bc-species-obs--label">{t('species.notes')}</span>
    <textarea class="bc-species-obs--area" rows="1" bind:value={notes}></textarea>
  </label>
  {#if description}
    <div class="bc-species-obs--about">
      <div class="bc-species-obs--about-title"><Icon name="menuBook" size={20} />{t('species.description')}</div>
      <div class="bc-species-obs--about-card"><SpeciesDescription {description} lines={descriptionLines(phoneDevice)} /></div>
    </div>
  {/if}
  <div class="bc-species-obs--remove-row" class:bc-species-obs--remove-row-after={!!description}>
    <button type="button" class="bc-species-obs--remove" disabled={busy} onclick={onremove}><Icon name="trash" size={20} />{t('species.remove')}</button>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-species-obs--top {
      margin: 0 24px;
      display: flex;
      gap: 20px;
    }

    .bc-species-obs--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bc-species-obs--name {
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }

    .bc-species-obs--sci {
      font-size: 16px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-obs--detail {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-obs--photo-buttons {
      margin-top: 12px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .bc-species-obs--text-button {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-species-obs--hint {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-obs--field {
      margin: 16px 24px 0;
      min-height: 72px;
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

    .bc-species-obs--label {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-obs--area {
      width: 100%;
      padding: 0;
      border: none;
      outline: none;
      resize: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      line-height: 24px;
      /* One line as the mock-up draws it, growing with the text. */
      field-sizing: content;
      min-height: 24px;
    }

    .bc-species-obs--about {
      margin: 16px 24px 0;
    }

    .bc-species-obs--about-title {
      margin: 0 4px 8px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-species-accent);
    }

    .bc-species-obs--about-card {
      padding: 14px 18px 12px;
      border-radius: 16px;
      background: var(--bc-surface);
    }

    .bc-species-obs--remove-row {
      margin: 8px 12px 0;
    }

    .bc-species-obs--remove-row-after {
      margin-top: 12px;
    }

    .bc-species-obs--remove {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      background: transparent;
      color: var(--bc-species-danger);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
  }
</style>
