// @ts-check
// The offer to merge the dives noted by hand with the dives a download or a file import brought (task 2026-12-17-614): what the
// screens *-telechargement-fusion and *-telechargement-fusion-manuelle show, read once the dives are in the logbook. The pairing
// itself is lib/noted-merge.js; the merge, lib/logbook.svelte.js (mergeNotedDives).
import { BenthicCore } from 'benthic-core';
import { logbook, takeArrivals, takeImportedGear } from './logbook.svelte.js';
import { withGearCount } from './gear-import.js';
import { t } from './i18n.js';
import { mergeCandidates, planPairs } from './noted-merge.js';
import { offerUndo } from './undo.js';

/** @typedef {import('benthic-core').Dive} Dive */
/** What a noted dive's card says of it: its buddies, whether it has notes, its photos. @typedef {{ buddies: string[], notes: boolean, photos: number }} NotedDetails */
/**
 * @typedef {Object} MergeOffer
 * @property {Dive[]} measured the dives that came in with computer data, by date
 * @property {Dive[]} noted the dives noted by hand they may complete, by date
 * @property {ReturnType<typeof planPairs<Dive>>} plan
 * @property {Record<number, NotedDetails>} details by core id of the noted dives
 */

/**
 * The offer after a download or an import, or null when there is nothing to merge. Takes the dives the operation added
 * (`takeArrivals`): asked once, right after it.
 * @returns {Promise<MergeOffer|null>}
 */
export async function notedMergeOffer() {
  const { measured, noted } = mergeCandidates(/** @type {Dive[]} */ (logbook.dives), takeArrivals());
  if (!noted.length) return null;
  /** @type {Record<number, NotedDetails>} */
  const details = {};
  for (const n of noted) {
    details[n.id] = { buddies: [], notes: false, photos: 0 };
    try {
      const d = /** @type {any} */ (await BenthicCore.getDive({ id: n.id }));
      details[n.id] = { buddies: d.buddies ?? [], notes: !!String(d.notes ?? '').trim(), photos: 0 };
    } catch (e) {
      console.error('A noted dive', e);
    }
    if (n.benthicId) details[n.id].photos = await photoCount(n.benthicId);
  }
  return { measured, noted, plan: planPairs(measured, noted), details };
}

/** The offer of a file import waiting for its screen, with the import's message. @type {{ offer: MergeOffer, message: string }|null} */
let importOffer = null;

/** The offer the merge screen after a file import shows (pages/Download.svelte, `imported`), once. */
export function takeImportOffer() {
  const held = importOffer;
  importOffer = null;
  return held;
}

/**
 * After a file import: the merge screen (route /import/merge) when dives noted by hand may take the new dives' measurements;
 * else the import's message with « Annuler », as before. The pieces the import added to the Benthic+ inventory follow the
 * message (« 7 pièces ajoutées à l’inventaire »).
 * @param {{ navigate: (url: string) => unknown }} router
 * @param {string} message « 3 plongées importées »
 */
export async function afterImport(router, message) {
  message = withGearCount(message, takeImportedGear(), t);
  /** @type {MergeOffer|null} */
  let offer = null;
  try {
    offer = await notedMergeOffer();
  } catch (e) {
    console.error('Dives noted by hand', e);
  }
  if (!offer) return void offerUndo(message);
  importOffer = { offer, message };
  router.navigate('/import/merge');
}

/** The photos of a dive, where this logbook keeps them (Benthic+); 0 when none or unknown. @param {string} benthicId */
async function photoCount(benthicId) {
  try {
    const media = await import('./dive-media.svelte.js');
    if (!media.diveMediaEnabled()) return 0;
    return media.countsOfItems(await media.loadDiveMedia(benthicId)).photos;
  } catch {
    return 0;
  }
}
