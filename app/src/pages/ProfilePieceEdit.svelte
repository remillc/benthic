<script>
  // @ts-check
  // New and edited equipment (docs/equipment-fields.md): a new piece moves from the type choices to its form
  // within the same surface. The type is the only required field. A
  // computer's serial number and firmware are read at each download, so they are not typed. The name of a piece is its
  // brand and model (else its type); a cylinder, a weight belt and « Autre » have a name of their own.
  import { typedDate } from '../lib/format.js';
  import { onMount, tick } from 'svelte';
  import { Page, Navbar } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import GearIcon from '../components/GearIcon.svelte';
  import TextField from '../components/TextField.svelte';
  import ComboField from '../components/ComboField.svelte';
  import SelectField from '../components/SelectField.svelte';
  import DateField from '../components/DateField.svelte';
  import ButtonGroup from '../components/ButtonGroup.svelte';
  import SwitchField from '../components/SwitchField.svelte';
  import DcTile from '../components/DcTile.svelte';
  import { BenthicCore } from 'benthic-core';
  import { getCatalog } from '../lib/dc-images.js';
  import { brandModels } from '../lib/dc-model.js';
  import ReadOnlyNotice from '../components/ReadOnlyNotice.svelte';
  import RetirePieceDialog from '../components/RetirePieceDialog.svelte';
  import MaintenanceRuleSheet from '../components/MaintenanceRuleSheet.svelte';
  import { gear, loadInventory, change, readPhoto, logbookPairing } from '../lib/inventory.svelte.js';
  import LogbookPairList from '../components/LogbookPairList.svelte';
  import { pairRows, computerKey, totalDives, splitBrandModel, linkFields } from '../lib/logbook-pairing.js';
  import { GEAR_TYPES, GEAR_TONES, gearProblems } from '../lib/inventory.js';
  import { brandSuggestions } from '../lib/gear-brands.js';
  import { SPECS, detailFields, isNamedByHand, hasPurchaseDate, CELLS_DATE_KEYS, derivedName, detailProblems, detailsToKeep, parseStampText, stampText } from '../lib/gear-fields.js';
  import { cylinderChoices } from '../lib/cylinder-choices.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { suggestionsFor, ownLeadDays, o2CellsDue, o2CellsRule } from '../lib/maintenance.js';
  import { settings } from '../lib/settings.svelte.js';
  import { ruleText, taskLabel } from '../lib/maintenance-text.js';
  import { afterReminderSaved } from '../lib/maintenance-notify.js';
  import { photoToDataUrl } from '../lib/photo.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t, currentLocale, tValue } from '../lib/i18n.js';
  const locale = $derived(currentLocale());
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';
  import { ios, layout } from '../lib/layout.svelte.js';
  import PieceEditMenu from '../components/PieceEditMenu.svelte';
  import PieceDeleteDialog from '../components/PieceDeleteDialog.svelte';
  /** The piece to delete, kept while the dialog is open (the inventory may be read again under it). @type {{ id: string, name: string }|null} */
  let confirmDelete = $state(null);
  import { reducedMotion } from '../lib/reduced-motion.js';


  /** @type {{ f7route: { params: Record<string, string> }, f7router: any }} */
  let { f7route, f7router } = $props();

  const id = f7route.params.id ?? '';
  let type = $state('');
  let name = $state('');
  let brand = $state('');
  let model = $state('');
  let serial = $state('');
  /** The purchase date as YYYY-MM-DD, chosen in the calendar (DateField), empty when none. */
  let purchasedOn = $state('');
  const purchasedIso = $derived(purchasedOn.trim());
  let note = $state('');
  /** The fields of the type besides these (lib/gear-fields.js), as text; a switch is 'yes' or ''. @type {Record<string, string>} */
  let details = $state({});
  /** What is typed for the date stamped on a cylinder, « 03/22 ». */
  let stampTyped = $state('');
  /** The cylinder types of Réglages › Équipement, as the menu shows them. @type {{ value: string, label: string }[]} */
  let cylinderOptions = $state([]);
  let saving = $state(false);
  let confirmRetire = $state(false);
  /** The photo: a data URL to show, and the id of the file already kept (when editing). */
  let photoUrl = $state('');
  let photoId = $state('');
  let photoChanged = $state(false);
  /** @type {HTMLInputElement|undefined} */
  let fileInput = $state();
  let ruleOpen = $state(false);
  /** The reminder set in the card (a new piece only), saved with the piece. @type {{ task: import('../lib/maintenance.js').Task, months: number|null, dives: number|null, notifyDays: 14|30|60, warnInDive: boolean }|null} */
  let reminder = $state(null);
  let choosingType = $state(!id);
  /** « Déjà dans votre carnet » (task 2026-11-26-405): the step after the type of a computer or a suit, when the logbook has values no piece has. */
  let pairing = $state(false);
  /** @type {{ computers: import('../lib/logbook-pairing.js').LogbookComputerItem[], suits: import('../lib/logbook-pairing.js').LogbookSuitItem[] }} */
  let pairData = $state({ computers: [], suits: [] });
  /** The keys chosen in the card. @type {string[]} */
  let pairChosen = $state([]);
  /** What the new piece is tied to once the card is answered. @type {{ computer?: { model: string, serial: string }, suitNames?: string[], dives: number }|null} */
  let link = $state(null);
  let direction = 'forward';
  /** @type {HTMLElement|undefined} */
  let stage = $state();
  /** The step on screen: the type grid, the card of the logbook's values, the form. */
  const stepName = $derived(choosingType ? 'choose' : pairing ? 'pair' : 'form');

  $effect(() => {
    const node = stage;
    if (!node) return;
    node.addEventListener('bc-cancel', chooseAgain);
    return () => node.removeEventListener('bc-cancel', chooseAgain);
  });

  /** @param {HTMLElement} node @param {{ kind: 'in'|'out' }} options */
  function moveStep(node, { kind }) {
    const cls = `bc-piece-edit--${kind}-${direction}`;
    node.classList.add(cls);
    const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bc-motion-spatial-default-ms')) || 350;
    if (kind === 'in') setTimeout(() => node.classList.remove(cls), ms + 50);
    return { duration: reducedMotion() ? 0 : ms, css: () => '' };
  }

  /** Brands and models for a dive computer (libdivecomputer's names; any other text can be typed). */
  let lists = $state(brandModels([], []));
  onMount(async () => {
    Promise.all([BenthicCore.bluetoothModels().catch(() => []), getCatalog().catch(() => [])]).then(([bluetooth, catalog]) => (lists = brandModels(bluetooth, catalog)));
    cylinderChoices(logbook.prefs, false)
      .then((choices) => (cylinderOptions = choices.map((c) => ({ value: c.value, label: [c.label, c.example].filter(Boolean).join(' · ') }))))
      .catch(() => {});
    await loadInventory();
    const g = gear.pieces.find((x) => x.id === id);
    if (g) {
      details = { ...(g.details ?? {}) };
      stampTyped = stampText(details.lastHydro ?? '');
      type = g.type;
      name = g.name;
      brand = g.brand ?? '';
      // A suit made from the logbook's texts (before 26 November 2026 it had only a name): its name is the model.
      model = g.model ?? (!g.brand && g.suitNames?.length ? g.name : '');
      serial = g.serial ?? '';
      purchasedOn = g.purchasedOn ?? '';
      note = g.note ?? '';
      if (g.photoId) {
        photoId = g.photoId;
        photoUrl = await readPhoto(g.photoId);
      }
    }
  });

  /** A new piece on a wide screen: a dialog in two steps (task 2026-11-22-324 and 325), drawn with its own header and footer. */
  const steps = $derived(!id && profileWide());
  /** Changing a piece on a wide screen (task 2026-11-29-429): the form opens in the piece's pane, in place of its sheet, with its own header. */
  const paneEdit = $derived(!!id && profileWide());
  /** The desktop has the photo beside the fields, the tablet above them. */
  const sideImage = $derived(paneEdit && layout.desktop);
  /** @type {HTMLElement|undefined} */
  let dialogTitle = $state();
  const piece = $derived(gear.pieces.find((x) => x.id === id));
  const computer = $derived(type === 'computer');
  const spec = $derived(SPECS[/** @type {import('../lib/inventory.js').GearType} */ (type)] ?? SPECS.other);
  const fields = $derived(detailFields(/** @type {any} */ (type)));
  /** The name field is shown for the types the diver names (cylinder, weight belt, « Autre »); the others are named from brand and model. */
  const namedByHand = $derived(isNamedByHand(/** @type {any} */ (type)));
  /** The types in alphabetical order of their label (the language's rules), « Autre » last (task 230). */
  const sortedTypes = $derived(
    [...GEAR_TYPES].sort((a, b) => {
      if (a === 'other' || b === 'other') return a === b ? 0 : a === 'other' ? 1 : -1;
      return t(`gear.pieceNew.tile.${a}`).localeCompare(t(`gear.pieceNew.tile.${b}`), locale);
    }),
  );
  /** The menu of the types on a phone, in the order of the grid. */
  const typeOptions = $derived(sortedTypes.map((value) => ({ value, label: t(`gear.pieceNew.tile.${value}`) })));
  /** The brands suggested for the type (a regulator's), then the diver's own; free text is still accepted. */
  const brandOptions = $derived(brandSuggestions(type, gear.pieces));
  /** The computer's catalog name from what is typed, for its photo. */
  const catalogModel = $derived([brand, model].map((s) => s.trim()).filter(Boolean).join(' '));
  const typeLabel = $derived(tValue('gear.pieceNew.tile', type));
  /** The type is the only required field: a piece with nothing typed is named by its type. */
  const effectiveName = $derived(
    namedByHand ? name.trim() || (type === 'other' ? (details.typeName ?? '').trim() : '') || typeLabel : derivedName({ brand, model }, (piece && piece.type === type && piece.name) || typeLabel),
  );
  const problems = $derived(gearProblems({ name: effectiveName, purchasedOn: purchasedIso }));
  const detailWrong = $derived(detailProblems(/** @type {any} */ (type), details, { stampText: stampTyped }));
  /** The message of a wrong field, shown once the diver has paused or left it (lib/live-validation.svelte.js). */
  const detailLive = {
    lastInspection: liveError(() => details.lastInspection ?? '', () => (detailWrong.lastInspection ? t('gear.pieceEdit.dateInvalid', { example: typedDate('2026-11-17') }) : '')),
    cellsMadeOn: liveError(() => details.cellsMadeOn ?? '', () => (detailWrong.cellsMadeOn ? t('gear.pieceEdit.dateInvalid', { example: typedDate('2026-11-17') }) : '')),
    cellsInstalledOn: liveError(() => details.cellsInstalledOn ?? '', () => (detailWrong.cellsInstalledOn ? t('gear.pieceEdit.dateInvalid', { example: typedDate('2026-11-17') }) : '')),
    lastService: liveError(() => details.lastService ?? '', () => (detailWrong.lastService ? t('gear.pieceEdit.dateInvalid', { example: typedDate('2026-11-17') }) : '')),
    lastHydro: liveError(() => stampTyped, () => (detailWrong.lastHydro ? t('gear.fieldError.stamp') : '')),
    secondStages: liveError(() => details.secondStages ?? '', () => (detailWrong.secondStages ? t('gear.fieldError.number') : '')),
    lumens: liveError(() => details.lumens ?? '', () => (detailWrong.lumens ? t('gear.fieldError.number') : '')),
  };
  const dateLive = liveError(
    () => purchasedOn,
    () => (problems.purchasedOn ? t('gear.pieceEdit.dateInvalid', { example: typedDate('2026-11-17') }) : ''),
  );
  const canSave = $derived(!!type && !problems.name && !problems.purchasedOn && !Object.keys(detailWrong).length && !saving && !gear.readOnly);
  const suggestions = $derived(suggestionsFor(type, details));
  const suggestion = $derived(suggestions[0]);
  const suggestedRule = $derived(suggestion ? { intervalMonths: suggestion.months ?? null, intervalDives: suggestion.dives ?? null } : null);
  /** Every field of the type has a text to bind to. */
  $effect.pre(() => {
    for (const f of [...fields.before, ...fields.after, ...fields.late]) if (details[f.key] === undefined) details[f.key] = '';
  });
  /** The line of the reminders card: the type's own wording for a cylinder and a drysuit, else the generic one with the rule. */
  const cellsRule = $derived(o2CellsRule({ madeOn: details.cellsMadeOn ?? '', installedOn: details.cellsInstalledOn ?? '' }));
  const suggestionLine = $derived(
    type === 'o2Cells'
      ? cellsRule
        ? t(cellsRule.basis === 'made' ? 'maintenance.reminderCard.cellsDueMade' : 'maintenance.reminderCard.cellsDueInstalled', { date: typedDate(cellsRule.due) })
        : t('maintenance.reminderCard.cellsNoDate')
      : type === 'cylinder'
      ? t('maintenance.reminderCard.suggestCylinder')
      : type === 'rebreather'
        ? t('maintenance.reminderCard.suggestRebreather')
        : type === 'suit' && details.suitType === 'dry'
        ? t('maintenance.reminderCard.suggestDrysuit')
        : suggestedRule
          ? t(`maintenance.reminderCard.suggest.${type}`, { rule: ruleText(suggestedRule).replace(/^./, (c) => c.toLocaleLowerCase()) })
          : t('maintenance.reminderCard.noSuggestion'),
  );
  const showReminderCard = $derived(!id && (type === 'regulator' || type === 'cylinder' || type === 'rebreather' || type === 'o2Cells'));
  /** The card's title: the plural for the types that get several reminders, the replacement for the O₂ cells. */
  const reminderTitle = $derived(t(type === 'o2Cells' ? 'maintenance.reminderCard.titleCells' : type === 'cylinder' || type === 'suit' ? 'maintenance.reminderCard.title' : 'maintenance.reminderCard.titleSingle'));
  /** @param {string} key @param {string} value */
  const setDetail = (key, value) => {
    if (key === 'suitType' && details[key] !== value) reminder = null;
    details = { ...details, [key]: value };
  };

  /** @param {string} next */
  async function chooseType(next) {
    if (id) {
      type = next;
      return;
    }
    if (type !== next) {
      reminder = null;
      link = null;
    }
    type = next;
    direction = 'forward';
    pairing = false;
    if ((next === 'computer' || next === 'suit') && !link) {
      pairChosen = [];
      pairData = await logbookPairing();
      pairing = pairItems.some((i) => !i.linkedTo);
    }
    choosingType = false;
    await tick();
    /** @type {HTMLElement|null|undefined} */ (steps ? dialogTitle : stage?.querySelector('.bc-piece-edit--form-title'))?.focus({ preventScroll: true });
    const scroller = stage?.closest('[data-bc-scroll], .bc-pf--box, .page-content');
    if (scroller) scroller.scrollTop = 0;
  }

  /** The logbook's values of the chosen type, for the card. */
  const pairItems = $derived(/** @type {(import('../lib/logbook-pairing.js').LogbookComputerItem|import('../lib/logbook-pairing.js').LogbookSuitItem)[]} */ (type === 'computer' ? pairData.computers : type === 'suit' ? pairData.suits : []));
  const pairList = $derived(
    pairRows(type === 'computer' ? 'computer' : 'suit', pairItems, {
      serial: (serial) => t('gear.pair.serial', { serial }),
      dives: (n) => t('gear.pair.dives', { n }),
      range: (first, last) => t('gear.pair.years', { first: String(first), last: String(last) }),
    }),
  );
  const pairPicked = $derived(pairItems.filter((i) => pairChosen.includes(type === 'computer' ? computerKey(/** @type {any} */ (i)) : /** @type {any} */ (i).name)));
  const pairLine = $derived(type === 'suit' && pairPicked.length ? `${t('gear.pair.checked', { n: pairPicked.length })} · ${t('gear.pair.dives', { n: totalDives(pairPicked) })}` : '');

  /** « Créer à partir de celui-ci » / « de celles-ci »: the form opens prefilled, the new piece is tied to those dives. */
  async function createFromLogbook() {
    if (!pairPicked.length) return;
    if (type === 'computer') {
      const c = /** @type {import('../lib/logbook-pairing.js').LogbookComputerItem} */ (pairPicked[0]);
      const split = splitBrandModel(c.model, lists.vendors);
      brand = split.brand;
      model = split.model;
      serial = c.serial;
      link = { computer: { model: c.model, serial: c.serial }, dives: c.dives };
    } else {
      link = { suitNames: pairPicked.map((i) => /** @type {any} */ (i).name), dives: totalDives(pairPicked) };
    }
    await leavePairing();
  }

  /** « C'est un autre ordinateur » / « une autre combinaison »: the empty form, as without the card. */
  async function skipPairing() {
    link = null;
    await leavePairing();
  }

  async function leavePairing() {
    direction = 'forward';
    pairing = false;
    await tick();
    /** @type {HTMLElement|null|undefined} */ (steps ? dialogTitle : stage?.querySelector('.bc-piece-edit--form-title'))?.focus({ preventScroll: true });
    const scroller = stage?.closest('[data-bc-scroll], .bc-pf--box, .page-content');
    if (scroller) scroller.scrollTop = 0;
  }

  async function chooseAgain() {
    direction = 'back';
    pairing = false;
    link = null;
    // Back to step 1 of a new piece: no type is chosen any more (to-do #255), so its tile is not checked.
    if (!id) {
      type = '';
      reminder = null;
    }
    choosingType = true;
    await tick();
    /** @type {HTMLElement|null|undefined} */ (steps ? dialogTitle : stage?.querySelector('.bc-piece-edit--type-heading'))?.focus({ preventScroll: true });
    const scroller = stage?.closest('[data-bc-scroll], .bc-pf--box, .page-content');
    if (scroller) scroller.scrollTop = 0;
  }

  /** @param {Event} e */
  async function pickPhoto(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      photoUrl = await photoToDataUrl(file);
      photoChanged = true;
    } catch {
      showSnackbar(t('gear.pieceNew.photoFailed'));
    }
  }

  function removePhoto() {
    photoUrl = '';
    photoId = '';
    photoChanged = true;
  }

  /** @param {{ months: number|null, dives: number|null, notifyDays: 14|30|60, warnInDive: boolean }} rule */
  function setReminder(rule) {
    reminder = { task: suggestion?.task ?? 'service', months: rule.months, dives: rule.dives, notifyDays: rule.notifyDays, warnInDive: rule.warnInDive };
    ruleOpen = false;
  }

  /** « Retirer de l'équipement » (task 2026-11-19-308): the piece keeps its history and its dives. @param {'sold'|'lost'|'worn'|'other'|undefined} reason */
  async function retire(reason) {
    confirmRetire = false;
    try {
      await change((inv) => inv.retireGear(id, reason));
      showSnackbar(t('gear.retire.done'));
      f7router.back('/profile/gear', { force: true });
    } catch {
      showSnackbar(t('gear.inventory.readOnlyRefused'));
    }
  }

  async function save() {
    if (!canSave) return;
    saving = true;
    try {
      const hydroOn = type === 'cylinder' ? (parseStampText(stampTyped) ?? '') : '';
      const kept = detailsToKeep(/** @type {any} */ (type), { ...details, lastHydro: hydroOn }, piece?.details ?? {}, /** @type {any} */ (piece?.type ?? type));
      const saved = await change(async (inv) => {
        let nextPhoto = spec.photo ? photoId : '';
        if (spec.photo && photoChanged) nextPhoto = photoUrl ? await inv.savePhoto(photoUrl) : '';
        const g = await inv.saveGear({
          id: id || undefined,
          type: /** @type {any} */ (type),
          name: effectiveName,
          brand: spec.brand ? brand : '',
          model: spec.brand && !spec.brandOnly ? model : '',
          serial: computer && piece?.computerModel ? piece.serial : spec.serial ? serial : '',
          purchasedOn: purchasedIso,
          note,
          details: kept,
          photoId: nextPhoto || undefined,
          ...(!id && link ? linkFields(undefined, link) : {}),
        });
        if (!id && (type === 'rebreather' || type === 'o2Cells')) {
          // A rebreather always gets its service reminder, the O₂ cells their replacement; the one the diver set in the card replaces the first rule.
          const own = reminder ?? null;
          for (const [n, s] of suggestions.entries()) {
            const rule = n === 0 && own ? own : null;
            await inv.saveMaintenance({ gearId: g.id, task: s.task, intervalMonths: rule ? rule.months : (s.months ?? null), intervalDives: rule ? rule.dives : (s.dives ?? null), notifyDays: ownLeadDays(rule?.notifyDays ?? settings.maintenanceLeadDays, settings.maintenanceLeadDays), warnInDive: rule?.warnInDive ?? true });
          }
        } else if (!id && reminder && (type === 'regulator' || type === 'cylinder')) {
          // The first reminder is the one the diver set; the type's other suggestions (a cylinder's hydrostatic test) follow with their usual rule.
          const [first, ...rest] = suggestions;
          await inv.saveMaintenance({ gearId: g.id, task: reminder.task, intervalMonths: reminder.months, intervalDives: reminder.dives, notifyDays: ownLeadDays(reminder.notifyDays, settings.maintenanceLeadDays), warnInDive: reminder.warnInDive });
          for (const s of rest) {
            if (s.task === first?.task) continue;
            await inv.saveMaintenance({ gearId: g.id, task: s.task, intervalMonths: s.months ?? null, intervalDives: s.dives ?? null, notifyDays: ownLeadDays(reminder.notifyDays, settings.maintenanceLeadDays), warnInDive: reminder.warnInDive });
          }
        }
        // A cylinder's last visual inspection and hydrostatic test, the O₂ cells' installation and a rebreather's last service enter the maintenance history, from which the next due dates count.
        if (type === 'cylinder' || type === 'rebreather' || type === 'o2Cells') {
          const dated = type === 'cylinder' ? [['inspection', 'inspection', kept.lastInspection], ['hydrostatic', 'other', kept.lastHydro]] : type === 'o2Cells' ? [['o2Cells', 'other', kept.cellsInstalledOn]] : [['service', 'service', kept.lastService]];
          for (const [task, kind, date] of /** @type {[any, any, string][]} */ (dated)) {
            if (!date) continue;
            const known = (await inv.listMaintenance()).find((m) => m.gearId === g.id && m.task === task);
            if (known?.history?.some((h) => h.doneOn === date)) continue;
            await inv.noteMaintenance({ gearId: g.id, task }, { kind, doneOn: date });
          }
        }
        // The O₂ cells fall due at the earlier of manufacture + 18 months and installation + 12 months (task 334, 397).
        if (type === 'o2Cells') {
          const cells = (await inv.listMaintenance()).find((m) => m.gearId === g.id && m.task === 'o2Cells');
          if (cells && cells.intervalMonths != null) {
            const wanted = o2CellsDue({ madeOn: kept.cellsMadeOn, installedOn: kept.cellsInstalledOn }) ?? '';
            if ((cells.dueOn ?? '') !== wanted || (wanted && cells.dueFrom !== (cells.lastDoneOn ?? ''))) {
              await inv.saveMaintenance({ id: cells.id, gearId: g.id, task: 'o2Cells', intervalMonths: cells.intervalMonths, intervalDives: cells.intervalDives, dueOn: wanted || undefined, dueFrom: wanted ? (cells.lastDoneOn ?? '') : undefined });
            }
          }
        }
        return g;
      });
      showSnackbar(t('gear.pieceEdit.saved'));
      f7router.back();
      if (!id && (reminder || type === 'rebreather' || type === 'o2Cells') && (type === 'regulator' || type === 'cylinder' || type === 'rebreather' || type === 'o2Cells') && saved) afterReminderSaved();
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : String(/** @type {any} */ (e)?.message).startsWith('LINKED_ELSEWHERE') ? 'gear.pair.taken' : 'gear.inventory.saveFailed'));
    } finally {
      saving = false;
    }
  }
