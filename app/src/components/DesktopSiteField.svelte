<script>
  // @ts-check
  // A site value edited in place (tasks 2026-11-15-172 and 177): at rest a #ECEAE4 field, 8 dp
  // corners, 40 dp high (an empty one shows its invitation); on hover a 1 dp outline and a
  // pencil; edited, white with a 2 dp blue border and « Entrée pour garder · Échap pour annuler »
  // under it. Entrée or leaving the field keeps the value (the parent saves it); Échap restores
  // it. Tab goes to the next field. With `complete`, the most likely completion shows in grey
  // inside the field, with a list under it; Tab or Entrée accepts it, Échap cancels.
  // With `onchoose` (« Nom » of a new site, to-do #202), a proposal is a site to use, not a completion: no grey text, a
  // second line (`detail`), nothing highlighted until an arrow key; Entrée or a click on a proposal calls `onchoose`.
  // The field is a combobox and its list a listbox.
  import { floatMenu } from '../lib/float-menu.js';
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import { inlineCompletion } from '../lib/desktop-sites.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   id: string,
   *   value: string,
   *   placeholder?: string,
   *   multiline?: boolean,
   *   note?: string,
   *   hint?: string,
   *   updating?: boolean,
   *   readonly?: boolean,
   *   form?: boolean,
   *   quiet?: boolean,
   *   soft?: boolean,
   *   complete?: (text: string) => { value: string, count?: number, detail?: string, key?: string }[],
   *   onchoose?: (proposal: any) => void,
   *   countText?: (n: number) => string,
   *   error?: (text: string) => string,
   *   onrefresh?: () => void,
   *   refreshLabel?: string,
   *   onkeep: (value: string) => void,
   *   oninput?: (text: string) => void,
   *   oncancel?: () => void,
   *   field?: HTMLInputElement|HTMLTextAreaElement|undefined,
   * }}
   * form: a field of a creation form (white at rest, nothing to keep: the form saves); soft: grey at rest, as the card's.
   * quiet: no text under the field (the desktop new-site card, to-do #202): no note nor hint; an error floats under the
   *   field, over what follows, so the form keeps its height.
   * hint: more under the field while it is edited (« ou déplacez la carte »).
   * updating: the value is being refilled from the position: #D4E2F2 with a refresh icon.
   * complete: the proposals for the typed text; countText says what the count of a logbook value means.
   * onchoose: a proposal is chosen (the proposals are sites, not completions).
   * error: a message for a value that cannot be kept (the field stays open).
   * onrefresh: fills the value again from the position; its button shows at rest, left of the pencil's place.
   * oninput: the text as it is typed (the parent may show it elsewhere, as the crosshair does).
   */
  let { id, value, placeholder = '', multiline = false, note = '', hint = '', updating = false, readonly = false, form = false, quiet = false, soft = false, complete, onchoose, countText, error, onrefresh, refreshLabel = '', onkeep, oninput, oncancel, field = $bindable() } = $props();

  let editing = $state(false);
  let draft = $state('');
  let active = $state(0);
  /** Set when Échap or a click away must not keep the draft. */
  let cancelled = false;

  /** Échap closed the list of sites: it opens again with the next key typed. */
  let closed = $state(false);
  const proposals = $derived(editing && complete && !(onchoose && closed) ? complete(draft) : []);
  const ghost = $derived(editing && complete && !onchoose ? inlineCompletion(draft, /** @type {{ value: string, count: number }[]} */ (proposals)) : '');
  const listId = $derived(`${id}-list`);
  const keyOf = (/** @type {{ value: string, key?: string }} */ p) => p.key ?? p.value;
  const problem = $derived(editing && error ? error(draft) : '');

  /** The value shown: what is typed while editing. */
  const shown = $derived(editing ? draft : value);

  function begin() {
    if (readonly || editing) return;
    editing = true;
    cancelled = false;
    draft = value;
    active = onchoose ? -1 : 0;
    closed = false;
  }

  /** A site of the list chosen: the field closes as it is. @param {{ value: string }} p */
  function choose(p) {
    closed = true;
    active = -1;
    keep();
    field?.blur();
    onchoose?.(p);
  }

  /** @param {string} text */
  function accept(text) {
    draft = text;
    oninput?.(text);
  }

  /** Keeps the draft when it is valid and different, and closes. */
  function keep() {
    if (!editing) return;
    if (cancelled) {
      editing = false;
      return;
    }
    if (problem) return cancel();
    editing = false;
    if (draft !== value) onkeep(draft);
  }

  function cancel() {
    cancelled = true;
    editing = false;
    draft = value;
    oncancel?.();
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (onchoose && e.key === 'Escape' && proposals.length) {
      // The first Échap closes the list of sites; the next one leaves the field.
      e.stopPropagation();
      e.preventDefault();
      closed = true;
      active = -1;
    } else if (onchoose && e.key === 'Enter' && proposals.length && active >= 0) {
      e.preventDefault();
      e.stopPropagation();
      choose(proposals[Math.min(active, proposals.length - 1)]);
    } else if (e.key === 'Escape') {
      // The first Échap closes the list or the field; the page's own Échap (back to the map) does not see it.
      e.stopPropagation();
      e.preventDefault();
      cancel();
      field?.blur();
    } else if (e.key === 'Enter' && (!multiline || !e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (proposals.length && ghost) accept(proposals[Math.min(active, proposals.length - 1)].value);
      else if (proposals.length && active > 0) accept(proposals[active].value);
      keep();
      field?.blur();
    } else if (e.key === 'Tab' && ghost && !e.shiftKey) {
      accept(proposals[Math.min(active, proposals.length - 1)].value);
    } else if (e.key === 'ArrowDown' && proposals.length) {
      e.preventDefault();
      active = (active + 1) % proposals.length;
    } else if (e.key === 'ArrowUp' && proposals.length) {
      e.preventDefault();
      active = active <= 0 ? proposals.length - 1 : active - 1;
    }
  }

  /** @param {Event} e */
  function input(e) {
    draft = /** @type {HTMLInputElement} */ (e.currentTarget).value;
    active = onchoose ? -1 : 0;
    closed = false;
    oninput?.(draft);
  }

  // A value that changes outside (undo, a new position) shows at once when not being edited.
  $effect(() => {
    value;
    if (!editing) draft = value;
  });

  /** Shows a value proposed from outside (the crosshair moved) as being edited: kept on Entrée or on leaving. @param {string} text */
  export function propose(text) {
    if (readonly) return;
    editing = true;
    cancelled = false;
    draft = text;
    field?.focus();
  }

  /** Puts the field into editing from outside (Ctrl/⌘+E, « Nouveau site »). */
  export async function edit() {
    await tick();
    field?.focus();
    field?.select?.();
  }
</script>

<div class="bc-site-field" class:bc-site-field--editing={editing} class:bc-site-field--updating={updating} class:bc-site-field--readonly={readonly} class:bc-site-field--form={form} class:bc-site-field--soft={soft} class:bc-site-field--invalid={!!problem}>
  <div class="bc-site-field--control">
    {#if ghost}
      <span class="bc-site-field--ghost" aria-hidden="true"><span class="bc-site-field--typed">{draft}</span>{ghost}</span>
    {/if}
    {#if multiline}
      <textarea {id} rows="1" class="bc-site-field--input" {placeholder} {readonly} value={shown} bind:this={field} onfocus={begin} oninput={input} onkeydown={keydown} onblur={keep}></textarea>
    {:else}
      <input {id} type="text" class="bc-site-field--input" {placeholder} {readonly} value={shown} autocomplete="off" spellcheck="false" role={complete ? 'combobox' : undefined} aria-autocomplete={complete ? 'list' : undefined} aria-expanded={complete ? proposals.length > 0 : undefined} aria-controls={proposals.length ? listId : undefined} aria-activedescendant={proposals.length && active >= 0 ? `${listId}-${Math.min(active, proposals.length - 1)}` : undefined} bind:this={field} onfocus={begin} oninput={input} onkeydown={keydown} onblur={keep} />
    {/if}
    {#if updating}
      <span class="bc-site-field--icon" aria-hidden="true"><Icon name="refresh" size={20} /></span>
    {:else if onrefresh && !editing && !readonly}
      <button type="button" class="bc-site-field--refresh" aria-label={refreshLabel} title={refreshLabel} onclick={onrefresh}><Icon name="refresh" size={20} /></button>
    {:else if !editing && !readonly && !form}
      <span class="bc-site-field--pencil" aria-hidden="true"><Icon name="edit" size={18} /></span>
    {/if}
    {#if proposals.length}
      <ul class="bc-site-field--list" id={listId} role="listbox" use:floatMenu>
        {#each proposals as p, i (keyOf(p))}
          <!-- A press, not a click: the field would lose the focus first and keep what is typed. -->
          <li id={`${listId}-${i}`} role="option" aria-selected={i === active} class:bc-site-field--active={i === active} onmousedown={(e) => (e.preventDefault(), onchoose ? choose(p) : (accept(p.value), keep(), field?.blur()))}>
            {#if p.detail}
              <span class="bc-site-field--option bc-site-field--option-site"><span>{p.value}</span><span class="bc-site-field--detail">{p.detail}</span></span>
            {:else}
              <span class="bc-site-field--option">{p.value}</span>
            {/if}
            {#if p.count && countText}<span class="bc-site-field--count">{countText(p.count)}</span>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  {#if quiet}
    {#if problem}<p class="bc-site-field--error-float" role="alert">{problem}</p>{/if}
  {:else if editing && (!form || problem || hint)}
    <p class="bc-site-field--note" class:bc-site-field--error={!!problem}>{problem || [form ? '' : t('desktopSites.keepHint'), hint].filter(Boolean).join(' · ')}</p>
  {:else if note}
    <p class="bc-site-field--note">{note}</p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-site-field {
      position: relative;
      min-width: 0;
    }
    .bc-site-field--control {
      position: relative;
    }
    .bc-site-field--input {
      display: block;
      box-sizing: border-box;
      width: 100%;
      min-height: 40px;
      padding: 9px 40px 9px 12px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: var(--bc-surface-container-high);
      font: inherit;
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text);
      outline: none;
      resize: none;
      overflow: hidden;
      field-sizing: content;
      transition: background 120ms linear;
    }
    /* A form field: white with a 1 dp outline at rest. */
    .bc-site-field--form .bc-site-field--input {
      background: var(--bc-surface);
      border-color: var(--bc-outline);
    }
    .bc-site-field--form.bc-site-field--soft:not(.bc-site-field--editing) .bc-site-field--input {
      background: var(--bc-surface-container-high);
      border-color: transparent;
    }
    .bc-site-field--input::placeholder {
      color: var(--bc-text-2);
      opacity: 1;
    }
    .bc-site-field:not(.bc-site-field--readonly) .bc-site-field--input:hover {
      border-color: var(--bc-outline);
    }
    /* Editing: white, a 2 dp blue border (the border grows inward, the field does not move). */
    .bc-site-field--editing .bc-site-field--input,
    .bc-site-field--editing .bc-site-field--input:hover {
      padding: 8px 40px 8px 11px;
      border: 2px solid var(--bc-secondary);
      background: var(--bc-surface);
    }
    .bc-site-field--invalid .bc-site-field--input,
    .bc-site-field--invalid .bc-site-field--input:hover {
      border-color: var(--bc-error);
    }
    .bc-site-field--updating .bc-site-field--input {
      background: var(--bc-table-selected);
      color: var(--bc-on-table-selected);
    }
    .bc-site-field--icon,
    .bc-site-field--pencil {
      position: absolute;
      right: 10px;
      top: 10px;
      display: flex;
      color: var(--bc-on-table-selected);
      pointer-events: none;
    }
    .bc-site-field--refresh {
      position: absolute;
      right: 4px;
      top: 4px;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text-2);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
    }
    .bc-site-field--pencil {
      display: none;
      color: var(--bc-text-2);
    }
    .bc-site-field:hover .bc-site-field--pencil {
      display: flex;
    }
    /* The grey completion, behind the typed text (which it repeats, invisible). */
    .bc-site-field--ghost {
      position: absolute;
      inset: 0;
      z-index: 1;
      padding: 8px 40px 8px 11px;
      border: 2px solid transparent;
      font-size: 15px;
      line-height: 20px;
      white-space: pre;
      color: var(--bc-text-2);
      pointer-events: none;
      overflow: hidden;
    }
    .bc-site-field--typed {
      color: transparent;
    }
    .bc-site-field--list {
      /* In the top layer, placed by floatMenu (lib/float-menu.js). */
      position: fixed;
      inset: auto;
      box-sizing: border-box;
      border: none;
      color: var(--bc-text);
      margin: 0;
      padding: 4px 0;
      list-style: none;
      border-radius: 12px;
      background: var(--bc-surface);
      box-shadow:
        0 2px 6px 2px rgb(0 0 0 / 0.15),
        0 1px 2px rgb(0 0 0 / 0.3);
      & li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 40px;
        padding: 4px 12px;
        font-size: 15px;
        cursor: pointer;
      }
    }
    .bc-site-field--list li:hover,
    .bc-site-field--active {
      background: var(--bc-surface-container-high);
    }
    .bc-site-field--option-site {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .bc-site-field--detail {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
    .bc-site-field--count {
      flex: none;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-site-field--error-float {
      position: absolute;
      z-index: 2;
      top: 100%;
      left: 0;
      margin: 2px 0 0;
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--bc-surface);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-error);
      pointer-events: none;
    }
    .bc-site-field--note {
      margin: 4px 0 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }
    .bc-site-field--error {
      color: var(--bc-alarm-on-field);
    }
  }
</style>
