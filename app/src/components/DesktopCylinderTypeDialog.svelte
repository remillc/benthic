<script>
  // @ts-check
  // « Modifier le type » / « Nouveau type » on the desktop (task 2026-11-19-287, mock-ups
  // bureau-reglages-equipement-type and -supprimer): the dialog of the phone's cylinder type page, 560 px wide.
  // Name, water volume and working pressure; for an existing type the explanation with the count of dives, and
  // « Supprimer ce type » (red, outlined) at the left of the footer, which asks first (the phone's confirmation). A new
  // type shows the « Tailles courantes » chips (task 2026-11-23-373).
  import { onMount } from 'svelte';
  import Md3Dialog from './Md3Dialog.svelte';
  import TextField from './TextField.svelte';
  import Icon from './Icon.svelte';
  import CylinderSizeChips from './CylinderSizeChips.svelte';
  import { t } from '../lib/i18n.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { formatNumber, currentLocale } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { logbook, previewCylinderTypeDeletion } from '../lib/logbook.svelte.js';
  import { deletable, deletionSentences, sizeFields, sizeErrorKey, typedSize, parseSizeNumber as parse } from '../lib/cylinder-types.js';
  import { addCylinderType, saveCylinderType, deleteType, readDefaultSizes } from '../lib/cylinder-type-library.svelte.js';
  import { commonSizes } from '../lib/cylinder-type-files.js';

  /**
   * @type {{
   *   type: import('../lib/cylinder-type-files.js').TypeRow|null,
   *   oncancel: () => void,
   *   ondone: () => void,
   * }}
   * type: the type to edit; null for a new one.
   */
  let { type, oncancel, ondone } = $props();

  // svelte-ignore state_referenced_locally
  const original = type?.name ?? '';
  const editing = !!type;
  const cuft = $derived(logbook.prefs.volume === 'cuft');
  const psi = $derived(logbook.prefs.pressure === 'psi');

  /** @param {number} value @param {number} decimals */
  const number = (value, decimals) => new Intl.NumberFormat(locale, { maximumFractionDigits: decimals, useGrouping: false }).format(value);

  // svelte-ignore state_referenced_locally
  const start = type ? sizeFields(type, { cuft, psi }, number) : { volume: '', pressure: '' };
  let name = $state(original);
  let volume = $state(start.volume);
  let pressure = $state(start.pressure);
  let error = $state('');
  /** A size refused at saving, shown under its own field; cleared when that field changes. */
  let volumeError = $state('');
  let pressureError = $state('');
  $effect(() => {
    void volume;
    volumeError = '';
  });
  $effect(() => {
    void pressure;
    pressureError = '';
  });
  let saving = $state(false);
  /** What deleting the type does to the dives. @type {import('benthic-core').CylinderTypeDeletion|null} */
  let deletion = $state(null);

  /** The core's default table: the source of the « Tailles courantes ». @type {{ name: string, ml: number, mbar: number, imperial: boolean }[]} */
  let defaults = $state([]);
  const sizes = $derived(commonSizes(defaults, cuft));

  /** A common size fills the name, the volume and the pressure. @param {{ name: string, ml: number, mbar: number }} size */
  function pick(size) {
    name = size.name;
    ({ volume, pressure } = sizeFields(size, { cuft, psi }, number));
  }

  onMount(async () => {
    if (!type) defaults = await readDefaultSizes().catch(() => []);
    if (type && deletable(type) && type.dives) deletion = await previewCylinderTypeDeletion(original).catch(() => null);
  });

  const volumeLive = liveError(() => volume, (text) => (parse(text) > 0 ? '' : t('settings.cylinders.volumeInvalid')));
  const pressureLive = liveError(() => pressure, (text) => (parse(text) >= 0 ? '' : t('settings.cylinders.pressureInvalid')));
  $effect(() => {
    name;
    error = '';
  });

  /** « Votre type, utilisé dans 12 plongées. … Le supprimer retire cette bouteille de ces 12 plongées. » */
  const explanation = $derived.by(() => {
    if (!type) return '';
    const n = type.dives;
    const use = t(n === 0 ? 'settings.cylinders.usedInNoDive' : n === 1 ? 'settings.cylinders.usedInOneDive' : 'settings.cylinders.usedInDives', { n: formatNumber(n, 0) });
    const note = t('settings.cylinders.note', { use: use.charAt(0).toLocaleUpperCase(locale) + use.slice(1) });
    if (!deletable(type) || !n || !deletion) return note;
    return [
      note,
      deletion.removed ? t('settings.cylinders.deleteRemovedDialog', { n: deletion.removed }) : '',
      deletion.kept ? t('settings.cylinders.deleteKept', { n: deletion.kept }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  /** @param {unknown} e */
  function failure(e) {
    const code = String(/** @type {any} */ (e)?.message ?? e);
    if (code.includes('NAME_IN_USE')) {
      error = t('settings.cylinders.nameInUse');
    } else {
      console.error('Saving the cylinder type', e);
      showSnackbar(t('settings.error'));
    }
  }

  async function save() {
    if (saving) return;
    error = '';
    const trimmed = name.trim();
    if (!trimmed) {
      error = t('settings.cylinders.nameMissing');
      return;
    }
    // A type being renamed keeps its size when the size fields were not touched (a type read from a dive may have no
    // working pressure, which cubic feet cannot show).
    const size = type && volume === start.volume && pressure === start.pressure ? { ml: type.ml, mbar: type.mbar } : typedSize(volume, pressure, { cuft, psi });
    if ('invalid' in size) {
      if (size.invalid === 'volume') volumeError = t(sizeErrorKey(size.invalid));
      else pressureError = t(sizeErrorKey(size.invalid));
      return;
    }
    saving = true;
    try {
      if (!type) await addCylinderType({ name: trimmed, ...size });
      else await saveCylinderType(type, { name: trimmed, ...size });
      ondone();
    } catch (e) {
      failure(e);
      saving = false;
    }
  }

  /** The text of the deletion's confirmation while it is open, else null. @type {string|null} */
  let confirming = $state(null);
  /** The deletion is under way: a second click on « Supprimer » (or on « Supprimer ce type ») does nothing. */
  let deleting = false;

  async function deleteNow() {
    confirming = null;
    if (!type || deleting) return;
    deleting = true;
    try {
      await deleteType(type);
      ondone();
    } catch (e) {
      failure(e);
    } finally {
      deleting = false;
    }
  }

  async function deleteTheType() {
    if (!type || deleting || confirming !== null) return;
    try {
      if (!type.dives) return await deleteNow();
      const counts = deletion ?? (await previewCylinderTypeDeletion(original));
      // The confirmation is a second dialog of the same kind, drawn over this one: Framework7's own dialog opened under
      // it, so « Supprimer ce type » seemed to do nothing (Christian, 30 November 2026).
      confirming = [...deletionSentences(counts), t('settings.cylinders.deleteIrreversible')].join(' ');
    } catch (e) {
      failure(e);
    }
  }
</script>

<Md3Dialog title={editing ? t('settings.cylinders.editTitle') : t('settings.cylinders.newTitle')} class="bc-desktop-cylinder-type" {oncancel}>
  <form
    class="bc-desktop-cylinder-type--form"
    onsubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    <TextField label={t('settings.cylinders.name')} bind:value={name} supporting={error || t('settings.cylinders.nameHelp')} invalid={!!error} />
    <div class="bc-desktop-cylinder-type--pair">
      <TextField label={t('settings.cylinders.volume')} bind:value={volume} inputmode="decimal" invalid={!!(volumeLive.error || volumeError)} supporting={volumeLive.error || volumeError}>
        {#snippet trailing()}<span class="bc-desktop-cylinder-type--unit">{t(cuft ? 'units.cubicFeet' : 'units.liters')}</span>{/snippet}
      </TextField>
      <TextField label={t('settings.cylinders.pressure')} bind:value={pressure} inputmode="decimal" invalid={!!(pressureLive.error || pressureError)} supporting={pressureLive.error || pressureError}>
        {#snippet trailing()}<span class="bc-desktop-cylinder-type--unit">{t(psi ? 'units.psi' : 'units.bar')}</span>{/snippet}
      </TextField>
    </div>
    <p class="bc-desktop-cylinder-type--note">{t(cuft ? 'settings.cylinders.volumeNoteCuft' : 'settings.cylinders.volumeNoteLitres')}</p>
    {#if explanation}<p class="bc-desktop-cylinder-type--note">{explanation}</p>{/if}
    {#if !type}<CylinderSizeChips {sizes} onpick={pick} />{/if}
    <button type="submit" class="bc-sr-only" tabindex="-1" aria-hidden="true"></button>
  </form>
  {#snippet actions()}
    {#if type && deletable(type)}
      <button type="button" class="bc-md3-dialog--start bc-desktop-cylinder-type--delete" onclick={deleteTheType}>
        <Icon name="delete" size={18} />
        {t('settings.cylinders.deleteType')}
      </button>
    {/if}
    <button type="button" class="bc-md3-dialog--link" onclick={oncancel}>{t('dialog.cancel')}</button>
    <button type="button" class="bc-md3-dialog--filled" disabled={saving} onclick={save}>{t('edit.save')}</button>
  {/snippet}
</Md3Dialog>
{#if confirming !== null}
  <Md3Dialog class="bc-desktop-cylinder-type--confirm" title={t('settings.cylinders.deleteTypeTitle', { name: original })} text={confirming} role="alertdialog" oncancel={() => (confirming = null)}>
    <span></span>
    {#snippet actions()}
      <button type="button" class="bc-md3-dialog--link" onclick={() => (confirming = null)}>{t('dialog.cancel')}</button>
      <button type="button" class="bc-md3-dialog--filled bc-desktop-cylinder-type--confirm-delete" onclick={deleteNow}>{t('settings.cylinders.deleteTypeAction')}</button>
    {/snippet}
  </Md3Dialog>
{/if}

<style>
  @layer bc.components {
    .bc-desktop-cylinder-type--form {
      padding: 0 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      --bc-field-margin: 0px;
      --bc-chips-inset: 0px;
    }

    .bc-desktop-cylinder-type--pair {
      display: flex;
      gap: 16px;

      & > :global(*) {
        flex: 1;
        min-width: 0;
      }
    }

    .bc-desktop-cylinder-type--unit {
      padding-inline-end: 12px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-desktop-cylinder-type--note {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* The footer's outlined buttons: the red of « Supprimer le compte » (--bc-late). */
    :global(.bc-md3-dialog--actions) button.bc-desktop-cylinder-type--delete {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 16px;
      border: var(--bc-outline-width) solid var(--bc-text-2);
      color: var(--bc-text);
    }
    :global(.bc-md3-dialog--actions) button.bc-desktop-cylinder-type--delete {
      border-color: var(--bc-late);
      color: var(--bc-late-text);
    }
  }
</style>
