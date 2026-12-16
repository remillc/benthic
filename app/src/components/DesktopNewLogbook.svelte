<script>
  // @ts-check
  // « Nouveau carnet… » of the desktop app (task 2026-12-12-589; docs/mockups/bureau-nouveau-carnet-remplacer.dc.html): the
  // name of the new logbook and, when the open one has dives, the warning that it replaces them, with « Exporter
  // d’abord… », « Annuler » and « Remplacer » (red). « Remplacer » empties the logbook in place, the phones' « Remplacer
  // ce carnet » path (lib/logbook.svelte.js replaceOpenLogbook, with its safety copy), and names it.
  import Md3Dialog from './Md3Dialog.svelte';
  import TextField from './TextField.svelte';
  import LoadingIndicator from './LoadingIndicator.svelte';
  import { tick } from 'svelte';
  import { t } from '../lib/i18n.js';
  import { validLogbookName } from '../lib/desktop-logbooks.js';

  /**
   * @type {{ current: string, dives: number, initialName: string, onclose: () => void, onexport: (name: string) => unknown,
   *   onreplace: (name: string) => Promise<void> }}
   */
  let { current, dives, initialName, onclose, onexport, onreplace } = $props();
  // svelte-ignore state_referenced_locally
  let name = $state(initialName);
  let busy = $state(false);
  let error = $state('');
  /** @type {HTMLElement|undefined} */
  let field = $state();
  const valid = $derived(validLogbookName(name));

  $effect(() => {
    const timer = setTimeout(() => {
      const input = field?.querySelector('input');
      input?.focus();
      input?.select();
    }, 0);
    return () => clearTimeout(timer);
  });

  function cancel() {
    if (!busy) onclose();
  }

  async function exportFirst() {
    if (busy) return;
    busy = true;
    try {
      await onexport(name.trim());
    } catch (e) {
      console.error('Exporting the logbook first', e);
    } finally {
      busy = false;
    }
  }

  async function replace() {
    if (busy || !valid) return;
    busy = true;
    error = '';
    try {
      // Emptying a logbook of a thousand dives takes a few seconds: the loading indicator is drawn before the work starts.
      await tick();
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      await onreplace(name.trim());
      onclose();
    } catch (e) {
      console.error('Replacing the logbook', /** @type {any} */ (e)?.message);
      error = t('desktopLogbooks.new.failed');
    } finally {
      busy = false;
    }
  }

  /** @param {KeyboardEvent} event */
  function keydown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      replace();
    }
  }
</script>

<Md3Dialog class="bc-new-logbook" title={t('desktopLogbooks.new.title')} oncancel={cancel}>
  {#snippet children()}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bc-new-logbook--field" bind:this={field} onkeydown={keydown}>
      <TextField label={t('desktopLogbooks.new.name')} bind:value={name} disabled={busy} />
    </div>
    {#if dives > 0}<p class="bc-new-logbook--text">{t(dives === 1 ? 'desktopLogbooks.new.replacesOne' : 'desktopLogbooks.new.replaces', { name: current, n: dives })}</p>{/if}
    {#if error}<p class="bc-new-logbook--error" role="alert">{error}</p>{/if}
  {/snippet}
  {#snippet actions()}
    {#if dives > 0}<button type="button" class="bc-md3-dialog--start bc-md3-dialog--link" disabled={busy} onclick={exportFirst}>{t('desktopLogbooks.new.exportFirst')}</button>{/if}
    <button type="button" class="bc-md3-dialog--link" disabled={busy} onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" class="bc-md3-dialog--filled" class:bc-new-logbook--danger={dives > 0} disabled={busy || !valid} aria-busy={busy} onclick={replace}>{#if busy}<LoadingIndicator size={18} label="" />{/if}{t(dives > 0 ? 'desktopLogbooks.new.replace' : 'desktopLogbooks.new.create')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    .bc-new-logbook--field {
      --bc-field-margin: 24px;
    }
    .bc-new-logbook--text {
      margin: 16px 24px 0;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }
    .bc-new-logbook--error {
      margin: 12px 24px 0;
      color: var(--bc-alarm);
    }
    /* A busy button keeps its size and place: the indicator comes before its label (docs/system-design.md, « A busy button »). */
    :global(.bc-md3-dialog--actions) .bc-md3-dialog--filled[aria-busy='true'] {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    :global(.bc-md3-dialog--actions) .bc-new-logbook--danger {
      background: var(--bc-open-benthic-danger);
      color: var(--bc-on-open-benthic-danger);
    }
  }
</style>
