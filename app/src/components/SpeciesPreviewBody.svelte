<script>
  // @ts-check
  // « Espèce » (task 2026-12-24-673; *-faune-ajouter-fiche, *-faune-ajouter-hors-ligne-fiche, *-faune-ajouter-genre-fiche): the page of
  // a search result, before it is added to the dive. The catalogue photo with its credit (or the drawing, task 665; offline: the
  // drawing with « Dessin : la photo du catalogue viendra avec le réseau » and the amber « Liste hors ligne » tag under the names), the
  // names (a genus or family name tagged, task 668, with its line), the family and habitats, « Ajouter une photo » (one of this dive's
  // photos, optional), Notes (empty, an example as placeholder) and the Description (task 661). Nothing is added here: the dialog's
  // « Ajouter à la plongée » adds the observation with the notes and the photo bound to the caller.
  // Each device's look (lib/species-look.js): an Android phone's page (faune-ajouter*-fiche-android: the picture across a white card
  // that holds the names and « Ajouter une photo », then Notes, the photo's line and the Description); the iOS groups of the iPhone
  // (ios-faune-ajouter*-fiche: the same card, then « Ajouter une photo… » as a row, NOTES and DESCRIPTION as section headers) and of
  // the iPad (tablette-faune-ajouter*-fiche: a 200 px picture beside the names, then the same rows).
  // Task 2026-12-26-678: « Répartition » last (SpeciesRange.svelte), the dive site's area marked « ce site »; none for a species shown
  // by its genus's or family's name (*-faune-ajouter-genre-fiche) nor for one of the diver's own.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDescription from './SpeciesDescription.svelte';
  import SpeciesRange from './SpeciesRange.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { creditLine, descriptionLines, groupNameLine, habitatsText } from '../lib/species.js';
  import { speciesDescription } from '../lib/species.svelte.js';
  import { phoneDevice } from '../lib/layout.svelte.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * `near`: the dive site's position (« Répartition »'s « ce site »).
   * @type {{ row: import('../lib/species.js').ResultRow, diveId: string, notes: string, ownPhoto: import('../lib/species.js').OwnPhoto|null, near?: { latUdeg: number, lonUdeg: number }|null }}
   */
  let { row, diveId, notes = $bindable(''), ownPhoto = $bindable(null), near = null } = $props();

  const lang = $derived(currentLanguage());
  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  /** A phone (faune-ajouter-fiche-android, ios-faune-ajouter-fiche): the picture across a card, the names under it. */
  const stacked = $derived(look === 'page' || look === 'ios-phone');
  /** The picture: 358 × 240 on an Android phone, 358 × 220 on an iPhone (both as wide as the card), 200 on an iPad, 240 in a dialog. */
  const picture = $derived(look === 'page' ? { w: 358, h: 240, r: 0 } : look === 'ios-phone' ? { w: 358, h: 220, r: 0 } : look === 'ios-pad' ? { w: 200, h: 200, r: 12 } : { w: 240, h: 0, r: 20 });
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

<div class="bc-species-preview bc-species-preview--{look}" class:bc-species-preview--ios={iosLook}>
  <div class="bc-species-preview--top" class:bc-species-preview--stacked={stacked}>
    <div class="bc-species-preview--picture">
      <SpeciesThumb {speciesId} {photo} own={ownPhoto ?? own?.photo ?? null} drawing={drawing ?? null} size={picture.w} height={picture.h} radius={picture.r} full label badge={false} />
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
      {#if !iosLook}
        <div class="bc-species-preview--photo-buttons">
          <SpeciesPhotoChoice {diveId} change label={ownPhoto ? t('species.changePhoto') : t('species.addPhoto')} onchosen={(p) => (ownPhoto = p)} />
        </div>
      {/if}
      {#if look === 'dialog'}<p class="bc-species-preview--hint">{t('species.addPhotoLine')}</p>{/if}
    </div>
  </div>
  {#if iosLook}
    <div class="bc-species-preview--cells">
      <SpeciesPhotoChoice {diveId} change cell label={ownPhoto ? t('species.iosChangePhoto') : t('species.iosAddPhoto')} onchosen={(p) => (ownPhoto = p)} />
    </div>
    <p class="bc-species-preview--foot">{t('species.addPhotoLine')}</p>
    <p class="bc-species-preview--section">{t('species.notesHeading')}</p>
    <label class="bc-species-preview--cells bc-species-preview--notes-cell">
      <textarea class="bc-species-preview--area" rows="1" aria-label={t('species.notes')} placeholder={t('species.notesExample')} bind:value={notes}></textarea>
    </label>
  {:else}
    <label class="bc-species-preview--field">
      <span class="bc-species-preview--label">{t('species.notes')}</span>
      <textarea class="bc-species-preview--area" rows="1" placeholder={t('species.notesExample')} bind:value={notes}></textarea>
    </label>
    {#if look === 'page'}<p class="bc-species-preview--foot">{t('species.addPhotoLine')}</p>{/if}
  {/if}
  {#if description}
    <div class="bc-species-preview--about">
      {#if iosLook}
        <p class="bc-species-preview--section">{t('species.description')}</p>
      {:else}
        <div class="bc-species-preview--about-title"><Icon name="menuBook" size={20} />{t('species.description')}</div>
      {/if}
      <div class="bc-species-preview--about-card"><SpeciesDescription {description} lines={descriptionLines(phoneDevice)} ios={iosLook} /></div>
    </div>
  {/if}
  {#if species && !own && !species.nameSource}<SpeciesRange speciesId={species.id} {near} />{/if}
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

    /* Phones and iPad (faune-ajouter-fiche-android, ios-faune-ajouter-fiche, tablette-faune-ajouter-fiche): the title font. */
    .bc-species-preview:not(.bc-species-preview--dialog) .bc-species-preview--name {
      font-family: var(--bc-title-font);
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

    /* ---- An Android phone (faune-ajouter*-fiche-android) ---- */
    .bc-species-preview--page {
      & .bc-species-preview--top {
        margin: 0 16px;
        border-radius: 24px;
        overflow: hidden;
        background: var(--bc-surface);
        gap: 0;
      }

      & .bc-species-preview--picture {
        border-radius: 0;
        display: flex;

        & > :global(.bc-species-thumb) {
          width: 100% !important;
        }
      }

      & .bc-species-preview--texts {
        padding: 14px 16px 16px;
        gap: 0;
      }

      /* The boards' tag sits in a line of text: 3 px more under it. */
      & .bc-species-preview--offline {
        margin-bottom: 3px;
      }

      & .bc-species-preview--sci {
        line-height: 22px;
      }

      & .bc-species-preview--detail {
        margin-top: 4px;
        line-height: 18px;
      }

      & .bc-species-preview--group {
        margin-top: 4px;
      }

      & .bc-species-preview--photo-buttons {
        flex-direction: row;
        flex-wrap: wrap;
        gap: 8px;
      }

      & .bc-species-preview--field {
        margin: 16px 16px 0;
        min-height: 88px;
        padding: 8px 12px 8px 16px;
      }

      & .bc-species-preview--foot {
        margin: 8px 20px 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-text-2);
      }

      & .bc-species-preview--about {
        margin: 20px 16px 0;
      }

      & .bc-species-preview--about-card {
        padding: 16px 18px 12px;
      }
    }

    /* ---- iPhone and iPad (ios-faune-ajouter*-fiche, tablette-faune-ajouter*-fiche) ---- */
    .bc-species-preview--ios {
      --bc-species-preview-inset: 16px;
      --bc-species-preview-label: 32px;

      & .bc-species-preview--name {
        font-weight: 700;
      }

      & .bc-species-preview--sci {
        font-size: 17px;
        line-height: 22px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-preview--detail {
        margin-top: 2px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-preview--group {
        margin-top: 4px;
      }

      & .bc-species-preview--cells {
        margin: 12px var(--bc-species-preview-inset) 0;
        border-radius: 12px;
        overflow: hidden;
        background: var(--bc-surface);
        display: block;
      }

      & .bc-species-preview--foot {
        margin: 6px var(--bc-species-preview-label) 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-preview--section {
        margin: 20px var(--bc-species-preview-label) 6px;
        font-size: 13px;
        line-height: 18px;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-preview--notes-cell {
        margin-top: 0;
        /* The boards' height is the text's: 66 px (44 on an iPad) under the 11 px paddings. */
        min-height: 66px;
        box-sizing: content-box;
        padding: 11px 16px;
      }

      & .bc-species-preview--area {
        font-size: 17px;
        line-height: 22px;
        min-height: 22px;
        color: var(--bc-species-ios-ink);

        &::placeholder {
          color: var(--bc-species-ios-placeholder);
        }
      }

      & .bc-species-preview--about {
        margin: 0;
      }

      & .bc-species-preview--about-card {
        margin: 0 var(--bc-species-preview-inset);
        padding: 11px 16px 10px;
        border-radius: 12px;
      }
    }

    .bc-species-preview--ios-phone {
      & .bc-species-preview--top {
        margin: 16px 16px 0;
        border-radius: 12px;
        overflow: hidden;
        background: var(--bc-surface);
        gap: 0;
      }

      & .bc-species-preview--picture {
        border-radius: 0;
        display: flex;

        & > :global(.bc-species-thumb) {
          width: 100% !important;
        }
      }

      & .bc-species-preview--texts {
        padding: 12px 16px 14px;
        gap: 0;
      }

      /* The boards' tag sits in a line of text: 3 px more under it. */
      & .bc-species-preview--offline {
        margin-bottom: 3px;
      }
    }

    .bc-species-preview--ios-pad {
      --bc-species-preview-inset: 20px;
      --bc-species-preview-label: 36px;

      & .bc-species-preview--top {
        margin: 0;
        padding: 16px 20px 0;
        gap: 16px;
      }

      & .bc-species-preview--picture {
        border-radius: 12px;
      }

      & .bc-species-preview--texts {
        gap: 0;
      }

      & .bc-species-preview--cells {
        margin-top: 14px;
      }

      & .bc-species-preview--notes-cell {
        margin-top: 0;
        min-height: 44px;
      }

      & .bc-species-preview--section {
        margin-top: 18px;
        letter-spacing: 0;
      }

      & .bc-species-preview--about .bc-species-preview--section {
        margin-top: 20px;
        letter-spacing: 0.02em;
      }
    }
  }
</style>
