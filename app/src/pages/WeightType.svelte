<script>
  // @ts-check
  // Page of a weight type (Settings › Équipement › Types de lest): its name and its weight, the weight offered when the
  // type is added to a dive. Every type is renamed (the weights of that type are renamed in every dive) and deleted here.
  // The diver's types and weights are files of the account data (lib/weight-types.svelte.js), synced.
  import { onMount } from 'svelte';
  import BackLink from '../components/BackLink.svelte';
  import { Page, Navbar, Link } from 'framework7-svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import Icon from '../components/Icon.svelte';
  import TextField from '../components/TextField.svelte';
  import IosFieldRow from '../components/IosFieldRow.svelte';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import { isDirty } from '../lib/leave-guard.js';
  import { t } from '../lib/i18n.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { addWeightType, readWeightTypeRows, removeWeightType, saveWeightType } from '../lib/weight-types.svelte.js';
  import { weightPlaceName } from '../lib/desktop-detail.js';
  import { parseTyped, weightText } from '../lib/desktop-edit.js';
  import { formatNumber, formatWeight } from '../lib/format.js';
  import { confirmAction, confirmActionSheet } from '../lib/dialogs.js';
  import { ios } from '../lib/layout.svelte.js';

  /** @type {{ f7route: { query: { name?: string } }, f7router: any }} */
  let { f7route, f7router } = $props();
  // svelte-ignore state_referenced_locally
  const original = f7route.query?.name ?? '';
  const editing = !!original;

  const G_PER_LB = 453.59237;
  const pounds = $derived(logbook.prefs.weight === 'lbs');
  const max = $derived(pounds ? 400 : 200);
  const unit = $derived(t(pounds ? 'units.pounds' : 'units.kilograms'));

  /** @type {import('../lib/weight-type-files.js').WeightTypeRow|null} */
  let type = $state(null);
  /** The weight the core last saw for this type, when the diver gave it none. */
  let lastUsedGrams = $state(0);
  // The name as shown (a built-in name is translated): left as it is, the type keeps the name it has in the dives.
  // svelte-ignore state_referenced_locally
  let name = $state(original ? weightPlaceName(original) : '');
  let weight = $state('');
  let error = $state('');
  let saving = $state(false);

  const values = () => ({ name, weight });
  let opened = $state(/** @type {unknown} */ (editing ? null : values()));
  const dirty = () => opened !== null && isDirty(opened, values());
  let guard = /** @type {LeaveGuard|undefined} */ (undefined);

  onMount(async () => {
    if (!editing) return;
    try {
      type = (await readWeightTypeRows()).find((ty) => ty.name === original) ?? null;
      if (!type) return;
      if (type.fileId) weight = weightText(type.grams, logbook.prefs);
      else lastUsedGrams = type.grams;
    } catch (e) {
      console.error('Reading the weight type', e);
    }
    opened = values();
  });

  // Checked as the diver types.
  const weightLive = liveError(() => weight, (text) => {
    if (!text.trim()) return '';
    const v = parseTyped(text);
    return v >= 0 && v <= max ? '' : t('settings.weights.weightInvalid', { max, unit });
  });
  $effect(() => {
    name;
    error = '';
  });

  /** The weight typed, in grams (0 when empty); null when invalid. */
  function grams() {
    if (!weight.trim()) return 0;
    const v = parseTyped(weight);
    if (!(v >= 0 && v <= max)) return null;
    return Math.round(pounds ? v * G_PER_LB : v * 1000);
  }

  /** @param {unknown} e */
  function failure(e) {
    if (String(/** @type {any} */ (e)?.message ?? e).includes('NAME_IN_USE')) error = t('settings.weights.nameInUse');
    else {
      console.error('Saving the weight type', e);
      showSnackbar(t('settings.error'));
    }
  }

  async function save() {
    const g = grams();
    if (g === null) return;
    const trimmed = name.trim();
    if (!trimmed) {
      error = t('settings.weights.nameMissing');
      return;
    }
    saving = true;
    try {
      if (!editing || !type) await addWeightType({ name: trimmed, grams: g });
      else await saveWeightType(type, { name: trimmed === weightPlaceName(original) ? original : trimmed, grams: g });
      f7router.back();
    } catch (e) {
      failure(e);
    } finally {
      saving = false;
    }
  }

  /** « Utilisé dans 3 plongées. » and what renaming does. */
  const usageNote = $derived.by(() => {
    if (!type) return '';
    const n = type.dives;
    const use = t(n === 0 ? 'settings.weights.usedInNoDive' : n === 1 ? 'settings.weights.usedInOneDive' : 'settings.weights.usedInDives', { n: formatNumber(n, 0) });
    return t('settings.weights.note', { use });
  });

  async function removeNow() {
    if (!type) return;
    try {
      await removeWeightType(type);
      f7router.back();
    } catch (e) {
      failure(e);
    }
  }

  /** A type no dive uses goes at once; one the dives use asks first (the dives keep their weights). */
  function remove() {
    if (!type) return;
    if (!type.dives) {
      removeNow();
      return;
    }
    const text = t('settings.weights.deleteUsed');
    const shown = weightPlaceName(original);
    if (ios) confirmActionSheet({ text, action: t('settings.weights.deleteSheet', { name: shown }), onConfirm: removeNow });
    else confirmAction({ title: t('settings.weights.deleteTitle', { name: shown }), text, action: t('settings.weights.deleteAction'), danger: true, onConfirm: removeNow });
  }
