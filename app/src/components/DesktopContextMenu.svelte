<script>
  // @ts-check
  // The desktop's right-click menu (task 2026-11-15-169; docs/system-design.md, section 7):
  // 12 dp corners, 44 dp items with an icon, a label and the shortcut on the right; a first
  // line names what the menu acts on. Opens at the pointer, kept inside the window; ↑ ↓ move,
  // Entrée chooses, Échap or a click elsewhere closes.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   x: number, y: number, heading: string,
   *   entries: import('../lib/desktop-table.js').MenuEntry[],
   *   onchoose: (key: string) => void, onclose: () => void,
   *   align?: 'start'|'end',
   * }}
   */
  // align « end »: x is the menu's right edge (a menu opened from a button, aligned to the button's right edge).
  let { x, y, heading, entries, onchoose, onclose, align = 'start' } = $props();

  /** @type {HTMLElement|undefined} */
  let menu = $state();
  let left = $state(0);
  let top = $state(0);

  $effect(() => {
    x;
    y;
    tick().then(() => {
      if (!menu) return;
      const { width, height } = menu.getBoundingClientRect();
      left = Math.max(8, Math.min(align === 'end' ? x - width : x, innerWidth - width - 8));
      top = Math.max(8, Math.min(y, innerHeight - height - 8));
      /** @type {HTMLElement|null} */ (menu.querySelector('.bc-context-menu--item:not(:disabled)'))?.focus();
    });
  });

  // A press anywhere outside the menu closes it, also where the scrim does not reach: the scrim sits in the page's stacking
  // context, under the navigation rail and the band above the window.
  $effect(() => {
    /** @param {PointerEvent} e */
    const outside = (e) => {
      if (menu && e.target instanceof Node && !menu.contains(e.target)) onclose();
    };
    window.addEventListener('pointerdown', outside, true);
    return () => window.removeEventListener('pointerdown', outside, true);
  });

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    const items = /** @type {HTMLElement[]} */ ([...(menu?.querySelectorAll('.bc-context-menu--item:not(:disabled)') ?? [])]);
    const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === 'Escape') {
      e.preventDefault();
      onclose();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  }

  /** @param {string} key */
  function choose(key) {
    onclose();
    onchoose(key);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="bc-context-menu--scrim"
  oncontextmenu={(e) => {
    e.preventDefault();
    onclose();
  }}
>
  <div class="bc-context-menu" role="menu" aria-label={heading} bind:this={menu} style:left="{left}px" style:top="{top}px" tabindex="-1" onkeydown={keydown}>
    {#if heading}<p class="bc-context-menu--heading">{heading}</p>{/if}
    {#each entries as entry, i (entry.key === 'separator' ? `separator${i}` : entry.key)}
      {#if entry.key === 'separator'}
        <div class="bc-context-menu--separator" role="separator"></div>
      {:else if 'label' in entry}
        <button type="button" role="menuitem" class="bc-context-menu--item" class:bc-context-menu--danger={entry.danger} disabled={entry.disabled} aria-disabled={entry.disabled} title={entry.hint ? t(entry.hint) : undefined} onclick={() => choose(entry.key)}>
          <Icon name={/** @type {any} */ (entry.icon)} size={20} />
          <span class="bc-context-menu--label">{entry.text ?? t(entry.label)}{#if entry.badge}<span class="bc-context-menu--badge">{t(entry.badge)}</span>{/if}{#if entry.hint}<span class="bc-context-menu--hint">{t(entry.hint)}</span>{/if}</span>
          {#if entry.shortcut}<kbd class="bc-context-menu--shortcut">{entry.shortcut}</kbd>{/if}
        </button>
      {/if}
    {/each}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-context-menu--scrim {
      position: fixed;
      inset: 0;
      z-index: 13000;
    }
    .bc-context-menu {
      position: fixed;
      min-width: 280px;
      max-width: 360px;
      padding: 8px 0;
      border-radius: 12px;
      background: var(--bc-surface);
      box-shadow:
        0 2px 6px 2px rgb(0 0 0 / 0.15),
        0 1px 2px rgb(0 0 0 / 0.3);
      outline: none;
    }
    .bc-context-menu--heading {
      margin: 0;
      padding: 4px 16px 8px;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-context-menu--item {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 44px;
      padding: 0 16px;
      border: 0;
      background: none;
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      text-align: start;
      cursor: pointer;
      &:disabled {
        opacity: 0.38;
        cursor: default;
      }
      &:not(:disabled):hover, &:focus-visible {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
        outline: none;
      }
    }
    .bc-context-menu--label {
      flex: 1;
    }
    /* The supporting line of a disabled item: why it cannot be chosen. */
    .bc-context-menu--hint {
      display: block;
      padding-block: 2px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }
    /* A pill after the name: the offer the action belongs to (« Benthic+ », bureau-carnet-profil-droite-menu). */
    .bc-context-menu--badge {
      display: inline-flex;
      align-items: center;
      height: 18px;
      margin-inline-start: 8px;
      padding: 0 6px;
      border-radius: 9px;
      background: var(--bc-table-selected);
      color: var(--bc-on-table-selected);
      font-size: 11px;
      font-weight: 700;
      vertical-align: 2px;
    }
    .bc-context-menu--shortcut {
      font: inherit;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-context-menu--danger,
    .bc-context-menu--danger .bc-context-menu--shortcut {
      color: var(--bc-menu-danger);
    }
    .bc-context-menu--separator {
      height: 1px;
      margin: 8px 0;
      background: var(--bc-separator);
    }
  }
</style>
