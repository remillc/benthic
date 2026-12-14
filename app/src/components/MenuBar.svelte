<script>
  // @ts-check
  // The menu bar of the desktop app on Windows and Linux (task 2026-12-14-597; docs/mockups/bureau-menus.dc.html,
  // bureau-menus-benthic-plus.dc.html): 28 px under the title bar, on every screen, for both offers; the Mac has its own
  // (desktop/menu.cjs). What the menus hold and what each item can do now is lib/menu-bar.js; the commands go to the pages through
  // lib/menu-commands.js, to the document (lib/document-ui.svelte.js) or to the window (desktop/windows.cjs). The bar never takes the
  // focus with the mouse, so « Copier » and « Coller » act where the diver was; with the keyboard (F10, then the arrows) the focus goes
  // back there before the command runs.
  import { onMount, tick } from 'svelte';
  import { f7 } from 'framework7-svelte';
  import { t } from '../lib/i18n.js';
  import { layout } from '../lib/layout.svelte.js';
  import { navigation, openAbout, openSettings, showSection } from '../lib/navigation.svelte.js';
  import { accessEnforced, access, activationScreen, desktopReadOnly } from '../lib/desktop-access.svelte.js';
  import { noLogbook } from '../lib/desktop-logbooks.svelte.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { desk } from '../lib/desktop-logbook.svelte.js';
  import { canMerge } from '../lib/multi-dive.js';
  import { stepSize } from '../lib/text-size.svelte.js';
  import { doc } from '../lib/document-state.svelte.js';
  import { sendMenuCommand } from '../lib/menu-commands.js';
  import { findItem, keysText, menuBar, menuKey, nextItem } from '../lib/menu-bar.js';

  const TEXT = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [contenteditable="true"]';

  /** The menu open, '' for none; the item and the submenu's item the keyboard is on. */
  let open = $state('');
  let at = $state(-1);
  let subOpen = $state(false);
  let subAt = $state(-1);
  /** What the page was doing when the menu opened. */
  let typing = $state(false);
  let blocked = $state(false);
  /** @type {HTMLElement|null} */
  let before = null;
  /** @type {HTMLElement|undefined} */
  let bar = $state();

  const shown = $derived(!noLogbook && !logbook.welcome && !logbook.error && !logbook.loading && (!accessEnforced || access.ready) && activationScreen(false) === '');
  const menus = $derived(
    menuBar(
      {
        documents: doc.on,
        profile: navigation.profile,
        logbook: shown,
        canOpen: doc.on && access.signedIn && (!noLogbook || activationScreen(true, true) === ''),
        readOnly: desktopReadOnly(),
        wide: layout.desktop,
        blocked,
        section: navigation.section,
        selected: desk.selection.ids.length,
        mergeable: canMerge(logbook.dives, desk.selection.ids).ok,
        typing,
        recents: doc.recents.filter((r) => !doc.open || r.id !== doc.id),
      },
      t,
    ),
  );
  const menu = $derived(menus.find((m) => m.key === open));

  /** What is true now, read when a menu opens or a key is pressed: a dialog, a text field. */
  function look() {
    blocked = !!doc.dialog || !!document.querySelector('.bc-md3-dialog, .dialog.modal-in, .sheet-modal.modal-in, .popup.modal-in:not(.bc-welcome), .bc-open-benthic');
    const el = document.activeElement;
    typing = el instanceof HTMLElement && el.matches(TEXT);
    return el instanceof HTMLElement ? el : null;
  }

  /** @param {string} key @param {{ keyboard?: boolean }} [o] */
  async function show(key, { keyboard = false } = {}) {
    if (!open) before = look();
    open = key;
    subOpen = false;
    subAt = -1;
    at = keyboard ? nextItem(menus.find((m) => m.key === key)?.items ?? [], -1, 1) : -1;
    if (keyboard) await focusItem();
  }

  async function focusItem() {
    await tick();
    /** @type {HTMLElement|null|undefined} */ (bar?.querySelector(subAt >= 0 ? `[data-sub="${subAt}"]` : at >= 0 ? `[data-item="${at}"]` : `[data-menu="${open}"]`))?.focus();
  }

  function close({ refocus = true } = {}) {
    if (!open) return;
    open = '';
    at = -1;
    subOpen = false;
    if (refocus && bar?.contains(document.activeElement)) before?.focus({ preventScroll: true });
  }

  const desktop = () => /** @type {any} */ (window).benthicDesktop;

  /** The logbook's section, where the page that answers the command is. @param {string} command */
  async function inLogbook(command) {
    if (navigation.section !== 'logbook') {
      showSection('logbook');
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    if (layout.desktop) return sendMenuCommand(command);
    if (command === 'new') f7.views.get('#view-logbook')?.router.navigate('/dives/new');
  }

  /** @param {string} command */
  function run(command) {
    switch (command) {
      case 'settings':
        return openSettings();
      case 'about':
        return openAbout();
      case 'quit':
      case 'fullScreen':
      case 'cut':
        return void desktop().windowAction?.(command);
      case 'copy':
      case 'paste':
        if (typing) return void desktop().windowAction?.(command);
        return sendMenuCommand(command);
      case 'selectAll':
        if (typing) return /** @type {HTMLInputElement} */ (document.activeElement)?.select?.();
        return sendMenuCommand(command);
      case 'undo':
      case 'redo':
      case 'delete':
        if (typing) return void document.execCommand(command);
        return sendMenuCommand(command);
      case 'text:bigger':
        return stepSize(1);
      case 'text:smaller':
        return stepSize(-1);
      case 'text:actual':
        return stepSize(0);
      case 'new':
      case 'import':
      case 'export':
      case 'print':
      case 'columns':
        return void inLogbook(command);
      default:
        // The sections (lib/desktop-shell.js), the selected dives, the document (components/DocumentHost.svelte).
        sendMenuCommand(command);
    }
  }

  /** @param {import('../lib/menu-bar.js').Item} item */
  function choose(item) {
    if (item.disabled || item.items) return;
    close();
    run(item.command);
  }

  /** @param {KeyboardEvent} e */
  function barKey(e) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Escape', 'Enter', ' ', 'Tab', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const items = menu?.items ?? [];
    const sub = subOpen && subAt >= 0 ? (items[at]?.items ?? []) : null;
    const step = e.key === 'ArrowDown' ? 1 : -1;
    const which = open || /** @type {HTMLElement} */ (document.activeElement)?.dataset?.menu || menus[0].key;
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (sub && e.key === 'Escape') {
        subOpen = false;
        subAt = -1;
        void focusItem();
      } else if (open) close();
      else before?.focus({ preventScroll: true });
    } else if (!open) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const next = menus[(menus.findIndex((m) => m.key === which) + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length];
        /** @type {HTMLElement|null|undefined} */ (bar?.querySelector(`[data-menu="${next.key}"]`))?.focus();
      } else void show(which, { keyboard: true });
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (sub) subAt = nextItem(sub, subAt, step);
      else at = nextItem(items, at, step);
      void focusItem();
    } else if (e.key === 'Home' || e.key === 'End') {
      at = e.key === 'Home' ? nextItem(items, -1, 1) : nextItem(items, 0, -1);
      void focusItem();
    } else if (e.key === 'ArrowRight' && items[at]?.items && !sub) {
      subOpen = true;
      subAt = 0;
      void focusItem();
    } else if (e.key === 'ArrowLeft' && sub) {
      subOpen = false;
      subAt = -1;
      void focusItem();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      void show(menus[(menus.findIndex((m) => m.key === open) + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length].key, { keyboard: true });
    } else {
      const item = sub ? sub[subAt] : items[at];
      if (item?.items) {
        subOpen = true;
        subAt = 0;
        void focusItem();
      } else if (item) choose(item);
    }
  }

  onMount(() => {
    const root = document.documentElement;
    root.classList.add('bc-menu-bar-on');
    /** @param {KeyboardEvent} e */
    const keydown = (e) => {
      if (e.key === 'F10' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        e.preventDefault();
        if (open) return close();
        before = look();
        /** @type {HTMLElement|null|undefined} */ (bar?.querySelector('[data-menu]'))?.focus();
        return;
      }
      const command = menuKey(e, { documents: doc.on, profile: navigation.profile });
      if (!command) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      look();
      if (findItem(menus, command)?.disabled !== false) return;
      close();
      run(command);
    };
    // First: the pages listen on the window too, and some of these keys are theirs when the bar is not there (the Mac).
    window.addEventListener('keydown', keydown, true);
    const blur = () => close({ refocus: false });
    window.addEventListener('blur', blur);
    return () => {
      root.classList.remove('bc-menu-bar-on');
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('blur', blur);
    };
  });
