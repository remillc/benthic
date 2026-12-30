<script>
  // @ts-check
  // The picture of a species (task 2026-12-22-653, the *-faune-* boards): the diver's own photo with a small camera badge, else the
  // catalogue's photo (kept on the device, lib/species.svelte.js), else the drawing of its group on its gradient (task 2026-12-24-665,
  // lib/species-drawings.js; the leaf on grey when it has none), with no badge: a drawing never passes for a photo. `size` is its
  // side in px; `radius` its corners; `badge` false hides the camera; `label` true shows « Votre photo » (or `pill`) as a pill instead (the
  // observation's big photo); `results` true draws the drawing larger, for the search results (task 2026-12-24-670); `stretch` true spans the width of its
  // parent, `size` then giving only the drawing's proportions, and `drawn` sets the drawing's side (the Notes cards, task 2026-12-26-682);
  // `fluid` true leaves its width, height and corners to the CSS of its parent (the Android tablet's species header, task 2026-12-30-694).
  // `onopen` makes it a button that opens the picture full screen (a species' page, task 2026-12-30-695).
  import Icon from './Icon.svelte';
  import { cataloguePhotoSrc, ownPhotoSrc } from '../lib/species.svelte.js';
  import { speciesDrawing, drawingSize } from '../lib/species-drawings.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{ speciesId: string, photo?: import('../lib/species.js').CataloguePhoto|null, own?: import('../lib/species.js').OwnPhoto|null,
   *   drawing?: string|null, size?: number, height?: number, radius?: number, full?: boolean, badge?: boolean, label?: boolean, pill?: string, bigPill?: ''|'md'|'ios', results?: boolean, stretch?: boolean, fluid?: boolean, drawn?: number, onopen?: (() => void)|null, class?: string }}
   */
  let { speciesId, photo = null, own = null, drawing = null, size = 48, height = 0, radius = 10, full = false, badge = true, label = false, pill = '', bigPill = '', results = false, stretch = false, fluid = false, drawn = 0, onopen = null, class: extra = '' } = $props();

  let src = $state('');
  let failed = $state(false);
  const art = $derived(speciesDrawing(drawing));
  /** A photo is on screen; else the drawing, which carries no « Votre photo ». */
  const shown = $derived(!!src && !failed);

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

<svelte:element this={onopen ? 'button' : 'span'} type={onopen ? 'button' : undefined} class="bc-species-thumb {extra}" class:bc-species-thumb--open={!!onopen} role={onopen ? undefined : 'img'} aria-label={onopen ? t('species.openPhoto') : t('species.photo')} onclick={onopen ?? undefined} style="{fluid ? '' : `width: ${stretch ? '100%' : `${size}px`}; height: ${height || size}px; border-radius: ${radius}px; `}background: {art.background}" data-drawing={shown ? null : (art.key ?? 'none')}>
  {#if shown}
    <img class="bc-species-thumb--image" {src} alt="" loading="lazy" onerror={() => (failed = true)} />
  {:else}
    {@const side = drawn || drawingSize(size, height || size, { results })}
    <svg class="bc-species-thumb--drawing" width={side} height={side} viewBox="0 0 24 24" aria-hidden="true"><path d={art.path} /></svg>
  {/if}
  {#if shown && own && label}
    <span class="bc-species-thumb--pill" class:bc-species-thumb--pill-big={!!bigPill} class:bc-species-thumb--pill-ios={bigPill === 'ios'}><Icon name="cameraLine" size={14} weight={2} />{pill || t('species.yourPhoto')}</span>
  {:else if shown && own && badge}
    <span class="bc-species-thumb--badge" title={t('species.yourPhoto')}><Icon name="cameraLine" size={12} weight={2} /></span>
  {/if}
</svelte:element>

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

    /* A picture that opens full screen. */
    .bc-species-thumb--open {
      border: 0;
      padding: 0;
      margin: 0;
      font: inherit;
      cursor: pointer;
    }

    .bc-species-thumb--image {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .bc-species-thumb--drawing {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4;
      stroke-linecap: round;
      stroke-linejoin: round;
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

    /* The phones' observation (faune-observation-android, ios-faune-observation): 12 px from the corner, 28 px high on Android. */
    .bc-species-thumb--pill-big {
      left: 12px;
      bottom: 12px;
      height: 28px;
      border-radius: 14px;
    }

    .bc-species-thumb--pill-ios {
      height: 26px;
      border-radius: 13px;
      font-size: 13px;
    }
  }
</style>
