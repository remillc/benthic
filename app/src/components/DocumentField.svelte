<script>
  // @ts-check
  // A field of the logbook document's dialogs (task 2026-12-14-596; docs/mockups/bureau-enregistrer-git.dc.html): the label above, the box
  // in the rest colour, the ring on focus, the error under it as the diver types (lib/live-validation.svelte.js gives it). A password
  // ends with its show/hide button; `list` makes it a combobox (the branches of a repository).
  import Icon from './Icon.svelte';
  import PasswordToggle from './PasswordToggle.svelte';
  import { t } from '../lib/i18n.js';
  import { revealedType } from '../lib/password-reveal.js';

  /**
   * @type {{
   *   label: string,
   *   value: string,
   *   error?: string,
   *   type?: 'text'|'password'|'url',
   *   onchange?: () => void,
   *   onpaste?: () => void,
   *   list?: { label: string, button: string, options: { value: string, note?: string }[] }|null,
   *   beside?: import('svelte').Snippet,
   *   below?: import('svelte').Snippet,
   *   placeholder?: string,
   *   focused?: boolean,
   * }}
   * `focused`: the field takes the focus when the dialog opens.
   */
  let { label, value = $bindable(), error = '', type = 'text', onchange, onpaste, list = null, beside, below, placeholder = '', focused = false } = $props();

  const id = `bc-document-field-${Math.random().toString(36).slice(2, 9)}`;
  /** @type {HTMLInputElement|undefined} */
  let input = $state();
  let shown = $state(false);

  // --- The suggestions ---
  let open = $state(false);
  let active = $state(-1);
  /** Every branch when the button opened the list; those that match once the diver types. */
  let typed = $state(false);
  const options = $derived(!list ? [] : typed ? list.options.filter((o) => o.value.toLowerCase().includes(value.trim().toLowerCase())) : list.options);
  const expanded = $derived(open && options.length > 0);

  $effect(() => {
    // After the dialog took the focus for itself (Md3Dialog).
    if (focused) setTimeout(() => input?.focus(), 0);
  });

  /** @param {string} word */
  function choose(word) {
    value = word;
    open = false;
    active = -1;
    input?.focus();
    onchange?.();
  }

  function toggle() {
    typed = false;
    open = !expanded;
    active = options.findIndex((o) => o.value === value.trim());
    input?.focus();
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (!list) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!expanded) return toggle();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    } else if (e.key === 'Enter' && expanded && active >= 0) {
      e.preventDefault();
      choose(options[active].value);
    } else if (e.key === 'Escape' && expanded) {
      // The list closes, not the dialog.
      e.preventDefault();
      e.stopPropagation();
      open = false;
    }
  }
</script>

<div class="bc-document-field" class:bc-document-field--invalid={!!error}>
  <label class="bc-document-field--label" for={id}>{label}</label>
  <div class="bc-document-field--row">
    <div class="bc-document-field--box">
      <input
        {id}
        bind:this={input}
        bind:value
        type={revealedType(type === 'password' ? 'password' : 'text', shown)}
        inputmode={type === 'url' ? 'url' : undefined}
        placeholder={placeholder || undefined}
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        role={list ? 'combobox' : undefined}
        aria-autocomplete={list ? 'list' : undefined}
        aria-expanded={list ? expanded : undefined}
        aria-controls={expanded ? `${id}-list` : undefined}
        aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
        onkeydown={keydown}
        oninput={() => {
          if (!list) return;
          typed = true;
          open = true;
          active = -1;
        }}
        onblur={() => (open = false)}
        {onchange}
        onpaste={() => setTimeout(() => onpaste?.(), 0)}
      />
      {#if type === 'password'}
        <PasswordToggle bind:shown {value} {input} controls={id} class="bc-document-field--end" line />
      {:else if list?.options.length}
        <!-- A press keeps the focus in the field. -->
        <button type="button" tabindex="-1" class="bc-document-field--end bc-document-field--chevron" class:bc-document-field--open={expanded} aria-label={list.button} aria-expanded={expanded} onmousedown={(e) => e.preventDefault()} onclick={toggle}>
          <Icon name="chevronThin" size={22} weight={2} />
        </button>
      {/if}
    </div>
    {@render beside?.()}
  </div>
  {#if expanded && list}
    <ul class="bc-document-field--list" id="{id}-list" role="listbox" aria-label={list.label}>
      <li class="bc-document-field--heading" role="presentation">{list.label}</li>
      {#each options as o, i (o.value)}
        {@const selected = o.value === value.trim()}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id="{id}-{i}"
          role="option"
          aria-selected={selected}
          class="bc-document-field--option"
          class:bc-document-field--active={i === active}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => choose(o.value)}
        >
          <span class="bc-document-field--tick">{#if selected}<Icon name="tick" size={18} weight={2.4} />{/if}</span>
          <span class="bc-document-field--name">{o.value}</span>
          {#if o.note}<span class="bc-document-field--note">{o.note}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if error}<p class="bc-document-field--error" id="{id}-error" role="alert">{error}</p>{/if}
  {@render below?.()}
</div>

<style>
  @layer bc.components {
    .bc-document-field {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .bc-document-field--label {
      font-size: 13px;
      line-height: 16px;
      color: var(--bc-text-2);

      .bc-document-field:has(input:focus) & {
        color: var(--bc-dialog-link);
      }
    }

    .bc-document-field--row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-document-field--box {
      flex: 1;
      min-width: 0;
      box-sizing: border-box;
      height: 48px;
      padding: 0 14px;
      display: flex;
      align-items: center;
      border-radius: 8px;
      background: var(--bc-field-rest);

      &:has(input:focus) {
        box-shadow: inset 0 0 0 2px var(--bc-dialog-link);
      }

      .bc-document-field--invalid &:not(:has(input:focus)) {
        box-shadow: inset 0 0 0 1px var(--bc-alarm);
      }

      & input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: none;
        outline: none;
        background: none;
        color: var(--bc-text);
        caret-color: var(--bc-dialog-link);
        font: inherit;
        font-size: 15px;

        &::placeholder {
          color: var(--bc-text-2);
          opacity: 1;
        }
      }
    }

    .bc-document-field--box :global(.bc-document-field--end) {
      flex: none;
      width: 40px;
      height: 40px;
      margin-inline-end: -8px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-document-field--chevron {
      transform: rotate(90deg);

      &.bc-document-field--open {
        transform: rotate(-90deg);
      }
    }

    .bc-document-field--list {
      position: absolute;
      z-index: 2;
      inset: 76px 0 auto;
      max-height: 172px;
      box-sizing: border-box;
      margin: 0;
      padding: 6px 0;
      overflow-y: auto;
      list-style: none;
      border-radius: 8px;
      background: var(--bc-surface);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.22);
    }

    .bc-document-field--heading {
      padding: 4px 14px 6px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-document-field--option {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 40px;
      padding: 0 14px;
      font-size: 15px;
      cursor: pointer;

      &:hover,
      &.bc-document-field--active {
        background: var(--bc-field-rest);
      }

      &[aria-selected='true'] {
        background: var(--bc-secondary-container);
      }
    }

    .bc-document-field--tick {
      flex: none;
      width: 18px;
      color: var(--bc-secondary);
    }

    .bc-document-field--name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-document-field--note {
      flex: none;
      margin-inline-start: auto;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-document-field--error {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-alarm);
    }
  }
</style>
