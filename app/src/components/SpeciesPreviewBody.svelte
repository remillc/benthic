<script>
  // @ts-check
  // « Espèce » (task 2026-12-24-673; *-faune-ajouter-fiche, *-faune-ajouter-hors-ligne-fiche, *-faune-ajouter-genre-fiche): the page of
  // a search result, before it is added to the dive. The catalogue photo with its credit (or the drawing, task 665; offline: the
  // drawing with « Dessin : la photo du catalogue viendra avec le réseau » and the amber « Liste hors ligne » tag under the names), the
  // names (a genus or family name tagged, task 668, with its line), the family and habitats, « Ajouter une photo » (one of this dive's
  // photos, optional), Notes (empty, an example as placeholder) and the Description (task 661). Nothing is added here: the dialog's
  // « Ajouter à la plongée » adds the observation with the notes and the photo bound to the caller.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDescription from './SpeciesDescription.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { creditLine, descriptionLines, groupNameLine, habitatsText } from '../lib/species.js';
  import { speciesDescription } from '../lib/species.svelte.js';
  import { phoneDevice, layout, desktopApp } from '../lib/layout.svelte.js';

  /**
   * @type {{ row: import('../lib/species.js').ResultRow, diveId: string, notes: string, ownPhoto: import('../lib/species.js').OwnPhoto|null }}
   */
  let { row, diveId, notes = $bindable(''), ownPhoto = $bindable(null) } = $props();

  const lang = $derived(currentLanguage());
  /** A phone (faune-ajouter-fiche-android): the picture across the page, the names under it. */
  const stacked = $derived(layout.phone && !desktopApp);
  const species = $derived(row.species);
  const own = $derived(row.own);
  const speciesId = $derived(row.key);
  const name = $derived(own ? own.name : (species?.name ?? ''));
  const sci = $derived(own ? (own.scientificName ?? '') : (species?.scientificName ?? ''));
  const drawing = $derived(species?.drawing ?? own?.drawing ?? null);
  const photo = $derived(species?.photo ?? null);
  /** Offline, a species of the offline list has no photo: its drawing says so. */
  const offline = $derived(!!row.offline && !own);
  const detail = $derived([species?.family ?? '', habitatsText(species?.habitats ?? [], (h) => t(`species.habitat.${h}`), lang).toLocaleLowerCase(lang)].filter(Boolean).join(' · '));
  const credit = $derived(photo ? creditLine(photo, '', { photo: (v) => t('species.creditPhoto', { v }), name: () => '' }) : '');
  const groupLine = $derived(species ? groupNameLine({ name: species.name, nameSource: species.nameSource }, lang, (source, params) => t(`species.groupNameLine.${source}`, params)) : '');

  /** The description: given with the search's species, else the one the device keeps. @type {import('../lib/species.js').SpeciesDescription|null} */
  let description = $state(null);
  $effect(() => {
    const id = speciesId;
    const given = species?.description;
    description = given ?? null;
    if (given !== undefined) return;
    speciesDescription(id).then((d) => {
      if (speciesId === id) description = d;
    });
  });
</script>

<div class="bc-species-preview">
  <div class="bc-species-preview--top" class:bc-species-preview--stacked={stacked}>
    <div class="bc-species-preview--picture">
      <SpeciesThumb {speciesId} {photo} own={ownPhoto ?? own?.photo ?? null} drawing={drawing ?? null} size={stacked ? 294 : 240} height={stacked ? 200 : 0} radius={20} full label badge={false} />
      {#if offline && !ownPhoto}<span class="bc-species-preview--drawing-note">{t('species.drawingOffline')}</span>{/if}
    </div>
    <div class="bc-species-preview--texts">
      <div class="bc-species-preview--name">{name}<SpeciesNameTag source={own ? null : species?.nameSource} /></div>
      {#if sci}<div class="bc-species-preview--sci">{sci}</div>
      {:else if own}<div class="bc-species-preview--sci">{t('species.addedByYou')}</div>{/if}
      {#if detail}<div class="bc-species-preview--detail">{detail}</div>{/if}
      {#if offline}<div class="bc-species-preview--offline"><Icon name="wifiOff" size={14} weight={2} />{t('species.offlineList')}</div>{/if}
      {#if groupLine}<div class="bc-species-preview--group">{groupLine}</div>{/if}
      {#if credit}<div class="bc-species-preview--credit">{credit}</div>{/if}
      <div class="bc-species-preview--photo-buttons">
        <SpeciesPhotoChoice {diveId} change label={ownPhoto ? t('species.changePhoto') : t('species.addPhoto')} onchosen={(p) => (ownPhoto = p)} />
      </div>
      <p class="bc-species-preview--hint">{t('species.addPhotoLine')}</p>
    </div>
  </div>
  <label class="bc-species-preview--field">
    <span class="bc-species-preview--label">{t('species.notes')}</span>
    <textarea class="bc-species-preview--area" rows="1" placeholder={t('species.notesExample')} bind:value={notes}></textarea>
  </label>
  {#if description}
    <div class="bc-species-preview--about">
      <div class="bc-species-preview--about-title"><Icon name="menuBook" size={20} />{t('species.description')}</div>
      <div class="bc-species-preview--about-card"><SpeciesDescription {description} lines={descriptionLines(phoneDevice)} /></div>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-species-preview--top {
      margin: 0 24px;
      display: flex;
      gap: 20px;
    }

    .bc-species-preview--stacked {
      flex-direction: column;
      gap: 16px;
    }

    .bc-species-preview--picture {
      position: relative;
      flex: none;
      border-radius: 20px;
      overflow: hidden;
    }

    .bc-species-preview--drawing-note {
      position: absolute;
      left: 10px;
      right: 10px;
      bottom: 10px;
      padding: 6px 10px;
      border-radius: 12px;
      background: var(--bc-species-badge);
      color: var(--bc-on-species-badge);
      font-size: 12px;
      line-height: 16px;
    }

    .bc-species-preview--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bc-species-preview--name {
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }

    .bc-species-preview--sci {
      font-size: 16px;
      font-style: italic;
      color: var(--bc-text-2);
    }

    .bc-species-preview--detail {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-preview--offline {
      margin-top: 4px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--bc-species-offline-tag);
    }

    .bc-species-preview--group {
      margin-top: 2px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text);
    }

    .bc-species-preview--credit {
      margin-top: 2px;
      font-size: 12px;
      color: var(--bc-text-2);
    }

    .bc-species-preview--photo-buttons {
      margin-top: 12px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .bc-species-preview--hint {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-species-preview--field {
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

    .bc-species-preview--label {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-preview--area {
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
      field-sizing: content;
      min-height: 24px;

      &::placeholder {
        color: var(--bc-field-placeholder);
      }
    }

    .bc-species-preview--about {
      margin: 16px 24px 0;
    }

    .bc-species-preview--about-title {
      margin: 0 4px 8px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-species-accent);
    }

    .bc-species-preview--about-card {
      padding: 14px 18px 12px;
      border-radius: 16px;
      background: var(--bc-surface);
    }
  }
</style>
