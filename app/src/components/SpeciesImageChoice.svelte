<script>
  // @ts-check
  // The image of a species the diver adds (task 2026-12-24-673; *-faune-saisie, -saisie-image, -saisie-dessins, -saisie-dessin-choisi):
  // the tile (the photo, the chosen drawing on its gradient, or the dashed leaf), « Image de l’espèce », its line, and one control,
  // « Choisir une image ▾ » (« Changer l’image ▾ » once there is one), whose menu offers Photo de la plongée, Galerie and Dessin
  // générique. A photo replaces the drawing; the drawing is kept with the species (lib/species.js, `drawing`) and shows wherever the
  // species shows until a photo exists.
  // Each device's look (lib/species-look.js): the Android phone's column (faune-saisie*-android: a 192 px tile, the line, the control
  // centred), the iPhone's (ios-faune-saisie*: a tile as wide as the sheet, « Choisir une image » as a blue link above the line, the
  // system's menu), the iPad's (tablette-faune-saisie*: a 120 px tile beside the title, the line and the link).
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDrawingPicker from './SpeciesDrawingPicker.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { SPECIES_DRAWINGS } from '../lib/species-drawings.js';
  import { speciesLook } from '../lib/species-look.js';

  // The boards' line glyphs (24 grid): the plus, the menu's caret, the gallery's picture.
  const PLUS = 'M12 5v14M5 12h14';
  const CARET = 'M7 10l5 5 5-5';
  const GALLERY = 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4';

  /**
   * @type {{ diveId: string, name: string, photo: import('../lib/species.js').OwnPhoto|null, drawing: string|null }}
   */
  let { diveId, name, photo = $bindable(null), drawing = $bindable(null) } = $props();

  let menuOpen = $state(false);
  let picking = $state(false);
  /** @type {any} */
  let photos = $state();
  /** @type {HTMLElement|undefined} */
  let menu = $state();
  /** @type {HTMLButtonElement|undefined} */
  let button = $state();

  const chosen = $derived(!!photo || !!drawing);
  const look = $derived(speciesLook());
  const iosLook = $derived(look === 'ios-phone' || look === 'ios-pad');
  /** The tile: 192 px on an Android phone, as wide as the sheet and 150 px high on an iPhone, 120 on an iPad, 140 in a dialog. */
  const tile = $derived(look === 'page' ? { w: 192, h: 192, r: 28 } : look === 'ios-phone' ? { w: 358, h: 150, r: 12 } : look === 'ios-pad' ? { w: 120, h: 120, r: 12 } : { w: 140, h: 140, r: 20 });
  const lang = $derived(currentLanguage());
  /** The drawing's label inside a sentence: lower case, except in German, where nouns keep their capital. */
  const drawingWord = $derived(drawing ? (lang.startsWith('de') ? t(`species.drawingName.${drawing}`) : t(`species.drawingName.${drawing}`).toLocaleLowerCase(lang)) : '');
  const line = $derived(photo ? t('species.imagePhotoLine') : drawing ? t('species.drawingChosen', { name: drawingWord }) : t('species.imageLine'));

  /** @param {'dive'|'gallery'|'drawing'} what */
  function choose(what) {
    menuOpen = false;
    if (what === 'dive') photos?.pickDivePhoto();
    else if (what === 'gallery') photos?.pickGallery();
    else picking = true;
  }

  /** @param {import('../lib/species.js').OwnPhoto} p */
  function photoChosen(p) {
    photo = p;
  }

  // The menu closes on a touch outside it, on Escape and on the system Back (lib/back-button.js sends « bc-cancel »).
  $effect(() => {
    if (!menuOpen || !menu) return;
    const el = menu;
    const cancel = () => {
      menuOpen = false;
      button?.focus();
    };
    /** @param {PointerEvent} e */
    const outside = (e) => {
      if (!el.contains(/** @type {Node} */ (e.target)) && !button?.contains(/** @type {Node} */ (e.target))) menuOpen = false;
    };
    el.addEventListener('bc-cancel', cancel);
    document.addEventListener('pointerdown', outside, true);
    queueMicrotask(() => el.focus({ preventScroll: true }));
    return () => {
      el.removeEventListener('bc-cancel', cancel);
      document.removeEventListener('pointerdown', outside, true);
    };
  });

  /** @param {KeyboardEvent} e */
  function menuKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      menuOpen = false;
      button?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = /** @type {HTMLElement[]} */ ([...(menu?.querySelectorAll('[role="menuitem"]') ?? [])]);
      const i = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }
