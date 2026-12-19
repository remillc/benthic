// @ts-check
// The selection state and actions of an equipment list (to-do 227): one object per list, shared by the phone's page and the
// wide screen's list. The pieces checked, active and retired alike, the dialogs that confirm what the ⋮ menu offers, and
// the actions.
import { gear, change, mergePieces, undoPieceMerge } from './inventory.svelte.js';
import { offerUndo } from './undo.js';
import { mergeGroups, selectionActions } from './gear-selection.js';
import { showSnackbar } from './snackbar.js';
import { t, tValue } from './i18n.js';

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
  const pieces = $derived(gear.pieces.filter((g) => checked[g.id]));
  /** The checked pieces still in service: what « Retirer de l'équipement » applies to. */
  const active = $derived(pieces.filter((g) => !g.retired));
  /** The checked retired pieces: what « Remettre en service » applies to. */
  const retired = $derived(pieces.filter((g) => g.retired));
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

  /** « Remettre en service » for every checked retired piece, as on a single piece's sheet (no confirmation). */
  async function restore() {
    const ids = retired.map((g) => g.id);
    await run(
      () =>
        change(async (inv) => {
          for (const id of ids) await inv.restoreGear(id);
        }),
      t('gear.inventory.restoredMany', { n: ids.length }),
    );
  }

  return {
    get active() {
      return pieces.length > 0;
    },
    get pieces() {
      return pieces;
    },
    get activePieces() {
      return active;
    },
    get retiredPieces() {
      return retired;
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
      return selectionActions(pieces).map((a) =>
        a === 'restore'
          ? { label: t('gear.retire.restore'), onclick: guarded(() => restore()) }
          : a === 'retire'
            ? { label: t('gear.retire.button'), onclick: guarded(() => (dialog = 'retire')) }
            : a === 'delete'
              ? { label: t('gear.piece.delete'), onclick: guarded(() => (dialog = 'delete')), danger: true }
              : {
                  label: t('gear.inventory.mergeMenu', { type: tValue('gear.inventory.typePlural', a.merge, 'other').toLocaleLowerCase() }),
                  onclick: guarded(() => (dialog = { merge: a.merge })),
                },
      );
    },
    /** Merges the checked pieces of a type into the one kept. @param {string} keepId @param {import('./inventory.js').GearType} type */
    async merge(keepId, type) {
      dialog = null;
      const others = pieces.filter((g) => g.type === type && g.id !== keepId).map((g) => g.id);
      await mergeAndOfferUndo(keepId, others, t('gear.inventory.merged', { n: others.length + 1 }));
      checked = {};
    },
    /** « Retirer de l'équipement » for every checked piece in service. @param {'sold'|'lost'|'worn'|'other'|undefined} reason */
    async retire(reason) {
      dialog = null;
      const ids = active.map((g) => g.id);
      await run(
        () =>
          change(async (inv) => {
            for (const id of ids) await inv.retireGear(id, reason);
          }),
        t('gear.inventory.retiredMany', { n: ids.length }),
      );
    },
    restore,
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
