// @ts-check
// What the window knows of its logbook document (Benthic Desktop, task 2026-12-14-596): read by the menu bar, the header and the start
// screen, written by lib/document-ui.svelte.js only. `on` is false for everyone else, and nothing here then changes anything.

/** @typedef {{ id: string, name: string, place: any, savedAt: string, openedAt: number, pendingPush: boolean }} Recent */

export const doc = $state({
  on: false,
  /** A document is open in this window (false: the start screen). */
  open: false,
  id: '',
  name: '',
  /** It was saved at least once. */
  saved: false,
  /** @type {any} where it is saved: `{ kind: 'file'|'git'|'webdav', … }` (desktop/document.cjs publicPlace) */
  place: null,
  /** The logbook of before the documents, never saved: kept in the app's folder whatever the diver answers. */
  adopted: false,
  modified: false,
  /** @type {Recent[]} */
  recents: [],
  /** The dialog on screen (components/DocumentHost.svelte). @type {{ n: number, kind: string, props: any, done: (answer: any) => void }|null} */
  dialog: null,
  /** A save or an opening in progress. @type {{ kind: 'saving'|'opening', name: string, phase: string, done: number, total: number, shown: boolean, cancel: (() => void)|null }|null} */
  progress: null,
});
