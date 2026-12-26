<script>
  // @ts-check
  // The fields of the desktop detail pane's tabs Informations, Équipement, Gaz and Notes, edited in
  // place (tasks 2026-11-15-172, 184, 191). Each field is a <DesktopEditField>; a value kept is written
  // at once through the same core edit function as the phone's editor (saveDiveChanges →
  // BenthicCore.editDive), one undoable step, so Ctrl/⌘+Z undoes it. What the dive computer
  // recorded is plain text, editable only on a dive logged by hand (lib/desktop-edit.js).
  import { untrack } from 'svelte';
  import { cachedCylinderTypes, cachedPlannerSetup, cachedSites, cachedValues } from '../lib/core-cache.js';
  import DesktopEditField from './DesktopEditField.svelte';
  import DcTile from './DcTile.svelte';
  import { ownComputerPhoto } from '../lib/gear-photos.svelte.js';
  import ButtonGroup from './ButtonGroup.svelte';
  import DesktopWeights from './DesktopWeights.svelte';
  import DiveWeightRows from './DiveWeightRows.svelte';
  import DetailSheet from './DetailSheet.svelte';
  import DesktopOtherGear from './DesktopOtherGear.svelte';
  import DiveWornRows from './DiveWornRows.svelte';
  import DesktopEquipmentCard from './DesktopEquipmentCard.svelte';
  import DesktopChipsField from './DesktopChipsField.svelte';
  import DesktopStarsRow from './DesktopStarsRow.svelte';
  import GearIcon from './GearIcon.svelte';
  import AddEquipmentSheet from './AddEquipmentSheet.svelte';
  import ComputersSheet from './ComputersSheet.svelte';
  import { computersSheetRequest } from '../lib/computers-sheet.svelte.js';
  import DcDataRow from './DcDataRow.svelte';
  import RenameComputerDialog from './RenameComputerDialog.svelte';
  import DesktopGasCards from './DesktopGasCards.svelte';
  import DesktopSegments from './DesktopSegments.svelte';
  import DesktopKitField from './DesktopKitField.svelte';
  import DesktopPickField from './DesktopPickField.svelte';
  import DiveDateTimeDialogs from './DiveDateTimeDialogs.svelte';
  import DiveSignatures from './DiveSignatures.svelte';
  import DesktopConsumption from './DesktopConsumption.svelte';
  import SiteMap from './SiteMap.svelte';
  import DiveSiteChooser from './DiveSiteChooser.svelte';
  import DiveSiteNewDialog from './DiveSiteNewDialog.svelte';
  import ExternalMark from './ExternalMark.svelte';
  import Icon from './Icon.svelte';
  import { logbook, saveDiveChanges, isSubscriber, tripChange } from '../lib/logbook.svelte.js';
  import { settings } from '../lib/settings.svelte.js';
  import { desktopApp, ios, ipad, layout, androidPanes } from '../lib/layout.svelte.js';
  import './dive-reading.css';
  import { webMapUrl } from '../lib/maps-link.js';
  import CylinderEditDialog from './CylinderEditDialog.svelte';
  import CylinderDeleteDialog from './CylinderDeleteDialog.svelte';
  import { blankCylinder, cylinderDraft, draftPatch, newPartDraft, pressureText as draftPressureText, sizeMlOf, sizeText } from '../lib/cylinder-dialog.js';
  import { OTHER_TYPE } from '../lib/cylinder-card.js';
  import { deletionOutcome, gasChangeMoments } from '../lib/gas-group.js';
  import { isRelease } from '../lib/edition.js';
  import { loadInventory, change as changeInventory, equipmentOf, gear, gearMap, visibleGear, figuresOf, computerDiveCounts, suitPieceFor, syncSuitPieces } from '../lib/inventory.svelte.js';
  import { applyKit, isUndersuitType, cloneEquipment, diveKeyOf, equipmentIsEmpty, removeFromEquipment, sameEquipment } from '../lib/inventory.js';
  import { BenthicCore } from 'benthic-core';
  import { openOver } from '../lib/navigation.svelte.js';
  import { addBaseSite } from '../lib/shared-sites.svelte.js';
  import { currentSiteUuid, newSiteUrl, recordedPosition } from '../lib/dive-site-choice.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { offerUndo } from '../lib/undo.js';
  import { configuredCylinderRows, cylinderChanges, fieldChanges, fieldValue, parseTyped, pressureMbarOf, weightChanges, weightText } from '../lib/desktop-edit.js';
  import { FEEDBACK_CHOICES, feedbackOf, withFeedback, withoutFeedbackTags } from '../lib/weight-feedback.js';
  import { cylinderKey, isMostRecent, showSuggestion, suggestWeight } from '../lib/weight-suggestion.js';
  import { scanWeightSources } from '../lib/weight-suggestion-scan.js';
  import { formatDate, formatWeight } from '../lib/format.js';
  import { WATER_TYPES, waterTypeName } from '../lib/tools.js';
  import { computerList } from '../lib/gas-summary.js';
  import { useKey } from '../lib/cylinder-use.js';
  import { formatCylinderSize, formatNumber, formatPressure, formatTemperature } from '../lib/format.js';
  import { t, tValue } from '../lib/i18n.js';
  import { computerRole, consumption, cylinderSpan, diveTypeOptions, gasCards, gasText, gasTiles, knownMode, parseGas, parsePressurePair, setpointsOf, weightChips } from '../lib/desktop-detail.js';
  import { KIT_MANAGE, KIT_PREVIOUS, kitMenuOptions } from '../lib/detail-pick.js';
  import { addUndersuit, copyEquipment, removeUndersuit } from '../lib/inventory.js';
  import { formatDiveDay, formatTimeOfDay } from '../lib/format.js';
  import { benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { formatCoordinates, mapsLink, openInMapsApp } from '../lib/sites.svelte.js';
  import { cylinderTypeLabel } from '../lib/cylinder-types.js';
  import { desktopReadOnly } from '../lib/desktop-access.svelte.js';
  import TipBubble from './TipBubble.svelte';
  import KitNameDialog from './KitNameDialog.svelte';
  import { kitDifference, divePieces, updatedKitPieces, newKitName } from '../lib/kit-from-dive.js';
  import { askKitNameIos } from '../lib/kit-name-ios.js';
  import { offerTip, featureUsed, onScreen } from '../lib/tips.svelte.js';

  /**
   * `tab`: 'info', 'equipment', 'gas', 'notes' or 'map'. `location` and `trip` are the read-only lines of
   * the Informations tab; `sac` that of the Gaz tab.
   * @type {{
   *   dive: import('benthic-core').DiveDetail,
   *   tab: 'info'|'equipment'|'gas'|'notes'|'map',
   *   prefs: import('benthic-core').Prefs,
   *   trip?: string,
   *   sac?: string,
   *   preview?: boolean,
   *   onsign?: () => void,
   *   readingWide?: boolean,
   * }}
   * `onsign`: « Faire signer » of the Signatures card. 
   * `readingWide` (bindable, read only): iPad's Équipement in two columns, so the page widens its tab row with it.
   */
  let { dive, tab, prefs, trip = '', sac = '', preview = false, onsign = () => {}, readingWide = $bindable(false) } = $props();

  // « Autre équipement »: in the release edition the pieces of the device's inventory used by this dive
  // (the same record as the phone's editor); in the alpha the list stays inert.
  const equipment = $derived(isRelease && gear.ready ? equipmentOf(dive) : null);
  const otherItems = $derived(
    equipment
      ? [
          ...equipment.gearIds.flatMap((id) => {
            const g = gearMap().get(id);
            return g ? [{ id: `g:${id}`, name: g.name, type: g.type, line: tValue('gear.inventory.type', g.type, 'other') }] : [];
          }),
          ...equipment.adhoc.map((p) => ({ id: `a:${p.id}`, name: p.name, type: /** @type {'other'} */ ('other'), line: t('desktopDetail.otherGearBorrowed') })),
        ]
      : [],
  );
  // Benthic+ only (tasks 2026-11-22-332 and 333): without it the kit, the undersuit, « Ce lest était » and « Autre équipement »
  // are not in the tab at all.
  /** Visibilité, Courant, Vagues de surface, Flux-reflux, Froid: the optional conditions (task 2026-11-27-420). */
  const CONDITION_KEYS = ['visibility', 'current', 'wavesize', 'surge', 'chill'];
  const plus = $derived(isSubscriber());
  const undersuits = $derived(visibleGear().filter((g) => isUndersuitType(g.type)));
  /** The picker's last entry: a new undersuit in the inventory (« + Ajouter » shows to a subscriber even with none yet). */
  const ADD_UNDERSUIT = ':add-undersuit';
  /** The undergarments the picker offers: those of the inventory this dive does not have yet (task 2026-12-02-476). */
  const undersuitOptions = $derived([
    ...undersuits.filter((g) => !equipment?.undersuitGearIds.includes(g.id)).map((g) => ({ value: g.id, label: g.name })),
    { value: ADD_UNDERSUIT, label: t('desktopDetail.addUndersuit'), divider: undersuits.length > 0 },
  ]);
  /** The dive's undergarments, in order, as rows: a piece no longer in the inventory is left out. */
  const undersuitItems = $derived(
    (equipment?.undersuitGearIds ?? []).flatMap((id) => {
      const g = gearMap().get(id);
      return g ? [{ id, name: g.name, type: g.type }] : [];
    }),
  );
  let undersuitSheet = $state(false);
  /** Changes can be made here: not a preview, not the read-only desktop app. */
  const editable = $derived(!preview && !desktopReadOnly());
  // Combinaison, for a subscriber: the diver's suit pieces (every suit text of the logbook is one, task 2026-11-26-406).
  /** The five-star conditions of the Conditions card (task 2026-11-27-420): all five with the Settings switch, else the filled ones. */
  const starConditions = $derived(CONDITION_KEYS.filter((key) => settings.extraConditions || Number(fieldValue(dive, key, prefs)) > 0));
  const suitPieces = $derived(visibleGear().filter((g) => g.type === 'suit'));
  let suitCounts = $state(/** @type {Map<string, number>} */ (new Map()));
  $effect(() => {
    if (!plus || preview || !gear.ready) return;
    void gear.pieces;
    let current = true;
    untrack(() => computerDiveCounts().then((m) => current && (suitCounts = m)));
    return () => (current = false);
  });
  const suitKnown = $derived(
    suitPieces
      .map((g) => ({ key: g.name, dives: figuresOf(g, suitCounts).dives }))
      .sort((a, b) => a.key.localeCompare(b.key, undefined, { sensitivity: 'base' })),
  );

  let suitSheet = $state(false);
  /** The suit's picker: the last entry opens the inventory. */
  const MANAGE_SUITS = ':manage-suits';
  /** Without Benthic+, the suits already written in the logbook. */
  let logbookSuits = $state(/** @type {{ key: string, dives: number }[]} */ ([]));
  function openSuitSheet() {
    suitSheet = true;
    if (!plus || !equipment)
      cachedValues('suit')
        .then((/** @type {{ key: string, dives: number }[]} */ values) => (logbookSuits = values.filter((v) => v.key)))
        .catch((/** @type {unknown} */ e) => console.error('Logbook suits', e));
  }
  const suitOptions = $derived([
    ...(plus && equipment ? suitKnown : logbookSuits).map((k) => ({ value: k.key, label: k.key, example: t('desktopDetail.diveCount', { n: k.dives }) })),
    ...(plus && equipment ? [{ value: MANAGE_SUITS, label: t('desktopDetail.manageGear'), divider: true }] : []),
  ]);
  /** @param {string} value */
  function pickSuit(value) {
    suitSheet = false;
    if (value === MANAGE_SUITS) openOver('/profile/gear/');
    else saveSuit(value);
  }
  /** The suit as one row (task 2026-12-02-476): the dive's Subsurface `suit` text, with the suit icon. */
  const suitItems = $derived(
    dive.suit?.trim()
      ? [{ id: 'suit', name: dive.suit.trim(), type: /** @type {import('../lib/inventory.js').GearType} */ ('suit') }]
      : [],
  );
  /** A choice or a new name in Combinaison: the dive's text is the piece's name (Subsurface reads it) and the dive's equipment names the piece. @param {string|string[]|number} value */
  async function saveSuit(value) {
    const name = String(value).trim();
    if (!equipment || !plus) return save('suit', name);
    if (!name) {
      const ok = await save('suit', '');
      if (ok && equipment.suitGearId) await saveEquipment({ ...equipment, suitGearId: '' });
      return ok;
    }
    try {
      const piece = await suitPieceFor(name);
      if (!piece) return false;
      const ok = await save('suit', piece.name);
      if (ok && equipment && equipment.suitGearId !== piece.id) await saveEquipment({ ...equipment, suitGearId: piece.id });
      if (ok) syncSuitPieces().catch(() => {});
      return ok;
    } catch (e) {
      // Read only: the text alone is kept.
      if (/** @type {any} */ (e)?.name !== 'ReadOnlyError') console.error('Suit piece', e);
      return save('suit', name);
    }
  }
  /** The dive that comes just before this one in the logbook: « Plongée précédente » copies its equipment. */
  const previousDive = $derived(logbook.dives.filter((d) => d.date < dive.date).sort((x, y) => (x.date < y.date ? 1 : -1))[0] ?? null);
  /** The previous dive's weights: a weight type chosen here starts from them (components/DesktopWeights.svelte). */
  let previousWeights = $state(/** @type {{ grams: number, description: string }[]} */ ([]));
  $effect(() => {
    const id = previousDive?.id;
    previousWeights = [];
    if (id === undefined) return;
    let current = true;
    BenthicCore.getDive({ id }).then(
      (/** @type {any} */ d) => current && (previousWeights = Array.isArray(d?.weights) ? d.weights : []),
      () => {},
    );
    return () => (current = false);
  });
  const kitOptions = $derived(
    kitMenuOptions(gear.kits, previousDive ? { number: previousDive.number } : null, {
      previous: t('desktopDetail.kitMenu.previous'),
      previousLine: (n) => t('desktopDetail.kitMenu.previousLine', { n }),
      pieces: (n) => t('desktopDetail.kitPieces', { n }),
      manage: t('gear.diveGear.manageKits'),
    }),
  );
  const appliedKit = $derived(equipment ? gear.kits.find((kit) => kit.id === equipment.kitId) : undefined);

  // A kit from the dive's equipment (task 2026-12-26-681): the Kit card always offers « Mettre à jour » (the kit takes the
  // dive's pieces; earlier dives keep theirs), off while the dive's pieces are the kit's, and « Nouveau kit » (a kit of the
  // dive's pieces, which becomes the dive's kit), off while the dive has no piece (Christian, 26 December 2026: both always
  // shown). Each has a snackbar with « Annuler ».
  const kitDiff = $derived(plus && editable ? kitDifference(equipment, appliedKit, gearMap()) : null);
  const kitActions = $derived(plus && editable && !!equipment);
  const divePiecesNow = $derived(equipment ? divePieces(equipment) : []);
  let namingKit = $state(false);
  async function updateKit() {
    const kit = appliedKit;
    const diff = kitDiff;
    if (!kit || !diff) return;
    featureUsed('kit');
    const before = [...kit.gearIds];
    const gearIds = updatedKitPieces(kit, diff.pieces, gearMap());
    try {
      await changeInventory((inv) => inv.saveKit({ id: kit.id, name: kit.name, gearIds }));
    } catch (e) {
      console.error('Kit update', e);
      showSnackbar(t('desktopDetail.kitSave.failed'));
      return;
    }
    showSnackbar(t('desktopDetail.kitSave.updated', { name: kit.name, n: diff.pieces.length }), {
      action: t('edit.undo'),
      timeout: 8000,
      onAction: () => changeInventory((inv) => inv.saveKit({ id: kit.id, name: kit.name, gearIds: before })).catch((e) => console.error('Kit undo', e)),
    });
  }
  /** The name « Nouveau kit » offers: the applied kit's name plus a number, else nothing. */
  function offeredKitName() {
    return appliedKit ? newKitName(appliedKit.name, gear.kits.map((k) => k.name)) : '';
  }
  function askKitName() {
    if (!equipment || !divePiecesNow.length) return;
    const name = offeredKitName();
    if (ios) askKitNameIos({ name, count: divePiecesNow.length, taken: gear.kits.map((k) => k.name), onsave: createKit });
    else namingKit = true;
  }
  /** @param {string} name */
  async function createKit(name) {
    const pieces = divePiecesNow;
    if (!equipment || !pieces.length) return;
    const before = cloneEquipment(equipment);
    /** @type {{ id: string }|undefined} */
    let made;
    try {
      made = await changeInventory((inv) => inv.saveKit({ name, gearIds: pieces }));
    } catch (e) {
      console.error('Kit create', e);
      showSnackbar(t('desktopDetail.kitSave.failed'));
      throw e;
    }
    namingKit = false;
    featureUsed('kit');
    if (!made) return;
    const kitId = made.id;
    await saveEquipment({ ...cloneEquipment(equipment), kitId });
    showSnackbar(t('desktopDetail.kitSave.created', { name, n: pieces.length }), {
      action: t('edit.undo'),
      timeout: 8000,
      onAction: async () => {
        try {
          await changeInventory((inv) => inv.deleteKit(kitId));
          await changeInventory((inv) => inv.saveDiveEquipment(diveKeyOf(dive), before));
        } catch (e) {
          console.error('Kit undo', e);
        }
      },
    });
  }

  /** An undergarment added to this dive, at the end of its list (task 2026-12-02-476). @param {string} id */
  async function pickUndersuit(id) {
    undersuitSheet = false;
    if (id === ADD_UNDERSUIT) {
      openOver('/profile/gear/new');
      return;
    }
    if (!equipment || !id) return;
    await saveEquipment(addUndersuit(equipment, id));
  }

  /**
   * A choice of the kit menu. A kit fills the suit, the undersuit and the other gear as the phone's « Remplir avec un kit »
   * does (applyKit); « Plongée précédente » copies the previous dive's equipment and suit (copyEquipment); a message offers
   * « Annuler », which puts the previous equipment and suit back. « Gérer les kits » opens the inventory.
   * @param {string} id
   */
  async function chooseKit(id) {
    if (id === KIT_MANAGE) {
      openOver('/profile/gear/');
      return;
    }
    if (!equipment) return;
    const before = cloneEquipment(equipment);
    const beforeSuit = dive.suit ?? '';
    const beforeWeights = weightRows(dive.weights ?? []);
    /** @type {import('../lib/inventory.js').DiveEquipment} */
    let next;
    let message = '';
    if (id === KIT_PREVIOUS) {
      if (!previousDive) return;
      const previous = equipmentOf(previousDive);
      const previousFull = await BenthicCore.getDive({ id: previousDive.id }).catch(() => null);
      let suit = previous.suitGearId ? (gearMap().get(previous.suitGearId)?.name ?? '') : '';
      if (!suit) suit = previousFull?.suit ?? '';
      // The weights too: the same diver in the same gear carries the same lead.
      const copiedWeights = weightRows(previousFull?.weights ?? []);
      if (equipmentIsEmpty(previous) && !suit && !copiedWeights.length) {
        showSnackbar(t('gear.diveGear.previousEmpty'));
        return;
      }
      next = copyEquipment(previous);
      message = t('gear.diveGear.copied');
      await saveEquipment(next);
      if (suit !== beforeSuit) await save('suit', suit);
      if (copiedWeights.length) await saveWeights(copiedWeights);
    } else {
      const kit = gear.kits.find((k) => k.id === id);
      if (!kit) return;
      next = applyKit(equipment, kit, gearMap());
      message = t('gear.diveGear.kitApplied', { name: kit.name });
      await saveEquipment(next);
      const suit = next.suitGearId && next.suitGearId !== before.suitGearId ? (gearMap().get(next.suitGearId)?.name ?? '') : '';
      if (suit && suit !== beforeSuit) await save('suit', suit);
    }
    showSnackbar(message, {
      action: t('edit.undo'),
      timeout: 8000,
      onAction: async () => {
        await saveEquipment(before);
        if ((dive.suit ?? '') !== beforeSuit) await save('suit', beforeSuit);
        await saveWeights(beforeWeights);
      },
    });
  }
  let addingGear = $state(false);
  /** @param {import('../lib/inventory.js').DiveEquipment} next */
  async function saveEquipment(next) {
    if (!equipment || sameEquipment(next, equipment)) return;
    try {
      await changeInventory((inv) => inv.saveDiveEquipment(diveKeyOf(dive), next));
    } catch (e) {
      console.error('Dive equipment', e);
      showSnackbar(t('desktopDetail.otherGearFailed'));
    }
  }
  /** @param {string} id */
  function removeGear(id) {
    if (!equipment) return;
    saveEquipment(id.startsWith('g:') ? removeFromEquipment(equipment, { gearId: id.slice(2) }) : removeFromEquipment(equipment, { adhocId: id.slice(2) }));
  }
  $effect(() => {
    if (preview) return;
    if (isRelease && tab === 'equipment') untrack(() => loadInventory().catch((e) => console.error('Inventory', e)));
  });

  /** @type {import('benthic-core').SiteSummary[]} */
  let sites = $state([]);
  let known = $state({ buddy: /** @type {{ key: string, dives: number }[]} */ ([]), guide: /** @type {{ key: string, dives: number }[]} */ ([]), tag: /** @type {{ key: string, dives: number }[]} */ ([]) });
  let cylinderTypes = $state(/** @type {{ name: string, ml: number, workingPressureMbar: number }[]} */ ([]));

  // Answers that do not depend on the dive come from lib/core-cache.js (one call for all the panes and
  // dives, read again after a change) and are read when a tab needs them, not for each dive shown.
  /** @param {'buddy'|'guide'|'tag'} field */
  async function loadValues(field) {
    try {
      /** @type {{ key: string, dives: number }[]} */
      const values = await cachedValues(field);
      known[field] = withoutFeedbackTags(values.filter((v) => v.key));
    } catch (e) {
      console.error('Logbook values', field, e);
    }
  }
  async function loadSites() {
    try {
      sites = await cachedSites();
    } catch (e) {
      console.error('Sites', e);
    }
  }
  /** The planner's reserve, for the Consommation card's mark; 0 until read. */
  let reserveMbar = $state(0);
  function loadReserve() {
    cachedPlannerSetup()
      .then((/** @type {{ reserveMbar?: number }} */ setup) => (reserveMbar = Number(setup?.reserveMbar) || 0))
      .catch((/** @type {unknown} */ e) => console.error('Planner setup', e));
  }
  function loadCylinderTypes() {
    cachedCylinderTypes()
      .then((/** @type {import('benthic-core').GasCylinderTypes} */ list) => (cylinderTypes = list.types))
      .catch((/** @type {unknown} */ e) => console.error('Cylinder types', e));
  }
  // Each tab reads what it shows when it is first shown; the cache makes a second tab or dive free.
  /** @type {Set<string>} */
  const needed = new Set();
  let neededFor = -1;
  $effect(() => {
    // The kept detail (lib/detail-snapshot.js) draws what it has: the lists for editing are read with the real dive.
    if (preview) return;
    const shown = tab;
    const version = logbook.sitesVersion; // sites merged, renamed or deleted: read again
    untrack(() => {
      if (version !== neededFor) needed.clear();
      neededFor = version;
      /** @param {string} key @param {() => void} load */
      const once = (key, load) => {
        if (!needed.has(key)) {
          needed.add(key);
          load();
        }
      };
      if (shown === 'info' || shown === 'map') once('sites', loadSites);
      if (shown === 'info') {
        once('buddy', () => loadValues('buddy'));
        once('guide', () => loadValues('guide'));
        once('tag', () => loadValues('tag'));
      }
      if (shown === 'equipment' || shown === 'gas') once('cylinders', loadCylinderTypes);
      if (shown === 'gas') once('reserve', loadReserve);
    });
  });

  /** @param {unknown} e */
  function failure(e) {
    const code = String(/** @type {any} */ (e)?.message ?? '');
    console.error('Edit in place', code);
    showSnackbar(code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : code.startsWith('CYLINDER_IN_USE') ? t('edit.cylinderInUse') : t('desktop.changeFailed'));
  }

  /**
   * Writes changes to this dive (one undoable step) and reads the list again so that the table shows
   * them. Returns false when it failed (the field goes back to its value).
   * @param {Record<string, string|number|string[]>} changes
   */
  async function write(changes) {
    try {
      await saveDiveChanges(dive.id, changes);
      return true;
    } catch (e) {
      failure(e);
      return false;
    }
  }

  /**
   * A field kept: what it changes, then written. Unchanged: nothing is written.
   * @param {string} key
   * @param {string|string[]|number} value
   */
  async function save(key, value) {
    const result = fieldChanges(dive, key, value, prefs);
    if (!result.ok) {
      showSnackbar(t(result.error === 'readonly' ? 'desktopDetail.readOnly' : 'desktopDetail.invalid'));
      return false;
    }
    if (!result.changes) return true;
    const ok = await write(result.changes);
    if (ok && (key === 'buddies' || key === 'guides' || key === 'tags')) loadValues(key === 'buddies' ? 'buddy' : key === 'guides' ? 'guide' : 'tag');
    return ok;
  }

  // --- « Site de la plongée » (task 2026-11-27-412): the Site card opens a chooser; choosing links the dive at once. ---
  let siteChooser = $state(false);
  /** The desktop's « Nouveau site » dialog, opened from the chooser: the name typed in the search. */
  let siteDialog = $state(/** @type {{ name: string }|null} */ (null));
  /** Where the dive was recorded (see recordedPosition), read when the chooser opens. */
  let divePosition = $state(/** @type {{ latUdeg: number, lonUdeg: number }|null} */ (null));
  const currentSite = $derived(currentSiteUuid(sites, dive.site));

  /** Copies the dive's coordinates as shown (task 2026-11-27-418). */
  async function copyCoordinates() {
    const c = dive.siteCoordinates;
    if (!c) return;
    try {
      await navigator.clipboard.writeText(formatCoordinates(c.latUdeg, c.lonUdeg));
      showSnackbar(t('desktopDetail.coordinatesCopied'));
    } catch {
      showSnackbar(t('desktopDetail.copyFailed'));
    }
  }

  async function openSiteChooser() {
    if (preview) return;
    const id = dive.id;
    divePosition = dive.siteCoordinates ?? null;
    siteChooser = true;
    try {
      const without = dive.site ? [] : await BenthicCore.siteQuery({ kind: 'without' });
      // Two sites can share the dive's site name: the computer's position is in the detail of the one without coordinates.
      const same = dive.site ? sites.filter((x) => x.name === dive.site) : [];
      let detail = null;
      for (const s of same.filter((x) => !x.hasLocation)) {
        const d = await BenthicCore.siteQuery({ kind: 'site', uuid: s.uuid });
        if (recordedPosition(id, [], d, null)) {
          detail = d;
          break;
        }
      }
      const placed = same.find((x) => x.hasLocation);
      const fallback = dive.siteCoordinates ?? (placed ? { latUdeg: placed.latUdeg, lonUdeg: placed.lonUdeg } : null);
      if (dive.id === id) divePosition = recordedPosition(id, without, detail, fallback);
    } catch (e) {
      console.error('Dive position', e);
    }
  }

  /** Links the dive to a site of the logbook (0: no site). Throws when it could not be written, so that the chooser stays. @param {number} uuid */
  async function linkSite(uuid) {
    if (!(await write({ site: uuid }))) throw new Error('write');
    logbook.sitesVersion++;
    loadSites();
  }

  /** @param {import('benthic-core').SiteSummary} site */
  async function chooseSite(site) {
    if (site.uuid !== currentSite) await linkSite(site.uuid);
  }

  /** A site of the world map: added to the diver's sites, then linked. @param {import('../lib/shared-sites.js').BaseSite} base */
  async function chooseBase(base) {
    let uuid = 0;
    try {
      uuid = await addBaseSite(base.id);
    } catch (e) {
      showSnackbar(t('sharedSites.card.addFailed'));
      throw e;
    }
    await linkSite(uuid);
  }

  /** « Nouveau site »: the site form, full screen on a phone and a tablet, a dialog on the desktop. @param {string} name */
  function newSiteFromDive(name) {
    siteChooser = false;
    if (layout.desktop) siteDialog = { name };
    else openOver(newSiteUrl(dive.id, name, divePosition));
  }

  /** The site form's dialog saved a site (or the diver took the one nearby). @param {{ uuid: number }} site */
  async function siteDialogDone(site) {
    siteDialog = null;
    try {
      await linkSite(site.uuid);
    } catch {
      showSnackbar(t('diveSite.failed'));
    }
  }

  const waterOptions = $derived(WATER_TYPES.map((water) => ({ value: water.id, label: waterTypeName(water.id) })));
  const waterValue = $derived(/** @type {string} */ (fieldValue(dive, 'waterType', prefs)) || dive.waterType || '');
  const computers = $derived(computerList(dive.diveComputers));
  const manual = $derived(!!dive.manual);

  const depthUnitText = $derived(prefs.length === 'ft' ? t('units.feet') : t('units.meters'));
  const temperatureUnitText = $derived(prefs.temperature === 'F' ? t('units.fahrenheit') : t('units.celsius'));

  /** Live check of a number typed in a field. @param {string} key */
  const checker = (key) => (/** @type {string} */ text) => fieldChanges(dive, key, text, prefs).ok;

  // --- Équipement: the weights, « Ce lest était ». -----------------------------------------------
  /**
   * Weights as the rows saveWeights takes, each kept to the gram (its text unchanged).
   * @param {{ grams: number, description: string }[]} list
   */
  const weightRows = (list) => list.map((w) => ({ description: w.description, text: weightText(w.grams, prefs), grams0: w.grams, text0: weightText(w.grams, prefs) }));
  /** @param {{ description: string, text: string, grams0: number, text0: string }[]} rows */
  async function saveWeights(rows) {
    const result = weightChanges(dive, rows, prefs);
    if (!result.ok) {
      showSnackbar(t('desktopDetail.invalid'));
      return false;
    }
    return result.changes ? write(result.changes) : true;
  }
  const weightsShown = $derived(weightChips(dive.weights, prefs));

  // The weights as rows on an Android phone (task 2026-11-26-403, mock-ups detail-onglets-equipement-android and detail3-android);
  // the other devices keep the chips (the iPad: iOS rows) their mock-ups draw. Every device shows the amber suggestion at the top
  // of the Lest card (task 2026-12-02-477): the weight of the latest dive of the logbook with the same suit (by its name), cylinders
  // and water, as the old editor offered it, and only on the logbook's most recent dive.
  const rowsLayout = $derived(layout.phone && !ios);
  const iosPhone = $derived(layout.phone && ios);
  /** The dive's map keeps a 5:3 ratio on a tablet (task 2026-11-27-416). */
  const tabletMap = $derived(!layout.phone && !desktopApp);
  /** @type {Map<number, import('../lib/weight-suggestion.js').WeightSource>} */
  const sourceCache = new Map();
  let sources = $state(/** @type {import('../lib/weight-suggestion.js').WeightSource[]} */ ([]));
  /** The suggestion the diver dismissed, by the dive and the rule it was for: a new suit or cylinder brings it back. */
  let dismissedFor = $state('');
  const ruleDive = $derived({ id: dive.id, suit: dive.suit ?? '', waterType: dive.waterType ?? '', cylinders: dive.cylinders.map((c) => ({ sizeMl: c.sizeMl })) });
  const ruleKey = $derived(`${dive.id}|${ruleDive.suit}|${ruleDive.waterType}|${cylinderKey(ruleDive.cylinders)}`);
  const suggestionAllowed = $derived(editable && isMostRecent(dive.id, logbook.dives));
  $effect(() => {
    if (!suggestionAllowed || tab !== 'equipment') return;
    const key = ruleKey;
    const current = untrack(() => ruleDive);
    const timer = setTimeout(async () => {
      const read = await scanWeightSources({ current, dives: untrack(() => logbook.dives), cache: sourceCache, isStale: () => key !== ruleKey });
      if (read && key === ruleKey) sources = read;
    }, 300);
    return () => clearTimeout(timer);
  });
  const suggestion = $derived(suggestionAllowed ? suggestWeight(ruleDive, sources, prefs.weight, plus, settings.weightCorrectionGrams) : null);
  const weightsNow = $derived((dive.weights ?? []).reduce((sum, w) => sum + Math.max(0, w.grams), 0));
  const suggestionShown = $derived(!!suggestion && dismissedFor !== ruleKey && showSuggestion(suggestion, weightsNow, prefs.weight)
    ? { weight: formatWeight(suggestion.grams, prefs), date: formatDate(suggestion.from.date) }
    : null);
  /** « Utiliser »: the earlier dive's weights, adjusted, replace this dive's weights. */
  function useSuggestion() {
    if (!suggestion) return;
    saveWeights(weightRows(suggestion.weights));
  }
  const feedback = $derived(feedbackOf(dive.tags));
  const feedbackOptions = $derived(FEEDBACK_CHOICES.map((value) => ({ value, label: t(`weightFeedback.${value === 'too-light' ? 'tooLight' : value === 'ok' ? 'ok' : 'tooHeavy'}`) })));
  /** @param {string} value */
  const saveFeedback = (value) => write({ tags: withFeedback(dive.tags, /** @type {import('../lib/weight-feedback.js').WeightFeedback|''} */ (value)) });

  // --- Gaz: the cylinders. ----------------------------------------------------------------------
  const cylinderRows = $derived(dive.cylinders.map((_, index) => ({ index, patch: /** @type {Record<string, string|number>} */ ({}) })));
  const USES = ['OC-gas', 'diluent', 'oxygen', 'not used'];
  const useOptions = $derived(USES.map((value) => ({ value, label: t(useKey(value, dive.divemode)) })));
  /** @param {{ index: number, patch: Record<string, string|number> }[]} rows */
  async function saveCylinders(rows) {
    const result = cylinderChanges(dive, rows);
    if (!result.ok) {
      showSnackbar(t(result.error === 'readonly' ? 'desktopDetail.readOnly' : 'desktopDetail.invalid'));
      return false;
    }
    return result.changes ? write(result.changes) : true;
  }
  /** One cylinder's field changed. @param {number} index @param {Record<string, string|number>} patch */
  const saveCylinder = (index, patch) => saveCylinders(cylinderRows.map((r) => (r.index === index ? { ...r, patch } : r)));
  const addCylinder = () => saveCylinders([...cylinderRows, { index: -1, patch: {} }]);
  /** @param {number} index */
  const removeCylinder = (index) => saveCylinders(cylinderRows.filter((r) => r.index !== index));
  /** @param {number} from @param {number} step */
  function moveCylinder(from, step) {
    const to = from + step;
    if (to < 0 || to >= cylinderRows.length) return;
    const rows = [...cylinderRows];
    [rows[from], rows[to]] = [rows[to], rows[from]];
    return saveCylinders(rows);
  }
  /** @param {{ description: string }} c */
  const typeOptions = (c) => {
    const list = cylinderTypes.map((x) => ({ value: x.name, label: cylinderTypeLabel(x.name) }));
    if (c.description && !list.some((o) => o.value === c.description)) list.unshift({ value: c.description, label: cylinderTypeLabel(c.description) });
    return list;
  };
  /** The types, then « Autre… » (a cylinder outside the table: its size and working pressure are typed). @param {{ description: string }} c */
  const typeOptionsWithOther = (c) => [...typeOptions(c), { value: OTHER_TYPE, label: t('edit.otherType') }];
  /** The cylinders where « Autre… » was just chosen, by index: they show Size and Working pressure before any size is typed. */
  let otherChosen = $state(/** @type {number[]} */ ([]));
  /** A cylinder with no type name and a size is « Autre… »: its size and working pressure are fields. @param {number} index @param {import('benthic-core').Cylinder} c */
  const isOther = (index, c) => !c.description && (c.sizeMl > 0 || otherChosen.includes(index));
  /** @param {number} index @param {import('benthic-core').Cylinder} c */
  const typeValueOf = (index, c) => (isOther(index, c) ? OTHER_TYPE : c.description);
  /** @param {number} index @param {string} text */
  function saveSize(index, text) {
    const c = dive.cylinders[index];
    const ml = sizeMlOf(text, c.workingPressureMbar, prefs);
    return Number.isNaN(ml) ? false : saveCylinder(index, { sizeMl: ml, workingPressureMbar: c.workingPressureMbar });
  }
  /** The working pressure: a size in cubic feet is kept as shown, so its volume of water follows. @param {number} index @param {string} text */
  function saveWorkingPressure(index, text) {
    const c = dive.cylinders[index];
    const wp = text.trim() ? pressureMbarOf(text, prefs) : 0;
    if (Number.isNaN(wp)) return false;
    return saveCylinder(index, { sizeMl: sizeMlOf(sizeText(c.sizeMl, c.workingPressureMbar, prefs), wp, prefs) || 0, workingPressureMbar: wp });
  }
  const sizeOk = (/** @type {string} */ text) => !Number.isNaN(sizeMlOf(text, 0, prefs));
  const workingPressureOk = (/** @type {string} */ text) => !text.trim() || !Number.isNaN(pressureMbarOf(text, prefs));
  /** @param {number} index @param {string} name */
  function chooseType(index, name) {
    if (name === OTHER_TYPE) {
      if (!otherChosen.includes(index)) otherChosen = [...otherChosen, index];
      return dive.cylinders[index].description ? saveCylinder(index, { description: '' }) : true;
    }
    otherChosen = otherChosen.filter((i) => i !== index);
    const type = cylinderTypes.find((x) => x.name === name);
    return saveCylinder(index, type ? { description: name, sizeMl: type.ml, workingPressureMbar: type.workingPressureMbar } : { description: name });
  }
  /** The mix of a cylinder: always both parts, as the phone's editor sends them. @param {number} index @param {import('benthic-core').Cylinder} c @param {{ o2?: string, he?: string }} typed */
  function saveGas(index, c, typed) {
    const o2 = typed.o2 !== undefined ? parseTyped(typed.o2) * 10 : c.o2Permille || 210;
    const he = typed.he !== undefined ? parseTyped(typed.he) * 10 : c.hePermille;
    return saveCylinder(index, { o2Permille: Math.round(o2), hePermille: Math.round(he) });
  }
  /** A percentage as typed back. @param {number} permille */
  const percentText = (permille) => String(Number((permille / 10).toFixed(1))).replace('.', ',');
  /** @param {string} text @param {number} lo @param {number} hi */
  const percentOk = (text, lo, hi) => {
    const v = parseTyped(text);
    return v >= lo && v <= hi;
  };
  /** Pressure as typed back, in the diver's unit. @param {number} mbar */
  const pressureText = (mbar) => (mbar ? String(Number((prefs.pressure === 'psi' ? mbar / 68.9476 : mbar / 1000).toFixed(0))) : '');
  /** @param {number} index @param {'startMbar'|'endMbar'} field @param {string} text */
  function savePressure(index, field, text) {
    const mbar = text.trim() ? pressureMbarOf(text, prefs) : 0;
    if (Number.isNaN(mbar)) return false;
    return saveCylinder(index, { [field]: mbar });
  }
  const pressureUnitText = $derived(prefs.pressure === 'psi' ? t('units.psi') : t('units.bar'));

  // The dive type, the tiles it shows and the one chosen (task 2026-11-24-382). The cylinders stay in the dive whatever the
  // type: a freedive shows none, and back in another type they are there again.
  const mode = $derived(knownMode(dive.divemode));
  const rebreather = $derived(mode === 'CCR' || mode === 'PSCR');
  // The short labels (Ouvert, CCR, pSCR, Apnée) on a portrait tablet and on a phone.
  // Also when the card is too narrow for the long ones (the second column of a landscape tablet).
  // An Android tablet shows one column, in the phone's order (task 2026-12-01-472), with the phone's short labels, as its
  // cards had before in both orientations; the two columns of a landscape tablet stay on iPad and in the desktop app.
  let paneWidth = $state(1000);
  const oneColumn = $derived(androidPanes && !layout.phone && !layout.desktop);
  /**
   * iPad (task 2026-12-01-470): the reading style, one centred column of iOS grouped rows under small blue section titles
   * (dive-reading.css); the choices are iOS segmented controls.
   */
  const reading = $derived(ipad());
  const columns = $derived(layout.split && !layout.desktop && !layout.portrait && !oneColumn);
  /** The two columns drawn: never in the reading style. */
  const twoColumns = $derived(columns && !reading);
  const shortTypes = $derived(layout.phone || oneColumn || (layout.split && !layout.desktop && layout.portrait && !reading) || (!layout.desktop && paneWidth < (twoColumns ? 1000 : 560)));
  const modeOptions = $derived(diveTypeOptions(shortTypes));
  /** Writes the dive's mode (the core keeps every cylinder). @param {string} value */
  async function saveMode(value) {
    // A rebreather dive gets the cylinders of Settings (diluent, oxygen, bailouts), in the same undoable step.
    const added = configuredCylinderRows(dive, value, settings, cylinderTypes);
    const result = added.length ? cylinderChanges(dive, [...cylinderRows, ...added]) : null;
    return write({ divemode: value, ...(result?.ok && result.changes ? result.changes : {}) });
  }
  const tiles = $derived(gasTiles(dive.cylinders, mode, prefs, dive));
  const cards = $derived(gasCards(dive.cylinders, prefs));
  let selectedKey = $state('');
  const activeKey = $derived(tiles.some((x) => x.key === selectedKey) ? selectedKey : (tiles[0]?.key ?? ''));
  const used = $derived(consumption(dive, prefs, reserveMbar));
  const setpoints = $derived(setpointsOf(dive.samples, dive.events));
  const setpointText = (/** @type {number|undefined} */ bar) => (bar ? `${formatNumber(bar, 1)} ${t('units.bar')}` : '—');
  /** « de 0 à 78 min », the span a cylinder was breathed, as the header's second part. @param {number} index */
  const spanText = (index) => {
    const span = cylinderSpan(dive.samples, index);
    return span ? t('desktopDetail.cylinderSpan', { from: span.fromMin, to: span.toMin }) : '';
  };
  // The edit dialogs of the tiles (tasks 2026-11-26-401, 410 and 2026-11-27-411), the only way to edit a cylinder: a
  // full-screen dialog on an Android phone, a sheet on an iPhone, a centred dialog on a tablet and on the desktop. One cylinder
  // alone, or a rebreather's two together.
  const dialogs = true;
  /** @type {{ title: string, indexes: number[], parts: { key: string, heading: string, badge?: string, oxygenOnly?: boolean, draft: import('../lib/cylinder-dialog.js').CylinderDraft }[], single: boolean }|null} */
  let editing = $state(null);
  /** @param {string} key a tile's key */
  function editTile(key) {
    const tile = tiles.find((x) => x.key === key);
    if (!tile) return;
    if (tile.kind === 'cylinder') {
      const index = tile.indexes[0];
      const c = dive.cylinders[index];
      if (c) editing = { title: t('desktopDetail.cylinderDialog.single'), indexes: [index], single: true, parts: [{ key: 'c' + index, heading: t('desktopDetail.cylinderDialog.cylinder'), draft: cylinderDraft(c, prefs) }] };
      return;
    }
    // A closed-circuit unit always shows both cylinders: one the dive lacks is an empty card, added on Save (index -1).
    // Oxygen first, as the tile and the panes name it (task 2026-11-26-403).
    const roles = tile.kind === 'ccr' ? /** @type {const} */ (['oxygen', 'diluent']) : /** @type {const} */ (['mix']);
    const parts = roles.map((role, i) => {
      const part = tile.parts.find((p) => p.role === role);
      const index = part ? tile.indexes[tile.parts.indexOf(part)] : -1;
      return { role, index, title: part?.title ?? t('desktopDetail.role.' + role) };
    }).filter(({ role, index }) => index >= 0 || role !== 'mix');
    editing = {
      title: t(tile.kind === 'pscr' ? 'desktopDetail.cylinderDialog.mix' : 'desktopDetail.cylinderDialog.rebreather'),
      indexes: parts.map((p) => p.index),
      single: false,
      parts: parts.map(({ role, index, title }) => ({
        key: index >= 0 ? 'c' + index : 'new-' + role,
        heading: title,
        badge: role === 'diluent' ? t('desktopDetail.cylinderDialog.badgeDiluent') : role === 'oxygen' ? t('desktopDetail.cylinderDialog.badgeOxygen') : undefined,
        oxygenOnly: role === 'oxygen',
        draft: index >= 0 ? cylinderDraft(dive.cylinders[index], prefs) : newPartDraft(/** @type {'diluent'|'oxygen'} */ (role), prefs),
      })),
    };
  }
  /** Saves every cylinder of the dialog at once, so one write updates the tile, the summaries and the profile's gas data. */
  async function saveEditing() {
    const current = editing;
    if (!current) return;
    const options = (/** @type {number} */ i) => ({ oxygenOnly: !!current.parts[i].oxygenOnly });
    const patches = new Map(current.indexes.filter((index) => index >= 0).map((index) => [index, draftPatch(dive.cylinders[index], current.parts[current.indexes.indexOf(index)].draft, cylinderTypes, prefs, options(current.indexes.indexOf(index)))]));
    const added = current.indexes.flatMap((index, i) => (index < 0 ? [{ index: -1, patch: draftPatch(blankCylinder(), current.parts[i].draft, cylinderTypes, prefs, options(i)) }] : []));
    if (await saveCylinders([...cylinderRows.map((r) => ({ ...r, patch: patches.get(r.index) ?? r.patch })), ...added])) editing = null;
  }
  /** « Retirer la bouteille » asks first (mock-up detail-bouteille-retirer-android): the cylinder being removed, by its index. */
  let removing = $state(-1);
  function askRemove() {
    const index = editing?.indexes[0] ?? -1;
    if (index >= 0) removing = index;
  }
  /** What the confirmation says about the cylinder: its role and gas, its type and pressures, what the profile loses. */
  const removal = $derived.by(() => {
    const c = removing >= 0 ? dive.cylinders[removing] : undefined;
    if (!c) return null;
    const card = cards[removing];
    const moments = gasChangeMoments(dive.events ?? [], removing);
    const pressures = c.startMbar > 0 || c.endMbar > 0 ? `${draftPressureText(c.startMbar, prefs) || '–'} → ${draftPressureText(c.endMbar, prefs) || '–'} ${pressureUnitText}` : '';
    return {
      gas: [t(useKey(c.use || 'OC-gas', dive.divemode)), card?.gas].filter(Boolean).join(' · '),
      line: [cylinderTypeLabel(c.description) || formatCylinderSize(c.sizeMl, c.workingPressureMbar, prefs), pressures].filter(Boolean).join(', '),
      moments,
      outcome: deletionOutcome({ protected: !!c.protected, moments }),
      // Said only of a cylinder that was not breathed: for a breathed one the profile may change in ways the dialog does not claim.
      notBreathed: !c.used,
    };
  });
  /** « Monter » and « Descendre » in a cylinder's dialog: the cylinder moves at once, the dialog follows it (what was typed stays). @param {-1|1} step */
  async function moveEditing(step) {
    const current = editing;
    const from = current?.indexes[0] ?? -1;
    if (!current || from < 0) return;
    if (await moveCylinder(from, step)) {
      selectedKey = `c${from + step}`;
      editing = { ...current, indexes: [from + step] };
    }
  }
  async function removeConfirmed() {
    const index = removing;
    removing = -1;
    if (index >= 0 && (await removeCylinder(index))) editing = null;
  }
  async function addCylinderAndSelect() {
    const at = dive.cylinders.length;
    const ok = await addCylinder();
    if (ok) selectedKey = `c${at}`;
  }
  /** The mix typed in Mélange. @param {number} index @param {string} text */
  function saveMix(index, text) {
    const mix = parseGas(text);
    return mix ? saveCylinder(index, mix) : false;
  }
  /** The pressures typed in Pression (a dive logged by hand). @param {number} index @param {string} text */
  function savePair(index, text) {
    const pair = parsePressurePair(text);
    if (!pair) return false;
    const mbar = (/** @type {number} */ v) => (v ? pressureMbarOf(String(v), prefs) : 0);
    return saveCylinder(index, { startMbar: mbar(pair.start), endMbar: mbar(pair.end) });
  }
  /** « 232 → 70 » as the Pression field holds it. @param {import('benthic-core').Cylinder} c */
  const pairText = (c) => (c.startMbar ? `${pressureText(c.startMbar)}${c.endMbar ? ` → ${pressureText(c.endMbar)}` : ''}` : '');
  const pairOk = (/** @type {string} */ text) => !text.trim() || parsePressurePair(text) !== null;
  const mixOk = (/** @type {string} */ text) => parseGas(text) !== null;

  // --- Informations: « Date et heure » (task 2026-11-24-386). The date and the entry time open the pickers; a dive of the
  // logbook keeps its Benthic id, so the equipment saved under it does not move (a dive with no id yet is re-keyed).
  /** @type {'date'|'time'|null} */
  let picking = $state(null);
  const startIso = $derived(dive.date.slice(0, 19));
  /** @param {string} next the dive's new start, `YYYY-MM-DDTHH:MM:SS` */
  async function saveDate(next) {
    if (next === startIso) return;
    const from = diveKeyOf({ date: startIso, benthicId: dive.benthicId });
    const to = diveKeyOf({ date: next, benthicId: dive.benthicId });
    if (!(await write({ date: next }))) return;
    if (isRelease && from !== to) {
      try {
        await changeInventory((inv) => inv.rekeyDive(from, to));
      } catch (e) {
        console.error('Dive date', e);
      }
    }
  }

  // --- Informations: « Voyage » (task 2026-11-26-403). The trips are the logbook's, by name; a new name makes a new trip. ---
  /** The logbook's trips, by location (the first one of each name). */
  const trips = $derived.by(() => {
    /** @type {Map<string, number>} */
    const byName = new Map();
    for (const d of logbook.dives) if (d.trip?.location && !byName.has(d.trip.location)) byName.set(d.trip.location, d.trip.id);
    return byName;
  });
  const tripName = $derived(dive.trip?.location ?? '');
  const tripOptions = $derived([{ value: '', label: t('edit.tripNone') }, ...[...trips.keys()].map((name) => ({ value: name, label: name }))]);
  /** The dive as the core has it now, after a change the dive page does not hear about (a trip is not an edit of the dive). */
  async function refreshDive() {
    logbook.edited = { id: dive.id, dive: await BenthicCore.getDive({ id: dive.id }) };
  }
  /** Puts the dive in a trip (an existing one, or a new one of that name) or takes it out (an empty name). @param {string} name */
  async function saveTrip(name) {
    const next = name.trim();
    if (next === tripName) return true;
    let steps = 0;
    try {
      if (!next) {
        if (dive.trip) {
          await tripChange({ action: 'remove', diveIds: [dive.id] });
          steps++;
        }
      } else if (trips.has(next)) {
        await tripChange({ action: 'add', tripId: /** @type {number} */ (trips.get(next)), diveIds: [dive.id] });
        steps++;
      } else {
        const created = await tripChange({ action: 'create', diveIds: [dive.id] });
        steps++;
        const tripId = created.trip?.tripId;
        if (tripId) {
          await tripChange({ action: 'location', tripId, value: next });
          steps++;
        }
      }
      await refreshDive();
      if (steps > 1) offerUndo(t('edit.saved'), undefined, 6000, steps);
      return true;
    } catch (e) {
      failure(e);
      return false;
    }
  }
  /** The sheet of the trips on a phone, and the cross that takes the dive out of its trip. */
  let tripSheet = $state(false);
  let computersSheet = $state(false);
  let computerBusy = $state(false);
  /** @type {{ model: string, serial: string, nickname: string }|null} */
  let renamingComputer = $state(null);
  // The profile's computer selector asks for the sheet (task 2026-12-21-641): the first fields of that dive open it.
  $effect(() => {
    const { count, diveId, taken } = computersSheetRequest;
    if (!count || taken === count || diveId !== dive.id) return;
    untrack(() => {
      computersSheetRequest.taken = count;
      computersSheet = true;
    });
  });

  /** Subsurface's « Move dive computer to front »: its own undoable step. @param {number} index */
  async function makeMainComputer(index) {
    if (computerBusy || index <= 0) return;
    computerBusy = true;
    await write({ mainComputer: index });
    computerBusy = false;
  }
  /** @param {string} value */
  async function pickTrip(value) {
    tripSheet = false;
    await saveTrip(value);
  }

  // --- Informations and Carte: the site card. -------------------------------------------------
  const siteRow = $derived(sites.find((x) => x.name === dive.site));
  const country = $derived(dive.siteLocation?.country || siteRow?.country || '');
  const siteNote = $derived(
    [
      [dive.siteLocation?.region, country].filter(Boolean).join(', '),
      dive.siteCoordinates ? formatCoordinates(dive.siteCoordinates.latUdeg, dive.siteCoordinates.lonUdeg) : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  /** Ctrl/⌘+E: the first editable field of the tab takes the focus (and starts its edit). */
  let root = $state(/** @type {HTMLElement|undefined} */ (undefined));

  // Tips (task 2026-12-26-680). « Touchez un champ gris »: on the first grey field of Informations; touching any grey
  // field uses the feature.
  /** @type {HTMLElement|null} */
  let greyAnchor = $state(null);
  $effect(() => {
    if (tab !== 'info' || !editable || !root) return;
    const field = /** @type {HTMLElement|null} */ (root.querySelector('.bc-desktop-pick-field--rest'));
    greyAnchor = field;
    if (!field) return;
    const timer = setTimeout(() => onScreen(field) && offerTip('greyFields', 'diveInfo'), 700);
    return () => clearTimeout(timer);
  });
  // « Kit » (task 2026-12-26-681): on the Kit card while the dive's pieces differ from its kit; saving them as a kit uses it.
  /** @type {HTMLElement|null} */
  let kitAnchor = $state(null);
  $effect(() => {
    if (tab !== 'equipment' || !editable || !root || !plus || !equipment) return;
    const title = /** @type {HTMLElement|null} */ (root.querySelector('[data-card="kit"] .bc-desktop-equipment-card--title'));
    kitAnchor = title;
    if (!title) return;
    const ready = !!kitDiff;
    const timer = setTimeout(() => onScreen(title) && offerTip('kit', 'diveEquipment', ready), 700);
    return () => clearTimeout(timer);
  });
  /** @param {Event} e */
  function greyTouched(e) {
    if (/** @type {Element} */ (e.target).closest?.('[class*="-field--rest"], .bc-desktop-kit-field')) featureUsed('greyFields');
  }
  $effect(() => {
    const focusFirst = () => /** @type {HTMLElement|null|undefined} */ (root?.querySelector('.bc-desktop-edit-field--rest'))?.focus();
    window.addEventListener('bc-detail-focus-first', focusFirst);
    return () => window.removeEventListener('bc-detail-focus-first', focusFirst);
  });
  /**
   * The Équipement tab in two columns (task 2026-12-02-478; mock-ups bureau-carnet-onglet-equipement-large and
   * tablette-plongee-equipement-large): Kit, Ordinateurs de plongée and Lest at the left, Protection thermique and Autre
   * équipement at the right. On the desktop from a dive pane of 900 px, on iPad from 900 pt too (a 13-inch iPad in
   * landscape, 924 pt beside the 442 pt list; 1000 pt until the wider list of 15 December 2026, Christian's choice); the width is the pane's (the fields' first laid-out parent: the detail's body is display: contents), followed
   * live, so dragging the table's handle switches it.
   */
  let hostWidth = $state(0);
  $effect(() => {
    let host = root?.parentElement;
    while (host && getComputedStyle(host).display === 'contents') host = host.parentElement;
    if (!host) return;
    const observer = new ResizeObserver(() => (hostWidth = host.getBoundingClientRect().width));
    observer.observe(host);
    return () => observer.disconnect();
  });
  const gearColumns = $derived(twoColumns || (layout.desktop && !reading && hostWidth >= 900) || (reading && hostWidth >= 900));
  /** Lest in the first column: with the two columns, and in the iPad's one column (its mock-ups' order). */
  const weightsFirst = $derived(gearColumns || reading);
  const wideReading = $derived(reading && gearColumns && tab === 'equipment');
  $effect(() => {
    readingWide = wideReading;
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="bc-desktop-dive-fields" bind:clientWidth={paneWidth} class:bc-desktop-dive-fields--compact={!layout.desktop} class:bc-desktop-dive-fields--cols={twoColumns} class:bc-desktop-dive-fields--reading={reading} class:bc-desktop-dive-fields--reading-wide={wideReading} bind:this={root} onclickcapture={greyTouched}>
  <!-- « Touchez un champ gris… » is a tip now (task 2026-12-26-680): on the first grey field of Informations, once. -->
  {#if tab === 'equipment' && editable && kitDiff}<TipBubble id="kit" anchor={kitAnchor} text={t(desktopApp ? 'tips.kitDesktop' : 'tips.kit')} x={8} />{/if}
  {#if tab === 'info' && editable}<TipBubble id="greyFields" anchor={greyAnchor} text={t(desktopApp ? 'tips.greyFieldsDesktop' : 'tips.greyFields')} x={layout.phone ? undefined : 72} />{/if}

  {#if tab === 'info'}
    <!--
      Informations (tasks 2026-11-23-376 and 2026-11-27-420; mock-ups android-tablette-detail-onglets-paysage, detail-onglets-android):
      a tablet in landscape has two columns as drawn (task 2026-11-27-422), Date et heure, Site, Appréciation and Étiquettes
      on the left, Personnes, Signatures and Conditions on the right. Elsewhere one column in the phone's order:
      Date et heure, Site, Personnes, Signatures, Appréciation, Étiquettes, Conditions. The mock-ups' « Plongée invalide »
      card is left out: Benthic ignores the mark (to-do 27, decided on 12 December 2026).
    -->
    {#snippet datetimeCard()}
      <DesktopEquipmentCard name="datetime" title={t('desktopDetail.card.datetime')}>
        {#snippet icon()}<Icon name="calendar" size={22} />{/snippet}
        <div class="bc-desktop-dive-fields--two-columns">
          <DesktopPickField name="date" label={t('desktopDetail.label.date')} value={formatDiveDay(dive.date)} icon="calendar" disabled={preview} onclick={() => (picking = 'date')} />
          <DesktopPickField name="time" label={t('desktopDetail.label.entryTime')} value={formatTimeOfDay(dive.date)} icon="clock" disabled={preview} onclick={() => (picking = 'time')} />
        </div>
        {#if !reading}<p class="bc-desktop-dive-fields--kit-note">{t(layout.desktop ? 'desktopDetail.dateNoteDesktop' : 'desktopDetail.dateNote')}</p>{/if}
      </DesktopEquipmentCard>
      <!-- iPad: the note under the group, as iOS writes a group's footer. -->
      {#if reading}<p class="bc-desktop-dive-fields--kit-note bc-desktop-dive-fields--footer">{t('desktopDetail.dateNote')}</p>{/if}
    {/snippet}
    {#snippet siteCard()}
      <DesktopEquipmentCard name="site" title={t('desktopDetail.card.site')}>
        {#snippet icon()}<Icon name="place" size={22} />{/snippet}
        <DesktopEditField card noLead name="site" kind="site" label={t('desktopDetail.label.site')} value={dive.site} invitation={t('desktopDetail.invitation.site')} note={siteNote} onpick={openSiteChooser} picking={siteChooser || !!siteDialog} chevron />
        <!-- « Voyage » under the site on every device (tasks 2026-11-27-421; mock-ups detail-onglets-android,
             android-tablette-detail-onglets-paysage, ios-detail-onglets, bureau-carnet-edition-sur-place): a grey field that opens
             the trips' choice, its × taking the dive out of its trip. Empty, it reads « Aucun », on the desktop « Ajouter à un voyage ». -->
        {@const tripEmpty = t(layout.desktop ? 'desktopDetail.addToTripShort' : 'edit.tripNone')}
        <div class="bc-desktop-dive-fields--trip" data-field="trip">
          <span class="bc-desktop-dive-fields--trip-label">{t('desktopDetail.label.trip')}</span>
          <div class="bc-desktop-dive-fields--trip-row">
            <button type="button" class="bc-desktop-dive-fields--trip-field" aria-haspopup="dialog" aria-label="{t('desktopDetail.label.trip')} : {tripName || tripEmpty}" disabled={preview} onclick={() => (tripSheet = true)}>
              <span class="bc-desktop-dive-fields--trip-name" class:bc-desktop-dive-fields--trip-empty={!tripName} class:bc-desktop-dive-fields--trip-has={!!tripName}>{tripName || tripEmpty}</span>
              <Icon name={reading ? 'chevron' : 'expand'} size={reading ? 20 : 24} />
            </button>
            {#if tripName}<button type="button" class="bc-desktop-dive-fields--trip-clear" aria-label={t('edit.tripClear')} onclick={() => saveTrip('')}><Icon name="close" size={20} /></button>{/if}
          </div>
        </div>
      </DesktopEquipmentCard>
    {/snippet}
    {#snippet peopleCard()}
      <DesktopEquipmentCard name="people" title={t('desktopDetail.card.people')}>
        {#snippet icon()}<Icon name="people" size={22} />{/snippet}
        <DesktopChipsField name="guides" label={t('desktopDetail.label.guideOfDive')} value={dive.guides} known={known.guide} newLabel={t('desktopDetail.newGuide')} onsave={(v) => save('guides', v)} />
        <DesktopChipsField name="buddies" label={t('desktopDetail.label.buddies')} value={dive.buddies} known={known.buddy} newLabel={t('desktopDetail.newBuddy')} onsave={(v) => save('buddies', v)} />
      </DesktopEquipmentCard>
    {/snippet}
    {#snippet signaturesCard()}
      {#if !preview && benthicPlusSubscriber()}
        <DiveSignatures {dive} {onsign} />
      {/if}
    {/snippet}
    {#snippet ratingCard()}
      <DesktopEquipmentCard name="rating" title={t('desktopDetail.card.rating')}>
        {#snippet icon()}<Icon name="star" size={22} />{/snippet}
        <DesktopStarsRow inline={!layout.desktop} name="rating" label={t('desktopDetail.label.note')} value={dive.rating} onsave={(v) => save('rating', v)} />
      </DesktopEquipmentCard>
    {/snippet}
    {#snippet conditionsCard()}
      <!-- Conditions (task 2026-11-27-422): Type d'eau | Pression en surface, Air | Eau, all four edited in place; CNS | OTU,
           computed, read-only in an outline. A dive logged by hand also edits its depth and duration here. The five-star
           conditions follow (task 2026-11-27-420). -->
      <DesktopEquipmentCard name="conditions" title={t('desktopDetail.card.conditions')}>
        {#snippet icon()}<Icon name="waves" size={22} />{/snippet}
        <div class="bc-desktop-dive-fields--two-columns">
          <DesktopEditField stacked tall name="waterType" kind="choice" openChoiceOnClick label={t('desktopDetail.label.waterType')} value={waterValue} invitation={t('edit.notSet')} options={waterOptions} onsave={(v) => save('waterType', String(v))} />
          <DesktopEditField stacked tall name="surfacePressure" kind="text" label={t('desktopDetail.label.surfacePressure')} value={fieldValue(dive, 'surfacePressure', prefs)} unit="mbar" invitation={t('desktopDetail.invitation.surfacePressure')} valid={checker('surfacePressure')} onsave={(v) => save('surfacePressure', v)} />
          <DesktopEditField stacked tall name="airTemp" kind="text" label={t('desktopDetail.label.airTemp')} value={fieldValue(dive, 'airTemp', prefs)} unit={temperatureUnitText} invitation={t('desktopDetail.invitation.airTemp')} valid={checker('airTemp')} onsave={(v) => save('airTemp', v)} />
          <DesktopEditField stacked tall name="waterTemp" kind="text" label={t('desktopDetail.label.waterTemp')} value={fieldValue(dive, 'waterTemp', prefs)} unit={temperatureUnitText} invitation={t('desktopDetail.invitation.waterTemp')} valid={checker('waterTemp')} onsave={(v) => save('waterTemp', v)} />
          {#if manual}
            <DesktopEditField stacked tall name="maxDepth" kind="text" label={t('desktopDetail.label.maxDepth')} value={fieldValue(dive, 'maxDepth', prefs)} unit={depthUnitText} invitation={t('desktopDetail.invitation.maxDepth')} valid={checker('maxDepth')} onsave={(v) => save('maxDepth', v)} />
            <DesktopEditField stacked tall name="duration" kind="text" label={t('desktopDetail.label.duration')} value={fieldValue(dive, 'duration', prefs)} unit={t('units.minutes')} invitation={t('desktopDetail.invitation.duration')} valid={checker('duration')} onsave={(v) => save('duration', v)} />
          {/if}
          <DesktopEditField stacked boxed outlined kind="text" readonly label={t('desktopDetail.label.cns')} value={dive.cns > 0 ? `${formatNumber(dive.cns, 0)} %` : '—'} leading={reading && dive.cns > 0 ? cnsBar : undefined} />
          <DesktopEditField stacked boxed outlined kind="text" readonly label={t('desktopDetail.label.otu')} value={dive.otu > 0 ? formatNumber(dive.otu, 0) : '—'} />
        </div>
        <!-- The five conditions (task 2026-11-27-420): every one with the Settings switch, else only those already filled in
             (for example by Subsurface desktop); under CNS and OTU (task 2026-11-27-422). -->
        {#each starConditions as key (key)}
          <DesktopStarsRow inline={!layout.desktop} wideLabel name={key} label={t(`detail.conditionNames.${key}`)} value={fieldValue(dive, key, prefs)} onsave={(v) => save(key, v)} />
        {/each}
      </DesktopEquipmentCard>
    {/snippet}
    <!-- iPad: the CNS as a bar before its value (tablette-plongee-lecture-page). -->
    {#snippet cnsBar()}<span class="bc-desktop-dive-fields--cns-bar" aria-hidden="true"><span style:width="{Math.min(100, dive.cns)}%"></span></span>{/snippet}
    {#snippet tagsCard()}
      <DesktopEquipmentCard name="tags" title={t('desktopDetail.card.tags')}>
        {#snippet icon()}<Icon name="tag" size={22} />{/snippet}
        <DesktopChipsField name="tags" variant="tag" showLabel={false} label={t('desktopDetail.label.tags')} value={/** @type {string[]} */ (fieldValue(dive, 'tags', prefs))} known={known.tag} newLabel={t('desktopDetail.newTag')} onsave={(v) => save('tags', v)} />
      </DesktopEquipmentCard>
    {/snippet}
    <!-- iPad (tablette-plongee-lecture-page): the rating and the tags in one section (no « Plongée invalide » row, to-do 27). -->
    {#snippet readingRatingTagsCard()}
      <DesktopEquipmentCard name="rating-tags" title={t('desktopDetail.reading.ratingTags')}>
        {#snippet icon()}<Icon name="star" size={22} />{/snippet}
        <DesktopStarsRow inline name="rating" label={t('desktopDetail.label.note')} value={dive.rating} onsave={(v) => save('rating', v)} />
        <DesktopChipsField name="tag-list" variant="tag" showLabel={false} label={t('desktopDetail.label.tags')} value={/** @type {string[]} */ (fieldValue(dive, 'tags', prefs))} known={known.tag} newLabel={t('desktopDetail.newTag')} onsave={(v) => save('tags', v)} />
      </DesktopEquipmentCard>
    {/snippet}
    {#if reading}
      <!-- iPad (tablette-plongee-lecture-page): Date et heure, Site, Personnes, Conditions, the rating and the tags in one
           section, then Signatures. -->
      <div class="bc-desktop-dive-fields--info bc-desktop-dive-fields--equipment">
        {@render datetimeCard()}
        {@render siteCard()}
        {@render peopleCard()}
        {@render conditionsCard()}
        {@render readingRatingTagsCard()}
        {@render signaturesCard()}
      </div>
    {:else}
    {#if columns}
      <div class="bc-desktop-dive-fields--info bc-desktop-dive-fields--info-columns">
        <div class="bc-desktop-dive-fields--info-column">
          {@render datetimeCard()}
          {@render siteCard()}
          {@render ratingCard()}
          {@render tagsCard()}
        </div>
        <div class="bc-desktop-dive-fields--info-column">
          {@render peopleCard()}
          {@render signaturesCard()}
          {@render conditionsCard()}
        </div>
      </div>
    {:else}
      <div class="bc-desktop-dive-fields--equipment bc-desktop-dive-fields--info">
        {@render datetimeCard()}
        {@render siteCard()}
        {@render peopleCard()}
        {@render signaturesCard()}
        {@render ratingCard()}
        {@render tagsCard()}
        {@render conditionsCard()}
      </div>
    {/if}
    {/if}
  {:else if tab === 'equipment'}
    <!-- Équipement (task 2026-11-23-366): one card per section. Two columns on a wide pane (task 2026-12-02-478): the first
         group at the left, the other two at the right; in one column the groups only hold their cards (display: contents). -->
    <div class="bc-desktop-dive-fields--equipment bc-desktop-dive-fields--gear" class:bc-desktop-dive-fields--gear-columns={gearColumns}>
      <div class="bc-desktop-dive-fields--gear-start">
      {#if plus && equipment}
        <!-- Kit (Benthic+, task 2026-11-24-382): a grey field that opens the kit menu; the fields below stay editable. -->
        <DesktopEquipmentCard name="kit" title={t('desktopDetail.label.kit')}>
          {#snippet icon()}<Icon name="briefcase" size={22} />{/snippet}
          <DesktopKitField
            label={t('desktopDetail.label.kit')}
            name={appliedKit?.name ?? ''}
            pieces={appliedKit ? t('desktopDetail.kitPieces', { n: appliedKit.gearIds.length }) : ''}
            value={equipment.kitId}
            options={kitOptions}
            invitation={t('desktopDetail.invitation.kit')}
            onselect={chooseKit}
          />
          {#if kitActions && reading}
            <!-- iPad (ipad-kit-enregistrer): two blue rows in the Kit list, the note as the list's footer. -->
            <div class="bc-desktop-dive-fields--kit-rows" role="list">
              <div role="listitem"><button type="button" class="bc-desktop-dive-fields--kit-row" disabled={!kitDiff} onclick={updateKit}>{t('desktopDetail.kitSave.updateLong')}</button></div>
              <div role="listitem"><button type="button" class="bc-desktop-dive-fields--kit-row" disabled={!divePiecesNow.length} onclick={askKitName}>{t('desktopDetail.kitSave.createLong')}</button></div>
            </div>
          {:else if kitActions}
            {#if kitDiff}
              {#if layout.desktop}<p class="bc-desktop-dive-fields--kit-note">{t('desktopDetail.kitFilled')}</p>{/if}
              <p class="bc-desktop-dive-fields--kit-note">{t('desktopDetail.kitSave.differs', { n: kitDiff.dive, kit: kitDiff.kit })}</p>
            {:else}
              <p class="bc-desktop-dive-fields--kit-note">{appliedKit ? t('desktopDetail.kitFilled') : t('desktopDetail.kitNote')}</p>
            {/if}
            <div class="bc-desktop-dive-fields--kit-actions">
              <button type="button" class="bc-desktop-dive-fields--text-button" disabled={!kitDiff} onclick={updateKit}
                ><svg class="bc-desktop-dive-fields--kit-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"></path></svg>{t('desktopDetail.kitSave.update')}</button
              >
              <button type="button" class="bc-desktop-dive-fields--text-button" disabled={!divePiecesNow.length} onclick={askKitName}><Icon name="plus" size={18} />{t('desktopDetail.kitSave.create')}</button>
            </div>
          {:else}
            <p class="bc-desktop-dive-fields--kit-note">{appliedKit ? t('desktopDetail.kitFilled') : t('desktopDetail.kitNote')}</p>
          {/if}
        </DesktopEquipmentCard>
        {#if kitDiff && reading}<p class="bc-desktop-dive-fields--kit-note bc-desktop-dive-fields--footer">{t('desktopDetail.kitSave.differs', { n: kitDiff.dive, kit: kitDiff.kit })}</p>{/if}
      {/if}

      {#if !layout.phone}{@render computersCard()}{/if}
      {#if weightsFirst}{@render weightsCard()}{/if}
      </div>

      <div class="bc-desktop-dive-fields--gear-end">

      <DesktopEquipmentCard name="protection" title={t('desktopDetail.section.protection')}>
        {#snippet icon()}{#if layout.phone}<Icon name="thermalSuit" size={22} />{:else}<GearIcon type="suit" size={22} />{/if}{/snippet}
        <!-- Task 2026-12-02-476: at most one suit, the dive's Subsurface `suit` text, as one row with a ✕, « + Ajouter » only while
             there is none; any number of undergarments for a subscriber (Benthic's own record of what the dive used), each a row
             with a ✕, « + Ajouter » always. iPhone and iPad (Christian, 2 December 2026): iOS rows with a red ⊖ and « Ajouter … » as
             the last row. -->
        <div class="bc-desktop-dive-fields--worn">
          <DiveWornRows
            name="suit"
            label={t('desktopDetail.label.suit')}
            items={suitItems}
            ios={reading || ios}
            addLabel={t('desktopDetail.addSuitRow')}
            onadd={editable && !suitItems.length ? openSuitSheet : undefined}
            onremove={editable ? () => saveSuit('') : undefined}
          />
          {#if plus && equipment}
            <DiveWornRows
              name="undersuits"
              label={t('desktopDetail.label.undersuits')}
              items={undersuitItems}
              ios={reading || ios}
              addLabel={t('desktopDetail.addUndersuitRow')}
              onadd={editable && !gear.readOnly ? () => (undersuitSheet = true) : undefined}
              onremove={editable && !gear.readOnly ? (id) => saveEquipment(removeUndersuit(equipment, id)) : undefined}
            />
          {/if}
        </div>
      </DesktopEquipmentCard>
      {#if !weightsFirst}{@render weightsCard()}{/if}
      <!-- Phones (detail3-android-equipement, detail3-ios-equipement): Ordinateurs de plongée after Lest. -->
      {#if layout.phone}{@render computersCard()}{/if}
      </div>

      {#snippet computersCard()}
      <DesktopEquipmentCard name="computers" title={t('desktopDetail.section.computers')}>
        {#snippet icon()}<Icon name="diveComputer" size={22} />{/snippet}
        {#snippet noComputerPhoto()}{/snippet}
        {#each dive.diveComputers ?? [] as dc, i (i)}
          <!-- A tap opens « Ordinateurs de cette plongée »: the main computer and the names (Christian, 27 November 2026). -->
          <button type="button" class="bc-desktop-dive-fields--computer" data-field="computer" aria-haspopup="dialog" disabled={preview} onclick={() => (computersSheet = true)}>
            <span class="bc-desktop-dive-fields--computer-tile" aria-hidden="true">{#if dc.model}<DcTile model={dc.model} size={48} radius={10} photo={ownComputerPhoto(dc.model, dc.serial)} fallback={dive.diveComputers?.length === 1 ? noComputerPhoto : undefined} />{/if}</span>
            <span class="bc-desktop-dive-fields--computer-text">
              <span class="bc-desktop-dive-fields--computer-name">{dc.nickname || dc.model}</span>
              <span class="bc-desktop-dive-fields--computer-role">{[computerRole(i), dc.serial ? t('desktopDetail.serial', { serial: dc.serial }) : ''].filter(Boolean).join(' · ')}</span>
            </span>
            <span class="bc-desktop-dive-fields--computer-chevron" aria-hidden="true"><Icon name="chevron" size={22} /></span>
          </button>
          <!-- What this computer stored, read-only (task 2026-12-20-634): a collapsed row under it, none without pairs. -->
          <DcDataRow computer={dc} />
        {/each}
        <!-- Computers join a dive when it is downloaded: nothing to type here. -->
        <button type="button" class="bc-desktop-dive-fields--text-button bc-desktop-dive-fields--add-computer" data-field="computer-add" disabled title={t('desktopDetail.addComputer')}>{t(computers.length ? 'desktopDetail.addSecondComputer' : 'desktopDetail.addFirstComputer')}</button>
      </DesktopEquipmentCard>
      {/snippet}

      <!-- Lest: at the left in two columns and on iPad, after Protection thermique in the desktop's one column. -->
      {#snippet weightsCard()}
      <DesktopEquipmentCard name="weights" title={t('desktopDetail.label.weights')}>
        {#snippet icon()}{#if layout.phone}<Icon name="weightBag" size={22} />{:else}<GearIcon type="weights" size={22} />{/if}{/snippet}
        {#snippet action()}
          {#if weightsShown.total && !reading}<span class="bc-desktop-dive-fields--total">{t('desktopDetail.weightTotal')}<strong>{weightsShown.total}</strong></span>{/if}
        {/snippet}
        <div data-field="weights">
          {#if rowsLayout}
            <DiveWeightRows weights={dive.weights ?? []} previous={previousWeights} {prefs} suggestion={suggestionShown} onuse={useSuggestion} ondismiss={() => (dismissedFor = ruleKey)} onsave={(rows) => saveWeights(rows)} />
          {:else}
            <DesktopWeights rows={reading} weights={dive.weights ?? []} previous={previousWeights} {prefs} label={t('desktopDetail.label.weights')} suggestion={suggestionShown} onuse={useSuggestion} ondismiss={() => (dismissedFor = ruleKey)} onsave={(rows) => saveWeights(rows)} />
          {/if}
        </div>
        {#if plus}
          <div class="bc-desktop-dive-fields--feedback">
            <span class="bc-desktop-dive-fields--feedback-label" id="bc-df-feedback">{t('weightFeedback.title')}</span>
            <!-- iPhone (detail3-ios-equipement, task 2026-12-25-674): outlined segments, no check; elsewhere the rail. -->
            <div class="bc-desktop-dive-fields--feedback-group" class:bc-desktop-dive-fields--feedback-outlined={iosPhone}>
              <ButtonGroup options={feedbackOptions} value={feedback} onchange={(v) => saveFeedback(v)} ariaLabelledby="bc-df-feedback" clearable look={reading ? '' : iosPhone ? 'block' : 'rail'} />
            </div>
          </div>
        {/if}
      </DesktopEquipmentCard>
      {/snippet}

      <div class="bc-desktop-dive-fields--gear-end">
      {#if plus && equipment}
        <DesktopEquipmentCard name="other-gear" title={t('desktopDetail.section.otherGear')}>
          {#snippet icon()}{#if layout.phone}<Icon name="gearPack" size={22} />{:else}<GearIcon type="bcd" size={22} />{/if}{/snippet}
          {#snippet action()}
            <button type="button" class="bc-desktop-dive-fields--text-button" onclick={() => (addingGear = true)}><Icon name="plus" size={18} />{t('desktopDetail.add')}</button>
          {/snippet}
          <DesktopOtherGear items={otherItems} onremove={removeGear} />
        </DesktopEquipmentCard>
        <AddEquipmentSheet opened={addingGear} {equipment} onclose={() => (addingGear = false)} onadd={(next) => saveEquipment(next)} />
        {#if namingKit && equipment}
          <KitNameDialog name={offeredKitName()} count={divePiecesNow.length} taken={gear.kits.map((k) => k.name)} oncancel={() => (namingKit = false)} onsave={createKit} />
        {/if}
      {/if}
      </div>
    </div>
  {:else if tab === 'gas'}
    <!-- Gaz (task 2026-11-24-382; mock-ups bureau-carnet-onglet-gaz and its CCR, pSCR and apnée variants): the dive type, then the cards of that type. -->
    <div class="bc-desktop-dive-fields--equipment bc-desktop-dive-fields--gas">
      <!-- The dive type and the cylinders; the rest beside them on a tablet in landscape (a wider first column, 27 November 2026). -->
      <div class="bc-desktop-dive-fields--gas-main">
      {#if layout.phone}
        <!-- Phones (detail3-android-gaz, detail3-ios-gaz): the dive type and the cylinders in cards with their icon and title. -->
        <DesktopEquipmentCard name="divemode" title={t('desktopDetail.diveType.title')}>
          {#snippet icon()}<Icon name="tune" size={22} />{/snippet}
          <div data-field="divemode">
            <DesktopSegments block options={modeOptions} value={mode} onchange={saveMode} ariaLabel={t('desktopDetail.diveType.title')} />
          </div>
        </DesktopEquipmentCard>
      {:else}
      <section class="bc-desktop-dive-fields--card bc-desktop-dive-fields--type" aria-label={t('desktopDetail.diveType.title')}>
        <h3 class="bc-desktop-dive-fields--card-title">{#if reading}<Icon name="sync" size={14} />{/if}{t('desktopDetail.diveType.title')}</h3>
        <div data-field="divemode">
          <DesktopSegments block segmented={reading} options={modeOptions} value={mode} onchange={saveMode} ariaLabel={t('desktopDetail.diveType.title')} />
        </div>
      </section>
      {/if}

      {#if mode === 'Freedive'}
        <section class="bc-desktop-dive-fields--card bc-desktop-dive-fields--no-gas" data-field="no-gas">
          <h3 class="bc-desktop-dive-fields--card-title">{t('desktopDetail.noGas.title')}</h3>
          <p class="bc-desktop-dive-fields--no-gas-text">{t('desktopDetail.noGas.text')}</p>
        </section>
      {:else}
        {#if reading}<h3 class="bc-desktop-dive-fields--card-title bc-desktop-dive-fields--reading-title"><GearIcon type="cylinder" size={14} />{t('desktopDetail.reading.cylinders')}</h3>{/if}
        {#if layout.phone}
          <DesktopEquipmentCard name="cylinders" title={t('desktopDetail.reading.cylinders')}>
            {#snippet icon()}<GearIcon type="cylinder" size={22} />{/snippet}
            <DesktopGasCards {tiles} selected={activeKey} onselect={(key) => (selectedKey = key)} onadd={addCylinderAndSelect} editable={dialogs} chevron onedit={editTile} litres={layout.desktop} />
          </DesktopEquipmentCard>
        {:else}
        <div class="bc-desktop-dive-fields--card">
          <DesktopGasCards {tiles} selected={activeKey} onselect={(key) => (selectedKey = key)} onadd={addCylinderAndSelect} editable={dialogs} chevron onedit={editTile} litres={layout.desktop} />
        </div>
        {/if}
        <!-- The cylinders are edited in their dialogs only (task 2026-11-27-411): no fields under the tiles. -->
      {/if}
      </div>
      <div class="bc-desktop-dive-fields--gas-side">
      {#if mode !== 'Freedive'}
        {#if mode === 'OC'}
          <DesktopConsumption data={used} />
        {:else if mode === 'CCR'}
          <DesktopEquipmentCard name="rebreather" title={t('desktopDetail.rebreatherCard.title')}>
            <!-- Phones: the cylinder, as the mock-ups draw it (the sliders are the dive type's there). -->
            {#snippet icon()}{#if layout.phone}<GearIcon type="cylinder" size={22} />{:else}<Icon name="tune" size={22} />{/if}{/snippet}
            <div class="bc-desktop-dive-fields--two-columns">
              <DesktopEditField stacked kind="text" readonly name="setpoint-low" label={t('desktopDetail.rebreatherCard.low')} value={setpointText(setpoints?.low)} />
              <DesktopEditField stacked kind="text" readonly name="setpoint-high" label={t('desktopDetail.rebreatherCard.high')} value={setpointText(setpoints?.high)} />
            </div>
          </DesktopEquipmentCard>
        {/if}
      {/if}
      </div>
    </div>
  {:else if tab === 'notes'}
    <!-- Notes (task 2026-11-23-376): the notes; the rating and the tags are in the Informations tab's cards. -->
    {#if reading}
      <!-- iPad: the notes under their section title (tablette-plongee-notes). -->
      <div class="bc-desktop-dive-fields--equipment">
        <DesktopEquipmentCard name="notes" title={t('desktopDetail.label.notes')}>
          {#snippet icon()}<Icon name="document" size={22} />{/snippet}
          <DesktopEditField name="notes" kind="multiline" label={t('desktopDetail.label.notes')} value={dive.notes} invitation={t('desktopDetail.invitation.notes')} onsave={(v) => save('notes', v)} />
        </DesktopEquipmentCard>
        <p class="bc-desktop-dive-fields--kit-note bc-desktop-dive-fields--notes-help">{t('desktopDetail.reading.notesHelp')}</p>
      </div>
    {:else if layout.phone}
      <!-- Phones (detail3-android-notes, detail3-ios-notes; task 2026-12-25-674): a « Notes » card, the keyboard line inside it. -->
      <DesktopEquipmentCard name="notes" title={t('desktopDetail.label.notes')}>
        {#snippet icon()}<Icon name="document" size={22} />{/snippet}
        <div class="bc-desktop-dive-fields--phone-notes">
          <DesktopEditField card noLead name="notes" kind="multiline" label={t('desktopDetail.label.notes')} value={dive.notes} invitation={t('desktopDetail.invitation.notes')} onsave={(v) => save('notes', v)} />
        </div>
        <p class="bc-desktop-dive-fields--kit-note">{t('detail.notesKeyboardHelp')}</p>
      </DesktopEquipmentCard>
    {:else}
    <DesktopEditField name="notes" kind="multiline" label={t('desktopDetail.label.notes')} value={dive.notes} invitation={t('desktopDetail.invitation.notes')} onsave={(v) => save('notes', v)} />
    {/if}
  {:else if tab === 'map'}
    <!-- Carte (mock-ups bureau-carnet-onglet-carte, android-tablette-detail-onglet-carte-paysage, detail-onglets-android; tasks 2026-11-27-415
         and 416). Phone and tablet: one white card with its « Carte » header, the map (220 px on a phone, 5:3 on a tablet), Site and
         Coordonnées with their labels above (side by side on a tablet, one under the other on a phone: task 2026-12-07-540), then
         « Ouvrir dans Maps ». Desktop: the map 300 px high, then the fields in rows. -->
    <!-- « Copier les coordonnées » (task 2026-11-27-418): copies them as shown, in the Settings' format; never opens the field. -->
    {#snippet copyButton()}
      <button type="button" class="bc-desktop-dive-fields--copy" aria-label={t('desktopDetail.copyCoordinates')} title={t('desktopDetail.copyCoordinates')} onclick={copyCoordinates}><Icon name="copy" size={20} /></button>
    {/snippet}
    {#snippet mapLink()}
      {#if dive.siteCoordinates}
        {@const { latUdeg, lonUdeg } = dive.siteCoordinates}
        <!-- « Ouvrir dans Maps »: the device's maps app on a phone or tablet, the browser on the desktop. -->
        <a
          class="bc-desktop-dive-fields--maps-link external" class:bc-desktop-dive-fields--maps-link-phone={layout.phone}
          href={desktopApp ? webMapUrl(latUdeg, lonUdeg) : mapsLink(latUdeg, lonUdeg, dive.site ?? '')}
          target={desktopApp ? '_blank' : undefined}
          rel={desktopApp ? 'noopener' : undefined}
          onclick={ios && !desktopApp ? (e) => (e.preventDefault(), openInMapsApp(latUdeg, lonUdeg, dive.site ?? '')) : undefined}
        >
          <!-- Phones: the icon before the text (detail3-android-carte, detail3-ios-carte); after it elsewhere (task 471). -->
          {#if layout.phone}<ExternalMark size={18} />{/if}{t(ios ? 'sites.openInPlans' : 'desktopDetail.openInMaps')}{#if !layout.phone}<ExternalMark size={18} />{/if}
        </a>
      {/if}
    {/snippet}
    {#if desktopApp}
      {#if dive.siteCoordinates}
        <div class="bc-desktop-dive-fields--map">
          <SiteMap pin={dive.siteCoordinates} height="300px" roundButton />
        </div>
      {:else}
        <p class="bc-desktop-dive-fields--no-map">{t('desktop.noMap')}</p>
      {/if}
      <DesktopEditField chevron name="site" kind="site" label={t('desktopDetail.label.site')} value={dive.site} invitation={t('desktopDetail.invitation.site')} note={country} onpick={openSiteChooser} picking={siteChooser || !!siteDialog} />
      {#if dive.siteCoordinates}
        <DesktopEditField kind="text" readonly label={t('desktopDetail.label.coordinates')} value={formatCoordinates(dive.siteCoordinates.latUdeg, dive.siteCoordinates.lonUdeg)} trailing={copyButton} />
      {/if}
      {@render mapLink()}
    {:else if reading}
      <div class="bc-desktop-dive-fields--equipment">
      <!-- iPad (task 2026-12-01-470, tablette-plongee-carte): the map alone in its rounded group, centred on the site's pin, then
           « Emplacement »: Site, Coordonnées and « Ouvrir dans Plans » as rows. -->
      <DesktopEquipmentCard name="map" title={t('desktopDetail.card.map')}>
        {#snippet icon()}<Icon name="place" size={22} />{/snippet}
        {#if dive.siteCoordinates}
          <div class="bc-desktop-dive-fields--map bc-desktop-dive-fields--map-card bc-desktop-dive-fields--map-tablet">
            <SiteMap pin={dive.siteCoordinates} height="300px" ratio={5 / 3} roundButton />
          </div>
        {:else}
          <p class="bc-desktop-dive-fields--no-map">{t('desktop.noMap')}</p>
        {/if}
      </DesktopEquipmentCard>
      <DesktopEquipmentCard name="location" title={t('desktopDetail.reading.location')}>
        {#snippet icon()}<Icon name="place" size={22} />{/snippet}
        <DesktopEditField chevron name="site" kind="site" label={t('desktopDetail.label.site')} value={dive.site} invitation={t('desktopDetail.invitation.site')} onpick={openSiteChooser} picking={siteChooser || !!siteDialog} />
        {#if dive.siteCoordinates}
          <DesktopEditField kind="text" readonly label={t('desktopDetail.label.coordinates')} value={formatCoordinates(dive.siteCoordinates.latUdeg, dive.siteCoordinates.lonUdeg)} trailing={copyButton} />
        {/if}
        {@render mapLink()}
      </DesktopEquipmentCard>
      </div>
    {:else}
      <DesktopEquipmentCard name="map" title={t('desktopDetail.card.map')}>
        {#snippet icon()}<Icon name="map" size={22} />{/snippet}
        {#if dive.siteCoordinates}
          <div class="bc-desktop-dive-fields--map bc-desktop-dive-fields--map-card" class:bc-desktop-dive-fields--map-phone={layout.phone} class:bc-desktop-dive-fields--map-tablet={tabletMap}>
            <SiteMap pin={dive.siteCoordinates} height={layout.phone ? '380px' : '300px'} ratio={tabletMap ? 5 / 3 : 0} roundButton />
          </div>
        {:else}
          <p class="bc-desktop-dive-fields--no-map">{t('desktop.noMap')}</p>
        {/if}
        <div class="bc-desktop-dive-fields--map-fields" class:bc-desktop-dive-fields--map-fields-phone={layout.phone}>
          <DesktopEditField stacked tall chevron name="site" kind="site" label={t('desktopDetail.label.site')} value={dive.site} invitation={t('desktopDetail.invitation.site')} note={country} onpick={openSiteChooser} picking={siteChooser || !!siteDialog} />
          {#if dive.siteCoordinates}
            <DesktopEditField stacked boxed kind="text" readonly label={t('desktopDetail.label.coordinates')} value={formatCoordinates(dive.siteCoordinates.latUdeg, dive.siteCoordinates.lonUdeg)} trailing={copyButton} />
          {/if}
        </div>
        {@render mapLink()}
      </DesktopEquipmentCard>
    {/if}
  {/if}
</div>

{#if editing}
  <CylinderEditDialog
    title={editing.title}
    bind:parts={editing.parts}
    typeOptions={(draft) => typeOptions({ description: draft.description })}
    roles={editing.single ? useOptions : undefined}
    {prefs}
    types={cylinderTypes}
    footnote={editing.single ? '' : t('desktopDetail.cylinderDialog.footnote')}
    onsave={saveEditing}
    onclose={() => (editing = null)}
    onremove={editing.single ? askRemove : undefined}
    onmove={editing.single && layout.phone ? moveEditing : undefined}
    desktop={!layout.phone}
    canMove={{ up: (editing.indexes[0] ?? 0) > 0, down: (editing.indexes[0] ?? 0) < dive.cylinders.length - 1 }}
    mod={{ surfaceMbar: dive.surfacePressureMbar || 1013, salinity: dive.userSalinity || 10300 }}
  />
{/if}

{#if removal}
  <CylinderDeleteDialog
    n={removing + 1}
    title={t('desktopDetail.removeCylinderTitle')}
    confirmLabel={t('desktopDetail.removeCylinderConfirm')}
    plain={removal.notBreathed ? t('desktopDetail.removeCylinderPlain') : ''}
    icon={false}
    gas={removal.gas}
    line={removal.line}
    ratio={0}
    outcome={removal.outcome}
    moments={removal.moments}
    oncancel={() => (removing = -1)}
    onconfirm={removeConfirmed}
  />
{/if}

{#if suitSheet}
  <DetailSheet title={t('desktopDetail.label.suit')} options={suitOptions} value={dive.suit ?? ''} search newLabel={t('desktopDetail.newSuit')} onselect={pickSuit} onclose={() => (suitSheet = false)} />
{/if}
{#if undersuitSheet}
  <DetailSheet title={t('desktopDetail.label.undersuit')} options={undersuitOptions} value="" onselect={pickUndersuit} onclose={() => (undersuitSheet = false)} />
{/if}

{#if tripSheet}
  <DetailSheet title={t('desktopDetail.label.trip')} options={tripOptions} value={tripName} search newLabel={t('desktopDetail.newTrip')} onselect={pickTrip} onclose={() => (tripSheet = false)} />
{/if}

<ComputersSheet
  opened={computersSheet}
  title={dive.site || t('desktop.noSite')}
  date={dive.date}
  computers={dive.diveComputers ?? []}
  busy={computerBusy}
  onclose={() => (computersSheet = false)}
  onmain={makeMainComputer}
  onrename={(c) => (renamingComputer = /** @type {any} */ (dive.diveComputers ?? []).find((/** @type {any} */ d) => d.model === c.model && d.serial === c.serial) ?? null)}
/>

{#if renamingComputer}
  <RenameComputerDialog
    computer={renamingComputer}
    oncancel={() => (renamingComputer = null)}
    ondone={async () => {
      renamingComputer = null;
      // The dive's computers, read again under their new name.
      try {
        logbook.edited = { id: dive.id, dive: await BenthicCore.getDive({ id: dive.id }) };
      } catch (e) {
        console.error('Reading the computers again', e);
      }
    }}
  />
{/if}

{#if siteChooser}
  <DiveSiteChooser {sites} current={currentSite} position={divePosition} onchoose={chooseSite} onchoosebase={chooseBase} onnone={() => linkSite(0)} onnew={newSiteFromDive} onclose={() => (siteChooser = false)} />
{/if}

{#if siteDialog}
  <DiveSiteNewDialog {sites} name={siteDialog.name} at={divePosition} number={dive.number} ondone={siteDialogDone} oncancel={() => (siteDialog = null)} />
{/if}

{#if picking}
  <DiveDateTimeDialogs date={startIso} kind={picking} onconfirm={saveDate} onclose={() => (picking = null)} />
{/if}


<style>
  @layer bc.components {
    .bc-desktop-dive-fields {
      display: flex;
      flex-direction: column;
      margin: 0 24px 24px;
    }

    /* On a tablet and a phone the cards run closer to the screen's edges. */
    .bc-desktop-dive-fields--compact {
      margin: 0 16px 16px;
    }

    /* The phone's notes (detail3-android-notes, detail3-ios-notes): a 220 px field. */
    .bc-desktop-dive-fields--phone-notes :global(.bc-desktop-edit-field--rest) {
      min-height: 220px;
    }

    /* The Équipement tab (task 2026-11-23-366): the cards, 14 px apart. 64 px at the end, plus the pane's 24 px margin, leave
       88 px so the + floating button never covers the last row. */
    .bc-desktop-dive-fields--equipment {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding-bottom: 64px;
    }

    /* Équipement in one column: its groups only hold the cards, which stack 14 px apart. */
    .bc-desktop-dive-fields--gear-start,
    .bc-desktop-dive-fields--gear-end {
      display: contents;
    }

    /* Équipement in two columns (task 2026-12-02-478), 14 px apart and aligned at the top: the first group at the left over
       both rows, Protection thermique then Autre équipement at the right. The second row is the flexible one, so the left
       group's height never opens a gap between the two cards at the right. */
    .bc-desktop-dive-fields--gear-columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      gap: 14px;
      align-items: start;

      & > .bc-desktop-dive-fields--gear-start,
      & > .bc-desktop-dive-fields--gear-end {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }
      & > .bc-desktop-dive-fields--gear-start {
        grid-column: 1;
        grid-row: 1 / span 2;
      }
      & > .bc-desktop-dive-fields--gear-end {
        grid-column: 2;
        grid-row: 1;
      }
      & > .bc-desktop-dive-fields--gear-end ~ .bc-desktop-dive-fields--gear-end {
        grid-row: 2;
      }
    }

    /* A tablet in landscape lays the cards out in two columns (task 2026-11-24-382); a card never splits across them. */
    .bc-desktop-dive-fields--cols .bc-desktop-dive-fields--equipment:not(.bc-desktop-dive-fields--gear) {
      display: block;
      column-count: 2;
      column-gap: 14px;
      padding-bottom: 64px;
      & > :global(*) {
        break-inside: avoid;
        margin-bottom: 14px;
      }
    }

    /* The Gaz tab's two groups stack as the cards do; on a tablet in landscape they sit side by side, the dive type and the
       cylinders in a wider first column (27 November 2026). */
    .bc-desktop-dive-fields--gas-main,
    .bc-desktop-dive-fields--gas-side {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .bc-desktop-dive-fields--gas-side:empty {
      display: none;
    }
    .bc-desktop-dive-fields--cols .bc-desktop-dive-fields--equipment.bc-desktop-dive-fields--gas {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
      column-gap: 14px;
      align-items: start;
      & > :global(*) {
        margin-bottom: 0;
      }
    }

    /* Informations on a tablet in landscape: two columns placed as drawn (task 2026-11-27-420), not balanced by height. */
    .bc-desktop-dive-fields--info-columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      column-gap: 14px;
      align-items: start;
      padding-bottom: 64px;
    }
    .bc-desktop-dive-fields--info-column {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }

    /* The Informations tab uses the same cards; the people's rows and the ratings sit in the card's body. */
    .bc-desktop-dive-fields--info {
      & :global([data-card='rating'] .bc-desktop-equipment-card--body) {
        flex-direction: row;
        flex-wrap: wrap;
        gap: 12px 32px;
      }
    }

    /* A text button of a card: « Changer de kit », « + Ajouter ». */
    .bc-desktop-dive-fields--text-button {
      width: auto;
      min-height: 40px;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 0 12px;
      border: 0;
      border-radius: 20px;
      background: none;
      color: var(--bc-on-table-selected);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      &:disabled {
        opacity: 0.55;
        cursor: default;
      }
      &:hover:not(:disabled) {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
    }

    /* « Mettre à jour » and « Nouveau kit » (task 2026-12-26-681): text buttons at the right of the Kit card. */
    .bc-desktop-dive-fields--kit-actions {
      margin: 4px -12px 0 0;
      display: flex;
      justify-content: flex-end;
      gap: 4px;

      .bc-desktop-dive-fields--text-button {
        gap: 8px;
        font-weight: 600;
      }
    }

    .bc-desktop-dive-fields--kit-icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* iPhone and iPad: « Enregistrer » of the alert (lib/kit-name-ios.js) is off while the name is empty or taken. */
    :global(.dialog.bc-kit-name-alert .dialog-button.bc-kit-name-alert--off) {
      opacity: 0.38;
      pointer-events: none;
    }

    /* iPad: the two actions are blue rows of the Kit group. */
    .bc-desktop-dive-fields--kit-rows button {
      width: 100%;
      min-height: 44px;
      display: flex;
      align-items: center;
      padding: 0 16px 0 0;
      border: 0;
      border-top: 0.5px solid var(--bc-separator);
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 17px;
      text-align: start;
      cursor: pointer;
      &:disabled {
        opacity: 0.4;
        cursor: default;
      }
    }

    .bc-desktop-dive-fields--add-computer {
      align-self: flex-start;
      padding-inline-start: 4px;
    }

    .bc-desktop-dive-fields--kit-note {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* A dive computer: 64 px grey row, its photo on a 48 px white tile, its name and its role. */
    .bc-desktop-dive-fields--computer {
      box-sizing: border-box;
      width: 100%;
      height: 64px;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 0 8px;
      border: 0;
      border-radius: 12px;
      background: var(--bc-field-rest);
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
      &:disabled {
        cursor: default;
      }
    }

    /* « Données de l'ordinateur » 8 px under its computer (detail3-android-suite), not the card's 12 px. */
    .bc-desktop-dive-fields--computer + :global(.bc-dc-data) {
      margin-top: -4px;
    }

    .bc-desktop-dive-fields--computer-chevron {
      flex: none;
      display: grid;
      margin-inline-start: auto;
      color: var(--bc-text-2);
    }

    .bc-desktop-dive-fields--computer-tile {
      flex: none;
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      border-radius: 10px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-desktop-dive-fields--computer-text {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-desktop-dive-fields--computer-name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text);
    }

    .bc-desktop-dive-fields--computer-role {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* « Protection thermique » (task 2026-12-02-476): the suit, then the undergarments, 16 px apart. */
    .bc-desktop-dive-fields--worn {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Two fields side by side, two equal columns. */
    .bc-desktop-dive-fields--two-columns {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      align-items: start;
    }

    /* The weights total, in the card's header. */
    /* « Voyage » (a phone): the label, a 48 px grey field with the trip, its cross and a chevron. */
    .bc-desktop-dive-fields--trip {
      display: flex;
      flex-direction: column;
    }

    .bc-desktop-dive-fields--trip-label {
      margin: 0 0 6px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-desktop-dive-fields--trip-row {
      position: relative;
      display: flex;
    }

    .bc-desktop-dive-fields--trip-field {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      margin: 0;
      padding: 0 12px;
      border: 0;
      border-radius: 10px;
      background: var(--bc-field-rest);
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      display: flex;
      align-items: center;
      gap: 8px;
      text-align: start;

      :global(svg) {
        flex: none;
        color: var(--bc-text-2);
      }
    }

    .bc-desktop-dive-fields--trip-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-desktop-dive-fields--trip-has {
      padding-inline-end: 36px;
    }

    .bc-desktop-dive-fields--trip-empty {
      color: var(--bc-text-2);
    }

    /* The cross sits before the chevron, 40 dp, pulled into the field's padding. */
    .bc-desktop-dive-fields--trip-clear {
      position: absolute;
      inset-inline-end: 28px;
      top: 4px;
      width: 40px;
      height: 40px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-desktop-dive-fields--total {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      font-size: 13px;
      color: var(--bc-text-2);
      & strong {
        font-size: 22px;
        font-weight: 600;
        color: var(--bc-text);
        font-variant-numeric: tabular-nums;
      }
    }

    /* « Ce lest était »: the label with the chips, the three-way selector narrower and centred. */
    .bc-desktop-dive-fields--feedback {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-desktop-dive-fields--feedback-label {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-desktop-dive-fields--feedback-group {
      width: min(360px, 100%);
      align-self: center;
    }

    /* iPhone's « Ce lest était »: 1 px #75787C outline, 20 px corners, the chosen segment blue, 500 everywhere, no check. */
    .bc-desktop-dive-fields--feedback-outlined :global(.bc-button-group--block) {
      --bc-segmented-line: var(--bc-segmented-outline);
      & :global(.bc-button-group--check) {
        display: none;
      }
      & :global(.bc-button-group--button) {
        font-size: 14px;
        font-weight: 500;
      }
    }

    .bc-desktop-dive-fields--card {
      box-sizing: border-box;
      padding: 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      border: 1px solid var(--bc-surface-container-highest);
    }

    .bc-desktop-dive-fields--card-title {
      margin: 0 0 10px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-desktop-dive-fields--no-gas-text {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* The map keeps its height: it never shrinks in the pane. A phone's is 380 px, as the detail3 mock-ups draw it (task 2026-12-07-540); a tablet's keeps 5:3 (task 2026-11-27-416). */
    .bc-desktop-dive-fields--map.bc-desktop-dive-fields--map-phone {
      height: 380px;
    }

    .bc-desktop-dive-fields--map.bc-desktop-dive-fields--map-tablet {
      height: auto;
      margin-inline: 48px;
    }

    /* 40 px round icon button at the end of Coordonnées (mock-ups of task 2026-11-27-418). */
    .bc-desktop-dive-fields--copy {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      margin: -4px -8px -4px 0;
      padding: 0;
      border: 0;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-text-2);
      cursor: pointer;
      &:hover {
        background: var(--bc-surface-container-highest);
      }
    }

    .bc-desktop-dive-fields--maps-link {
      align-self: flex-start;
      min-height: 40px;
      padding: 0 12px;
      border-radius: 20px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--bc-code-active);
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;

      /* The icon after the text, 6 px from it (task 2026-12-01-471): the 8 px gap less 2. */
      :global(.bc-external-mark) {
        margin-inline-start: -2px;
      }
    }

    /* Phones: the icon before the text, 8 px from it, as the mock-ups draw it. */
    .bc-desktop-dive-fields--maps-link.bc-desktop-dive-fields--maps-link-phone :global(.bc-external-mark) {
      margin-inline-start: 0;
    }

    /* In the phone and tablet card: 16 px corners, no border (mock-ups detail-onglets-android, android-tablette-detail-onglet-carte-paysage). */
    .bc-desktop-dive-fields--map.bc-desktop-dive-fields--map-card {
      margin-bottom: 0;
      border: 0;
      border-radius: 16px;
    }

    /* Site and Coordonnées side by side (tablet), their labels above. */
    .bc-desktop-dive-fields--map-fields {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 12px;
    }

    /* Phones: Site above Coordonnées, each full width, 12 px apart (mock-ups detail3-ios, detail3-android; task 2026-12-07-540). */
    .bc-desktop-dive-fields--map-fields.bc-desktop-dive-fields--map-fields-phone {
      grid-template-columns: minmax(0, 1fr);
    }

    /* The map keeps its height: it never shrinks in the pane. */
    .bc-desktop-dive-fields--map {
      flex: none;
      height: 300px;
      margin-bottom: 8px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--bc-surface-container-highest);
    }

    .bc-desktop-dive-fields--no-map {
      margin: 8px 0 12px;
      color: var(--bc-text-2);
    }

  }
</style>
