<script>
  // @ts-check
  // Free filter (docs/mockups/ios-filtre.dc.html; spec, section 4, "Filters",
  // and section 5, "Filter criteria"). Full screen: Cancel, the title, "Clear
  // all"; a field that filters the criteria; the dive mode first; the
  // equipment; the other criteria in groups that open; at the bottom, "Show
  // the N dives", whose count follows the criteria. Each criterion opens its
  // own screen. A criterion that applies to no dive of the logbook is not
  // shown. Never offered: weight, weight type, start and end pressures, water
  // density, nitrogen percentage. The filters saved in the logbook come first;
  // "Save this filter" keeps the criteria under a name (Subsurface's filter
  // presets, one undoable step each). Android follows
  // docs/mockups/filtre-android.dc.html; iOS keeps its inset lists.
  import { onMount } from 'svelte';
  import { Page, Navbar, Link, List, ListItem, Searchbar, f7, theme } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import SearchClear from '../components/SearchClear.svelte';
  import ButtonGroup from '../components/ButtonGroup.svelte';
  import Md3Dialog from '../components/Md3Dialog.svelte';
  import TextField from '../components/TextField.svelte';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import { isDirty } from '../lib/leave-guard.js';
  import { logbook, undoLastChange } from '../lib/logbook.svelte.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { offerUndo } from '../lib/undo.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import {
    filter,
    groups,
    applies,
    startDraft,
    countDraft,
    applyFilter,
    emptyCriteria,
    valueText,
    isSet,
    isEmpty,
    combinedRows,
    gearRows,
    gearValue,
    rowCriteria,
    loadPresets,
    savePreset,
    deletePreset,
    presetCriteria,
  } from '../lib/filter.svelte.js';
  import { t } from '../lib/i18n.js';
  import { formatDate } from '../lib/format.js';

  /** @type {{ f7router: any }} */
  let { f7router } = $props();

  let search = $state('');
  /** Groups opened, by name. */
  let opened = $state(/** @type {Record<string, boolean>} */ ({}));

  onMount(() => {
    startDraft();
    loadPresets();
  });

  // The count follows every change of the draft.
  $effect(() => {
    JSON.stringify(filter.draft);
    countDraft(logbook.prefs);
  });

  /** Trip names, from the logbook list (identifiers of this load). */
  const tripNames = $derived.by(() => {
    /** @type {Map<string, string>} */
    const names = new Map();
    for (const d of [...logbook.dives].sort((a, b) => a.date.localeCompare(b.date))) {
      if (d.trip && !names.has(String(d.trip.id)))
        names.set(String(d.trip.id), d.trip.location || t('trip.startingOn', { date: formatDate(d.date) }));
    }
    return names;
  });

  /** The dive mode is a choice only when the logbook has more than one mode. */
  const showMode = $derived(!!filter.options && filter.options.modes.length > 1);

  /** @param {string} key */
  const label = (key) => t(`filter.criteria.${key}`);
  /** @param {string} key */
  const hint = (key) => t(`filter.hints.${key}`);

  /** Criteria shown in a group: those that apply, and that match the search. */
  const shown = $derived(
    groups.map((g) => ({
      group: g.group,
      keys: g.keys.filter((k) => {
        if (k.key === 'trips' && tripNames.size === 0) return false;
        if (!applies(k, filter.options)) return false;
        const q = search.trim().toLocaleLowerCase();
        return !q || label(k.key).toLocaleLowerCase().includes(q) || t(`filter.groups.${g.group}`).toLocaleLowerCase().includes(q);
      }),
    })),
  );

  /** @param {string} group */
  const setInGroup = (group) => shown.find((g) => g.group === group)?.keys.filter((k) => isSet(k.key, filter.draft)).length ?? 0;

  /** @type {import('../lib/filter.svelte.js').Criteria['mode'][]} */
  const modes = ['all', 'oc', 'rebreather'];

  /** @param {import('../lib/filter.svelte.js').Criteria['mode']} mode */
  function setMode(mode) {
    filter.draft.mode = mode;
  }

  function clearAll() {
    filter.draft = emptyCriteria();
  }

  async function show() {
    await applyFilter(filter.draft, logbook.prefs);
    f7router.back();
  }

  // Leaving with changes asks first (components/LeaveGuard.svelte): the draft
  // against the filter applied when the screen opened. Its "Enregistrer" is
  // "Save this filter", and the screen is left once the filter is kept.
  const dirty = () => isDirty(filter.applied, filter.draft);
  let guard = /** @type {LeaveGuard|undefined} */ (undefined);
  let leaveAfterSave = false;

  // "Save this filter": a name, then one undoable step.
  let naming = $state(false);
  let presetName = $state('');
  let saveError = $state('');
  // The error about the name leaves as soon as the name is typed again (forms are validated live).
  $effect(() => {
    presetName;
    saveError = '';
  });

  function startSaving() {
    presetName = filter.draft.preset?.name ?? '';
    saveError = '';
    naming = true;
  }

  function cancelNaming() {
    naming = false;
    leaveAfterSave = false;
  }

  /** @param {string} text */
  function undoToast(text) {
    offerUndo(text, () => loadPresets());
  }

  async function confirmSave() {
    const name = presetName.trim();
    if (!name) {
      saveError = t('filter.nameRequired');
      return;
    }
    try {
      await savePreset(name, filter.draft, logbook.prefs);
      naming = false;
      undoToast(t('filter.saved', { name }));
      if (leaveAfterSave) f7router.back();
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Save a filter', code);
      saveError = code.startsWith('NOT_IN_PRESET')
        ? t('filter.notInPreset')
        : code.startsWith('WRITE_LOCKED')
          ? t('edit.writeLocked')
          : t('filter.saveFailed');
    }
  }

  /** @param {import('benthic-core').FilterPreset} p */
  async function deleteNow(p) {
    try {
      await deletePreset(p.index);
      undoToast(t('filter.deleted', { name: p.name }));
    } catch (e) {
      console.error('Delete a filter', e);
      showSnackbar(t('filter.deleteFailed'));
    }
  }

  /** Android: at once, with Undo. iOS: after a confirmation. @param {import('benthic-core').FilterPreset} p */
  function removePreset(p) {
    if (!theme.ios) {
      deleteNow(p);
      return;
    }
    confirmAction({
      title: t('filter.deleteTitle', { name: p.name }),
      text: t('filter.deleteText'),
      action: t('filter.delete'),
      onConfirm: () => deleteNow(p),
    });
  }

  /** The saved filter whose criteria are exactly those on the page. */
  const appliedPreset = $derived.by(() => {
    const draft = JSON.stringify(filter.draft);
    return filter.presets.find((p) => JSON.stringify(presetCriteria(p, logbook.prefs)) === draft)?.name ?? null;
  });

  /** @param {import('benthic-core').FilterPreset} p */
  function applyPreset(p) {
    filter.draft = presetCriteria(p, logbook.prefs);
  }

  /** @param {{ key: keyof import('../lib/filter.svelte.js').Criteria }} k */
  const criterionValue = (k) => valueText(k.key, filter.draft, logbook.prefs, (id) => tripNames.get(id) ?? id);

  const showText = $derived(
    filter.draftCount === null ? t('filter.show') : t('filter.showCount', { n: filter.draftCount }),
  );
