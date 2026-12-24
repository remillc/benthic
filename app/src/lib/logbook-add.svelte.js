// @ts-check
// The logbook's « + » (components/FabMenu.svelte), shared with the dive page the logbook opens over itself: on an
// Android tablet in portrait the dive is a full page and keeps the « + » at the same place (mock-ups
// android-tablette-detail-onglets-portrait, android-petite-tablette-plongee-portrait). The logbook page stays under it
// and does the work: its file picker, its dialogs and its router (lib/router-guard.js), as from its own « + ».

/**
 * @type {{
 *   shown: boolean,
 *   choices: { key: string, icon: 'download'|'file'|'edit'|'qr', text: string, sub?: string }[],
 *   choose: ((key: string) => void)|null,
 * }}
 * `shown`: the logbook shows its « + » (not in selection mode, nor while the download pane shows, nor in a read-only
 * desktop logbook).
 */
export const logbookAdd = $state({ shown: false, choices: [], choose: null });
