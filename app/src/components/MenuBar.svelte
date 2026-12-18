<script>
  // @ts-check
  // The title bar of the desktop app on Windows and Linux, with the menus in it (tasks 2026-12-14-597 and 601;
  // docs/mockups/bureau-menus.dc.html, bureau-menus-btplus.dc.html): 36 px on every screen, for both offers; the logo, the menus, the
  // logbook's name in the middle, and at the right end the system's own buttons, drawn over it (desktop/windows.cjs). Its empty parts
  // move the window. A Linux desktop that keeps the system's title bar has the same bar under it, without the name. The Mac has its
  // own (desktop/menu.cjs). What the menus hold and what each item can do now is lib/menu-bar.js; the commands go to the pages through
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
  import { findItem, keysText, letterItem, menuBar, menuKey, menuLetters, nextItem } from '../lib/menu-bar.js';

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
  /** Alt was pressed: the letters of the menus are underlined. */
  let letters = $state(false);

  const ownTitle = /** @type {any} */ (window).benthicDesktop?.titleBar !== 'system';
  /** The name is the Carnet section's: the other mock-ups leave the middle empty. */
  const title = $derived(ownTitle && doc.on && doc.open && navigation.section === 'logbook' ? `${doc.modified ? '• ' : ''}${doc.name} — Benthic` : '');
  let width = $state(0);
  let menusEnd = $state(0);
  /** @type {HTMLElement|undefined} */
  let list = $state();
  $effect(() => {
    if (!list) return;
    const measure = new ResizeObserver(() => (menusEnd = list ? list.offsetLeft + list.offsetWidth : 0));
    measure.observe(list);
    return () => measure.disconnect();
  });
  /** Room for the name in the middle: between the menus and the system's three buttons, whichever is further. */
  const titleRoom = $derived(width - 2 * Math.max(menusEnd + 12, 150));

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
  const menuLetter = $derived(menuLetters(menus.map((m) => m.label)));

  /** What is true now, read when a menu opens or a key is pressed: a dialog, a text field. */
  function look() {
    blocked = !!doc.dialog || !!document.querySelector('.bc-md3-dialog, .dialog.modal-in, .sheet-modal.modal-in, .popup.modal-in:not(.bc-welcome), .bc-open-benthic');
    const el = document.activeElement;
    typing = el instanceof HTMLElement && el.matches(TEXT);
    return el instanceof HTMLElement ? el : null;
  }

  /** @param {string} key @param {{ keyboard?: boolean }} [o] */
  async function show(key, { keyboard = false } = {}) {
    if (!open) {
      const el = look();
      // From the bar itself (Alt, then an arrow): the focus still goes back to the page.
      if (!bar?.contains(el)) before = el;
    }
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
    letters = false;
    if (refocus && bar?.contains(document.activeElement)) before?.focus({ preventScroll: true });
  }

  const desktop = () => /** @type {any} */ (window).benthicDesktop;

  /** The logbook's section, where the page that answers the command is. @param {string} command */
  async function inLogbook(command) {
    if (navigation.section !== 'logbook') {
      showSection('logbook');
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    // Importer, Exporter and Imprimer work at every width (task 2026-12-18-621): the narrow logbook (pages/Logbook.svelte) answers them too.
    if (layout.desktop || command !== 'new') return sendMenuCommand(command);
    f7.views.get('#view-logbook')?.router.navigate('/dives/new');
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

  /** Alt and a letter: its menu. @param {string} key @returns {boolean} */
  function openLetter(key) {
    const i = menuLetter.findIndex((l) => l.letter && l.letter === key.normalize('NFD').charAt(0).toLowerCase());
    if (i < 0) return false;
    letters = true;
    void show(menus[i].key, { keyboard: true });
    return true;
  }

  /** @param {import('../lib/menu-bar.js').Item} item */
  function choose(item) {
    if (item.disabled || item.items) return;
    close();
    run(item.command);
  }

  /** The keyboard comes to the bar (Alt, F10). */
  function enter() {
    before = look();
    letters = true;
    /** @type {HTMLElement|null|undefined} */ (bar?.querySelector('[data-menu]'))?.focus();
  }

  /** The keyboard goes back where it was. */
  function leave() {
    letters = false;
    if (bar?.contains(document.activeElement)) {
      if (before?.isConnected && before !== document.body) before.focus({ preventScroll: true });
      else /** @type {HTMLElement} */ (document.activeElement).blur();
    }
  }

  /** @param {KeyboardEvent} e */
  function barKey(e) {
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      // A letter goes to the next item that starts with it, or opens its menu from the bar.
      e.preventDefault();
      e.stopPropagation();
      if (!open) return void openLetter(e.key);
      const items = subOpen && subAt >= 0 ? (menu?.items[at]?.items ?? []) : (menu?.items ?? []);
      const next = letterItem(items, subOpen && subAt >= 0 ? subAt : at, e.key);
      if (next < 0) return;
      if (subOpen && subAt >= 0) subAt = next;
      else at = next;
      return void focusItem();
    }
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
      } else if (open && letters && e.key === 'Escape') {
        // Opened from the keyboard: back on the bar first, like the system's own menus.
        const button = /** @type {HTMLElement|null|undefined} */ (bar?.querySelector(`[data-menu="${open}"]`));
        close({ refocus: false });
        letters = true;
        button?.focus();
      } else if (open) close();
      else leave();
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

  let altAlone = false;

  /** The system's buttons take the bar's colours: the theme, and the shade of a dialog over it. @returns {() => void} */
  function followLook() {
    if (!ownTitle) return () => {};
    let told = '';
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    let timer;
    const tell = () => {
      const look = { dark: document.documentElement.classList.contains('dark'), dimmed: !bar?.contains(document.elementFromPoint(innerWidth - 160, 18)) };
      if (told === JSON.stringify(look)) return;
      told = JSON.stringify(look);
      void desktop().windowAction?.('titleBar', look)?.catch?.(() => {});
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        tell();
        // Framework7's shade fades out, then is hidden without leaving the page.
        timer = setTimeout(tell, 600);
      }, 30);
    };
    const seen = new MutationObserver(soon);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // The dialogs are put at the end of the body.
    seen.observe(document.body, { childList: true });
    const pages = document.querySelector('.framework7-root');
    if (pages) seen.observe(pages, { childList: true });
    window.addEventListener('resize', soon);
    soon();
    return () => {
      clearTimeout(timer);
      seen.disconnect();
      window.removeEventListener('resize', soon);
    };
  }

  onMount(() => {
    const root = document.documentElement;
    root.classList.add('bc-menu-bar-on');
    /** @param {KeyboardEvent} e */
    const keydown = (e) => {
      // Alt alone, pressed and let go: the bar. Alt and a letter: its menu. AltGr is Ctrl+Alt, and writes.
      if (e.key === 'Alt' && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
        if (!e.repeat) altAlone = true;
        return;
      }
      altAlone = false;
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.getModifierState('AltGraph') && e.key.length === 1 && openLetter(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'F10' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        e.preventDefault();
        if (open) return close();
        return enter();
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
    /** @param {KeyboardEvent} e */
    const keyup = (e) => {
      if (e.key !== 'Alt' || !altAlone) return;
      altAlone = false;
      e.preventDefault();
      if (open) close();
      else if (letters) leave();
      else enter();
    };
    window.addEventListener('keyup', keyup, true);
    const press = () => {
      altAlone = false;
      if (!open) letters = false;
    };
    window.addEventListener('pointerdown', press, true);
    const blur = () => {
      altAlone = false;
      close({ refocus: false });
      letters = false;
    };
    window.addEventListener('blur', blur);
    const stopLook = followLook();
    return () => {
      root.classList.remove('bc-menu-bar-on');
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('blur', blur);
      stopLook();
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
<div class="bc-menu-bar" class:bc-menu-bar--open={!!open} class:bc-menu-bar--plain={!ownTitle} bind:this={bar} bind:clientWidth={width} onmousedown={(e) => e.preventDefault()} onkeydown={barKey}>
  {#if ownTitle}<img class="bc-menu-bar--logo" src="logo-light.svg" alt="" width="20" height="20" draggable="false" />{/if}
  <div class="bc-menu-bar--menus" role="menubar" aria-label={t('desktop.menuBar.label')} bind:this={list}>
  {#each menus as m, mi (m.key)}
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
        aria-keyshortcuts={menuLetter[mi].letter ? `Alt+${menuLetter[mi].letter.toUpperCase()}` : undefined}
        onpointerenter={() => open && open !== m.key && show(m.key)}>{#if letters && menuLetter[mi].at >= 0}{m.label.slice(0, menuLetter[mi].at)}<u>{m.label.charAt(menuLetter[mi].at)}</u>{m.label.slice(menuLetter[mi].at + 1)}{:else}{m.label}{/if}</button>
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
  {#if title && titleRoom > 100}<span class="bc-menu-bar--title" style:max-width="{titleRoom}px">{title}</span>{/if}
</div>

<style>
  @layer bc.components {
    .bc-menu-bar {
      position: fixed;
      inset: 0 0 auto 0;
      /* Over the pages, under the dialogs, whose shade covers it as in the mock-ups. */
      z-index: 10400;
      box-sizing: border-box;
      height: var(--bc-menu-bar-h);
      padding-left: 14px;
      display: flex;
      align-items: center;
      background: var(--bc-title-bar);
      color: var(--bc-text);
      font-size: 13px;
      line-height: 18px;
      user-select: none;
      -webkit-app-region: drag;
    }

    /* The first launch is a popup over the whole window, where « Ouvrir… » and « Quitter » still work. */
    :global(html:has(.popup.bc-welcome.modal-in)) .bc-menu-bar {
      z-index: 12900;
    }

    /* A press beside an open menu closes it: the window's own move would take it. */
    .bc-menu-bar--open {
      z-index: 12900;
      -webkit-app-region: no-drag;
    }

    .bc-menu-bar--plain {
      padding-left: 6px;
      -webkit-app-region: no-drag;
    }

    .bc-menu-bar--logo {
      flex: none;
      margin-right: 8px;
    }

    .bc-menu-bar--menus {
      display: flex;
      align-items: center;
      height: 100%;
      font-family: 'Segoe UI', system-ui, sans-serif;
    }

    .bc-menu-bar--title {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      pointer-events: none;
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
      -webkit-app-region: no-drag;
    }

    .bc-menu-bar--menu {
      display: block;
      padding: 3px 10px;
      border-radius: 4px;

      &:hover,
      &:focus-visible,
      &[aria-expanded='true'] {
        background: var(--bc-secondary-container);
      }
    }

    .bc-menu-bar--panel {
      position: absolute;
      top: 30px;
      left: 2px;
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