</script>

{#snippet criterionRow(/** @type {string} */ row, /** @type {string} */ title, /** @type {string} */ value, /** @type {boolean} */ active, nested = false)}
  <a href="/filter/{row}" class="bc-press bc-filter--row" class:bc-filter--row-set={active} class:bc-filter--row-nested={nested}>
    <span class="bc-filter--row-text">
      <span class="bc-filter--row-title">{title}</span>
      <span class="bc-filter--row-value">{value}</span>
    </span>
    <span class="bc-filter--row-icon"><Icon name="chevron" size={20} /></span>
  </a>
{/snippet}

<Page class="bc-filter">
  <Navbar title={t('filter.title')}>
    {#snippet left()}
      {#if theme.ios}
        <Link onClick={() => guard?.attempt()}>{t('filter.cancel')}</Link>
      {:else}
        <Link iconOnly onClick={() => guard?.attempt()}><Icon name="close" /><span class="bc-sr-only">{t('filter.cancel')}</span></Link>
      {/if}
    {/snippet}
    {#snippet right()}
      <Link class="bc-filter--clear" onClick={clearAll}>{t('filter.clearAll')}</Link>
    {/snippet}
  </Navbar>
  <LeaveGuard
    bind:this={guard}
    noun="filter"
    {dirty}
    save={() => {
      leaveAfterSave = true;
      startSaving();
    }}
    leave={() => f7router.back()}
    canSave={() => !isEmpty(filter.draft)}
  />

  {#if theme.ios}
    <Searchbar
      inline
      customSearch
      backdrop={false}
      disableButton={false}
      placeholder={t('filter.searchCriterion')}
      onSearchbarSearch={(/** @type {any} */ _sb, /** @type {string} */ q) => (search = q)}
      onSearchbarClear={() => (search = '')}
    />
  {:else}
    <label class="bc-filter--search">
      <Icon name="search" />
      <input type="search" aria-label={t('filter.searchCriterion')} placeholder={t('filter.searchCriterion')} bind:value={search} />
      {#if search}<SearchClear onclear={() => (search = '')} />{/if}
    </label>
  {/if}

  {#if filter.presets.length && !search.trim()}
    <h2 class="bc-filter--group-title">{t('filter.savedFilters')}</h2>
    {#if theme.ios}
      <List inset strong dividers class="bc-filter--criteria">
        {#each filter.presets as p (p.name)}
          <li class:bc-filter--set={appliedPreset === p.name}>
            <div class="item-content bc-filter--preset-row">
              <button type="button" class="bc-filter--preset-ios" aria-pressed={appliedPreset === p.name} onclick={() => applyPreset(p)}>
                <span class="bc-filter--preset-name-ios">{p.name}</span>
                {#if appliedPreset === p.name}<Icon name="check" size={20} weight={2} />{/if}
              </button>
              <button type="button" class="bc-icon-button" aria-label={t('filter.deleteNamed', { name: p.name })} onclick={() => removePreset(p)}>
                <Icon name="close" size={20} />
              </button>
            </div>
          </li>
        {/each}
      </List>
    {:else}
      <div class="bc-filter--card">
        {#each filter.presets as p (p.name)}
          {@const on = appliedPreset === p.name}
          <div class="bc-filter--preset" class:bc-filter--preset-on={on}>
            <button type="button" class="bc-filter--preset-apply" aria-pressed={on} onclick={() => applyPreset(p)}>
              {#if on}<Icon name="check" size={20} weight={2.2} />{/if}
              <span class="bc-filter--preset-name">{p.name}</span>
            </button>
            <button type="button" class="bc-filter--preset-delete" aria-label={t('filter.deleteNamed', { name: p.name })} onclick={() => removePreset(p)}>
              <Icon name="close" size={20} />
            </button>
          </div>
        {/each}
      </div>
    {/if}
  {/if}

  {#if showMode && !search.trim()}
    <h2 class="bc-filter--group-title" id="bc-filter-mode">{t('filter.mode')}</h2>
    <div class="bc-filter--mode">
      <ButtonGroup outlined ariaLabelledby="bc-filter-mode" value={filter.draft.mode} options={modes.map((mode) => ({ value: mode, label: t(`filter.modes.${mode}`) }))} onchange={(mode) => setMode(/** @type {any} */ (mode))} />
    </div>
  {/if}

  {#if !theme.ios}
    {@const gear = shown.find((g) => g.group === 'gear')}
    {@const others = shown.filter((g) => g.group !== 'gear' && g.keys.length)}
    {#if gear?.keys.length}
      <h2 class="bc-filter--group-title">{t('filter.groups.gear')}</h2>
      <div class="bc-filter--card">
        {#each gearRows(gear.keys) as row (row)}
          {@render criterionRow(
            row,
            row in combinedRows ? t(`filter.combined.${row}`) : label(row),
            gearValue(row, filter.options, filter.draft, logbook.prefs),
            rowCriteria(row, filter.options).some((k) => isSet(k, filter.draft)),
          )}
        {/each}
      </div>
    {/if}
    {#if others.length}
      <h2 class="bc-filter--group-title">{t('filter.otherCriteria')}</h2>
      <div class="bc-filter--card">
        {#each others as g (g.group)}
          {@const open = opened[g.group] || !!search.trim()}
          <div class="bc-filter--group">
            <button type="button" class="bc-press bc-filter--row" aria-expanded={open} onclick={() => (opened[g.group] = !opened[g.group])}>
              <span class="bc-filter--row-text">
                <span class="bc-filter--row-title">
                  {t(`filter.groups.${g.group}`)}
                  {#if setInGroup(g.group)}<span class="bc-filter--group-count">{t('filter.setCount', { n: setInGroup(g.group) })}</span>{/if}
                </span>
                <span class="bc-filter--row-value">{hint(g.group)}</span>
              </span>
              <span class="bc-filter--row-icon" class:bc-filter--row-icon-up={open}><Icon name="expand" size={20} /></span>
            </button>
            {#if open}
              {#each g.keys as k (k.key)}
                {@render criterionRow(k.key, label(k.key), criterionValue(k), isSet(k.key, filter.draft), true)}
              {/each}
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  {/if}

  {#each theme.ios ? shown : [] as g (g.group)}
    {#if g.keys.length}
      {#if g.group === 'gear'}
        <h2 class="bc-filter--group-title">{t('filter.groups.gear')}</h2>
        <List inset={theme.ios} strong={theme.ios} dividers={theme.ios} class="bc-filter--criteria">
          {#each g.keys as k (k.key)}
            <ListItem
              link="/filter/{k.key}"
              title={label(k.key)}
              after={valueText(k.key, filter.draft, logbook.prefs, (id) => tripNames.get(id) ?? id)}
              class={isSet(k.key, filter.draft) ? 'bc-filter--set' : ''}
            />
          {/each}
        </List>
      {:else}
        {#if g.group === 'when'}<h2 class="bc-filter--group-title">{t('filter.otherCriteria')}</h2>{/if}
        <List inset={theme.ios} strong={theme.ios} dividers={theme.ios} class="bc-filter--criteria bc-filter--groups">
          <li class="bc-filter--group-ios" class:bc-filter--open={opened[g.group] || !!search.trim()}>
            <button
              type="button"
              class="bc-filter--group-button"
              aria-expanded={opened[g.group] || !!search.trim()}
              onclick={() => (opened[g.group] = !opened[g.group])}
            >
              <span class="bc-filter--group-text">
                <span class="bc-filter--group-label">
                  {t(`filter.groups.${g.group}`)}
                  {#if setInGroup(g.group)}<span class="bc-filter--group-count">{t('filter.setCount', { n: setInGroup(g.group) })}</span>{/if}
                </span>
                <span class="bc-filter--group-hint">{hint(g.group)}</span>
              </span>
              <span class="bc-filter--expand"><Icon name="expand" size={20} /></span>
            </button>
          </li>
          {#if opened[g.group] || search.trim()}
            {#each g.keys as k (k.key)}
              <ListItem
                link="/filter/{k.key}"
                title={label(k.key)}
                after={valueText(k.key, filter.draft, logbook.prefs, (id) => tripNames.get(id) ?? id)}
                class={isSet(k.key, filter.draft) ? 'bc-filter--set bc-filter--in-group' : 'bc-filter--in-group'}
              />
            {/each}
          {/if}
        </List>
      {/if}
    {/if}
  {/each}

  {#snippet fixedContent()}
    <div class="bc-filter--bottom">
      <button type="button" class="bc-filter--show" onclick={show} disabled={filter.draftCount === 0}>{showText}</button>
      <button type="button" class="bc-text-button bc-filter--save" onclick={startSaving} disabled={isEmpty(filter.draft)}>{t('filter.save')}</button>
    </div>
  {/snippet}
</Page>

{#if naming}
  <Md3Dialog class="bc-filter" title={t('filter.saveTitle')} text={t('filter.saveText')} oncancel={cancelNaming}>
    <div class="bc-filter--name-field">
      <TextField label={t('filter.name')} bind:value={presetName} invalid={!!saveError} supporting={saveError} />
    </div>
    {#snippet actions()}
      <button type="button" onclick={cancelNaming}>{t('dialog.cancel')}</button>
      <button type="button" onclick={confirmSave}>{t('filter.saveConfirm')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    :global(.bc-filter .page-content) {
      padding-bottom: 160px;
    }

    .bc-filter--group-title {
      margin: 20px 16px 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--bc-text-2);

      :global(.ios) & {
        margin: 18px 16px 6px 32px;
        font-size: 13px;
        font-weight: 400;
      }
    }

    .bc-filter--search {
      margin: 8px 16px 0;
      height: 56px;
      padding: 0 16px;
      border-radius: 28px;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      gap: 16px;

      input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--bc-text);
        font: inherit;
        font-size: 16px;
        outline: none;
      }
    }

    .bc-filter--card {
      margin: 0 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;

      & > :global(* + *) {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-filter--group > :global(* + *) {
      border-top: 1px solid var(--bc-separator);
    }

    .bc-filter--row {
      width: 100%;
      min-height: 56px;
      padding: 8px 20px 8px 16px;
      box-sizing: border-box;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      text-decoration: none;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
    }

    button.bc-filter--row {
      border: none;
    }

    :global(.md .bc-filter--clear) {
      font-size: 14px;
      font-weight: 600;
    }

    .bc-filter--row-nested {
      padding-inline-start: 32px;
    }

    .bc-filter--row-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-filter--row-title {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-filter--row-value {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-filter--row-set {
      background: var(--bc-surface-2);

      .bc-filter--row-value {
        color: var(--bc-text);
        font-weight: 600;
      }
    }

    .bc-filter--row-icon {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
      transition: transform 0.2s;
    }

    .bc-filter--row-icon-up {
      transform: rotate(180deg);
    }

    .bc-filter--preset {
      min-height: 56px;
      padding: 4px 8px 4px 16px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-filter--preset-on {
      background: var(--bc-surface-2);

      .bc-filter--preset-name {
        font-weight: 600;
      }
    }

    .bc-filter--preset-apply {
      flex: 1;
      min-width: 0;
      min-height: 48px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
    }

    .bc-filter--preset-name {
      flex: 1;
      font-size: 16px;
      line-height: 24px;
    }

    .bc-filter--preset-delete {
      flex: none;
      width: 48px;
      height: 48px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-filter--mode {
      margin: 0 16px;
    }

    /* A set criterion: its value in ink and bold (iOS board), on a tint. */
    :global(.bc-filter .bc-filter--criteria .bc-filter--set .item-after) {
      color: var(--bc-text);
      font-weight: 600;
    }

    :global(.bc-filter .bc-filter--criteria .item-after) {
      max-width: 55%;
      white-space: normal;
      text-align: end;
    }

    :global(.bc-filter .bc-filter--criteria .bc-filter--in-group .item-content) {
      padding-inline-start: 32px;
    }

    .bc-filter--group-button {
      width: 100%;
      min-height: 56px;
      padding: 6px 12px 6px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }

    .bc-filter--group-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-filter--group-label {
      font-size: 16px;
      line-height: 24px;

      :global(.ios) & {
        font-size: 17px;
      }
    }

    .bc-filter--group-count {
      margin-inline-start: 8px;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-filter--group-hint {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);

      :global(.ios) & {
        font-size: 13px;
      }
    }

    .bc-filter--expand {
      color: var(--bc-text-2);
      transition: transform 0.2s;
    }

    .bc-filter--open .bc-filter--expand {
      transform: rotate(180deg);
    }

    .bc-filter--preset-row {
      padding-inline-end: 4px;
      gap: 4px;
    }

    .bc-filter--preset-ios {
      flex: 1;
      min-height: 56px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;

      :global(.ios) & {
        font-size: 17px;
      }
    }

    .bc-filter--preset-name-ios {
      flex: 1;
    }

    .bc-filter--save {
      display: flex;
      margin: 4px auto 0;

      :global(.md) & {
        font-weight: 600;
        color: var(--bc-text);
      }
    }

    .bc-filter--name-field {
      --bc-field-margin: 24px;
    }

    .bc-filter--bottom {
      position: absolute;
      inset-inline: 0;
      bottom: 0;
      z-index: 10;
      padding: 12px 16px calc(20px + var(--f7-safe-area-bottom, 0px));
      background: var(--bc-background);
      border-top: 1px solid var(--bc-separator);

      :global(.ios) & {
        padding-bottom: calc(16px + var(--f7-safe-area-bottom, 0px));
      }
    }

    /* The screen's main action: MD3 filled button, iOS large filled button. */
    .bc-filter--show {
      width: 100%;
      height: 48px;
      border: none;
      border-radius: 24px;
      background: var(--bc-primary-action);
      color: var(--bc-on-primary-action);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;

      &:disabled {
        opacity: 0.38;
      }

      :global(.ios) & {
        height: 50px;
        border-radius: 12px;
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0;
      }
    }
  }
</style>
