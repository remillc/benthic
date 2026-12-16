<script>
  // @ts-check
  import Md3Dialog from './Md3Dialog.svelte';
  import TextField from './TextField.svelte';
  import { t } from '../lib/i18n.js';
  import { validLogbookName } from '../lib/desktop-logbooks.js';
  import { desktopApp } from '../lib/layout.svelte.js';

  /**
   * The desktop (task 2026-12-16-611): `note` says under the field what the name changes where the logbook is kept; `taken` says,
   * while the diver types, why the name cannot be used ('' when it can: a file of that name is there); `failure` names a refusal.
   * « Renommer » waits for a name that is new.
   * @type {{
   *   initialName: string, onclose: () => void, onsave: (name: string) => void | Promise<void>,
   *   note?: (name: string) => string, taken?: (name: string) => Promise<string>, failure?: (e: unknown) => string,
   * }}
   */
  let { initialName, onclose, onsave, note, taken, failure } = $props();
  // svelte-ignore state_referenced_locally
  let name = $state(initialName);
  let busy = $state(false);
  let error = $state('');
  /** @type {HTMLElement|undefined} */
  let field = $state();
  /** Why the name typed cannot be used, for the name it was asked for. */
  let refusal = $state({ name: '', text: '' });
  const same = $derived(name.trim() === initialName.trim());
  const refused = $derived(refusal.name === name.trim() ? refusal.text : '');
  const valid = $derived(validLogbookName(name) && !(note && same) && !refused);

  // Asked a moment after the last key, never for the name the logbook has.
  $effect(() => {
    const asked = name.trim();
    if (!taken || !validLogbookName(asked) || asked === initialName.trim()) return;
    const timer = setTimeout(async () => {
      const text = await taken(asked).catch(() => '');
      refusal = { name: asked, text };
    }, 200);
    return () => clearTimeout(timer);
  });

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

  async function save() {
    if (busy || !valid) return;
    busy = true;
    error = '';
    try {
      await onsave(name.trim());
      onclose();
    } catch (e) {
      console.error('Renaming the logbook', e);
      error = failure?.(e) || t('desktopLogbooks.rename.failed');
    } finally {
      busy = false;
    }
  }

  /** @param {KeyboardEvent} event */
  function keydown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      save();
    }
  }
</script>

<Md3Dialog class="bc-rename-logbook" title={t('desktopLogbooks.rename.title')} oncancel={cancel}>
  {#snippet children()}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bc-rename-logbook--field" bind:this={field} onkeydown={keydown}>
      {#if desktopApp}
        <!-- The desktop (bureau-renommer-git, -fichier, -btplus): the outlined field, its label in the border, the note under it. -->
        <div class="bc-rename-logbook--outlined" class:bc-rename-logbook--invalid={!!refused}>
          <label class="bc-rename-logbook--label" for="bc-rename-logbook-name">{t('desktopLogbooks.rename.name')}</label>
          <input id="bc-rename-logbook-name" type="text" bind:value={name} disabled={busy} aria-invalid={!!refused} aria-describedby="bc-rename-logbook-note" />
        </div>
        <p class="bc-rename-logbook--note" id="bc-rename-logbook-note" class:bc-rename-logbook--invalid={!!refused}>{refused || note?.(name.trim() || initialName) || ''}</p>
      {:else}
        <TextField label={t('desktopLogbooks.rename.name')} bind:value={name} disabled={busy} invalid={!!refused} supporting={refused || note?.(name.trim() || initialName) || ''} />
      {/if}
    </div>
    {#if error}<p class="bc-rename-logbook--error" role="alert">{error}</p>{/if}
  {/snippet}
  {#snippet actions()}
    <button type="button" class:bc-md3-dialog--link={desktopApp} disabled={busy} onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" class:bc-md3-dialog--filled={desktopApp} disabled={busy || !valid} onclick={save}>{t('desktopLogbooks.rename.save')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    .bc-rename-logbook--field {
      --bc-field-margin: 24px;
    }
    .bc-rename-logbook--outlined {
      position: relative;
      box-sizing: border-box;
      height: 56px;
      margin: 8px 24px 0;
      border: var(--bc-outline-width) solid var(--bc-outline);
      border-radius: 4px;
      display: flex;
      align-items: center;

      &:focus-within {
        border: 2px solid var(--bc-dialog-link);
      }

      & input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0 14px;
        border: none;
        outline: none;
        background: transparent;
        font: inherit;
        font-size: 16px;
        color: var(--bc-text);
        caret-color: var(--bc-dialog-link);
      }

      &.bc-rename-logbook--invalid {
        border: 2px solid var(--bc-alarm);
      }
    }
    .bc-rename-logbook--label {
      position: absolute;
      top: -9px;
      left: 10px;
      padding: 0 4px;
      background: var(--bc-dialog);
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);

      .bc-rename-logbook--outlined:focus-within & {
        color: var(--bc-dialog-link);
      }
      .bc-rename-logbook--invalid & {
        color: var(--bc-alarm);
      }
    }
    .bc-rename-logbook--note {
      margin: 6px 40px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);

      &.bc-rename-logbook--invalid {
        color: var(--bc-alarm);
      }
    }
    .bc-rename-logbook--error {
      margin: 12px 24px 0;
      color: var(--bc-alarm);
    }
  }
</style>
