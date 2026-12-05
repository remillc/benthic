<script>
  // @ts-check
  // The code a dive computer asks for when it pairs over Bluetooth (task 2026-12-05-501, desktop dialog « Télécharger des
  // plongées »): one <input> drawn as separate boxes, as CodeField.svelte draws the confirmation code. One field for the
  // system (paste fills every box) and for a screen reader (« Code d’appairage, 6 chiffres »); the boxes are its picture.
  // Typing moves to the next box, Backspace goes back one, Enter sends a complete code. `readonly`: a code the computer
  // shows, to confirm ('confirmPin'). `error`: every box in the error colour (the message is the screen's).
  import { activeBox, boxDigits, deleteLastDigit, sanitizeCode } from '../lib/code-input.js';
  import { splitAt } from '../lib/pairing-code.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   value: string,
   *   length: number,
   *   accessibleLabel: string,
   *   complete?: boolean,
   *   readonly?: boolean,
   *   error?: boolean,
   *   describedby?: string,
   *   autofocus?: boolean,
   *   onsubmit?: () => void,
   *   oninput?: () => void,
   * }}
   */
  let { value = $bindable(''), length, accessibleLabel, complete = false, readonly = false, error = false, describedby, autofocus = false, onsubmit, oninput } = $props();

  /** @type {HTMLInputElement | undefined} */
  let input = $state();
  let focused = $state(false);

  const digits = $derived(boxDigits(value, length));
  const active = $derived(activeBox(value, length));
  const split = $derived(splitAt(length));

  function toEnd() {
    if (input) input.setSelectionRange(value.length, value.length);
  }

  function handleInput() {
    if (!input || readonly) return;
    value = sanitizeCode(input.value, length);
    input.value = value;
    toEnd();
    oninput?.();
  }

  /** @param {KeyboardEvent} e */
  function handleKeydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (complete) onsubmit?.();
    } else if (e.key === 'Backspace' && !readonly) {
      // Whatever the selection, the last digit goes.
      e.preventDefault();
      value = deleteLastDigit(value);
      if (input) input.value = value;
      oninput?.();
    }
  }

  /** @param {ClipboardEvent} e */
  function handlePaste(e) {
    e.preventDefault();
    if (readonly) return;
    value = sanitizeCode(e.clipboardData?.getData('text') ?? '', length);
    if (input) input.value = value;
    toEnd();
    oninput?.();
  }

  // The focus is in the field (the first box) when the screen opens.
  $effect(() => {
    if (autofocus && input) input.focus();
  });
</script>

<div class="bc-pairing-code" class:bc-pairing-code--error={error} class:bc-pairing-code--readonly={readonly}>
  {#each digits as digit, i (i)}
    {@const current = focused && !readonly && i === active && value.length < length}
    {#if i === split}<span class="bc-pairing-code--gap" aria-hidden="true"></span>{/if}
    <span class="bc-pairing-code--box" class:bc-pairing-code--active={current} class:bc-pairing-code--filled={!!digit} aria-hidden="true">
      {digit}{#if current && !digit}<i class="bc-pairing-code--caret"></i>{/if}
    </span>
  {/each}
  <input
    bind:this={input}
    class="bc-pairing-code--input"
    type="text"
    inputmode="numeric"
    autocomplete="one-time-code"
    maxlength={length}
    pattern="[0-9]*"
    autocapitalize="off"
    spellcheck="false"
    aria-label={accessibleLabel}
    aria-invalid={error}
    aria-describedby={describedby}
    {readonly}
    {value}
    oninput={handleInput}
    onkeydown={handleKeydown}
    onpaste={handlePaste}
    onfocus={() => {
      focused = true;
      toEnd();
    }}
    onblur={() => (focused = false)}
    onselect={toEnd}
    onclick={toEnd}
  />
</div>

<style>
  @layer bc.components {
    /* 52 x 64 px boxes, 10 px apart, a 6 px space between the two groups (mock-up bureau-telechargement-code). */
    .bc-pairing-code {
      position: relative;
      margin: 24px auto 0;
      display: flex;
      justify-content: center;
      gap: 10px;
    }

    .bc-pairing-code--gap {
      width: 6px;
    }

    .bc-pairing-code--box {
      flex: none;
      width: 52px;
      height: 64px;
      box-sizing: border-box;
      border: 1px solid var(--bc-code-border);
      border-radius: 12px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 30px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      color: var(--bc-text);

      &:not(.bc-pairing-code--filled) {
        border-color: var(--bc-code-empty);
      }

      &.bc-pairing-code--active {
        border-width: 2px;
        border-color: var(--bc-bluetooth-action);
      }
    }

    .bc-pairing-code--caret {
      width: 2px;
      height: 32px;
      background: var(--bc-bluetooth-action);
      animation: bc-pairing-code-caret 1s steps(1) infinite;
    }

    @keyframes bc-pairing-code-caret {
      50% {
        opacity: 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-pairing-code--caret {
        animation: none;
      }
    }

    .bc-pairing-code--error .bc-pairing-code--box {
      border-width: 2px;
      border-color: var(--bc-code-error);
    }

    /* The one real field lies over the boxes: transparent, it takes the clicks and the paste. */
    .bc-pairing-code--input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      border: none;
      outline: none;
      background: transparent;
      color: transparent;
      caret-color: transparent;
      -webkit-text-fill-color: transparent;
      font-size: 30px;
      cursor: text;

      &::selection {
        background: transparent;
      }

      .bc-pairing-code--readonly & {
        cursor: default;
      }
    }
  }
</style>
