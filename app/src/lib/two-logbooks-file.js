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

/**
 * The name « Exporter ce carnet » offers: the logbook's name as the card shows it, with « .benthic » (« Mon carnet.benthic »),
 * made safe for every file system (no separators or reserved characters).
 * @param {string} logbookName
 * @param {string} fallback the translated word for « logbook », when the name leaves nothing
 */
export function exportFileName(logbookName, fallback) {
  const clean = (/** @type {string} */ s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().replace(/^\.+/, '');
  return `${clean(logbookName) || clean(fallback) || 'Benthic'}.benthic`;
}

/**
 * « Exporter ce carnet » of « Conserver votre carnet ? » and « Quel carnet gardez-vous ? » (inbox task 2026-12-15-603): one of
 * the two logbooks written to a .benthic file (the app's full export, lib/full-export.js), then the system's save dialog
 * (core-api.js, saveFileAs). Nothing else changes: the screen stays as it was, and the cache copy is deleted whatever happened.
 *   - `device`: the logbook kept on this device, read into the core by `listDives`, with the Benthic data of this device (gear,
 *     profile, settings), as the device's own export;
 *   - `account`: the account's logbook. After the sign-in its copy is already on the device (the download made it, before this
 *     screen): `listCloudDives({ cached: true })` reads it from there into the core, without the network. Its Benthic data is
 *     not on this device yet, so the file holds the logbook alone (dives, sites), never this device's gear or profile.
 * The core then holds the logbook exported; every way out of these screens reads the one it needs again first (the upload, the
 * download, `keepAccount`, `keepDevice`).
 * @param {any} core the plugin (listDives, listCloudDives, siteQuery, exportDives, readFileChunk, discardImport, saveFileAs)
 * @param {'device'|'account'} which
 * @param {string} name the file's name (exportFileName)
 * @param {{ deps?: () => Promise<any> }} [options] the export's deps (the tests); lib/full-export.js defaultDeps by default
 * @returns {Promise<{ saved: boolean, name: string }>} `saved` false: the dialog was closed, nothing was written
 */
export async function exportLogbook(core, which, name, { deps: makeDeps } = {}) {
  const { buildExport, defaultDeps, discardExport, openStagedLogbook } = await import('./full-export.js');
  /** @type {number[]} */
  let ids;
  if (which === 'device') {
    const listed = await core.listDives();
    if (!listed.exists) throw Object.assign(new Error('NO_DIVES'), { code: 'FAILED' });
    ids = (listed.dives ?? []).map((/** @type {{ id: number }} */ d) => d.id);
  } else {
    const cloud = await core.listCloudDives({ cached: true });
    if (!cloud?.available || !Array.isArray(cloud.dives)) throw Object.assign(new Error('NO_ACCOUNT_LOGBOOK'), { code: 'FAILED' });
    ids = cloud.dives.map((/** @type {{ id: number }} */ d) => d.id);
  }
  const deps = await (makeDeps ?? defaultDeps)();
  deps.logbook = {
    diveCount: async () => ids.length,
    siteCount: async () => (/** @type {unknown[]} */ (await core.siteQuery({ kind: 'list' }))).length,
    open: async () => (ids.length ? openStagedLogbook(core, ids) : null),
  };
  if (which === 'account') {
    // The logbook alone: this device's Benthic data is not the account's.
    deps.store = { list: async () => [], read: async () => null, readAll: async () => [] };
    deps.profile = null;
    deps.settings = null;
    delete deps.trips;
  }
  const { file } = await buildExport({ fileName: name, logbookName: name.replace(/\.benthic$/, '') }, deps);
  try {
    const saved = await core.saveFileAs({ uri: file.uri ?? file.path, name: file.name || name });
    return saved?.saved ? { saved: true, name: saved.name || name } : { saved: false, name };
  } finally {
    await discardExport(file);
  }
}
