// @ts-check
// The computers the logbook's dives come from (Settings, "Ordinateurs du carnet").
import { BenthicCore } from 'benthic-core';
import { refreshAfterChange } from './logbook.svelte.js';

/** @typedef {import('benthic-core').LogbookComputer} LogbookComputer */

// The matching rules are pure (lib/computer-duplicates.js): the tests and Profil › Équipement use them too.
export { computerName, mergeTargets, duplicatesOf, sameRecordings } from './computer-duplicates.js';

/**
 * One undoable change, saved and synced like an edit.
 * @param {Parameters<import('benthic-core').BenthicCorePlugin['diveComputerAction']>[0]} options
 */
export async function computerChange(options) {
  const result = await BenthicCore.diveComputerAction(options);
  await refreshAfterChange(result.undo);
  return result;
}
