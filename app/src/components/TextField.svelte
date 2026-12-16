<script>
  // @ts-check
  import Icon from './Icon.svelte';
  import PasswordToggle from './PasswordToggle.svelte';
  import { revealedType } from '../lib/password-reveal.js';
  // Text field (spec, section 4, "Text fields"): the MD3 filled variant.
  // Surface-container-highest background (--bc-surface-2), 4 dp top corners,
  // a 1 dp bottom indicator, 2 dp in the primary colour on focus. The label is
  // inside the field: full size when the field is empty and not focused (no
  // placeholder), small above the value on focus or once there is a value.
  // Helper text under the field; an optional plain icon button at the end. A password field ends with its
  // show/hide button (to-do 356), kept beside the error icon.
  // In error (invalid): the label and a 2 dp indicator in --bc-alarm, an error
  // icon at the end instead of the button, the helper text in --bc-alarm.
  // Disabled: the whole field at 38 % (MD3).
  // Side margins: 16 dp on the page, 12 dp inside a white surface (set
  // --bc-field-margin on the surface).

  /**
   * @type {{
   *   label: string,
   *   value: string,
   *   multiline?: boolean,
   *   supporting?: string,
   *   invalid?: boolean,
   *   inputmode?: 'text'|'decimal'|'numeric',
   *   type?: 'text'|'password'|'email',
   *   autocomplete?: import('svelte/elements').FullAutoFill,
   *   disabled?: boolean,
   *   onchange?: () => void,
   *   oninput?: (e: Event) => void,
   *   trailing?: import('svelte').Snippet,
   *   keepTrailing?: boolean,
   *   warning?: boolean,
   *   compact?: boolean,
   *   onkeydown?: (e: KeyboardEvent) => void,
   *   combobox?: { listId: string, expanded: boolean, activeId: string }|null,
   *   placeholder?: string,
   * }}
   * keepTrailing: the trailing content stays beside the error icon.
   * compact: the box is as wide as a typed date, not the form (the helper text keeps the full width).
   * combobox: the field drives a list of suggestions (components/SuggestField.svelte): its ARIA combobox attributes.
   * placeholder: a hint inside the empty field; the label then stays small above it (the trip's « Site Web ou contact »).
   * warning: the helper text is a warning (alarm colour and a triangle) and the field is not in error.
   */
  let {
    label,
    value = $bindable(),
    multiline = false,
    supporting = '',
    invalid = false,
    inputmode = 'text',
    type = 'text',
    autocomplete,
    disabled = false,
    onchange,
    oninput,
    trailing,
    keepTrailing = false,
    warning = false,
    compact = false,
    onkeydown,
    combobox = null,
    placeholder = '',
  } = $props();

  let focused = $state(false);
  /** @type {HTMLInputElement|HTMLTextAreaElement|undefined} */
  let input = $state();
  const id = `bc-field-${Math.random().toString(36).slice(2, 9)}`;
  const floated = $derived(focused || !!value || !!placeholder);
  /** A password field's show/hide button (to-do 356). */
  let shown = $state(false);
</script>

