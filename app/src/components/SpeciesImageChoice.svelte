<script>
  // @ts-check
  // The image of a species the diver adds (task 2026-12-24-673; *-faune-saisie, -saisie-image, -saisie-dessins, -saisie-dessin-choisi):
  // the tile (the photo, the chosen drawing on its gradient, or the dashed leaf), « Image de l’espèce », its line, and one control,
  // « Choisir une image ▾ » (« Changer l’image ▾ » once there is one), whose menu offers Photo de la plongée, Galerie and Dessin
  // générique. A photo replaces the drawing; the drawing is kept with the species (lib/species.js, `drawing`) and shows wherever the
  // species shows until a photo exists.
  import Icon from './Icon.svelte';
  import SpeciesThumb from './SpeciesThumb.svelte';
  import SpeciesPhotoChoice from './SpeciesPhotoChoice.svelte';
  import SpeciesDrawingPicker from './SpeciesDrawingPicker.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { SPECIES_DRAWINGS } from '../lib/species-drawings.js';
  import { layout, desktopApp } from '../lib/layout.svelte.js';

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
<div class="bc-species-image-choice" class:bc-species-image-choice--stacked={layout.phone && !desktopApp}>
  {#if chosen}
    <SpeciesThumb speciesId="own:new" own={photo} {drawing} size={140} radius={20} badge={false} />
  {:else}
    <div class="bc-species-image-choice--empty" role="img" aria-label={t('species.noPhoto')}><Icon name="leaf" size={48} weight={1.2} /></div>
  {/if}
  <div class="bc-species-image-choice--texts">
    <span class="bc-species-image-choice--title">{t('species.imageTitle')}</span>
    <span class="bc-species-image-choice--line">{line}</span>
    <div class="bc-species-image-choice--anchor">
      <button type="button" class="bc-species-image-choice--button" bind:this={button} aria-haspopup="menu" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
        {#if chosen}<Icon name="pencilLine" size={20} weight={1.8} />{:else}{@render glyph(PLUS, 20, 1.8)}{/if}{chosen ? t('species.changeImage') : t('species.chooseImage')}{@render glyph(CARET, 18, 2)}
      </button>
      {#if menuOpen}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="bc-species-image-choice--menu" role="menu" tabindex="-1" bind:this={menu} onkeydown={menuKey}>
          <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('dive')}><Icon name="cameraLine" size={22} weight={1.8} />{t('species.divePhoto')}</button>
          <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('gallery')}>{@render glyph(GALLERY, 22, 1.8)}{t('species.gallery')}</button>
          <button type="button" role="menuitem" class="bc-species-image-choice--item" onclick={() => choose('drawing')}>{@render glyph(SPECIES_DRAWINGS.grouper, 22, 1.8)}{t('species.genericDrawing')}</button>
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
  }
</style>
