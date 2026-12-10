// @ts-check
// The device's logbook written to a .benthic file the diver sees (« Quel carnet gardez-vous ? », the account's logbook kept;
// to-do #347): the app's full export (lib/full-export.js) of the logbook kept on this device, then copied by the platform
// where its file manager shows it (core-api.js, saveVisibleFile: Downloads on Android and the desktop, Files › Benthic on
// iOS). The copy in the app's cache is deleted afterwards, whatever happened.

/**
 * @param {any} core the plugin (listDives, siteQuery, exportDives, readFileChunk, discardImport, saveVisibleFile)
 * @param {string} name the file's name (lib/two-logbooks.js, backupFileName)
 * @returns {Promise<{ name: string, place: 'downloads'|'files' }>}
 */
export async function writeDeviceBackup(core, name) {
  const { buildExport, defaultDeps, discardExport, openStagedLogbook } = await import('./full-export.js');
  // listDives reads the logbook kept on this device (never the account's) into the core, so the export takes its dives.
  const listed = await core.listDives();
  if (!listed.exists) throw Object.assign(new Error('NO_DIVES'), { code: 'FAILED' });
  const ids = (listed.dives ?? []).map((/** @type {{ id: number }} */ d) => d.id);
  const deps = await defaultDeps();
  deps.logbook = {
    diveCount: async () => ids.length,
    siteCount: async () => (/** @type {unknown[]} */ (await core.siteQuery({ kind: 'list' }))).length,
    open: async () => (ids.length ? openStagedLogbook(core, ids) : null),
  };
  const { file } = await buildExport({ fileName: name, logbookName: name }, deps);
  try {
    const saved = await core.saveVisibleFile({ uri: file.uri ?? file.path, name });
    return { name: saved.name, place: saved.place === 'files' ? 'files' : 'downloads' };
  } finally {
    await discardExport(file);
  }
}
