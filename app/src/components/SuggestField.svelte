<script>
  // @ts-check
  // A text field with suggestions under it while it has the focus (task 2026-11-27-412: Country and Region of a site on a
  // phone and a tablet). Any value can be typed; a suggestion only fills the field. `suggest` gives the proposals for the
  // typed text, the values already in the logbook first (their count shown), then the others (lib/desktop-sites.js, completions).
  // With `onchoose` (« Nom » of a new site, to-do #202), a suggestion is a site to use: a second line (`detail`) says where it
  // comes from and how far it is, and choosing it calls `onchoose` instead of filling the field. A combobox with a listbox:
  // the arrows move through the list, Entrée chooses the highlighted one, Échap closes the list until the next key.
  import TextField from './TextField.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   label: string,
   *   value: string,
   *   supporting?: string,
   *   invalid?: boolean,
   *   suggest: (text: string) => { value: string, count?: number, detail?: string, key?: string }[],
   *   onchoose?: (proposal: any) => void,
   * }}
   */
  let { label, value = $bindable(), supporting = '', invalid = false, suggest, onchoose } = $props();

  const listId = `bc-suggest-${Math.random().toString(36).slice(2, 9)}`;
  let focused = $state(false);
  /** Échap closed the list: it opens again with the next text typed. */
  let closed = $state(false);
  let active = $state(-1);
  const proposals = $derived(focused && value && !closed ? suggest(value).filter((p) => onchoose || p.value !== value) : []);
  /** An unfinished text is not an error while there are proposals to choose from. */
  const choosing = $derived(invalid && proposals.length > 0);
  const keyOf = (/** @type {{ value: string, key?: string }} */ p) => p.key ?? p.value;

  /** @param {{ value: string }} p */
  function choose(p) {
    active = -1;
    if (onchoose) {
      closed = true;
      onchoose(p);
    } else value = p.value;
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    const n = proposals.length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      active = (active + 1) % n;
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      active = active <= 0 ? n - 1 : active - 1;
    } else if (e.key === 'Enter' && n && active >= 0) {
      e.preventDefault();
      choose(proposals[Math.min(active, n - 1)]);
    } else if (e.key === 'Escape' && n) {
      e.preventDefault();
      e.stopPropagation();
      closed = true;
      active = -1;
    }
  }
</script>

<!-- The list floats under the field: typing never changes the height of the form. -->
<div class="bc-suggest-field" onfocusin={() => (focused = true)} onfocusout={() => ((focused = false), (active = -1))}>
  <TextField {label} bind:value supporting={choosing ? '' : supporting} invalid={invalid && !choosing} oninput={() => ((closed = false), (active = -1))} onkeydown={keydown} combobox={{ listId, expanded: proposals.length > 0, activeId: active >= 0 && proposals.length ? `${listId}-${active}` : '' }} />
  {#if proposals.length}
    <ul class="bc-suggest-field--list" id={listId} role="listbox" aria-label={t('diveSite.suggestions')}>
      {#each proposals as p, i (keyOf(p))}
        <!-- A press, not a click: the field would lose the focus first and the list would close. The keys are the field's. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li id={`${listId}-${i}`} role="option" aria-selected={i === active} class:bc-suggest-field--active={i === active} onpointerdown={(e) => e.preventDefault()} onclick={() => choose(p)}>
          <span class="bc-suggest-field--text">
            <span class="bc-suggest-field--value">{p.value}</span>
            {#if p.detail}<span class="bc-suggest-field--detail">{p.detail}</span>{/if}
          </span>
          {#if p.count}<span class="bc-suggest-field--count bc-value">{p.count}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-suggest-field {
      position: relative;
    }
    .bc-suggest-field--list {
      position: absolute;
      inset-inline: 0;
      top: 100%;
      z-index: 5;
      margin: 0 var(--bc-field-margin, 16px);
      padding: 4px 0;
      list-style: none;
      border-radius: 0 0 12px 12px;
      background: var(--bc-surface);
      box-shadow: 0 2px 6px rgb(0 0 0 / 0.15);
      & li {
        box-sizing: border-box;
        min-height: 48px;
        padding: 8px 16px;
        color: var(--bc-text);
        font-size: 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        cursor: pointer;
      }
    }
    .bc-suggest-field--active {
      background: color-mix(in srgb, var(--bc-text) 8%, transparent);
    }
    .bc-suggest-field--text {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .bc-suggest-field--detail {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
    .bc-suggest-field--count {
      font-size: 14px;
      color: var(--bc-text-2);
    }
  }
</style>
