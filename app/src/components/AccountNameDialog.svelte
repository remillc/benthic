<script>
  // @ts-check
  // « Modifier le nom » of « Gérer le compte » on Android and on the desktop (task 2026-12-01-465; mock-ups
  // compte-android-nom, android-tablette-compte-nom-paysage, bureau-compte-nom): the Material 3 basic dialog with one
  // outlined field « Nom », prefilled and focused, the caret after the text. « Enregistrer » is enabled only while the trimmed
  // name is not empty (checked as it is typed). iPhone and iPad use the system alert instead (lib/account-name.js).
  import Md3Dialog from './Md3Dialog.svelte';
  import { ACCOUNT_NAME_MAX, cleanAccountName } from '../lib/server-api.js';
  import { t } from '../lib/i18n.js';

  /**
   * `onsave` resolves once the name is saved (the dialog then closes) and rejects when it could not be (the dialog stays).
   * @type {{ name: string, oncancel: () => void, onsave: (name: string) => Promise<void> }}
   */
  let { name, oncancel, onsave } = $props();

  // svelte-ignore state_referenced_locally
  let text = $state(name);
  let saving = $state(false);
  let focused = $state(false);
  const clean = $derived(cleanAccountName(text));
  /** @type {HTMLInputElement|undefined} */
  let input = $state();

  // After the dialog has taken the focus itself (Md3Dialog), the field takes it, the caret after the text.
  $effect(() => {
    const timer = setTimeout(() => {
      input?.focus();
      // The caret after the text, nothing selected (Christian's decision of 1 December 2026).
      const end = input?.value.length ?? 0;
      input?.setSelectionRange(end, end);
    }, 0);
    return () => clearTimeout(timer);
  });

  async function save() {
    if (!clean || saving) return;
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

<Md3Dialog class="bc-account-name-dialog" title={t('account.manage.nameTitle')} {oncancel}>
  <label class="bc-account-name-dialog--field" class:bc-account-name-dialog--focused={focused}>
    <span class="bc-account-name-dialog--label">{t('account.manage.nameField')}</span>
    <input
      bind:this={input}
      bind:value={text}
      type="text"
      autocomplete="name"
      autocapitalize="words"
      maxlength={ACCOUNT_NAME_MAX}
      onkeydown={keydown}
      onfocus={() => (focused = true)}
      onblur={() => (focused = false)}
    />
  </label>
  {#snippet actions()}
    <button type="button" onclick={oncancel}>{t('dialog.cancel')}</button>
    <button type="button" class="bc-account-name-dialog--save" disabled={!clean || saving} onclick={save}>{t('account.manage.nameSave')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    :global(.bc-account-name-dialog .bc-md3-dialog--surface) {
      width: min(360px, calc(100% - 48px));
    }

    /* The label on the field's border needs 10 px above the field inside the scrolling content: taken from the title's margin. */
    :global(.bc-account-name-dialog .bc-md3-dialog--surface h2) {
      margin-bottom: 6px;
    }

    :global(.bc-account-name-dialog .bc-md3-dialog--content) {
      padding-top: 10px;
    }

    /* Both buttons in 600 and in the accent colour, as the mock-ups draw them. */
    :global(.bc-account-name-dialog .bc-md3-dialog--actions button) {
      color: var(--bc-secondary);
      font-weight: 600;
    }

    :global(.bc-account-name-dialog .bc-md3-dialog--actions button:disabled) {
      opacity: 0.38;
      cursor: default;
    }

    /* The outlined field: the label sits on the border, 2 dp in the primary colour while focused. */
    .bc-account-name-dialog--field {
      position: relative;
      display: block;
      height: 56px;
      margin: 0 24px 6px;
      border: 1px solid var(--bc-outline);
      border-radius: 4px;
      box-sizing: border-box;
    }

    .bc-account-name-dialog--focused {
      border: 2px solid var(--bc-secondary);

      .bc-account-name-dialog--label {
        top: -10px;
        left: 11px;
        color: var(--bc-secondary);
      }

      input {
        padding: 0 14px;
      }
    }

    .bc-account-name-dialog--label {
      position: absolute;
      top: -9px;
      left: 12px;
      padding: 0 4px;
      background: var(--bc-dialog);
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    input {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 0 15px;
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