</script>

{#snippet typeIcon(/** @type {string} */ value)}
  <GearIcon type={/** @type {any} */ (value)} size={24} />
{/snippet}

<!-- No photo for the model: the type's own drawing, large (task 2026-11-19-310). -->
{#snippet pictureIcon()}
  <span class="bc-piece-edit--generic" aria-hidden="true"><GearIcon {type} {name} size={96} suitType={details.suitType} /></span>
{/snippet}

{#snippet detail(/** @type {import('../lib/gear-fields.js').DetailField} */ f)}
  {#if f.kind === 'text'}
    <TextField label={t(`gear.field.${f.key}`)} bind:value={details[f.key]} supporting={f.hint ? t(`gear.fieldHint.${f.hintKey ?? f.key}`) : ''} />
  {:else if f.kind === 'number'}
    <TextField
      label={t(`gear.field.${f.key}`)}
      bind:value={details[f.key]}
      inputmode="numeric"
      invalid={!!detailLive[/** @type {'secondStages'|'lumens'} */ (f.key)]?.error}
      supporting={detailLive[/** @type {'secondStages'|'lumens'} */ (f.key)]?.error || (f.hint ? t(`gear.fieldHint.${f.hintKey ?? f.key}`) : '')}
    />
  {:else if f.kind === 'segments'}
    <div class="bc-piece-edit--segments">
      <span class="bc-piece-edit--segments-label" id={`bc-piece-${f.key}`}>{t(`gear.field.${f.key}`)}</span>
      <ButtonGroup
        outlined
        ariaLabelledby={`bc-piece-${f.key}`}
        value={details[f.key] ?? ''}
        onchange={(v) => setDetail(f.key, v)}
        clearable
        options={(f.options ?? []).map((o) => ({ value: o, label: t(`gear.fieldOption.${f.key}.${o}`) }))}
      />
    </div>
  {:else if f.kind === 'select'}
    <SelectField
      label={t(`gear.field.${f.key}`)}
      value={details[f.key] ?? ''}
      onchange={(v) => setDetail(f.key, v)}
      clearLabel={t('gear.fieldOption.none')}
      options={(f.options ?? []).map((o) => ({ value: o, label: t(`gear.fieldOption.${f.key}.${o}`) }))}
    />
  {:else if f.kind === 'switch'}
    <SwitchField label={t(`gear.field.${f.key}`)} checked={details[f.key] === 'yes'} onchange={(v) => setDetail(f.key, v ? 'yes' : '')} supporting={f.hint ? t(`gear.fieldHint.${f.hintKey ?? f.key}`) : ''} />
  {:else if f.kind === 'date'}
    <DateField compact label={t(`gear.field.${f.key}`)} bind:value={details[f.key]} maxYear={new Date().getFullYear()} supporting={detailLive[/** @type {'lastInspection'|'o2CellsMadeOn'|'o2CellsOn'|'lastService'} */ (f.key)]?.error} />
  {:else if f.kind === 'stamp'}
    <TextField
      compact
      label={t(`gear.field.${f.key}`)}
      bind:value={stampTyped}
      inputmode="numeric"
      invalid={!!detailLive.lastHydro.error}
      supporting={detailLive.lastHydro.error || t(`gear.fieldHint.${f.key}`)}
    />
  {:else if f.kind === 'cylinderType'}
    <SelectField
      label={t('gear.field.cylinderType')}
      value={details.cylinderType ?? ''}
      onchange={(v) => setDetail('cylinderType', v)}
      options={cylinderOptions}
      clearLabel={t('gear.fieldOption.none')}
      supporting={t('gear.fieldHint.cylinderType')}
    />
  {/if}
{/snippet}

{#snippet typeGrid()}
  {#if !steps}<h2 class="bc-piece-edit--title bc-piece-edit--type-heading" id="bc-piece-type" tabindex="-1">{t('gear.pieceNew.typeTitle')}</h2>{/if}
    <div class="bc-piece-edit--tiles" class:bc-piece-edit--compact={profileWide()} class:bc-piece-edit--four={steps} role="radiogroup" aria-labelledby={steps ? 'bc-piece-dialog-title' : 'bc-piece-type'}>
      {#each sortedTypes as value (value)}
        {@const on = type === value}
        <button
          type="button"
          role="radio"
          aria-checked={on}
          class="bc-piece-edit--tile"
          class:bc-piece-edit--tile-on={on}
          disabled={!!piece?.computerModel && value !== type}
          onclick={() => chooseType(value)}
        >
          {#if on}<span class="bc-piece-edit--check" aria-hidden="true"><Icon name="check" size={14} weight={3} /></span>{/if}
          <span class="bc-piece-edit--tile-icon bc-piece-edit--tone-{GEAR_TONES[value] ?? 'grey'}"><GearIcon type={value} size={profileWide() ? 22 : 26} /></span>
          <span class="bc-piece-edit--tile-name">{t(`gear.pieceNew.tile.${value}`)}</span>
        </button>
      {/each}
    </div>
{/snippet}

{#snippet pairCard()}
  {#if !steps}
    <button type="button" class="bc-piece-edit--change-type" onclick={chooseAgain}><Icon name="arrowBack" size={20} />{t('gear.pieceNew.changeType')}</button>
    <h2 class="bc-piece-edit--title bc-piece-edit--form-title" tabindex="-1">{typeLabel}</h2>
  {/if}
  <section class="bc-piece-edit--pair" aria-labelledby="bc-piece-pair-title">
    <h3 class="bc-piece-edit--pair-title" id="bc-piece-pair-title">{t('gear.pair.title')}</h3>
    <p class="bc-piece-edit--pair-lead">{t(type === 'computer' ? 'gear.pair.leadComputer' : 'gear.pair.leadSuit')}</p>
    <LogbookPairList items={pairList} multiple={type === 'suit'} selected={pairChosen} label={t('gear.pair.title')} onchange={(keys) => (pairChosen = keys)} />
    {#if pairLine}<p class="bc-piece-edit--pair-count" aria-live="polite">{pairLine}</p>{/if}
    <div class="bc-piece-edit--pair-actions">
      <button type="button" class="bc-piece-edit--pair-create" disabled={!pairPicked.length || gear.readOnly} onclick={createFromLogbook}>{t(type === 'computer' ? 'gear.pair.createComputer' : 'gear.pair.createSuit')}</button>
      <button type="button" class="bc-piece-edit--pair-other" onclick={skipPairing}>{t(type === 'computer' ? 'gear.pair.otherComputer' : 'gear.pair.otherSuit')}</button>
    </div>
  </section>
{/snippet}

{#snippet form()}
  {#if !id && !steps}
    <button type="button" class="bc-piece-edit--change-type" onclick={chooseAgain}><Icon name="arrowBack" size={20} />{t('gear.pieceNew.changeType')}</button>
    <h2 class="bc-piece-edit--title bc-piece-edit--form-title" tabindex="-1">{typeLabel}</h2>
  {/if}
  {#if link}<p class="bc-piece-edit--help bc-piece-edit--linked">{t('gear.pair.formNote', { dives: t('gear.pair.dives', { n: link.dives }) })}</p>{/if}
  {#if type}{@render typeFields()}{/if}

  <div class="bc-piece-edit--fields">
    {#if hasPurchaseDate(/** @type {any} */ (type))}
      <!-- Every date of a piece is chosen in the calendar (Christian, 26 November 2026). -->
      <DateField compact label={t('gear.pieceEdit.purchasedOn')} bind:value={purchasedOn} maxYear={new Date().getFullYear()} supporting={dateLive.error} />
    {/if}
    {#if type === 'o2Cells'}
      <div class="bc-piece-edit--date-row">
        {#each fields.late.filter((f) => CELLS_DATE_KEYS.includes(f.key)) as f (f.key)}<div class="bc-piece-edit--date-cell">{@render detail(f)}</div>{/each}
      </div>
    {:else}
      {#each fields.late as f (f.key)}{@render detail(f)}{/each}
    {/if}
    <!-- Three lines on every device (task 2026-11-29-429). -->
    <TextField label={t('gear.pieceEdit.note')} bind:value={note} multiline supporting={computer ? t('gear.computerEdit.noteHint') : spec.noteHint ? t(`gear.pieceEdit.noteHint_${spec.noteHint}`) : t('gear.pieceEdit.noteHint')} />
    {#if showReminderCard}
      <div class="bc-piece-edit--reminder">
        <!-- The bell with a plus (Material Symbols notification_add), not the wrench of the maintenance screens. -->
        <span class="bc-piece-edit--reminder-icon bc-piece-edit--reminder-bell">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6h6M18 3v6" /><path d="M18 13v4l2 2H4l2-2v-6a6 6 0 0 1 7.5-5.8" /><path d="M10 21h4" /></svg>
        </span>
        <span class="bc-piece-edit--reminder-texts">
          <span class="bc-piece-edit--reminder-title">{reminderTitle}</span>
          <span class="bc-piece-edit--reminder-line">
            {#if reminder}
              {taskLabel({ task: reminder.task })} · {ruleText({ intervalMonths: reminder.months, intervalDives: reminder.dives })}
            {:else}
              {suggestionLine}
            {/if}
          </span>
        </span>
        <button type="button" class="bc-piece-edit--reminder-button" disabled={gear.readOnly} onclick={() => (ruleOpen = true)}>
          {reminder ? t('maintenance.reminderCard.edit') : t('maintenance.reminderCard.add')}
        </button>
      </div>
    {/if}
    {#if id}
      <button type="button" class="bc-piece-edit--retire" disabled={gear.readOnly} onclick={() => (confirmRetire = true)}><Icon name="archive" size={20} />{t('gear.retire.button')}</button>
    {/if}
  </div>
  <div class="bc-piece-edit--bottom"></div>
{/snippet}

{#snippet body()}
  <ReadOnlyNotice />
  {#if id}
    <!-- Editing: the type is a menu on every device, never the grid of tiles (task 2026-11-24-397); the grid is step 1 of « Nouvelle pièce » on a wide screen. -->
    <div class="bc-piece-edit--type-field">
      {#if ios}
        <label class="bc-piece-edit--type-row" class:bc-piece-edit--type-row-disabled={!!piece?.computerModel}>
          <span class="bc-piece-edit--type-row-label">{t('gear.pieceEdit.type')}</span>
          <span class="bc-piece-edit--type-row-value">
            <span class="bc-piece-edit--type-row-icon" aria-hidden="true"><GearIcon type={/** @type {any} */ (type)} size={22} /></span>
            {typeLabel}
          </span>
          <svg class="bc-piece-edit--type-row-chevrons" width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><path d="M2 6l4-4 4 4M2 10l4 4 4-4" /></svg>
          <select class="bc-piece-edit--type-row-select" value={type} disabled={!!piece?.computerModel} onchange={(e) => chooseType(e.currentTarget.value)}>
            {#each typeOptions as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
          </select>
        </label>
      {:else}
        <SelectField label={t('gear.pieceNew.typeTitle')} value={type} onchange={chooseType} options={typeOptions} disabled={!!piece?.computerModel} icon={typeIcon} />
      {/if}
    </div>
    {@render form()}
  {:else}
    <div class="bc-piece-edit--stage" bind:this={stage} data-step={stepName}>
      {#key stepName}
        <section class="bc-piece-edit--step" in:moveStep={{ kind: 'in' }} out:moveStep={{ kind: 'out' }}>
          {#if choosingType}{@render typeGrid()}{:else if pairing}{@render pairCard()}{:else}{@render form()}{/if}
        </section>
      {/key}
    </div>
  {/if}
{/snippet}

{#snippet typeFields()}
  {#if spec.photo}
    <div class="bc-piece-edit--image">
      <div class="bc-piece-edit--picture" data-testid="piece-picture" class:bc-piece-edit--picture-box={!ios && !profileWide()} role="img" aria-label={t('gear.computerEdit.imageLabel')}>
        <DcTile model={computer ? catalogModel : ''} size={ios ? 176 : 160} radius={16} photo={photoUrl} fallback={pictureIcon} />
      </div>
      <button type="button" class="bc-piece-edit--change" onclick={() => fileInput?.click()}>
        {#if !ios}<Icon name="camera" size={20} />{/if}{t('gear.computerEdit.changeImage')}
      </button>
      {#if photoUrl}
        <button type="button" class="bc-piece-edit--photo-remove" onclick={removePhoto}>{t('gear.computerEdit.removeImage')}</button>
      {/if}
      <input bind:this={fileInput} class="bc-piece-edit--file" type="file" accept="image/*" tabindex="-1" aria-hidden="true" onchange={pickPhoto} />
    </div>
  {/if}

  <div class="bc-piece-edit--fields">
    {#if type === 'other' && id}
      {#each fields.before as f (f.key)}{@render detail(f)}{/each}
    {/if}
    {#if namedByHand}
      <TextField label={type === 'other' ? t('gear.pieceNew.otherName') : t('gear.pieceEdit.name')} bind:value={name} supporting={type === 'cylinder' ? t('gear.pieceNew.cylinderNameHint') : ''} />
    {/if}

    {#if spec.brandOnly}
      <TextField label={t('gear.pieceEdit.brand')} bind:value={brand} />
    {/if}

    {#if type !== 'other'}
      {#each fields.before as f (f.key)}{@render detail(f)}{/each}
    {/if}

    {#if spec.brand && !spec.brandOnly}
      {#if computer}
        <ComboField label={t('gear.pieceEdit.brand')} bind:value={brand} options={lists.vendors} />
      {:else if brandOptions.length}
        <ComboField label={t('gear.pieceEdit.brand')} bind:value={brand} options={brandOptions} />
      {:else}
        <TextField label={t('gear.pieceEdit.brand')} bind:value={brand} />
      {/if}
      <div class="bc-piece-edit--model">
        <div class="bc-piece-edit--model-field">
          {#if computer}
            <ComboField label={t('gear.pieceEdit.model')} bind:value={model} options={lists.modelsOf(brand)} />
          {:else}
            <TextField label={t('gear.pieceEdit.model')} bind:value={model} />
          {/if}
        </div>
      </div>
    {/if}
    {#if computer && piece?.computerModel}
      <p class="bc-piece-edit--help">{t('gear.pieceEdit.readFromDownload')}</p>
    {:else if spec.serial}
      {#if computer}
        <TextField label={t('gear.pieceEdit.serial')} bind:value={serial} supporting={t('gear.pieceNew.serialHintComputer')} />
      {:else if spec.serialHint}
        <TextField label={type === 'suit' ? t('gear.pieceEdit.serialOptional') : t('gear.pieceEdit.serial')} bind:value={serial} supporting={t(`gear.pieceNew.serialHint_${spec.serialHint}`)} />
      {:else}
        <TextField label={t('gear.pieceEdit.serial')} bind:value={serial} supporting={t('gear.pieceNew.serialHint')} />
      {/if}
    {/if}

    {#each fields.after as f (f.key)}{@render detail(f)}{/each}

  </div>
{/snippet}

{#snippet stepsDialog()}
  <div class="bc-piece-edit--steps">
    <header class="bc-piece-edit--steps-header">
      {#if !choosingType}
        <button type="button" class="bc-piece-edit--steps-icon bc-piece-edit--back" aria-label={t('gear.pieceNew.backToTypes')} onclick={chooseAgain}><Icon name="arrowBack" /></button>
      {/if}
      <div class="bc-piece-edit--steps-texts">
        <h2 class="bc-piece-edit--steps-title" id="bc-piece-dialog-title" tabindex="-1" bind:this={dialogTitle}>{choosingType ? t('gear.pieceEdit.addTitle') : t('gear.pieceNew.titleWithType', { type: typeLabel })}</h2>
        {#if choosingType}<p class="bc-piece-edit--steps-subtitle">{t('gear.pieceNew.step1')}</p>{/if}
      </div>
      <button type="button" class="bc-piece-edit--steps-icon bc-piece-edit--close" aria-label={t('gear.pieceEdit.close')} onclick={() => f7router.back()}><Icon name="close" /></button>
    </header>
    <div class="bc-piece-edit--steps-body" data-bc-scroll>{@render body()}</div>
    <footer class="bc-piece-edit--steps-footer">
      {#if choosingType || pairing}
        <button type="button" class="bc-piece-edit--cancel" onclick={() => f7router.back()}>{t('dialog.cancel')}</button>
      {:else}
        <button type="button" class="bc-piece-edit--save" disabled={!canSave} onclick={save}>{t('gear.pieceEdit.save')}</button>
      {/if}
    </footer>
  </div>
{/snippet}

<Page class="bc-piece-edit">
  {#if !steps}
  <Navbar>
    {#snippet left()}
      {#if paneEdit}
        <!-- The back arrow is the cancel: back to the piece's sheet. -->
        <a href="#cancel" class="link icon-only external bc-piece-edit--pane-back" role="button" onclick={(e) => (e.preventDefault(), f7router.back())}>
          <Icon name="arrowBack" /><span class="bc-sr-only">{t('gear.pieceEdit.cancelEdit')}</span>
        </a>
      {:else}
        <a href="#close" class="link icon-only external" role="button" onclick={(e) => (e.preventDefault(), f7router.back())}>
          <Icon name="close" /><span class="bc-sr-only">{t('gear.pieceEdit.close')}</span>
        </a>
      {/if}
    {/snippet}
    {#snippet title()}{id ? t('gear.pieceEdit.editTitle') : t('gear.pieceEdit.addTitle')}{/snippet}
    {#snippet right()}
      {#if id || (!choosingType && !pairing)}<button type="button" class="bc-piece-edit--save" disabled={!canSave} onclick={save}>{t('gear.pieceEdit.save')}</button>{/if}
      {#if paneEdit}<PieceEditMenu {piece} {f7router} ondelete={() => (confirmDelete = piece ? { id: piece.id, name: piece.name } : null)} />{/if}
    {/snippet}
  </Navbar>
  {/if}
  {#if steps}
    <ProfileFrame section="gear" list="gear" selected={id} bar="steps">{@render stepsDialog()}</ProfileFrame>
  {:else if profileWide()}
    <ProfileFrame section="gear" list="gear" selected={id} bar={paneEdit ? 'main' : 'dialog'} size="l"><div class="bc-piece-edit--pane" class:bc-piece-edit--pane-side={sideImage}>{@render body()}</div></ProfileFrame>
  {:else}
    {@render body()}
  {/if}
</Page>

{#if confirmDelete}
  <PieceDeleteDialog piece={confirmDelete} {f7router} onclose={() => (confirmDelete = null)} />
{/if}

{#if confirmRetire && id}
  <RetirePieceDialog name={effectiveName || name} computer={computer} oncancel={() => (confirmRetire = false)} onconfirm={retire} />
{/if}

<MaintenanceRuleSheet
  opened={ruleOpen}
  name={effectiveName || tValue('gear.pieceNew.tile', type, 'other')}
  initial={{
    months: reminder ? reminder.months : (suggestion?.months ?? 24),
    dives: reminder ? reminder.dives : (suggestion?.dives ?? null),
    notifyDays: reminder?.notifyDays ?? settings.maintenanceLeadDays,
    warnInDive: reminder?.warnInDive ?? true,
  }}
  removable={!!reminder}
  onclose={() => (ruleOpen = false)}
  onsave={setReminder}
  onremove={() => {
    reminder = null;
    ruleOpen = false;
  }}
/>

<style>
  @layer bc.components {
    .bc-piece-edit--change-type {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin: 12px 20px;
      padding: 8px;
      color: var(--bc-action);
      background: none;
      border: 0;
      font: inherit;
      cursor: pointer;
    }
    .bc-piece-edit--stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      overflow-x: clip;
    }
    .bc-piece-edit--step {
      grid-area: 1 / 1;
      min-width: 0;
      align-self: start;
    }
    @keyframes -global-bc-piece-in-forward { from { translate: 30px 0; } to { translate: 0 0; } }
    @keyframes -global-bc-piece-in-back { from { translate: -30px 0; } to { translate: 0 0; } }
    @keyframes -global-bc-piece-out-forward { to { translate: -30px 0; } }
    @keyframes -global-bc-piece-out-back { to { translate: 30px 0; } }
    @keyframes -global-bc-piece-fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes -global-bc-piece-fade-out { to { opacity: 0; } }
    .bc-piece-edit--stage :global(.bc-piece-edit--in-forward),
    .bc-piece-edit--stage :global(.bc-piece-edit--in-back) {
      animation:
        var(--bc-piece-slide) var(--bc-motion-spatial-default-ms, 350ms) var(--bc-motion-spatial-default, cubic-bezier(0.2, 0, 0, 1)) both,
        bc-piece-fade-in var(--bc-motion-effects-default-ms, 200ms) var(--bc-motion-effects-default, ease-out) calc(var(--bc-motion-spatial-default-ms, 350ms) * 0.3) both;
    }
    .bc-piece-edit--stage :global(.bc-piece-edit--in-forward) { --bc-piece-slide: bc-piece-in-forward; }
    .bc-piece-edit--stage :global(.bc-piece-edit--in-back) { --bc-piece-slide: bc-piece-in-back; }
    .bc-piece-edit--stage :global(.bc-piece-edit--out-forward),
    .bc-piece-edit--stage :global(.bc-piece-edit--out-back) {
      pointer-events: none;
      animation:
        var(--bc-piece-slide) var(--bc-motion-spatial-default-ms, 350ms) var(--bc-motion-spatial-default, cubic-bezier(0.2, 0, 0, 1)) both,
        bc-piece-fade-out calc(var(--bc-motion-spatial-default-ms, 350ms) * 0.3) var(--bc-motion-effects-default, ease-out) both;
    }
    .bc-piece-edit--stage :global(.bc-piece-edit--out-forward) { --bc-piece-slide: bc-piece-out-forward; }
    .bc-piece-edit--stage :global(.bc-piece-edit--out-back) { --bc-piece-slide: bc-piece-out-back; }
    @media (prefers-reduced-motion: reduce) {
      .bc-piece-edit--stage :global(.bc-piece-edit--in-forward),
      .bc-piece-edit--stage :global(.bc-piece-edit--in-back),
      .bc-piece-edit--stage :global(.bc-piece-edit--out-forward),
      .bc-piece-edit--stage :global(.bc-piece-edit--out-back) { animation: none; }
    }
    /* Fluid layout: the content keeps a readable width on a tablet. */
    :global(.bc-piece-edit .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    .bc-piece-edit--save {
      height: 40px;
      margin-inline-end: 8px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      &:disabled {
        opacity: 0.38;
      }
    }

    /* The two-step dialog of a new piece (tablet and desktop): header, scrolling body, footer. */
    .bc-piece-edit--steps {
      display: flex;
      flex-direction: column;
      max-height: 100%;
      min-height: 0;
    }
    .bc-piece-edit--steps-header {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 20px 16px 8px 24px;

      &:has(.bc-piece-edit--back) {
        padding-inline-start: 12px;
      }
    }
    .bc-piece-edit--steps-texts {
      flex: 1;
      min-width: 0;
    }
    .bc-piece-edit--steps-title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
      color: var(--bc-text);
      outline: none;
    }
    .bc-piece-edit--steps-subtitle {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
    .bc-piece-edit--steps-icon {
      flex: none;
      width: 48px;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
    }
    .bc-piece-edit--steps-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding-bottom: 8px;
    }
    .bc-piece-edit--steps-footer {
      flex: none;
      display: flex;
      justify-content: flex-end;
      padding: 12px 24px 20px;
    }
    .bc-piece-edit--cancel {
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-action);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
    .bc-piece-edit--tiles.bc-piece-edit--four {
      grid-template-columns: repeat(4, 1fr);
    }
    .bc-piece-edit--four .bc-piece-edit--tile {
      padding-inline: 10px;
      gap: 10px;
      font-size: 14px;
    }
    .bc-piece-edit--steps-footer button {
      width: auto;
      flex: none;
    }

    .bc-piece-edit--title {
      margin: 16px 20px 8px;
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-piece-edit--tiles {
      margin: 0 16px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }

    .bc-piece-edit--tile {
      position: relative;
      width: auto;
      min-height: 80px;
      padding: 10px 6px;
      border: var(--bc-outline-width) solid var(--bc-outline);
      border-radius: 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 13px;
      line-height: 16px;
      text-align: center;
    }

    .bc-piece-edit--tile-on {
      border-color: transparent;
      background: var(--bc-selected-container);
      color: var(--bc-on-selected-container, var(--bc-text));
    }

    /* Tablet and desktop (task 2026-11-18-277): a regular grid of 3 × 3 compact buttons, 56 px high, the icon in a coloured square. */
    .bc-piece-edit--compact .bc-piece-edit--tile {
      min-height: 56px;
      padding: 0 12px;
      border-radius: 12px;
      flex-direction: row;
      justify-content: flex-start;
      gap: 12px;
      font-size: 15px;
      font-weight: 500;
      text-align: start;
    }
    .bc-piece-edit--compact .bc-piece-edit--tile-on {
      border-color: var(--bc-secondary);
    }
    .bc-piece-edit--compact .bc-piece-edit--check {
      position: static;
      margin-inline-start: auto;
      order: 3;
    }
    .bc-piece-edit--compact .bc-piece-edit--tile-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      background: var(--bc-background);
    }
    .bc-piece-edit--compact .bc-piece-edit--tone-blue { background: var(--bc-release-tile); }
    .bc-piece-edit--compact .bc-piece-edit--tone-green { background: var(--bc-tile-green); }
    .bc-piece-edit--compact .bc-piece-edit--tone-beige { background: var(--bc-tile-beige); }
    .bc-piece-edit--compact .bc-piece-edit--tone-violet { background: var(--bc-tile-violet); }
    .bc-piece-edit--tile-icon { display: contents; }
    .bc-piece-edit--compact .bc-piece-edit--tile-icon { display: grid; }

    .bc-piece-edit--tile:disabled {
      opacity: 0.38;
    }

    .bc-piece-edit--check {
      position: absolute;
      top: 6px;
      inset-inline-end: 6px;
      width: 20px;
      height: 20px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
    }

    /* The pane of an edit: the photo above the fields (tablet), or beside them (desktop, mock-up bureau-profil-piece-modifier). */
    .bc-piece-edit--pane {
      padding-bottom: 24px;
    }
    .bc-piece-edit--pane-side {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: start;
      align-content: start;

      > :global(*) {
        grid-column: 2;
      }
      > :global(.bc-piece-edit--image) {
        grid-column: 1;
        grid-row: 1 / span 4;
      }
    }

    .bc-piece-edit--fields {
      margin: 16px 0 0;
      padding: 0 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      /* Every field, select, segmented group, switch row and date field starts on the form's own 16 px (docs/mockups/equipement,
         task 2026-11-30-452): the fields add no margin of theirs. */
      --bc-field-margin: 0px;
    }

    .bc-piece-edit--type-field {
      --bc-field-margin: 16px;
    }

    /* iPhone: a « Type » row of a grouped list, the drawing and the name on the right, then the up and down chevrons
       (mock-up ios-profil-piece-modifier). The system's list opens from the transparent select over the row. */
    .bc-piece-edit--type-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      margin: 16px 16px 0;
      padding: 6px 16px;
      box-sizing: border-box;
      border-radius: 10px;
      background: var(--bc-surface);
      font-size: 17px;
    }
    .bc-piece-edit--type-row-label {
      flex: none;
      width: 120px;
      color: var(--bc-text);
    }
    .bc-piece-edit--type-row-value {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      color: var(--bc-text-2);
    }
    .bc-piece-edit--type-row-icon {
      display: flex;
      color: var(--bc-action);
    }
    .bc-piece-edit--type-row-chevrons {
      flex: none;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bc-piece-edit--type-row-select {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      font-size: 17px;
    }
    .bc-piece-edit--type-row-disabled {
      opacity: 0.6;
    }

    /* The O₂ cells' two dates on one row, equal widths (task 2026-11-24-397). */
    .bc-piece-edit--date-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 12px;
      padding: 0 16px;
    }
    .bc-piece-edit--date-cell {
      min-width: 0;
      --bc-field-margin: 0px;
    }
    .bc-piece-edit--reminder-bell svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The model's photo, large, with « Changer d’image » under it (as « Modifier l’ordinateur de plongée »): Android phone a
       white 192 box around the 160 photo, iPhone 176, a wide screen 160. */
    .bc-piece-edit--image {
      margin: 16px 16px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .bc-piece-edit--picture {
      width: 160px;
      height: 160px;
      border-radius: 16px;
      overflow: hidden;
    }

    .bc-piece-edit--picture-box {
      width: 192px;
      height: 192px;
      border-radius: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-photo-ground);
    }

    :global(.ios) .bc-piece-edit--picture {
      width: 176px;
      height: 176px;
    }

    .bc-piece-edit--generic {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-selected-container);
      color: var(--bc-secondary);
    }

    .bc-piece-edit--change {
      width: auto;
      height: 48px;
      padding: 0 20px;
      border: 1px solid var(--bc-outline);
      border-radius: 24px;
      background: transparent;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;

      :global(.ios) & {
        height: 44px;
        padding: 0 12px;
        border: none;
        font-size: 17px;
        font-weight: 400;
      }
    }

    .bc-piece-edit--model {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-piece-edit--model-field {
      flex: 1;
      min-width: 0;
    }

    .bc-piece-edit--photo-remove {
      width: auto;
      height: 40px;
      padding: 0 16px;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-piece-edit--file {
      display: none;
    }

    .bc-piece-edit--segments {
      display: flex;
      flex-direction: column;
      /* Tablet and desktop: the buttons as wide as their labels, not the whole column (Christian, 30 November 2026,
         Anneaux / Manchettes; task 2026-11-30-452). A phone keeps the full width. */
      align-items: flex-start;
      gap: 6px;

      @media (max-width: 599px) {
        align-items: stretch;
      }
    }

    .bc-piece-edit--segments-label {
      padding: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-edit--pair {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin: 8px 16px 24px;
    }
    .bc-piece-edit--pair-title {
      margin: 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
      color: var(--bc-text);
    }
    .bc-piece-edit--pair-lead {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
    .bc-piece-edit--pair-count {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text);
    }
    .bc-piece-edit--pair-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 8px;
    }
    .bc-piece-edit--pair-create,
    .bc-piece-edit--pair-other {
      width: 100%;
      height: 48px;
      border: none;
      border-radius: 24px;
      font: inherit;
      font-size: 16px;
      font-weight: 500;
      cursor: pointer;
    }
    .bc-piece-edit--pair-create {
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      &:disabled {
        opacity: 0.38;
        cursor: default;
      }
    }
    .bc-piece-edit--pair-other {
      background: none;
      color: var(--bc-action);
    }
    .bc-piece-edit--linked {
      margin-top: 12px;
    }

    .bc-piece-edit--help {
      margin: 0 4px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-edit--reminder {
      margin-top: 8px;
      padding: 12px 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--bc-surface);
    }

    .bc-piece-edit--reminder-icon {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-piece-edit--reminder-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-edit--reminder-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-piece-edit--reminder-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-edit--reminder-button {
      flex: none;
      width: auto;
      height: 40px;
      padding: 0 16px;
      border: none;
      border-radius: 20px;
      background: var(--bc-tonal);
      color: var(--bc-on-secondary-container);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-piece-edit--retire {
      margin-top: 16px;
      width: auto;
      align-self: flex-start;
      height: 48px;
      padding: 0 20px;
      border: 1px solid var(--bc-outline);
      border-radius: 24px;
      background: transparent;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-piece-edit--bottom {
      height: 48px;
    }
  }
</style>
