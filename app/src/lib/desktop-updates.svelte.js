// @ts-check
// The update state of the desktop app (task 2026-12-08-558), kept up to date from the main process (desktop/updates.cjs,
// `window.benthicDesktop.updates`). `{ status: 'off' }` on a phone, a tablet, a store package and a development build:
// nothing about updates is shown there.

/** @type {{ state: import('./desktop-updates.js').UpdateState }} */
export const updates = $state({ state: { status: 'off' } });

/** The bridge's `updates`, when the desktop app has one. */
const api = () => /** @type {any} */ (globalThis).window?.benthicDesktop?.updates ?? null;

let watching = false;

/** Reads the state once and follows its changes (App.svelte, the desktop app). */
export function watchUpdates() {
  const bridge = api();
  if (watching || !bridge) return;
  watching = true;
  bridge.onChange((/** @type {any} */ state) => (updates.state = state));
  bridge
    .state()
    .then((/** @type {any} */ state) => (updates.state = state))
    .catch(() => {});
}

/**
 * One of the line's or the notice's actions: « Rechercher maintenant », « Réessayer », « Redémarrer maintenant », « Plus tard ».
 * @param {'check'|'retry'|'restart'|'answerNotice'} op
 */
export async function updateAction(op) {
  const bridge = api();
  if (!bridge) return;
  try {
    const answer = await bridge[op]();
    if (answer && typeof answer === 'object' && 'status' in answer) updates.state = answer;
  } catch (e) {
    console.error('Update', op, e);
  }
}
