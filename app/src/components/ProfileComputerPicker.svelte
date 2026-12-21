<script>
  // @ts-check
  // The profile's computer selector (task 2026-12-21-641; bureau-carnet-profil-ordinateurs, bureau-profil-autre-ordinateur,
  // detail-plein-ecran-portrait-ordinateurs-android, ios-profil-plein-ecran-portrait-ordinateurs,
  // android-tablette-profil-plein-ecran-ordinateurs-paysage), shown only when the dive has more than one computer: a button
  // with the shown computer's name (« Perdix AI ▾ »), « Ordinateur » before it above a card's chart and on a phone held
  // upright, alone in a full-screen header. It opens a list of the dive's computers (the main one marked « Principal », the
  // shown one checked, each with its deepest point and its duration), then « Ordinateurs de cette plongée… », which opens the
  // dive's computers sheet. Choosing a computer only changes the profile drawn (lib/profile-computers.js).
  // Arrows, Enter and Space choose; Escape, Tab, Back (lib/back-button.js sends « bc-cancel ») and a tap outside close it.
  import { tick } from 'svelte';
  import { t } from '../lib/i18n.js';
  import { formatDepth, formatDuration } from '../lib/format.js';

  /**
   * @type {{
   *   computers: import('../lib/profile-computers.js').ProfileComputer[],
   *   shown: number,
   *   prefs: import('benthic-core').Prefs,
   *   onpick: (index: number) => void,
   *   oncomputers?: () => void,
   *   label?: boolean,
   *   header?: boolean,
   *   large?: boolean,
   * }}
   */
  let { computers, shown, prefs, onpick, oncomputers = undefined, label = false, header = false, large = false } = $props();

  const current = $derived(computers.find((c) => c.index === shown) ?? computers[0]);
  let open = $state(false);
  /** @type {HTMLButtonElement|undefined} */
  let button = $state();
  /** @type {HTMLElement|undefined} */
  let menu = $state();

  /** The second line of an item: « Principal · 39,0 m · 78 min ». @param {import('../lib/profile-computers.js').ProfileComputer} c */
  const detail = (c) =>
    [c.main ? t('profile.computerMain') : '', c.maxDepthMm > 0 ? formatDepth(c.maxDepthMm, prefs) : '', c.durationSeconds > 0 ? formatDuration(c.durationSeconds, 'minutes') : '']
      .filter(Boolean)
      .join(' · ');

  /** @param {boolean} byKey opened from the keyboard: the shown computer takes the focus */
  async function toggle(byKey) {
    open = !open;
    if (!open) return;
    await tick();
    const item = /** @type {HTMLElement|null|undefined} */ (menu?.querySelector('[aria-selected=true]') ?? menu?.querySelector('[role=option]'));
    if (byKey) item?.focus();
    else menu?.focus({ preventScroll: true });
  }
  function close() {
    if (!open) return;
    open = false;
    button?.focus({ preventScroll: true });
  }
  /** @param {number} index */
  function pick(index) {
    open = false;
    button?.focus({ preventScroll: true });
    if (index !== shown) onpick(index);
  }
  function computersSheet() {
    open = false;
    oncomputers?.();
  }

  $effect(() => {
    if (!open) return;
    /** @param {PointerEvent} e */
    const outside = (e) => {
      const target = /** @type {Node} */ (e.target);
      if (!menu?.contains(target) && !button?.contains(target)) open = false;
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  });

  /** @param {KeyboardEvent} e */
  function keys(e) {
    const items = /** @type {HTMLElement[]} */ ([...(menu?.querySelectorAll('[role=option], .bc-profile-computer--more') ?? [])]);
    const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : items.length - 1;
      items[at < 0 ? 0 : (at + step) % items.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (e.key === 'Tab') open = false;
  }
  /** @param {KeyboardEvent} e @param {number} index */
  function optionKeys(e, index) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    pick(index);
  }
</script>

{#if current}
  <div class="bc-profile-computer" class:bc-profile-computer--in-header={header}>
    {#if label}<span class="bc-profile-computer--label" aria-hidden="true">{t('profile.computer')}</span>{/if}
    <span class="bc-profile-computer--anchor">
    <button
      type="button"
      class="bc-profile-computer--button"
      class:bc-profile-computer--button-large={large}
      class:bc-profile-computer--button-open={open}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-label={t('profile.computerButton', { name: current.short })}
      bind:this={button}
      onclick={(e) => toggle(e.detail === 0)}
    >
      <span class="bc-profile-computer--name">{current.short}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {#if open}
      <!-- svelte-ignore a11y_interactive_supports_focus -->
      <div class="bc-profile-computer--menu" role="listbox" aria-label={t('profile.computerMenu')} tabindex="-1" bind:this={menu} onkeydown={keys} onbc-cancel={close}>
        {#each computers as c (c.index)}
          {@const selected = c.index === shown}
          <div
            class="bc-profile-computer--option"
            class:bc-profile-computer--option-selected={selected}
            role="option"
            aria-selected={selected}
            tabindex="-1"
            onclick={() => pick(c.index)}
            onkeydown={(e) => optionKeys(e, c.index)}
          >
            <svg class="bc-profile-computer--icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"
              ><rect x="5" y="4" width="14" height="16" rx="3" /><rect x="8" y="7" width="8" height="7" rx="1" /></svg
            >
            <span class="bc-profile-computer--text">
              <span class="bc-profile-computer--option-name">{c.name}</span>
              <span class="bc-profile-computer--option-detail bc-value">{detail(c)}</span>
            </span>
            {#if selected}
              <svg class="bc-profile-computer--check" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {/if}
          </div>
        {/each}
        {#if oncomputers}
          <div class="bc-profile-computer--divider" role="presentation"></div>
          <button type="button" class="bc-profile-computer--more" tabindex="-1" onclick={computersSheet}>{t('profile.computersOfDive')}</button>
        {/if}
      </div>
    {/if}
    </span>
  </div>
{/if}

<style>
  @layer bc.components {
    /* The row above a card's chart (bureau-carnet-profil-ordinateurs): « Ordinateur » and the button, 40 px high. */
    .bc-profile-computer {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    /* In a full-screen header, right after the title; the chips right after it (the header keeps the zoom buttons right). */
    .bc-profile-computer--in-header {
      flex: none;
    }

    /* The button: 30 px in a header and in the desktop's card, 32 px on a phone held upright; outlined, tonal while open. */
    .bc-profile-computer--button {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      width: auto;
      height: 30px;
      max-width: 220px;
      padding: 0 8px 0 10px;
      box-sizing: border-box;
      border: 1px solid var(--bc-profile-computer-outline);
      border-radius: 8px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;

      svg {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      :global(html.ios) & {
        border-radius: 16px;
      }
    }
    /* A phone held upright (detail-plein-ecran-portrait-ordinateurs-android): 32 px, 14 px text. */
    .bc-profile-computer--button-large {
      height: 32px;
      padding: 0 8px 0 12px;
      font-size: 14px;
    }
    .bc-profile-computer--button-open {
      border-color: var(--bc-secondary);
      background: var(--bc-selected-container);
      color: var(--bc-secondary);
    }
    .bc-profile-computer--name {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    /* The list (bureau-carnet-profil-ordinateurs): 300 px, under the button, its left edge on the button's. */
    .bc-profile-computer--menu {
      position: absolute;
      top: calc(100% + 5px);
      left: 0;
      z-index: 20;
      width: 300px;
      max-width: calc(100vw - 32px);
      padding: 6px 0;
      box-sizing: border-box;
      border-radius: 10px;
      background: var(--bc-surface);
      color: var(--bc-text);
      box-shadow:
        0 8px 24px rgba(0, 0, 0, 0.18),
        0 1px 3px rgba(0, 0, 0, 0.12);
      outline: none;

      :global(html.dark) & {
        background: var(--bc-surface-container-highest);
      }
    }
    .bc-profile-computer--anchor {
      position: relative;
      display: inline-flex;
      min-width: 0;
    }
    .bc-profile-computer--option {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      cursor: pointer;
      outline: none;

      &:hover,
      &:focus-visible {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
    }
    .bc-profile-computer--option-selected,
    .bc-profile-computer--option-selected:hover {
      background: var(--bc-selected-container);
    }
    .bc-profile-computer--icon {
      flex: none;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1.8;
      stroke-linejoin: round;
    }
    .bc-profile-computer--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .bc-profile-computer--option-name {
      font-size: 14px;
      color: var(--bc-text);
    }
    .bc-profile-computer--option-selected .bc-profile-computer--option-name {
      font-weight: 600;
    }
    .bc-profile-computer--option-detail {
      font-size: 12px;
      color: var(--bc-text-2);
    }
    .bc-profile-computer--check {
      flex: none;
      fill: none;
      stroke: var(--bc-secondary);
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bc-profile-computer--divider {
      height: 1px;
      margin: 6px 0;
      background: var(--bc-separator);
    }
    .bc-profile-computer--more {
      display: block;
      width: 100%;
      padding: 8px 14px;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      text-align: start;
      cursor: pointer;
      outline: none;

      &:hover,
      &:focus-visible {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
    }
  }
</style>
