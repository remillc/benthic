<script>
  // @ts-check
  // A part of the « Protection thermique » card of a dive's Équipement tab (task 2026-12-02-476; mock-ups
  // android-tablette-detail-onglet-equipement-paysage, tablette-plongee-equipement, detail-onglets-equipement-android,
  // ios-detail-onglets, bureau-carnet-onglet-equipement): a small label (« Combinaison », « Sous-vêtements »), then one row
  // per piece worn.
  // - Android and desktop: the label with « + Ajouter » at its right (`onadd`; the suit's only while there is none),
  //   then the rows of « Autre équipement » (DesktopOtherGear): the piece's icon in a white round tile, its name, a ✕.
  // - iPhone and iPad (`ios`; Christian, 2 December 2026): iOS rows, a red ⊖ before the name removes it, and « Ajouter un sous-vêtement » as the
  //   last row (`addLabel`).
  // Read only (`onremove` and `onadd` left out): the names alone; an empty list shows « — ».
  //
  // Nothing here reads or writes any storage: the parent gives the pieces and the callbacks.
  import Icon from './Icon.svelte';
  import DesktopOtherGear from './DesktopOtherGear.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   label: string,
   *   name: string,
   *   items: { id: string, name: string, type?: import('../lib/inventory.js').GearType }[],
   *   ios?: boolean,
   *   addLabel: string,
   *   onadd?: () => void,
   *   onremove?: (id: string) => void,
   * }}
   * `name`: the part's data-field (`suit`, `undersuits`); `addLabel`: the iPad's last row and the accessible name of « + Ajouter ».
   */
  let { label, name, items, ios = false, addLabel, onadd, onremove } = $props();
  const uid = $props.id();
</script>

<div class="bc-dive-worn-rows" class:bc-dive-worn-rows--ios={ios} data-field={name}>
  <div class="bc-dive-worn-rows--head">
    <span class="bc-dive-worn-rows--label" id="bc-worn-{uid}">{label}</span>
    {#if onadd && !ios}
      <button type="button" class="bc-dive-worn-rows--add" aria-label={addLabel} onclick={onadd}><Icon name="plus" size={18} />{t('desktopDetail.add')}</button>
    {/if}
  </div>
  {#if ios}
    <div class="bc-dive-worn-rows--list" role="list" aria-labelledby="bc-worn-{uid}">
      {#each items as item (item.id)}
        <div class="bc-dive-worn-rows--row" role="listitem">
          {#if onremove}
            <button type="button" class="bc-dive-worn-rows--minus" aria-label={t('desktopDetail.otherGearRemove', { name: item.name })} onclick={() => onremove?.(item.id)}><Icon name="remove" size={22} /></button>
          {/if}
          <span class="bc-dive-worn-rows--name">{item.name}</span>
        </div>
      {/each}
      {#if onadd}
        <button type="button" class="bc-dive-worn-rows--row bc-dive-worn-rows--add-row" onclick={onadd}>{addLabel}</button>
      {:else if !items.length}
        <div class="bc-dive-worn-rows--row bc-dive-worn-rows--none" role="listitem">—</div>
      {/if}
    </div>
  {:else if items.length}
    <div class="bc-dive-worn-rows--tiles"><DesktopOtherGear {items} {onremove} label={label} /></div>
  {:else if !onadd}
    <span class="bc-dive-worn-rows--none">—</span>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-dive-worn-rows {
      min-width: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
    }

    /* One row per line, as in the mock-ups (« Autre équipement » keeps its two columns). */
    .bc-dive-worn-rows--tiles :global(.bc-desktop-other-gear) {
      grid-template-columns: minmax(0, 1fr);
    }

    .bc-dive-worn-rows--head {
      box-sizing: border-box;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 40px;
      margin-bottom: 6px;
    }

    .bc-dive-worn-rows--label {
      flex: 1 0 auto;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-dive-worn-rows--head > .bc-dive-worn-rows--add {
      flex: none;
      width: auto;
      height: 40px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px;
      border: 0;
      border-radius: 20px;
      background: none;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-secondary);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-secondary) 8%, transparent);
      }
    }

    .bc-dive-worn-rows--none {
      font-size: 15px;
      color: var(--bc-text-2);
    }

    /* iPhone and iPad: the label is a small line inside the group, the rows are iOS rows (tablette-plongee-equipement). */
    .bc-dive-worn-rows--ios {
      & .bc-dive-worn-rows--head {
        min-height: 0;
        margin: 0;
        padding: 10px 0 2px;
      }

      & .bc-dive-worn-rows--list {
        display: flex;
        flex-direction: column;
      }

      & .bc-dive-worn-rows--row {
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 44px;
        padding: 0 var(--bc-reading-inset, 16px) 0 0;
        border: 0;
        border-bottom: 0.5px solid var(--bc-separator);
        background: none;
        font: inherit;
        font-size: 17px;
        line-height: 22px;
        color: var(--bc-text);
        text-align: start;

        &:last-child {
          border-bottom: 0;
        }
      }

      & .bc-dive-worn-rows--minus {
        flex: none;
        display: grid;
        place-items: center;
        width: 28px;
        height: 44px;
        margin-left: -4px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--bc-alarm);
        cursor: pointer;
      }

      & .bc-dive-worn-rows--name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      & .bc-dive-worn-rows--add-row {
        color: var(--bc-secondary);
        cursor: pointer;
      }

      & .bc-dive-worn-rows--none {
        font-size: 17px;
      }
    }
  }
</style>
