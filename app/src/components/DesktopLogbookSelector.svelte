<script>
  // @ts-check
  // The logbook button of Windows and Linux (task 2026-12-12-589; docs/mockups/bureau-carnets-selecteur.dc.html): the Carnet
  // title is « Mon carnet ▾ » on a pill, whose menu holds Nouveau carnet…, Renommer le carnet…, Importer…, Exporter le
  // carnet… and Fermer le carnet with their shortcuts. One logbook since 12 December 2026: no recent logbooks, nothing
  // opens another one. The Mac has no button: its menu bar does the same.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { getLogbookName } from '../lib/settings.svelte.js';
  import { logbooks, windowLogbook, newLogbook, closeLogbook } from '../lib/desktop-logbooks.svelte.js';
  import { displayName } from '../lib/desktop-logbooks.js';

  /** « Importer… » and « Exporter le carnet… »: the Carnet's own import and its export dialog on the whole logbook. */
  let { onimport = () => {}, onexport = () => {} } = $props();

  const name = $derived(getLogbookName() || displayName(windowLogbook() ?? { name: '' }, t));
  let open = $state(false);
  /** @type {HTMLElement|undefined} */
  let menu = $state();
  /** @type {HTMLButtonElement|undefined} */
  let pill = $state();

  async function toggle() {
    open = !open;
    if (!open) return;
    await tick();
    /** @type {HTMLElement|null|undefined} */ (menu?.querySelector('[role="menuitem"]'))?.focus();
  }

  function close() {
    open = false;
    pill?.focus();
  }

  /** @param {() => void} action */
  function run(action) {
    open = false;
    action();
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    const items = /** @type {HTMLElement[]} */ ([...(menu?.querySelectorAll('[role="menuitem"]') ?? [])]);
    const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  }

  /**
   * The menu is drawn in <body>, not in the blue band: the band is clipped while the list scrolls (clip-path, the collapsing
   * band), and a clip-path cuts even fixed descendants, so the menu was hidden under the column headers.
   * @param {HTMLElement} node
   */
  function toBody(node) {
    document.body.append(node);
    return { destroy: () => node.remove() };
  }
</script>

<div class="bc-logbook-selector">
  <button
    type="button"
    class="bc-logbook-selector--pill"
    bind:this={pill}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={t('desktopLogbooks.menu.label', { name })}
    onclick={toggle}
  >
    <span class="bc-logbook-selector--title">{name}</span>
    <Icon name="expand" size={20} />
  </button>
  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bc-logbook-selector--scrim" use:toBody onpointerdown={(e) => e.target === e.currentTarget && close()} oncontextmenu={(e) => (e.preventDefault(), close())}>
      <div class="bc-logbook-selector--menu" role="menu" tabindex="-1" bind:this={menu} onkeydown={keydown}>
        <button type="button" role="menuitem" class="bc-logbook-selector--item" onclick={() => run(() => void newLogbook())}>
          <span class="bc-logbook-selector--label">{t('desktopLogbooks.menu.newLogbook')}</span><kbd>Ctrl+Maj+N</kbd>
        </button>
        <button type="button" role="menuitem" class="bc-logbook-selector--item" onclick={() => run(() => (logbooks.renameDialog = true))}>
          <span class="bc-logbook-selector--label">{t('desktopLogbooks.menu.renameLogbook')}</span>
        </button>
        <hr class="bc-logbook-selector--rule" />
        <button type="button" role="menuitem" class="bc-logbook-selector--item" onclick={() => run(onimport)}>
          <span class="bc-logbook-selector--label">{t('desktop.macMenu.import')}</span><kbd>Ctrl+I</kbd>
        </button>
        <button type="button" role="menuitem" class="bc-logbook-selector--item" onclick={() => run(onexport)}>
          <span class="bc-logbook-selector--label">{t('desktop.export.logbook')}</span><kbd>Ctrl+Maj+E</kbd>
        </button>
        <hr class="bc-logbook-selector--rule" />
        <button type="button" role="menuitem" class="bc-logbook-selector--item" onclick={() => run(() => void closeLogbook())}>
          <span class="bc-logbook-selector--label">{t('desktopLogbooks.menu.closeLogbook')}</span><kbd>Ctrl+W</kbd>
        </button>
      </div>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-logbook-selector {
      position: relative;
      display: inline-flex;
      /* Fluid layout: in a narrow window the pill gives way and the logbook's name is cut with an ellipsis. */
      max-width: 100%;
      min-width: 0;
      /* 8 px more between the pill and the summary under it (task 2026-11-29-439). */
      margin-bottom: 8px;
    }
    .bc-logbook-selector--pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 44px;
      padding: 0 12px 0 16px;
      border: none;
      border-radius: 22px;
      /* On the first column's blue band (task 2026-11-29-435): a light pill, the title in white. */
      background: color-mix(in srgb, var(--bc-on-band) 18%, transparent);
      color: var(--bc-on-band);
      font: inherit;
      cursor: pointer;
      max-width: 100%;
      min-width: 0;
      &:focus-visible {
        outline: 2px solid var(--bc-on-band);
        outline-offset: 2px;
      }
    }
    .bc-logbook-selector--title {
      flex: 0 1 auto;
      min-width: 0;
      max-width: 240px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--bc-title-font);
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }
    .bc-logbook-selector--scrim {
      position: fixed;
      inset: 0;
      z-index: 13000;
    }
    .bc-logbook-selector--menu {
      position: fixed;
      top: 52px;
      left: 108px;
      width: 360px;
      max-height: calc(100vh - 68px);
      overflow-y: auto;
      box-sizing: border-box;
      padding: 8px 0;
      border-radius: 12px;
      background: var(--bc-dialog);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
      outline: none;
    }
    .bc-logbook-selector--rule {
      margin: 8px 0;
      border: none;
      border-top: 1px solid var(--bc-separator);
    }
    .bc-logbook-selector--item {
      display: flex;
      align-items: center;
      width: 100%;
      box-sizing: border-box;
      min-height: 52px;
      padding: 4px 16px 4px 46px;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      text-align: start;
      cursor: pointer;
      &:hover, &:focus-visible {
        background: var(--bc-surface-2);
        outline: none;
      }
    }
    .bc-logbook-selector--label {
      flex: 1;
    }
    .bc-logbook-selector--item kbd {
      margin-inline-start: 16px;
      font: inherit;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-logbook-selector--pill {
        transition: box-shadow 120ms linear;
        &:not(:disabled):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-logbook-selector--pill {
        transition: none;
      }
    }
  }
</style>
