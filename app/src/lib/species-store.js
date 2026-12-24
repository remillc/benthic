// @ts-check
// « Faune et flore » in the device's store (task 2026-12-22-653): the observations of the dives and the diver's own species, files
// of lib/file-store.js like the trips and the equipment. Every write is a tracked change: it reaches the `benthic` branch at the next
// account sync (docs/account-sync.md, « Species »), and is refused while the account data is read only (a Benthic+ subscription that
// ended: 30 days read only, then deleted with the rest of the Benthic+ data). This module is the one door to those files: the
// screens never write them directly. The rules are lib/species.js.

import { ReadOnlyError, newId as makeId } from './inventory.js';
import {
  OBSERVATIONS_FOLDER, OWN_SPECIES_FOLDER, changeObservation, isObservation, isOwnSpeciesFile, newObservation, newOwnSpecies, observationPath, ownSpeciesPath,
} from './species.js';

/** @typedef {import('./species.js').Observation} Observation */
/** @typedef {import('./species.js').OwnSpecies} OwnSpecies */
/** @typedef {import('./species.js').CatalogueSpecies} CatalogueSpecies */
/** @typedef {import('./species.js').OwnPhoto} OwnPhoto */

/**
 * @param {import('./file-store.js').FileStore} store
 * @param {{ now?: () => Date, newId?: () => string }} [options]
 */
export function createSpeciesStore(store, { now = () => new Date(), newId = makeId } = {}) {
  // To the millisecond: the species added one after the other to a dive keep their order.
  const stamp = () => now().toISOString();

  /** @param {[string, unknown][]} writes @param {string[]} [removes] */
  async function commit(writes, removes = []) {
    if ((await store.read('meta/state.json'))?.readOnlyFrom) throw new ReadOnlyError();
    await store.trackedBatch({ writes, removes });
  }

  /** @returns {Promise<Observation[]>} */
  async function observations() {
    return (await store.readAll(OBSERVATIONS_FOLDER)).filter(isObservation);
  }

  /** @returns {Promise<OwnSpecies[]>} */
  async function own() {
    return (await store.readAll(OWN_SPECIES_FOLDER)).filter(isOwnSpeciesFile);
  }

  return {
    observations,
    own,

    /**
     * Adds a species to a dive: a catalogue species, or one the diver added.
     * @param {{ diveId: string, species?: CatalogueSpecies|null, own?: OwnSpecies|null, notes?: string, ownPhoto?: OwnPhoto|null }} o
     * @returns {Promise<Observation>}
     */
    async add({ diveId, species = null, own: mine = null, notes = '', ownPhoto = null }) {
      if (!diveId) throw new Error('NO_DIVE');
      const file = newObservation({ id: newId(), diveId, now: stamp(), species, own: mine, notes, ownPhoto });
      await commit([[observationPath(file.id), file]]);
      return file;
    },

    /**
     * Changes an observation's notes or photo.
     * @param {string} id @param {{ notes?: string, ownPhoto?: OwnPhoto|null }} changes
     * @returns {Promise<Observation|null>}
     */
    async change(id, changes) {
      const existing = await store.read(observationPath(id));
      if (!isObservation(existing)) return null;
      const file = changeObservation(existing, changes, stamp());
      await commit([[observationPath(id), file]]);
      return file;
    },

    /** « Retirer de cette plongée ». @param {string} id */
    async remove(id) {
      await commit([], [observationPath(id)]);
    },

    /**
     * « Nouvelle espèce »: the species is kept in the account and added to the dive in one change.
     * `linked`: the catalogue species it stands for, when the diver links it (its drawing is taken then).
     * @param {{ diveId: string, name: string, scientificName?: string, notes?: string, photo?: OwnPhoto|null, drawing?: string|null, linked?: { id: string, drawing?: string|null }|null }} o
     * @returns {Promise<{ species: OwnSpecies, observation: Observation }>}
     */
    async addOwn({ diveId, name, scientificName = '', notes = '', photo = null, drawing = null, linked = null }) {
      if (!diveId) throw new Error('NO_DIVE');
      const at = stamp();
      // The species' notes describe it; the observation starts with the same text, as the diver wrote it on this dive.
      const species = newOwnSpecies({ id: newId(), now: at, name, scientificName, notes, photo, drawing, linked });
      const observation = newObservation({ id: newId(), diveId, now: at, own: species, notes });
      await commit([[ownSpeciesPath(species.id), species], [observationPath(observation.id), observation]]);
      return { species, observation };
    },
  };
}

/** @typedef {ReturnType<typeof createSpeciesStore>} SpeciesStore */
