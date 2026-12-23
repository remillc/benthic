<script>
  // @ts-check
  // The two ways to give a species the diver's own photo (task 2026-12-22-653; *-faune-saisie-, *-faune-observation-): « Photo de la
  // plongée » opens the dive's photos to pick one, « Galerie » the system's picker. A photo from the gallery joins the dive's photos
  // (lib/dive-media.svelte.js), which sync with the account: the species keeps its hash, never a copy.
  import Icon from './Icon.svelte';
  import SpeciesDialog from './SpeciesDialog.svelte';
  import { t } from '../lib/i18n.js';
  import { addDiveMediaItems, loadDiveMedia } from '../lib/dive-media.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';

  /**
   * `label`: the text of the first button (« Photo de la plongée », or « Changer la photo » with `change`).
   * @type {{ diveId: string, onchosen: (photo: import('../lib/species.js').OwnPhoto) => void, change?: boolean, gallery?: boolean }}
   */
  let { diveId, onchosen, change = false, gallery = true } = $props();

  let picking = $state(false);
  /** @type {import('../lib/dive-media.svelte.js').DiveMediaItem[]} */
  let items = $state([]);
  let adding = $state(false);
  /** @type {HTMLInputElement|undefined} */
  let input = $state();

  async function openPicker() {
    try {
      items = (await loadDiveMedia(diveId)).filter((i) => i.kind === 'photo');
    } catch {
      items = [];
    }
    picking = true;
  }

  /** @param {Event} event */
  async function chosenFile(event) {
    const target = /** @type {HTMLInputElement} */ (event.currentTarget);
    const file = target.files?.[0];
    target.value = '';
    if (!file) return;
    adding = true;
    try {
      const [item] = await addDiveMediaItems(diveId, [file]);
      if (item) onchosen({ hash: item.hash, diveId });
    } catch (e) {
      console.error('Adding a species photo', e);
      showSnackbar(t('detail.mediaAddFailed'));
    } finally {
      adding = false;
    }
  }
</script>

<div class="bc-species-photo-choice">
  <button type="button" class="bc-species-photo-choice--button" disabled={adding} onclick={openPicker}>
    <Icon name="cameraLine" size={18} weight={1.8} />{change ? t('species.changePhoto') : t('species.divePhoto')}
  </button>
  {#if gallery && !change}
    <button type="button" class="bc-species-photo-choice--button" disabled={adding} onclick={() => input?.click()}>
      <Icon name="image" size={18} />{t('species.gallery')}
    </button>
  {/if}
  <input bind:this={input} class="bc-species-photo-choice--file" type="file" accept="image/*" tabindex="-1" aria-hidden="true" onchange={chosenFile} />
</div>

{#if picking}
  <SpeciesDialog title={t('species.pickTitle')} width={520} onclose={() => (picking = false)}>
    {#if items.length}
      <div class="bc-species-photo-choice--grid">
        {#each items as item (item.hash)}
          <button type="button" class="bc-species-photo-choice--tile" aria-label={t('species.photo')} onclick={() => { picking = false; onchosen({ hash: item.hash, diveId }); }}>
            {#if item.thumbSrc}<img src={item.thumbSrc} alt="" />{:else}<Icon name="image" size={24} />{/if}
          </button>
        {/each}
      </div>
    {:else}
      <p class="bc-species-photo-choice--none">{t('species.noDivePhoto')}</p>
    {/if}
    {#if change && gallery}
      <div class="bc-species-photo-choice--more">
        <button type="button" class="bc-species-photo-choice--button" disabled={adding} onclick={() => { picking = false; input?.click(); }}><Icon name="image" size={18} />{t('species.gallery')}</button>
      </div>
    {/if}
  </SpeciesDialog>
{/if}

<style>
  @layer bc.components {
    .bc-species-photo-choice {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .bc-species-photo-choice--button {
      width: auto;
      height: 40px;
      padding: 0 16px;
      border: 1px solid var(--bc-outline);
      border-radius: 20px;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;

      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-species-photo-choice--file {
      display: none;
    }

    .bc-species-photo-choice--grid {
      margin: 4px 24px 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      gap: 8px;
    }

    .bc-species-photo-choice--tile {
      aspect-ratio: 1;
      padding: 0;
      border: none;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;

      & img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    .bc-species-photo-choice--more {
      margin: 16px 24px 0;
    }

    .bc-species-photo-choice--none {
      margin: 8px 24px 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }
  }
</style>
