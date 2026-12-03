// @ts-check
// The selection state and actions of an equipment list (to-do 227): one object per list, shared by the phone's page and the
// wide screen's list. The pieces checked, the dialogs that confirm what the ⋮ menu offers, and the three actions.
import { gear, change, mergePieces, undoPieceMerge } from './inventory.svelte.js';
import { offerUndo } from './undo.js';
import { mergeGroups } from './gear-selection.js';
import { showSnackbar } from './snackbar.js';
import { t } from './i18n.js';

/**
 * @typedef {'retire'|'delete'|{ merge: import('./inventory.js').GearType }|null} SelectionDialog
 */

/**
 * Merges pieces (computers: their logbook computers too, lib/inventory.svelte.js `mergePieces`), then offers « Annuler »,
 * which undoes the logbook's merges and puts the pieces back (task 2026-12-03-481). Shared by the selection's « Fusionner »
 * and the « Doublon possible » banner of Profil › Équipement. False when nothing was merged (the error was shown).
 * @param {string} keepId @param {string[]} otherIds @param {string} done the message
 */
export async function mergeAndOfferUndo(keepId, otherIds, done) {
  try {
    const { steps, before } = await mergePieces(keepId, otherIds);
    offerUndo(done, () => undoPieceMerge(before), 6000, steps);
    return true;
  } catch (e) {
    const err = /** @type {any} */ (e);
    console.error('Merging pieces', err?.message ?? err);
    showSnackbar(t(err?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : String(err?.message ?? '').startsWith('WRITE_LOCKED') ? 'edit.writeLocked' : 'gear.inventory.saveFailed'));
    return false;
  }
}

export function createGearSelection() {
  /** The pieces checked, by id. @type {Record<string, boolean>} */
  let checked = $state({});
  /** The dialog open for the action chosen in the menu. @type {SelectionDialog} */
  let dialog = $state(null);
  const pieces = $derived(gear.pieces.filter((g) => checked[g.id] && !g.retired));
  const merges = $derived(mergeGroups(pieces));

  /** The equipment is read only: nothing is changed, as for a single piece. */
  function refused() {
    showSnackbar(t('gear.inventory.readOnlyRefused'));
  }

  /**
   * Runs an action on the pieces checked, then leaves the selection.
   * @param {() => Promise<unknown>} work @param {string} done
   */
  async function run(work, done) {
    try {
      await work();
      checked = {};
      showSnackbar(done);
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'gear.inventory.saveFailed'));
    }
  }

  return {
    get active() {
      return pieces.length > 0;
    },
    get pieces() {
      return pieces;
    },
    get merges() {
      return merges;
    },
    get dialog() {
      return dialog;
    },
    /** @param {SelectionDialog} d */
    set dialog(d) {
      dialog = d;
    },
    /** @param {string} id */
    isChecked: (id) => !!checked[id],
    /** @param {string} id */
    start(id) {
      checked[id] = true;
    },
    /** @param {string} id */
    toggle(id) {
      checked[id] = !checked[id];
    },
    clear() {
      checked = {};
    },
    /** The items of the ⋮ menu while pieces are checked. @returns {import('./popup-menu.js').MenuItem[]} */
    menu() {
      /** @param {() => void} go */
      const guarded = (go) => () => (gear.readOnly ? refused() : go());
      return [
        ...merges.map((m) => ({
          label: t('gear.inventory.mergeMenu', { type: t(`gear.inventory.typePlural.${m.type}`).toLocaleLowerCase() }),
          onclick: guarded(() => (dialog = { merge: m.type })),
        })),
        { label: t('gear.retire.button'), onclick: guarded(() => (dialog = 'retire')) },
        { label: t('gear.piece.delete'), onclick: guarded(() => (dialog = 'delete')), danger: true },
      ];
    },
    /** Merges the checked pieces of a type into the one kept. @param {string} keepId @param {import('./inventory.js').GearType} type */
    async merge(keepId, type) {
      dialog = null;
      const others = pieces.filter((g) => g.type === type && g.id !== keepId).map((g) => g.id);
      await mergeAndOfferUndo(keepId, others, t('gear.inventory.merged', { n: others.length + 1 }));
      checked = {};
    },
    /** « Retirer de l'équipement » for every checked piece. @param {'sold'|'lost'|'worn'|'other'|undefined} reason */
    async retire(reason) {
      dialog = null;
      const ids = pieces.map((g) => g.id);
      await run(
        () =>
          change(async (inv) => {
            for (const id of ids) await inv.retireGear(id, reason);
          }),
        t('gear.inventory.retiredMany', { n: ids.length }),
      );
    },
    /** Deletes every checked piece for good, the dives staying in the logbook. */
    async remove() {
      dialog = null;
      const ids = pieces.map((g) => g.id);
      await run(
        () =>
          change(async (inv) => {
            for (const id of ids) await inv.deleteGear(id);
          }),
        t('gear.inventory.deletedMany', { n: ids.length }),
      );
    },
  };
}