</script>

{#snippet line(/** @type {import('../lib/menu-bar.js').Item} */ item, /** @type {Record<string, any>} */ more)}
  <button
    type="button"
    role="menuitem"
    tabindex="-1"
    class="bc-menu-bar--item"
    aria-disabled={item.disabled || undefined}
    aria-haspopup={item.items ? 'menu' : undefined}
    aria-keyshortcuts={item.keys?.replace('Ctrl', 'Control') || undefined}
    onclick={() => choose(item)}
    {...more}
  >
    <span class="bc-menu-bar--label">{item.label}</span>
    {#if item.items}<span class="bc-menu-bar--more" aria-hidden="true">›</span>{:else if item.keys}<span class="bc-menu-bar--keys" aria-hidden="true">{keysText(item.keys, t)}</span>{/if}
  </button>
{/snippet}

{#if open}<div class="bc-menu-bar--away" aria-hidden="true" onpointerdown={() => close()}></div>{/if}
<!-- A press keeps the focus, and the selection of a text field, where they are. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<div class="bc-menu-bar" role="menubar" aria-label={t('desktop.menuBar.label')} bind:this={bar} onmousedown={(e) => e.preventDefault()} onkeydown={barKey}>
  {#each menus as m (m.key)}
    <div class="bc-menu-bar--place" role="none">
      <button
        type="button"
        role="menuitem"
        tabindex="-1"
        class="bc-menu-bar--menu"
        data-menu={m.key}
        aria-haspopup="menu"
        aria-expanded={open === m.key}
        onclick={() => (open === m.key ? close() : show(m.key))}
        onpointerenter={() => open && open !== m.key && show(m.key)}>{m.label}</button>
      {#if open === m.key}
        <div class="bc-menu-bar--panel" class:bc-menu-bar--wide={m.wide} role="menu" aria-label={m.label}>
          {#each m.items as item, i (i)}
            {#if !item}
              <div class="bc-menu-bar--rule" role="separator"></div>
            {:else}
              <div class="bc-menu-bar--row" role="none" onpointerenter={() => ((subOpen = !!item.items && !item.disabled), (subAt = -1), (at = -1))}>
                {@render line(item, { 'data-item': i, 'aria-expanded': item.items ? subOpen : undefined })}
                {#if item.items && subOpen}
                  <div class="bc-menu-bar--panel bc-menu-bar--sub" role="menu" aria-label={item.label}>
                    {#each item.items as sub, j (sub.command)}{@render line(sub, { 'data-sub': j })}{/each}
                  </div>
                {/if}
              </div>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</div>

<style>
  @layer bc.components {
    .bc-menu-bar {
      position: fixed;
      inset: 0 0 auto 0;
      /* Over the pages and Framework7's popups, under the app's dialogs, whose scrim covers it as in the mock-ups. */
      z-index: 12900;
      box-sizing: border-box;
      height: var(--bc-menu-bar-h);
      padding: 0 6px;
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--bc-table-divider);
      background: var(--bc-background);
      color: var(--bc-text);
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 13px;
      line-height: 18px;
      user-select: none;
    }

    .bc-menu-bar--away {
      position: fixed;
      inset: 0;
      z-index: 12890;
    }

    .bc-menu-bar--place {
      position: relative;
    }

    .bc-menu-bar--menu,
    .bc-menu-bar--item {
      /* Framework7 makes every button 100 % wide. */
      width: auto;
      border: none;
      background: none;
      color: inherit;
      font: inherit;
      outline: none;
      cursor: default;
    }

    .bc-menu-bar--menu {
      display: block;
      padding: 2px 10px 3px;
      border-radius: 4px;

      &:hover,
      &:focus-visible,
      &[aria-expanded='true'] {
        background: var(--bc-field-rest);
      }
    }

    .bc-menu-bar--panel {
      position: absolute;
      top: 25px;
      left: 0;
      box-sizing: border-box;
      width: 250px;
      padding: 4px 0;
      border-radius: 8px;
      background: var(--bc-menu-panel);
      box-shadow:
        0 8px 24px rgb(0 0 0 / 0.18),
        0 0 0 1px var(--bc-menu-panel-edge);
    }

    .bc-menu-bar--wide {
      width: 290px;
    }

    .bc-menu-bar--row {
      position: relative;
    }

    .bc-menu-bar--sub {
      top: -4px;
      left: calc(100% - 4px);
      max-height: 320px;
      overflow-y: auto;
    }

    .bc-menu-bar--item {
      display: flex;
      align-items: center;
      width: calc(100% - 8px);
      height: 28px;
      margin: 0 4px;
      padding: 0 12px;
      border-radius: 4px;
      text-align: start;

      &:hover:not([aria-disabled]),
      &:focus {
        background: var(--bc-selected-container);
      }

      &[aria-disabled] {
        color: var(--bc-open-benthic-disabled);
      }
    }

    .bc-menu-bar--label {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-menu-bar--keys,
    .bc-menu-bar--more {
      margin-inline-start: 16px;
      color: var(--bc-menu-keys);

      [aria-disabled] > & {
        color: inherit;
      }
    }

    .bc-menu-bar--rule {
      height: 1px;
      margin: 4px 10px;
      background: var(--bc-table-divider);
    }
  }
</style>
