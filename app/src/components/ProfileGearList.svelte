<script>
  // @ts-check
  // The list pane of « Équipement » on a wide screen (tasks 2026-11-18-275 and 277, docs/mockups-release/bureau-profil-equipement):
  // the title with a search and ⋮, « Entretien », the kits as chips, the inventory grouped by type, and « Ajouter une
  // pièce ». The chosen piece is lit; it opens in the pane to the right. The phone's page (pages/ProfileGear.svelte) has
  // the same content in one column.
  import { onMount, untrack } from 'svelte';
  import { f7 } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import SearchClear from './SearchClear.svelte';
  import GearIcon from './GearIcon.svelte';
  import ReadOnlyNotice from './ReadOnlyNotice.svelte';
  import GearExportSheet from './GearExportSheet.svelte';
  import GearSelectionBar from './GearSelectionBar.svelte';
  import GearSelectionDialogs from './GearSelectionDialogs.svelte';
  import ComputerDuplicateBanner from './ComputerDuplicateBanner.svelte';
  import { pieceDuplicates } from '../lib/computer-duplicates.js';
  import { createGearSelection } from '../lib/gear-selection.svelte.js';
  import { rowSelection } from '../lib/row-selection.js';
  import { gear, loadInventory, visibleGear, retiredGear, figuresOf, computerDiveCounts, logbookComputers, setReadOnly, maintenanceSections, hasActiveMaintenance } from '../lib/inventory.svelte.js';
  import { groupGear, searchGear, GEAR_TONES } from '../lib/inventory.js';
  import { showProfilePath } from '../lib/profile-frame.js';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { formatDate } from '../lib/format.js';
  import { t, tValue } from '../lib/i18n.js';
  import { upkeepLines } from '../lib/upkeep-lines.js';

  /** The tint of a type's tile, the same as the new piece dialog's (`GEAR_TONES`). @type {Record<string, string>} */
  const TILE_VARS = { blue: 'var(--bc-release-tile)', green: 'var(--bc-tile-green)', beige: 'var(--bc-tile-beige)', violet: 'var(--bc-tile-violet)' };
  /** @param {string} type */
  const toneOf = (type) => TILE_VARS[GEAR_TONES[type]] ?? 'var(--bc-background)';

  /** `selected`: the piece open in the right pane. @type {{ selected?: string|null }} */
  let { selected = null } = $props();

  /** The pieces checked after a long press (to-do 227). */
  const selection = createGearSelection();
  const selectOptions = () => ({ row: '.bc-gear-list--row[data-gear]', active: () => selection.active, onstart: (/** @type {HTMLElement} */ row) => selection.start(String(row.dataset.gear)), ontoggle: (/** @type {HTMLElement} */ row) => selection.toggle(String(row.dataset.gear)) });
  let searching = $state(false);
  let query = $state('');
  let exporting = $state(false);
  /** @type {Map<string, number>} */
  let computerDives = $state(new Map());
  /** @type {HTMLInputElement|undefined} */
  let field = $state();

  const groups = $derived(groupGear(searchGear(visibleGear(), query)));
  const upkeepSections = $derived(maintenanceSections());
  const upkeep = $derived(upkeepSections.counts);
  const upkeepText = $derived(upkeepLines(upkeepSections, (id) => gear.pieces.find((g) => g.id === id)?.name ?? '', { long: true }));
  const upkeepLine = $derived(upkeep.overdue || upkeep.soon ? '' : upkeep.ok ? t('maintenance.cardLine.allGood') : t('maintenance.cardLine.none'));
  const empty = $derived(gear.ready && !gear.pieces.some((g) => !g.retired) && !retired.length);
  /** « Pièces retirées »: the row at the end of the list (task 2026-11-19-308). */
  const retired = $derived(retiredGear());
  /**
   * The retired pieces open under their row, drawn as the list's rows (26 November 2026); open at first when the piece in
   * the right pane is one of them.
   */
  let retiredOpen = $state(false);
  $effect(() => {
    if (selected && retired.some((g) => g.id === selected)) retiredOpen = true;
  });
  /** While pieces are checked the retired ones show too, with their boxes: they can be checked as well. */
  const retiredShown = $derived(retiredOpen || selection.active);
  /** A retired piece's line: the day and the reason, as on the phone's page. @param {import('../lib/inventory.js').Gear} g */
  const retiredLine = (g) => [g.retiredOn ? t('gear.retire.retiredOn', { date: formatDate(g.retiredOn) }) : t('gear.retire.retired'), g.retiredReason ? tValue('gear.retire.reason', g.retiredReason, 'other') : ''].filter(Boolean).join(' · ');

  onMount(loadInventory);
  // The dives of each computer, read again whenever the pieces change: a merge moves dives in the logbook too (task
  // 2026-12-03-481).
  $effect(() => {
    void gear.pieces;
    untrack(() => computerDiveCounts().then((counts) => (computerDives = counts)));
  });
  /** The pieces that may be a duplicate of another computer: the « Doublon possible » chip. */
  const duplicateIds = $derived(new Set(pieceDuplicates(gear.pieces, logbookComputers.list).map((d) => d.piece?.id ?? '')));

  /** @param {import('../lib/inventory.js').Gear} g */
  function subLine(g) {
    const n = figuresOf(g, computerDives).dives;
    // A computer of the logbook without a serial number says so (profil-equipement-doublon-android, task 2026-12-03-481).
    const first = g.type === 'computer' ? (g.serial ? t('gear.inventory.serialLine', { serial: g.serial }) : g.computerModel && !g.computerSerial ? t('gear.inventory.noSerialLine') : '') : (g.note ?? '');
    return [first, n ? t('gear.inventory.dives', { n }) : ''].filter(Boolean).join(' · ');
  }

  function openSearch() {
    searching = true;
    setTimeout(() => field?.focus(), 50);
  }
  function closeSearch() {
    searching = false;
    query = '';
  }

  /** @param {MouseEvent} e */
  function more(e) {
    /** @type {import('../lib/popup-menu.js').MenuItem[]} */
    const items = [
      { label: t('gear.inventory.export'), onclick: () => (exporting = true), disabled: !gear.pieces.length },
    ];
    if (import.meta.env?.DEV) items.push({ label: gear.readOnly ? t('gear.inventory.devReadOnlyOff') : t('gear.inventory.devReadOnlyOn'), onclick: () => setReadOnly(!gear.readOnly), divider: true });
    openPopupMenu(/** @type {HTMLElement} */ (e.currentTarget), items, t('gear.inventory.more'));
  }

  /** @param {string} path */
  const push = (path) => f7.views.current.router.navigate(path);
  function newKit() {
    if (gear.readOnly) showSnackbar(t('gear.inventory.readOnlyRefused'));
    else push('/profile/kits/new');
  }