</script>

{#snippet glyph(/** @type {string} */ d, /** @type {number} */ size, /** @type {number} */ weight)}
  <svg class="bc-species-image-choice--glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style="stroke-width: {weight}"><path {d} /></svg>
{/snippet}

<!-- A phone (faune-saisie-android): the tile above, the line and the control centred under it. -->
<div class="bc-species-image-choice bc-species-image-choice--{look}" class:bc-species-image-choice--stacked={look === 'page' || look === 'ios-phone'} class:bc-species-image-choice--ios={iosLook}>
  {#if chosen}
    <SpeciesThumb speciesId="own:new" own={photo} {drawing} size={tile.w} height={tile.h} radius={tile.r} badge={false} class="bc-species-image-choice--tile" />
  {:else}
    <div class="bc-species-image-choice--empty" role="img" aria-label={t('species.noPhoto')} style="width: {tile.w}px; height: {tile.h}px; border-radius: {tile.r}px"><Icon name="leaf" size={look === 'page' ? 64 : iosLook ? (look === 'ios-pad' ? 40 : 48) : 48} weight={look === 'page' ? 1.2 : iosLook ? 1.3 : 1.2} /></div>
  {/if}
  <div class="bc-species-image-choice--texts">
    <span class="bc-species-image-choice--title">{t('species.imageTitle')}</span>
    <span class="bc-species-image-choice--line">{line}</span>
    <div class="bc-species-image-choice--anchor">
      <button type="button" class="bc-species-image-choice--button" bind:this={button} aria-haspopup="menu" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
        {#if iosLook}{chosen ? t('species.changeImage') : t('species.chooseImage')}{:else}{#if chosen}<Icon name="pencilLine" size={20} weight={1.8} />{:else}{@render glyph(PLUS, 20, 1.8)}{/if}{chosen ? t('species.changeImage') : t('species.chooseImage')}{@render glyph(CARET, 18, 2)}{/if}
      </button>
      {#if menuOpen}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="bc-species-image-choice--menu" role="menu" tabindex="-1" bind:this={menu} onkeydown={menuKey}>
          {#if iosLook}
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('dive')}><span>{t('species.divePhoto')}</span><Icon name="cameraLine" size={20} weight={1.7} /></button>
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('gallery')}><span>{t('species.gallery')}</span>{@render glyph(GALLERY, 20, 1.7)}</button>
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('drawing')}><span>{t('species.genericDrawing')}</span>{@render glyph(SPECIES_DRAWINGS.grouper, 20, 1.7)}</button>
          {:else}
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('dive')}><Icon name="cameraLine" size={22} weight={1.8} />{t('species.divePhoto')}</button>
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('gallery')}>{@render glyph(GALLERY, 22, 1.8)}{t('species.gallery')}</button>
            <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('drawing')}>{@render glyph(SPECIES_DRAWINGS.grouper, 22, 1.8)}{t('species.genericDrawing')}</button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  <SpeciesPhotoChoice bind:this={photos} {diveId} buttons={false} change onchosen={photoChosen} />
</div>

