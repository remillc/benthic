<script>
  // @ts-check
  // « Nouvelle espèce » (task 2026-12-22-653; android-tablette-faune-saisie-paysage): the image (task 2026-12-24-673: one control,
  // « Choisir une image », for a photo of the dive, one from the gallery or a generic drawing; SpeciesImageChoice.svelte), Nom, Nom
  // scientifique (facultatif), Notes (facultatif), and the line that says the species will be offered again. The fields are bound to
  // the caller, which adds the species (the dialog's « + Ajouter »).
  // Each device's look (lib/species-look.js): the Android phone's filled fields 16 px from the edges (faune-saisie*-android); on an
  // iPhone and an iPad the iOS groups (ios-faune-saisie*, tablette-faune-saisie*): ESPÈCE with « Nom » and « Nom scientifique » as
  // rows, their value at the right, then NOTES.
  import SpeciesImageChoice from './SpeciesImageChoice.svelte';
  import { t } from '../lib/i18n.js';
  import { speciesLook } from '../lib/species-look.js';

  /**
   * @type {{ diveId: string, name: string, scientificName: string, notes: string, photo: import('../lib/species.js').OwnPhoto|null, drawing: string|null }}
   */
  let { diveId, name = $bindable(''), scientificName = $bindable(''), notes = $bindable(''), photo = $bindable(null), drawing = $bindable(null) } = $props();
  // Live validation: the name is asked for once the diver has typed in it and emptied it (« Ajouter » waits for a name).
  let touched = $state(false);
  const nameMissing = $derived(touched && !name.trim());
  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
</script>

<div class="bc-species-new bc-species-new--{look}" class:bc-species-new--ios={iosLook}>
  <SpeciesImageChoice {diveId} {name} bind:photo bind:drawing />
  {#if iosLook}
    <p class="bc-species-new--section">{t('species.speciesTitle')}</p>
    <div class="bc-species-new--cells">
      <label class="bc-species-new--cell" class:bc-species-new--invalid={nameMissing}>
        <span class="bc-species-new--cell-label">{t('species.nameShort')}</span>
        <input class="bc-species-new--input" type="text" autocomplete="off" bind:value={name} aria-invalid={nameMissing} oninput={() => (touched = true)} />
      </label>
      <label class="bc-species-new--cell">
        <span class="bc-species-new--cell-label">{t('species.scientificNameShort')}</span>
        <input class="bc-species-new--input bc-species-new--sci" type="text" autocomplete="off" spellcheck="false" placeholder={t('species.optional')} bind:value={scientificName} />
      </label>
    </div>
    {#if nameMissing}<span class="bc-species-new--error" role="alert">{t('species.nameRequired')}</span>{/if}
    <p class="bc-species-new--section">{t('species.notesHeading')}</p>
    <label class="bc-species-new--cells bc-species-new--notes-cell">
      <textarea class="bc-species-new--input bc-species-new--area" rows="2" aria-label={t('species.notes')} bind:value={notes}></textarea>
    </label>
  {:else}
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
  {/if}
  <p class="bc-species-new--hint">{t('species.newHint')}</p>
</div>

<style>
  @layer bc.components {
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

    /* ---- An Android phone (faune-saisie*-android) ---- */
    .bc-species-new--page {
      & .bc-species-new--fields {
        margin: 16px 16px 0;
        gap: 16px;
      }

      & .bc-species-new--field {
        padding: 8px 12px 8px 16px;
      }

      & .bc-species-new--notes {
        min-height: 104px;
      }

      & .bc-species-new--hint {
        margin: 12px 20px 0;
      }
    }

    /* ---- iPhone and iPad (ios-faune-saisie*, tablette-faune-saisie*) ---- */
    .bc-species-new--ios {
      --bc-species-new-inset: 16px;
      --bc-species-new-label: 32px;

      & .bc-species-new--section {
        margin: 20px var(--bc-species-new-label) 6px;
        font-size: 13px;
        line-height: 18px;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-new--cells {
        margin: 0 var(--bc-species-new-inset);
        border-radius: 12px;
        overflow: hidden;
        background: var(--bc-surface);
        display: block;
      }

      & .bc-species-new--cell {
        position: relative;
        height: 44px;
        box-sizing: border-box;
        padding: 0 16px;
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 17px;
        color: var(--bc-species-ios-ink);

        /* The separator takes its own 0.5 pt above the row, as in ios-faune-saisie. */
        & + .bc-species-new--cell {
          height: 44.5px;
          padding-top: 0.5px;
        }

        & + .bc-species-new--cell::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-species-ios-row-line);
        }

        & .bc-species-new--input {
          flex: 1;
          min-width: 0;
          text-align: right;
          font-size: 17px;
          line-height: 22px;
          color: var(--bc-species-ios-ink);
        }
      }

      & .bc-species-new--invalid {
        border-bottom: none;

        & .bc-species-new--cell-label {
          color: var(--bc-species-ios-danger);
        }
      }

      & .bc-species-new--cell-label {
        flex: none;
      }

      & .bc-species-new--input::placeholder {
        color: var(--bc-species-ios-placeholder);
      }

      & .bc-species-new--notes-cell {
        min-height: 88px;
        /* The text's height, under the 11 px paddings (as the boards draw it). */
        box-sizing: content-box;
        padding: 11px 16px;

        & .bc-species-new--area {
          font-size: 17px;
          line-height: 22px;
          color: var(--bc-species-ios-ink);
        }
      }

      & .bc-species-new--error {
        display: block;
        margin: 6px var(--bc-species-new-label) 0;
        font-size: 13px;
        color: var(--bc-species-ios-danger);
      }

      & .bc-species-new--hint {
        margin: 6px var(--bc-species-new-label) 0;
        color: var(--bc-species-ios-secondary);
      }
    }

    .bc-species-new--ios-pad {
      --bc-species-new-inset: 20px;
      --bc-species-new-label: 36px;

      & .bc-species-new--section {
        margin-top: 18px;
        letter-spacing: 0;
      }

      & .bc-species-new--notes-cell {
        min-height: 66px;
      }
    }
  }
</style>
