<script>
  // @ts-check
  // « Changer la photo de couverture » (task 2026-12-06-523): the trip's photos and its dives' photos to choose from, « Depuis
  // l'appareil » to add one, and « Sans photo de couverture ».
  import { Sheet } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import DialogHandle from './DialogHandle.svelte';
  import DialogTitle from './DialogTitle.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   opened: boolean,
   *   photos: { hash: string, thumbSrc: string }[],
   *   current: string,
   *   onchoose: (hash: string) => void,
   *   ondevice: () => void,
   *   onclose: () => void,
   * }}
   */
  let { opened, photos, current, onchoose, ondevice, onclose } = $props();
</script>

<Sheet class="bc-trip-cover-sheet bc-bottom-dialog" {opened} onSheetClosed={onclose} backdrop swipeToClose push={false} aria-label={t('trips.chooseCover')}>
  <div class="bc-trip-cover-sheet--content">
    <DialogHandle {onclose} />
    <DialogTitle class="bc-trip-cover-sheet--title" title={t('trips.chooseCover')} {onclose} />
    {#if photos.length}
      <div class="bc-trip-cover-sheet--grid">
        {#each photos as p (p.hash)}
          <button type="button" class="bc-trip-cover-sheet--photo" class:bc-trip-cover-sheet--current={p.hash === current} aria-pressed={p.hash === current} aria-label={t('trips.photo')} onclick={() => onchoose(p.hash)}>
            <img src={p.thumbSrc} alt="" />
          </button>
        {/each}
      </div>
    {/if}
    <button type="button" class="bc-trip-cover-sheet--row" onclick={ondevice}><Icon name="image" size={22} /><span>{t('trips.fromDevice')}</span></button>
    {#if current}
      <button type="button" class="bc-trip-cover-sheet--row" onclick={() => onchoose('')}><Icon name="close" size={22} /><span>{t('trips.noCover')}</span></button>
    {/if}
  </div>
</Sheet>

<style>
  @layer bc.components {
    :global(.sheet-modal.bc-trip-cover-sheet) {
      --f7-sheet-bg-color: var(--bc-drawer);
      height: auto;
      max-height: 92%;
      border-radius: 28px 28px 0 0;
    }

    .bc-trip-cover-sheet--content {
      padding: 20px 0 calc(12px + var(--bc-safe-bottom));
      overflow-y: auto;

      @media (min-width: 768px) {
        padding-top: 0;
      }
    }

    .bc-trip-cover-sheet--grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
      gap: 8px;
      padding: 8px 24px 12px;
    }

    .bc-trip-cover-sheet--photo {
      aspect-ratio: 1;
      padding: 0;
      border: 3px solid transparent;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bc-trip-doc);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .bc-trip-cover-sheet--current {
      border-color: var(--bc-secondary);
    }

    .bc-trip-cover-sheet--row {
      width: 100%;
      min-height: 56px;
      padding: 0 24px;
      border: none;
      display: flex;
      align-items: center;
      gap: 16px;
      background: none;
      color: var(--bc-text);
      font-size: 16px;
      text-align: start;
    }
  }
</style>
