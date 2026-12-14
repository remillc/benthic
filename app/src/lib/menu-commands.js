// @ts-check
// The commands of the menu bar: the Mac's (desktop/menu.cjs, through the preload) and the one the app draws on Windows and Linux
// (components/MenuBar.svelte, task 2026-12-14-597). A page listens to one source, whichever bar sent the command.

/** @type {Set<(command: string) => void>} */
const listeners = new Set();
let attached = false;

/** @param {(command: string) => void} listener @returns {() => void} stops listening */
export function onMenuCommand(listener) {
  if (!attached) {
    attached = true;
    /** @type {any} */ (globalThis).benthicDesktop?.onMenu?.(sendMenuCommand);
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** @param {string} command */
export function sendMenuCommand(command) {
  for (const listener of [...listeners]) listener(command);
}
