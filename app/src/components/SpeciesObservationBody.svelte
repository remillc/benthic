<script>
  // @ts-check
  // « Observation » (task 2026-12-22-653; android-tablette-faune-observation-paysage): the photo (the catalogue's, or the diver's for
  // this dive only: « Changer la photo », « Reprendre celle du catalogue »), the names, family and habitats, Notes, the species'
  // « Description » (task 2026-12-24-662: the start of its Wikipedia lead, « Lire la suite » opening it in place; none without an
  // article), and « Retirer de cette plongée ». No count field. The notes and the photo are bound to the caller, which saves.
  // Each device's look (lib/species-look.js), as « Espèce » (SpeciesPreviewBody.svelte): the Android phone's card (faune-observation*-
  // android), the iOS groups of the iPhone and the iPad (ios-faune-observation*, tablette-faune-observation*: « Changer la photo… »
  // and « Reprendre la photo du catalogue » as rows, NOTES, DESCRIPTION, « Retirer de cette plongée » as a red row at the end).
  // Task 2026-12-26-678: « Répartition » after the Description (SpeciesRange.svelte), « ce site » marking this dive's site.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesNameTag from './SpeciesNameTag.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDescription from './SpeciesDescription.svelte';
  import SpeciesRange from './SpeciesRange.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { descriptionLines, habitatsText, isOwnSpecies } from '../lib/species.js';
  import { speciesDescription } from '../lib/species.svelte.js';
  import { desktopApp, phoneDevice } from '../lib/layout.svelte.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * `near`: the dive site's position (« Répartition »'s « ce site »).
   * @type {{ observation: import('../lib/species.js').Observation, notes: string, ownPhoto: import('../lib/species.js').OwnPhoto|null, onremove: () => void, busy?: boolean, near?: { latUdeg: number, lonUdeg: number }|null }}
   */
  let { observation, notes = $bindable(''), ownPhoto = $bindable(null), onremove, busy = false, near = null } = $props();

  const lang = $derived(currentLanguage());
  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  const stacked = $derived(look === 'page' || look === 'ios-phone');
  /** The picture, as « Espèce » draws it on each device. */
  const picture = $derived(look === 'page' ? { w: 358, h: 240, r: 0 } : look === 'ios-phone' ? { w: 358, h: 220, r: 0 } : look === 'ios-pad' ? { w: 200, h: 200, r: 12 } : { w: 240, h: 0, r: 20 });
  const own = $derived(isOwnSpecies(observation.speciesId));
  /** The catalogue has a photo or a drawing to go back to (not a species of the diver's own). */
  const catalogueImage = $derived(!own && !!(observation.photo || observation.drawing));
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

<div class="bc-species-obs bc-species-obs--{look}" class:bc-species-obs--ios={iosLook}>
  <div class="bc-species-obs--top" class:bc-species-obs--stacked={stacked}>
    <div class="bc-species-obs--picture">
      <SpeciesThumb speciesId={observation.speciesId} photo={observation.photo ?? null} own={ownPhoto} drawing={observation.drawing ?? null} size={picture.w} height={picture.h} radius={picture.r} full label badge={false} pill={stacked ? t('species.yourPhotoThisDive') : ''} bigPill={look === 'page' ? 'md' : look === 'ios-phone' ? 'ios' : ''} />
    </div>
    <div class="bc-species-obs--texts">
      <div class="bc-species-obs--name">{observation.name}<SpeciesNameTag source={observation.nameSource} /></div>
      {#if observation.scientificName}<div class="bc-species-obs--sci">{observation.scientificName}</div>
      {:else if own}<div class="bc-species-obs--sci">{t('species.addedByYou')}</div>{/if}
      {#if detail}<div class="bc-species-obs--detail">{detail}</div>{/if}
      {#if !iosLook}
        <div class="bc-species-obs--photo-buttons">
          <SpeciesPhotoChoice diveId={observation.diveId} change onchosen={(p) => (ownPhoto = p)} />
          {#if ownPhoto && catalogueImage}
            <button type="button" class="bc-species-obs--text-button" onclick={() => (ownPhoto = null)}>{t('species.cataloguePhoto')}</button>
          {/if}
        </div>
      {/if}
      {#if look === 'dialog'}<p class="bc-species-obs--hint">{t('species.photoThisDive')}</p>{/if}
    </div>
  </div>
  {#if iosLook}
    <div class="bc-species-obs--cells">
      <SpeciesPhotoChoice diveId={observation.diveId} change cell label={t('species.iosChangePhoto')} onchosen={(p) => (ownPhoto = p)} />
      {#if ownPhoto && catalogueImage}
        <button type="button" class="bc-species-obs--cell" onclick={() => (ownPhoto = null)}>{t('species.iosCataloguePhoto')}</button>
      {/if}
    </div>
    <p class="bc-species-obs--foot">{t('species.photoThisDive')}</p>
    <p class="bc-species-obs--section">{t('species.notesHeading')}</p>
    <label class="bc-species-obs--cells bc-species-obs--notes-cell">
      <textarea class="bc-species-obs--area" rows="1" aria-label={t('species.notes')} bind:value={notes}></textarea>
    </label>
  {:else}
    <label class="bc-species-obs--field">
      <span class="bc-species-obs--label">{t('species.notes')}</span>
      <textarea class="bc-species-obs--area" rows="1" bind:value={notes}></textarea>
    </label>
    {#if look === 'page'}<p class="bc-species-obs--foot">{t('species.photoThisDive')}</p>{/if}
  {/if}
  {#if description}
    <div class="bc-species-obs--about">
      {#if iosLook}
        <p class="bc-species-obs--section">{t('species.description')}</p>
      {:else}
        <div class="bc-species-obs--about-title"><Icon name="menuBook" size={20} />{t('species.description')}</div>
      {/if}
      <div class="bc-species-obs--about-card"><SpeciesDescription {description} lines={descriptionLines(phoneDevice)} ios={iosLook} /></div>
    </div>
  {/if}
  {#if !own && !observation.nameSource}<SpeciesRange speciesId={observation.speciesId} {near} />{/if}
  {#if iosLook}
    <div class="bc-species-obs--cells bc-species-obs--remove-cell">
      <button type="button" class="bc-species-obs--cell bc-species-obs--remove" disabled={busy} onclick={onremove}>{t('species.remove')}</button>
    </div>
  {:else}
    <div class="bc-species-obs--remove-row" class:bc-species-obs--remove-row-after={!!description}>
      <button type="button" class="bc-species-obs--remove" disabled={busy} onclick={onremove}>{#if look === 'page' || !desktopApp}<svg class="bc-species-obs--trash" width={look === 'page' ? 22 : 20} height={look === 'page' ? 22 : 20} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>{:else}<Icon name="trash" size={20} />{/if}{t('species.remove')}</button>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-species-obs--top {
      margin: 0 24px;
      display: flex;
      gap: 20px;
    }

    /* The phone's outlined bin (faune-observation-android). */
    .bc-species-obs--trash {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-species-obs--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    /* Phones and iPad (faune-observation-android, ios-faune-observation, tablette-faune-observation): the title font. */
    .bc-species-obs:not(.bc-species-obs--dialog) .bc-species-obs--name {
      font-family: var(--bc-title-font);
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

    .bc-species-obs--picture {
      position: relative;
      flex: none;
      display: flex;
    }

    .bc-species-obs--stacked {
      flex-direction: column;
      gap: 0;
      border-radius: 24px;
      overflow: hidden;
      background: var(--bc-surface);

      & .bc-species-obs--picture > :global(.bc-species-thumb) {
        width: 100% !important;
      }
    }

    /* ---- An Android phone (faune-observation*-android) ---- */
    .bc-species-obs--page {
      & .bc-species-obs--top {
        margin: 0 16px;
      }

      & .bc-species-obs--texts {
        padding: 14px 16px 16px;
        gap: 0;
      }

      & .bc-species-obs--sci {
        line-height: 22px;
      }

      & .bc-species-obs--detail {
        margin-top: 4px;
        line-height: 18px;
      }

      & .bc-species-obs--photo-buttons {
        flex-direction: row;
        flex-wrap: wrap;
        gap: 8px;
      }

      & .bc-species-obs--field {
        margin: 16px 16px 0;
        min-height: 88px;
        padding: 8px 12px 8px 16px;
      }

      & .bc-species-obs--foot {
        margin: 8px 20px 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-text-2);
      }

      & .bc-species-obs--about {
        margin: 20px 16px 0;
      }

      & .bc-species-obs--about-card {
        padding: 16px 18px 12px;
      }

      & .bc-species-obs--remove-row,
      & .bc-species-obs--remove-row-after {
        margin: 12px 8px 0;
      }

      & .bc-species-obs--remove {
        height: 48px;
        margin: 4px 4px 0;
        font-size: 16px;
        font-weight: 400;
        gap: 12px;
      }
    }

    /* ---- iPhone and iPad (ios-faune-observation*, tablette-faune-observation*) ---- */
    .bc-species-obs--ios {
      --bc-species-obs-inset: 16px;
      --bc-species-obs-label: 32px;

      & .bc-species-obs--name {
        font-weight: 700;
      }

      & .bc-species-obs--sci {
        font-size: 17px;
        line-height: 22px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-obs--detail {
        margin-top: 2px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-obs--cells {
        margin: 12px var(--bc-species-obs-inset) 0;
        border-radius: 12px;
        overflow: hidden;
        background: var(--bc-surface);
        display: block;
      }

      & .bc-species-obs--cell {
        position: relative;
        width: 100%;
        height: 44px;
        padding: 0 16px;
        border: none;
        border-radius: 0;
        background: transparent;
        color: var(--bc-species-accent);
        font: inherit;
        font-size: 17px;
        text-align: start;
        display: flex;
        align-items: center;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-species-ios-row-line);
        }
      }

      /* Under « Changer la photo… », the separator takes its own 0.5 pt above the row (ios-faune-observation). */
      & :global(.bc-species-photo-choice + .bc-species-obs--cell) {
        box-sizing: border-box;
        height: 44.5px;
        padding-top: 0.5px;
      }

      & .bc-species-obs--foot {
        margin: 6px var(--bc-species-obs-label) 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-obs--section {
        margin: 20px var(--bc-species-obs-label) 6px;
        font-size: 13px;
        line-height: 18px;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-obs--notes-cell {
        margin-top: 0;
        min-height: 66px;
        /* The text's height, under the 11 px paddings (as the boards draw it). */
        box-sizing: content-box;
        padding: 11px 16px;
      }

      & .bc-species-obs--area {
        font-size: 17px;
        line-height: 22px;
        min-height: 22px;
        color: var(--bc-species-ios-ink);
      }

      & .bc-species-obs--about {
        margin: 0;
      }

      & .bc-species-obs--about-card {
        margin: 0 var(--bc-species-obs-inset);
        padding: 11px 16px 10px;
        border-radius: 12px;
      }

      & .bc-species-obs--remove-cell {
        margin-top: 24px;
      }

      & .bc-species-obs--remove {
        justify-content: center;
        color: var(--bc-species-ios-danger);
        font-weight: 400;

        &::before {
          display: none;
        }
      }
    }

    .bc-species-obs--ios-phone {
      & .bc-species-obs--top {
        margin: 16px 16px 0;
        border-radius: 12px;
      }

      & .bc-species-obs--texts {
        padding: 12px 16px 14px;
        gap: 0;
      }
    }

    .bc-species-obs--ios-pad {
      --bc-species-obs-inset: 20px;
      --bc-species-obs-label: 36px;

      & .bc-species-obs--top {
        margin: 0;
        padding: 16px 20px 0;
        gap: 16px;
      }

      & .bc-species-obs--picture {
        border-radius: 12px;
        overflow: hidden;
      }

      & .bc-species-obs--texts {
        gap: 0;
      }

      & .bc-species-obs--cells {
        margin-top: 14px;
      }

      & .bc-species-obs--notes-cell {
        margin-top: 0;
        min-height: 44px;
      }

      & .bc-species-obs--section {
        margin-top: 18px;
        letter-spacing: 0;
      }

      & .bc-species-obs--about .bc-species-obs--section {
        margin-top: 20px;
        letter-spacing: 0.02em;
      }

      & .bc-species-obs--remove-cell {
        margin-top: 20px;
      }
    }
  }
</style>