</script>

<Page class="bc-weight-type">
  <!-- iPhone (task 479, to-do #309): the app's iOS bar, « ‹ Types de lest » through the leave guard, « OK » on the right. -->
  <Navbar title={editing ? t(ios ? 'settings.weights.editTitleIos' : 'settings.weights.editTitle') : t('settings.weights.newTitle')}>
    {#snippet left()}
      {#if ios}
        <BackLink label={t('settings.weights.title')} name={t('detail.back')} onback={() => guard?.attempt()} />
      {:else}
        <Link iconOnly onClick={() => guard?.attempt()}>
          <Icon name="close" />
          <span class="bc-sr-only">{t('plan.chooseClose')}</span>
        </Link>
      {/if}
    {/snippet}
    {#snippet right()}
      <Link onClick={save} class={saving ? 'disabled' : ''}>{t(ios ? 'dialog.ok' : 'edit.save')}</Link>
    {/snippet}
  </Navbar>
  <LeaveGuard bind:this={guard} noun="weightType" {dirty} {save} leave={() => f7router.back()} />

  {#if ios}
    <!-- iPhone (ios-reglages2-lest-modifier): a grouped form, then the weight's explanation as its footer. -->
    <div class="bc-ios-field-row--group">
      <IosFieldRow label={t('settings.weights.name')} bind:value={name} invalid={!!error} />
      <IosFieldRow label={t('settings.weights.weight')} bind:value={weight} inputmode="decimal" {unit} invalid={!!weightLive.error} />
    </div>
    <p class="bc-weight-type--note" class:bc-weight-type--error={!!(error || weightLive.error)} role={error || weightLive.error ? 'alert' : undefined}>
      {error || weightLive.error || (lastUsedGrams && !weight.trim() ? t('settings.weights.lastUsed', { weight: formatWeight(lastUsedGrams, logbook.prefs) }) : t('settings.weights.weightHelp'))}
    </p>
  {:else}
  <div class="bc-form-surface">
    <TextField label={t('settings.weights.name')} bind:value={name} supporting={error || t('settings.weights.nameHelp')} invalid={!!error} />
    <TextField label={t('settings.weights.weight')} bind:value={weight} inputmode="decimal" invalid={!!weightLive.error}
      supporting={weightLive.error || (lastUsedGrams && !weight.trim() ? t('settings.weights.lastUsed', { weight: formatWeight(lastUsedGrams, logbook.prefs) }) : t('settings.weights.weightHelp'))}>
      {#snippet trailing()}<span class="bc-weight-type--unit">{unit}</span>{/snippet}
    </TextField>
  </div>
  {/if}

  {#if editing && type}
    <p class="bc-weight-type--note">{usageNote}</p>
    <div class="bc-weight-type--action">
      <button type="button" class={ios ? 'bc-weight-type--delete-ios' : 'bc-outlined-button bc-danger bc-weight-type--delete'} onclick={remove}>
        {#if !ios}<Icon name="delete" size={18} />{/if}
        {t('settings.weights.deleteType')}
      </button>
    </div>
  {/if}
</Page>

<style>
  @layer bc.components {
    /* « Enregistrer » in the secondary colour, 14 / 600 (reglages2-lest-modifier-android). */
    :global(.md .bc-weight-type .navbar .right .link) {
      color: var(--bc-secondary);
      font-size: 14px;
      font-weight: 600;
    }

    .bc-weight-type--unit {
      padding-inline-end: 12px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-weight-type--note {
      margin: 12px 16px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-weight-type--action {
      margin: 16px 16px 0;
    }

    /* iPhone: a red row of a grouped list, as for a cylinder type. */
    .bc-weight-type--delete-ios {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      border: none;
      border-radius: 10px;
      background: var(--bc-surface);
      color: var(--bc-alarm);
      font: inherit;
      font-size: 17px;
    }

    .bc-weight-type--delete {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      border-color: var(--bc-late);
      color: var(--bc-late-text);
    }

    /* iPhone: the explanations as group footers, 13 pt secondary grey. */
    :global(.ios) .bc-weight-type--note {
      margin: 8px 32px 0;
      font-size: 13px;
      line-height: 18px;
      text-align: start;
      color: var(--bc-ios-secondary-label);
    }

    .bc-weight-type--note.bc-weight-type--error,
    :global(.ios) .bc-weight-type--note.bc-weight-type--error {
      color: var(--bc-alarm);
    }
  }
</style>
