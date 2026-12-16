<script>
  // @ts-check
  // The show/hide button at the end of a password field (to-do 356; no mock-up of its own: the alpha's Android sign-in
  // mock-ups compte-connexion-android*.dc.html draw the same 48 dp button with a 24 dp eye). Android and the desktop:
  // Material's trailing icon button, visibility / visibility_off, in on-surface-variant. iOS: the eye / eye.slash of
  // SF Symbols drawn in Benthic's icon set, a 44 pt target at the row's end. Pressing it keeps the focus (and the
  // keyboard) in the field; an emptied field hides the password again (lib/password-reveal.js).
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { ios } from '../lib/layout.svelte.js';
  import { revealIcon, revealLabelKey, stillShown } from '../lib/password-reveal.js';

  /**
   * @type {{
   *   shown: boolean,
   *   value: string,
   *   input?: HTMLInputElement|null,
   *   controls?: string,
   *   disabled?: boolean,
   *   class?: string,
   *   line?: boolean,
   * }}
   * input: the field, focused again after a tap. controls: its id (aria-controls). line: the eye drawn
   * with a line, 22 px, of the desktop's document dialogs (bureau-enregistrer-git.dc.html).
   */
  let { shown = $bindable(false), value, input = null, controls, disabled = false, class: extra = '', line = false } = $props();

  /** Whether the field had the focus when the button was pressed: it keeps it. */
  let refocus = false;

  $effect(() => {
    if (!stillShown(shown, value)) shown = false;
  });

  async function toggle(/** @type {MouseEvent} */ e) {
    e.stopPropagation();
    const field = input;
    const keep = !!field && (refocus || document.activeElement === field);
    refocus = false;
    const start = field?.selectionStart ?? null;
    const end = field?.selectionEnd ?? null;
    shown = !shown;
    if (!keep || !field) return;
    await tick();
    field.focus();
    if (start !== null && end !== null) field.setSelectionRange(start, end);
  }
</script>

<button
  type="button"
  class="bc-icon-button bc-password-toggle {extra}"
  class:bc-password-toggle--ios={ios}
  aria-label={t(revealLabelKey(shown))}
  aria-pressed={shown}
  aria-controls={controls}
  {disabled}
  onpointerdown={(e) => {
    // A press does not take the focus from the field (the keyboard stays open).
    refocus = !!input && document.activeElement === input;
    if (refocus) e.preventDefault();
  }}
  onmousedown={(e) => {
    if (refocus) e.preventDefault();
  }}
  onclick={toggle}
>
  {#if line}<Icon name={shown ? 'eyeLineOff' : 'eyeLine'} size={22} />{:else}<Icon name={revealIcon(shown, ios)} />{/if}
</button>

<style>
  @layer bc.components {
    .bc-password-toggle {
      flex: none;
      color: var(--bc-text-2);

      &:disabled {
        cursor: default;
      }

      &:focus-visible {
        outline: 2px solid var(--bc-action);
        outline-offset: -4px;
      }
    }

    /* iOS: a 44 pt target (HIG). */
    .bc-password-toggle--ios {
      width: 44px;
      height: 44px;
      border-radius: 50%;
    }
  }
</style>