<div class="bc-text-field bc-text-field--field" class:bc-text-field--focused={focused} class:bc-text-field--invalid={invalid} class:bc-text-field--floated={floated} class:bc-text-field--multiline={multiline} class:bc-text-field--compact={compact} class:disabled>
  <!-- A tap anywhere in the field focuses the input. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="bc-text-field--box" onclick={() => input?.focus()}>
    <div class="bc-text-field--text">
      <label class="bc-text-field--label" for={id}>{label}</label>
      {#if multiline}
        <textarea {id} bind:this={input} bind:value {onchange} {oninput} onfocus={() => (focused = true)} onblur={() => (focused = false)} aria-invalid={invalid}></textarea>
      {:else}
        <input
          {id}
          bind:this={input}
          type={revealedType(type, shown)}
          {inputmode}
          {autocomplete}
          {disabled}
          placeholder={placeholder || undefined}
          bind:value
          {onchange}
          {oninput}
          {onkeydown}
          role={combobox ? 'combobox' : undefined}
          aria-autocomplete={combobox ? 'list' : undefined}
          aria-expanded={combobox ? combobox.expanded : undefined}
          aria-controls={combobox?.expanded ? combobox.listId : undefined}
          aria-activedescendant={combobox?.activeId || undefined}
          onfocus={() => (focused = true)}
          onblur={() => (focused = false)}
          aria-invalid={invalid}
        />
      {/if}
    </div>
    {#if invalid && !multiline}
      <div class="bc-text-field--error-icon"><Icon name="error" /></div>
    {/if}
    {#if trailing && (keepTrailing || !(invalid && !multiline))}
      <div class="bc-text-field--trailing">{@render trailing()}</div>
    {:else if type === 'password' && !multiline}
      <div class="bc-text-field--trailing"><PasswordToggle bind:shown {value} input={/** @type {HTMLInputElement|undefined} */ (input)} controls={id} {disabled} /></div>
    {/if}
  </div>
  {#if supporting}
    <p class="bc-text-field--supporting" class:bc-text-field--warning={warning}>
      {#if warning}<Icon name="warning" size={16} />{/if}
      <span>{supporting}</span>
    </p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-text-field--field {
      margin: 18px var(--bc-field-margin, 16px) 0;
    }

    .bc-text-field--compact .bc-text-field--box {
      width: 12rem;
      max-width: 100%;
    }

    .bc-text-field--box {
      position: relative;
      min-height: 56px;
      padding: 8px 12px 8px 16px;
      box-sizing: border-box;
      border-radius: 4px 4px 0 0;
      background: var(--bc-surface-2);
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: text;

      /* Bottom indicator: 1 dp, then 2 dp in the primary colour on focus. */
      &::after {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: var(--bc-outline-width);
        background: var(--bc-text-2);
      }

      .bc-text-field--focused &::after {
        height: 2px;
        background: var(--bc-primary-action);
      }

      .bc-text-field--invalid &::after {
        height: 2px;
        background: var(--bc-alarm);
      }

      .bc-text-field--multiline & {
        min-height: 104px;
        align-items: flex-start;
      }
    }

    /* Room for the small label above the value: 16 + 24 = 40, in 56. */
    .bc-text-field--text {
      position: relative;
      flex: 1;
      min-width: 0;
      padding-top: 16px;
    }

    .bc-text-field--label {
      position: absolute;
      left: 0;
      top: 8px; /* at rest: centred in the 56 dp field */
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
      pointer-events: none;
      transition:
        top 150ms,
        font-size 150ms,
        line-height 150ms;

      .bc-text-field--floated & {
        top: 0;
        font-size: 12px;
        line-height: 16px;
      }

      .bc-text-field--focused & {
        color: var(--bc-primary-action);
      }

      /* Inside the grey field: the darker red, 5.0:1 (task 2026-11-14-153). */
      .bc-text-field--invalid & {
        color: var(--bc-alarm-on-field);
      }
    }

    input,
    textarea {
      display: block;
      width: 100%;
      height: 24px;
      padding: 0;
      border: none;
      outline: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      line-height: 24px;
      font-variant-numeric: tabular-nums;
    }

    input::placeholder {
      color: var(--bc-field-placeholder);
      opacity: 1;
    }

    textarea {
      height: auto;
      min-height: 72px;
      resize: none;
      field-sizing: content;
    }

    .disabled {
      opacity: 0.38;
      pointer-events: none;
    }

    .bc-text-field--error-icon {
      flex: none;
      display: flex;
      color: var(--bc-alarm);
    }

    /* Plain icon button at the end (spec: no filled background). */
    .bc-text-field--trailing {
      flex: none;
      margin: -8px -8px -8px 0;
    }

    .bc-text-field--supporting {
      margin: 4px 0 0;
      padding-left: 16px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);

      .bc-text-field--invalid &,
      &.bc-text-field--warning {
        color: var(--bc-alarm);
      }

      &.bc-text-field--warning {
        display: flex;
        gap: 4px;
        align-items: flex-start;
        padding-left: 12px;

        :global(svg) {
          flex: none;
        }
      }
    }
  }
</style>