</script>

<section class="bc-gear-list" aria-label={t('gear.inventory.title')}>
  {#if selection.active}
    <GearSelectionBar {selection} />
  {:else}
  <header class="bc-gear-list--head">
    {#if searching}
      <div class="bc-gear-list--search">
        <input bind:this={field} type="search" bind:value={query} placeholder={t('gear.inventory.search')} aria-label={t('gear.inventory.search')} />
        {#if query}<SearchClear onclear={() => (query = '')} />{/if}
      </div>
      <button type="button" class="bc-gear-list--icon" aria-label={t('gear.inventory.searchClose')} onclick={closeSearch}><Icon name="close" size={22} /></button>
    {:else}
      <h1 class="bc-gear-list--title">{t('gear.inventory.title')}</h1>
      <button type="button" class="bc-gear-list--icon" aria-label={t('gear.inventory.search')} onclick={openSearch}><Icon name="search" size={22} /></button>
      <button type="button" class="bc-gear-list--icon" aria-label={t('gear.inventory.more')} aria-haspopup="menu" onclick={more}><Icon name="more" size={22} weight={4} /></button>
    {/if}
  </header>
  {/if}
  <div class="bc-gear-list--scroll" use:rowSelection={selectOptions()}>
    <ReadOnlyNotice onexport={() => (exporting = true)} />
    {#if !searching}
      {#if hasActiveMaintenance()}
        <!-- android-tablette-profil-equipement-paysage: a tinted card, the icon alone (no tile); the late tint only when an
             upkeep is overdue. -->
        <button type="button" class="bc-gear-list--upkeep" class:bc-gear-list--upkeep-late={upkeep.overdue > 0} onclick={() => showProfilePath('/profile/maintenance/')}>
          <span class="bc-gear-list--upkeep-icon"><Icon name="clock" size={32} /></span>
          <span class="bc-gear-list--texts">
            <span class="bc-gear-list--name">{t('maintenance.entry')}</span>
            {#if upkeepText.late}<span class="bc-gear-list--supporting bc-gear-list--late">{upkeepText.late}</span>{/if}
            {#if upkeepText.soon}<span class="bc-gear-list--supporting">{upkeepText.soon}</span>{/if}
            {#if upkeepLine}<span class="bc-gear-list--supporting">{upkeepLine}</span>{/if}
          </span>
          <Icon name="chevron" size={20} />
        </button>
      {/if}
      <h2 class="bc-gear-list--group">{t('gear.inventory.kits')}</h2>
      <div class="bc-gear-list--chips">
        {#each gear.kits as kit (kit.id)}
          <button type="button" class="bc-gear-list--chip" aria-label={t('gear.inventory.kitChip', { name: kit.name, n: kit.gearIds.length })} onclick={() => showProfilePath(`/profile/kits/${kit.id}`)}>
            <Icon name="briefcase" size={20} />{t('gear.addSheet.kitChip', { name: kit.name, n: kit.gearIds.length })}
          </button>
        {/each}
        <button type="button" class="bc-gear-list--chip" onclick={newKit}><Icon name="plus" size={20} />{t('gear.inventory.newKit')}</button>
      </div>
    {/if}
    {#if empty}
      <div class="bc-gear-list--empty">
        <h2>{t('gear.inventory.emptyTitle')}</h2>
        <p>{t('gear.inventory.emptyText')}</p>
      </div>
    {:else if !groups.length}
      <p class="bc-gear-list--empty">{t('gear.inventory.noResults')}</p>
    {/if}
    {#each groups as { group, items } (group)}
      <h2 class="bc-gear-list--group">{t(`gear.inventory.group.${group}`)}</h2>
      {#if group === 'computer' && !searching}<ComputerDuplicateBanner wide />{/if}
      {#each items as g (g.id)}
        <button type="button" class="bc-gear-list--row" data-gear={g.id} class:bc-gear-list--on={selected === g.id && !selection.active} aria-current={selected === g.id ? 'true' : undefined} aria-pressed={selection.active ? selection.isChecked(g.id) : undefined} aria-label={selection.active ? t('gear.inventory.selectPiece', { name: g.name }) : undefined} onclick={() => showProfilePath(`/profile/gear/${g.id}`)}>
          {#if selection.active}<span class="bc-gear-list--check" class:bc-gear-list--check-on={selection.isChecked(g.id)} aria-hidden="true">{#if selection.isChecked(g.id)}<Icon name="check" size={16} weight={3} />{/if}</span>{/if}
          <span class="bc-gear-list--tile" style:background={toneOf(g.type)}><GearIcon type={g.type} name={g.name} size={22} piece={g} tile={40} /></span>
          <span class="bc-gear-list--texts">
            <span class="bc-gear-list--name">{g.name}</span>
            {#if subLine(g)}<span class="bc-gear-list--supporting">{subLine(g)}</span>{/if}
            {#if duplicateIds.has(g.id)}<span class="bc-gear-list--duplicate">{t('settings.logbookComputers.duplicate')}</span>{/if}
          </span>
        </button>
      {/each}
    {/each}
    {#if retired.length && !searching}
      <button type="button" class="bc-gear-list--row bc-gear-list--retired" aria-expanded={retiredShown} aria-controls="bc-gear-list-retired" onclick={() => (retiredOpen = !retiredShown)}>
        <span class="bc-gear-list--tile"><Icon name="archive" size={22} /></span>
        <span class="bc-gear-list--texts">
          <span class="bc-gear-list--name">{t('gear.inventory.retiredRow')}</span>
          <span class="bc-gear-list--supporting">{t('gear.inventory.retiredCount', { n: retired.length })}</span>
        </span>
        <span class="bc-gear-list--disclosure" class:bc-gear-list--disclosure-open={retiredShown} aria-hidden="true"><Icon name="chevron" size={20} /></span>
      </button>
      {#if retiredShown}
        <div id="bc-gear-list-retired">
          {#each retired as g (g.id)}
            <button type="button" class="bc-gear-list--row" data-gear={g.id} class:bc-gear-list--on={selected === g.id && !selection.active} aria-current={selected === g.id ? 'true' : undefined} aria-pressed={selection.active ? selection.isChecked(g.id) : undefined} aria-label={selection.active ? t('gear.inventory.selectPiece', { name: g.name }) : undefined} onclick={() => showProfilePath(`/profile/gear/${g.id}`)}>
              {#if selection.active}<span class="bc-gear-list--check" class:bc-gear-list--check-on={selection.isChecked(g.id)} aria-hidden="true">{#if selection.isChecked(g.id)}<Icon name="check" size={16} weight={3} />{/if}</span>{/if}
              <span class="bc-gear-list--tile" style:background={toneOf(g.type)}><GearIcon type={g.type} name={g.name} size={22} piece={g} tile={40} /></span>
              <span class="bc-gear-list--texts">
                <span class="bc-gear-list--name">{g.name}</span>
                <span class="bc-gear-list--supporting">{retiredLine(g)}</span>
              </span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
    <div class="bc-gear-list--bottom"></div>
  </div>
  {#if !gear.readOnly && !selection.active}
    <button type="button" class="bc-gear-list--add" onclick={() => push('/profile/gear/new')}><Icon name="plus" size={24} />{t('gear.inventory.add')}</button>
  {/if}
</section>

<GearExportSheet opened={exporting} pieces={gear.pieces} onclose={() => (exporting = false)} />
<GearSelectionDialogs {selection} />

<style>
  @layer bc.components {
    .bc-gear-list {
      position: relative;
      flex: none;
      width: var(--bc-pf-list);
      height: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      background: var(--bc-surface);
      border-right: 1px solid var(--bc-separator);
    }
    .bc-gear-list--head {
      flex: none;
      height: 64px;
      padding: 0 12px 0 20px;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .bc-gear-list--title {
      flex: 1;
      margin: 0;
      font-size: 22px;
      font-weight: 500;
    }
    .bc-gear-list--search {
      flex: 1;
      min-width: 0;
      height: 40px;
      padding: 0 12px;
      border: 0;
      border-radius: 20px;
      background: var(--bc-background);
      color: var(--bc-text);
      font: inherit;
      display: flex;
      align-items: center;

      input {
        flex: 1;
        min-width: 0;
        border: 0;
        outline: none;
        background: none;
        color: inherit;
        font: inherit;
      }
    }
    .bc-gear-list--icon {
      flex: none;
      width: 40px;
      height: 40px;
      border: 0;
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .bc-gear-list--scroll {
      flex: 1;
      overflow-y: auto;
      padding: 0 8px;
    }
    .bc-gear-list--upkeep {
      width: 100%;
      min-height: 64px;
      padding: 12px 16px;
      border: 0;
      border-radius: 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-secondary-container);

      .bc-gear-list--name {
        font-size: 15px;
        font-weight: 600;
      }

      &.bc-gear-list--upkeep-late {
        background: var(--bc-late-tint);
      }
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .bc-gear-list--supporting.bc-gear-list--late {
      color: var(--bc-alarm);
    }
    .bc-gear-list--upkeep-icon {
      flex: none;
      display: flex;
      color: var(--bc-secondary);

      .bc-gear-list--upkeep-late & {
        color: var(--bc-late);
      }
    }
    .bc-gear-list--group {
      margin: 16px 12px 4px;
      color: var(--bc-text-2);
      font-size: 14px;
      font-weight: 600;
    }
    .bc-gear-list--chips {
      padding: 0 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    /* An outlined button 40 dp high (task 2026-11-26-406): 20 dp corners, a grey 20 dp icon, « name · count » in one text. */
    .bc-gear-list--chip {
      flex: none;
      width: auto;
      height: 40px;
      padding: 0 16px 0 12px;
      box-sizing: border-box;
      border: 1px solid var(--bc-outline);
      border-radius: 20px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      & :global(svg) {
        color: var(--bc-text-2);
      }
    }
    .bc-gear-list--row {
      /* A long press starts a selection: it must never select text nor open iOS's callout (to-do 257). */
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      width: 100%;
      min-height: 64px;
      padding: 8px 12px;
      border: 0;
      border-radius: 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
    }
    /* The box of a checked row (to-do 227), before the tile. */
    .bc-gear-list--check {
      flex: none;
      width: 22px;
      height: 22px;
      box-sizing: border-box;
      border: 2px solid var(--bc-text-2);
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-on-primary);
    }
    .bc-gear-list--check-on {
      border-color: var(--bc-primary);
      background: var(--bc-primary);
    }
    .bc-gear-list--on,
    .bc-gear-list--on:hover {
      background: var(--bc-selected-container);
    }
    .bc-gear-list--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-items: center;
    }
    .bc-gear-list--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .bc-gear-list--name {
      font-size: 16px;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bc-gear-list--supporting {
      color: var(--bc-text-2);
      font-size: 14px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* « Doublon possible » under the duplicate's lines (bureau-profil-equipement-doublon): a small amber chip. */
    .bc-gear-list--duplicate {
      align-self: flex-start;
      margin-top: 4px;
      padding: 2px 8px;
      border-radius: 8px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);
      font-size: 12px;
      font-weight: 600;
    }
    .bc-gear-list--retired {
      margin-top: 16px;
    }
    /* The chevron of « Pièces retirées »: points right when closed, down when open. */
    .bc-gear-list--disclosure {
      flex: none;
      display: inline-flex;
      margin-inline-start: auto;
      color: var(--bc-text-2);
      transition: transform 200ms;
    }
    .bc-gear-list--disclosure-open {
      transform: rotate(90deg);
    }
    .bc-gear-list--empty {
      margin: 24px 16px;
      color: var(--bc-text-2);
      text-align: center;
    }
    .bc-gear-list--bottom {
      height: 88px;
    }
    .bc-gear-list--add {
      position: absolute;
      inset-inline-end: 24px;
      bottom: 24px;
      height: 56px;
      padding: 0 20px 0 16px;
      border: 0;
      border-radius: 16px;
      display: inline-flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      box-shadow: var(--bc-tile-shadow);
      cursor: pointer;
    }
  }

  /* Framework7's unlayered button rule otherwise stretches it across the list. */
  .bc-gear-list--add {
    width: auto;
  }
</style>
