<script>
  // @ts-check
  // « Nouveau kit » from a dive's equipment on Android and on the desktop (task 2026-12-26-681; mock-ups
  // kit-enregistrer-nom-android, android-tablette-kit-enregistrer-nom-paysage, bureau-kit-enregistrer-nom): the Material 3
  // basic dialog with its text and one outlined field « Nom du kit », prefilled and selected so it can be retyped.
  // « Enregistrer » is enabled only while the trimmed name is not empty and no other kit has it (checked as it is typed).
  // iPhone and iPad use the system alert instead (lib/kit-name-ios.js).
  import Md3Dialog from './Md3Dialog.svelte';
  import { layout, desktopApp } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * `onsave` resolves once the kit is saved (the dialog then closes) and rejects when it could not be (the dialog stays).
   * @type {{ name: string, count: number, taken: string[], oncancel: () => void, onsave: (name: string) => Promise<void> }}
   */
  let { name, count, taken, oncancel, onsave } = $props();

  // svelte-ignore state_referenced_locally
  let text = $state(name);
  let saving = $state(false);
  let focused = $state(false);
  const clean = $derived(text.trim());
  const isTaken = $derived(taken.some((n) => n.trim().toLocaleLowerCase() === clean.toLocaleLowerCase()));
  /** @type {HTMLInputElement|undefined} */
  let input = $state();

  // After the dialog has taken the focus itself (Md3Dialog), the field takes it, its text selected.
  $effect(() => {
    const timer = setTimeout(() => {
      input?.focus();
      input?.select();
    }, 0);
    return () => clearTimeout(timer);
  });

  async function save() {
    if (saving || !clean || isTaken) return;
    saving = true;
    try {
      await onsave(clean);
    } catch {
      saving = false;
    }
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  }
</script>

<!-- Its top edge where the mock-ups put it: 250 px on a phone, 220 on a tablet, 300 on a desktop (kit-enregistrer-nom-android,
     android-tablette-kit-enregistrer-nom-paysage, bureau-kit-enregistrer-nom). -->
<Md3Dialog class="bc-kit-name-dialog" title={t('gear.kit.newTitle')} {oncancel} top={desktopApp ? 300 : layout.phone ? 250 : 220}>
  <p class="bc-kit-name-dialog--text">{t('desktopDetail.kitSave.text', { n: count })}</p>
  <label class="bc-kit-name-dialog--field" class:bc-kit-name-dialog--focused={focused}>
    <span class="bc-kit-name-dialog--label">{t('gear.kit.name')}</span>
    <input bind:this={input} bind:value={text} type="text" autocapitalize="sentences" onkeydown={keydown} onfocus={() => (focused = true)} onblur={() => (focused = false)} />
  </label>
  {#if isTaken}<p class="bc-kit-name-dialog--error" role="alert">{t('gear.kit.nameTaken')}</p>{/if}
  {#snippet actions()}
    <button type="button" onclick={oncancel}>{t('dialog.cancel')}</button>
    <button type="button" class="bc-kit-name-dialog--save" disabled={saving || !clean || isTaken} onclick={save}>{t('gear.kit.save')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* 480 px wide on a tablet and a desktop, 24 px from the edges on a phone (the *-kit-enregistrer-nom-* mock-ups). */
    :global(.bc-kit-name-dialog .bc-md3-dialog--surface) {
      width: min(480px, calc(100% - 48px));
    }

    /* Both buttons in 600 and in the accent colour, as the mock-ups draw them. */
    :global(.bc-kit-name-dialog .bc-md3-dialog--actions button) {
      color: var(--bc-secondary);
      font-weight: 600;
    }

    :global(.bc-kit-name-dialog .bc-md3-dialog--actions button:disabled) {
      opacity: 0.38;
      cursor: default;
    }

    .bc-kit-name-dialog--text {
      margin: 0 24px 20px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* The outlined field: the label sits on the border, 2 dp in the primary colour while focused. */
    .bc-kit-name-dialog--field {
      position: relative;
      display: block;
      height: 56px;
      margin: 0 24px 6px;
      border: 1px solid var(--bc-outline);
      border-radius: 6px;
      box-sizing: border-box;
    }

    .bc-kit-name-dialog--focused {
      border: 2px solid var(--bc-secondary);

      .bc-kit-name-dialog--label {
        top: -10px;
        left: 9px;
        color: var(--bc-secondary);
      }

      input {
        padding: 0 13px;
      }
    }

    .bc-kit-name-dialog--label {
      position: absolute;
      top: -9px;
      left: 10px;
      padding: 0 4px;
      background: var(--bc-dialog);
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-kit-name-dialog--error {
      margin: 0 24px 6px;
      padding: 0 16px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-alarm);
    }

    input {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 0 14px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      outline: none;
      caret-color: var(--bc-secondary);
    }
  }
</style>
