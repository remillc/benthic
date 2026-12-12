// @ts-check
// The cylinder types a NEW logbook starts with (task 2026-12-12-582, to-do #354): ten of Subsurface's default table, added
// to the diver's added types (lib/cylinder-type-files.js) as if the diver had added them, so that they can be renamed or
// deleted like any other. Only at creation (never on open or sync), so a deleted one never comes back; an existing logbook
// is never touched. The names are Subsurface's (core/equipment.cpp, add_default_tank_infos); the volume and the working
// pressure are read from the core's default table by name, so they are Subsurface's own values.
import { newTypeFile, typeKey } from './cylinder-type-files.js';

/** The one list: the names of the types a new logbook gets. */
export const NEW_LOGBOOK_CYLINDER_TYPES = ['AL40', 'AL80', 'LP85', 'HP100', 'HP119', '3L 232 bar', '10L 232 bar', '12L 232 bar', '15L 232 bar', 'D12 232 bar'];

/**
 * The files to add to a new logbook: the ten types, minus the names already there (added before, or used by the dives the
 * logbook was made from).
 * @param {{ defaults: { name: string, ml: number, mbar: number }[], files: { name: string }[], coreTypes: { name: string }[], newId: () => string, stamp: string }} input
 * @returns {import('./cylinder-type-files.js').CylinderTypeFile[]}
 */
export function newLogbookTypeFiles({ defaults, files, coreTypes, newId, stamp }) {
  const known = new Set([...files, ...coreTypes].map((t) => typeKey(t.name)));
  const made = [];
  for (const name of NEW_LOGBOOK_CYLINDER_TYPES) {
    const size = defaults.find((d) => d.name === name);
    if (!size || known.has(typeKey(name))) continue;
    known.add(typeKey(name));
    made.push(newTypeFile({ id: newId(), name, ml: size.ml, mbar: size.mbar, stamp }));
  }
  return made;
}
