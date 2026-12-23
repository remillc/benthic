<script>
  // @ts-check
  // The picture of a species (task 2026-12-22-653, the *-faune-* boards): the diver's own photo with a small camera badge, else the
  // catalogue's photo (kept on the device, lib/species.svelte.js), else a fish on green water. `size` is its side in px; `radius`
  // its corners; `badge` false hides the camera; `label` true shows « Votre photo » as a pill instead (the observation's big photo).
  import Icon from './Icon.svelte';
  import { cataloguePhotoSrc, ownPhotoSrc } from '../lib/species.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{ speciesId: string, photo?: import('../lib/species.js').CataloguePhoto|null, own?: import('../lib/species.js').OwnPhoto|null,
   *   size?: number, height?: number, radius?: number, full?: boolean, badge?: boolean, label?: boolean, class?: string }}
   */
  let { speciesId, photo = null, own = null, size = 48, height = 0, radius = 10, full = false, badge = true, label = false, class: extra = '' } = $props();

  let src = $state('');
  let failed = $state(false);

  $effect(() => {
    const ownPhoto = own;
    const cat = photo;
    const id = speciesId;
    const big = full;
    let current = true;
    failed = false;
    src = '';
    (ownPhoto ? ownPhotoSrc(ownPhoto) : cataloguePhotoSrc(id, cat, big ? 'full' : 'thumb')).then((s) => {
      if (current) src = s;
    });
    return () => {
      current = false;
    };
  });
</script>

<span class="bc-species-thumb {extra}" role="img" aria-label={t('species.photo')} style="width: {size}px; height: {height || size}px; border-radius: {radius}px">
  {#if src && !failed}
    <img class="bc-species-thumb--image" {src} alt="" loading="lazy" onerror={() => (failed = true)} />
  {:else}
    <span class="bc-species-thumb--fish"><Icon name="fish" size={Math.round(Math.min(size, height || size) * 0.6)} weight={Math.min(size, height || size) > 100 ? 1.2 : 1.4} /></span>
  {/if}
  {#if own && label}
    <span class="bc-species-thumb--pill"><Icon name="cameraLine" size={14} weight={2} />{t('species.yourPhoto')}</span>
  {:else if own && badge}
    <span class="bc-species-thumb--badge" title={t('species.yourPhoto')}><Icon name="cameraLine" size={12} weight={2} /></span>
  {/if}
</span>

<style>
  @layer bc.components {
    .bc-species-thumb {
      position: relative;
      flex: none;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-species-placeholder);
      color: var(--bc-on-species-placeholder);
    }

    .bc-species-thumb--image {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .bc-species-thumb--fish {
      display: flex;
    }

    .bc-species-thumb--badge {
      position: absolute;
      right: 3px;
      bottom: 3px;
      width: 18px;
      height: 18px;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-species-badge);
      color: var(--bc-on-species-badge);
    }

    .bc-species-thumb--pill {
      position: absolute;
      left: 10px;
      bottom: 10px;
      height: 26px;
      padding: 0 10px;
      border-radius: 13px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--bc-species-badge);
      color: var(--bc-on-species-badge);
      font-size: 12px;
    }
  }
</style>