{#if picking}
  <SpeciesDrawingPicker {name} value={drawing} onback={() => (picking = false)} onpick={(k) => { drawing = k; picking = false; }} />
{/if}

<style>
  @layer bc.components {
    .bc-species-image-choice {
      margin: 0 24px;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .bc-species-image-choice--stacked {
      flex-direction: column;
      text-align: center;

      & .bc-species-image-choice--texts {
        align-items: center;
      }

      & .bc-species-image-choice--title {
        display: none;
      }
    }

    .bc-species-image-choice--empty {
      flex: none;
      width: 140px;
      height: 140px;
      box-sizing: border-box;
      border: 1px dashed var(--bc-outline);
      border-radius: 20px;
      background: var(--bc-surface);
      color: var(--bc-species-empty-icon);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-species-image-choice--texts {
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .bc-species-image-choice--title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-species-image-choice--line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-species-image-choice--anchor {
      position: relative;
      margin-top: 4px;
    }

    .bc-species-image-choice--button {
      width: auto;
      height: 40px;
      padding: 0 16px 0 12px;
      border: none;
      border-radius: 20px;
      background: var(--bc-species-tonal);
      color: var(--bc-on-species-tonal);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .bc-species-image-choice--glyph {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-species-image-choice--menu {
      position: absolute;
      left: 0;
      top: calc(100% - 3px);
      z-index: 5;
      width: 260px;
      padding: 8px 0;
      border-radius: 8px;
      background: var(--bc-species-menu);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
      outline: none;
    }

    .bc-species-image-choice--item {
      width: 100%;
      height: 48px;
      padding: 0 16px 0 12px;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 12px;

      & :global(svg) {
        color: var(--bc-text-2);
      }

      &:focus-visible {
        outline: none;
        background: var(--bc-surface-2);
      }
    }

    /* ---- An Android phone (faune-saisie*-android) ---- */
    .bc-species-image-choice--page {
      margin: 16px 16px 0;
      gap: 12px;

      & .bc-species-image-choice--texts {
        gap: 8px;
      }

      & .bc-species-image-choice--line {
        max-width: 320px;
      }

      & .bc-species-image-choice--anchor {
        margin-top: 0;
      }

      /* 8 px under the button (faune-saisie-image-android). */
      & .bc-species-image-choice--menu {
        top: calc(100% + 8px);
        left: 50%;
        transform: translateX(-50%);
      }
    }

    /* ---- iPhone and iPad (ios-faune-saisie*, tablette-faune-saisie*) ---- */
    .bc-species-image-choice--ios {
      & .bc-species-image-choice--empty {
        border-color: var(--bc-species-ios-dashed);
        color: var(--bc-species-ios-dashed);
      }

      & .bc-species-image-choice--title {
        font-size: 17px;
        font-weight: 600;
      }

      & .bc-species-image-choice--line {
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-species-ios-secondary);
      }

      & .bc-species-image-choice--anchor {
        margin-top: 0;
      }

      & .bc-species-image-choice--button {
        height: auto;
        padding: 0;
        border-radius: 0;
        background: transparent;
        color: var(--bc-species-accent);
        font-size: 17px;
        font-weight: 400;
      }

      & .bc-species-image-choice--menu {
        top: calc(100% + 6px);
        width: 250px;
        padding: 0;
        border-radius: 13px;
        overflow: hidden;
        background: var(--bc-species-ios-menu);
        box-shadow: 0 8px 30px rgb(0 0 0 / 0.22);
      }

      & .bc-species-image-choice--item {
        height: 44px;
        padding: 0 16px;
        justify-content: space-between;
        font-size: 17px;
        color: var(--bc-species-ios-ink);

        & :global(svg) {
          color: var(--bc-species-ios-ink);
        }

        & + .bc-species-image-choice--item {
          border-top: 0.5px solid var(--bc-species-ios-menu-line);
        }
      }
    }

    .bc-species-image-choice--ios-phone {
      margin: 16px 16px 0;
      gap: 10px;
      align-items: stretch;

      & :global(.bc-species-image-choice--tile),
      & .bc-species-image-choice--empty {
        width: 100% !important;
      }

      /* The board (iphone-faune-saisie-image) opens the menu under the line, not under the link above it. */
      & .bc-species-image-choice--texts {
        position: relative;
        gap: 4px;
      }

      & .bc-species-image-choice--anchor {
        position: static;
        order: -1;
      }

      & .bc-species-image-choice--menu {
        top: calc(100% + 7px);
        left: 50%;
        transform: translateX(-50%);
      }
    }

    .bc-species-image-choice--ios-pad {
      margin: 0;
      padding: 16px 20px 0;

      & .bc-species-image-choice--texts {
        gap: 6px;
      }

      /* 10 px under the link (tablette-faune-saisie-image). */
      & .bc-species-image-choice--menu {
        top: calc(100% + 10px);
      }
    }
  }
</style>
