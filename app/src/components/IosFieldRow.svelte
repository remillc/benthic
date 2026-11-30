<script>
  // @ts-check
  // A field of an iOS form: the label on the left, the value typed on the right, an optional unit after it
  // (ios-reglages2-bouteille-vos-modifier, ios-reglages2-lest-modifier). Rows sit in a grouped list
  // (`bc-ios-field-row--group`) with a hairline between them; explanations go under the group as footers.

  /**
   * @type {{
   *   label: string,
   *   value: string,
   *   unit?: string,
   *   inputmode?: 'text' | 'decimal' | 'numeric',
   *   invalid?: boolean,
   *   describedby?: string,
   * }}
   */
  let { label, value = $bindable(), unit = '', inputmode = 'text', invalid = false, describedby } = $props();
</script>

<label class="bc-ios-field-row" class:bc-ios-field-row--invalid={invalid}>
  <span class="bc-ios-field-row--label">{label}</span>
  <input class="bc-ios-field-row--input" bind:value {inputmode} aria-invalid={invalid || undefined} aria-describedby={describedby} />
  {#if unit}<span class="bc-ios-field-row--unit">{unit}</span>{/if}
</label>

<style>
  @layer bc.components {
    :global(.bc-ios-field-row--group) {
      margin: 16px 16px 0;
      border-radius: 10px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-ios-field-row {
      position: relative;
      box-sizing: border-box;
      min-height: 56px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 17px;
      color: var(--bc-text);
    }

    :global(.bc-ios-field-row--group > .bc-ios-field-row + .bc-ios-field-row::before) {
      content: '';
      position: absolute;
      top: 0;
      right: 0;
      left: 16px;
      height: 0.5px;
      background: var(--bc-separator);
    }

    /* The value column starts about half way, as in the mock-ups (« Pression de service » on one line). */
    .bc-ios-field-row--label {
      flex: none;
      width: 48%;
    }

    .bc-ios-field-row--input {
      flex: 1;
      min-width: 0;
      border: none;
      padding: 0;
      background: none;
      font: inherit;
      color: inherit;
      outline: none;
    }

    .bc-ios-field-row--invalid .bc-ios-field-row--input {
      color: var(--bc-alarm);
    }

    .bc-ios-field-row--unit {
      flex: none;
      color: var(--bc-ios-secondary-label);
    }
  }
</style>
