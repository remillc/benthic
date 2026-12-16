// @ts-check
// The app's one import progress: the state read by components/ImportProgress.svelte (mounted once, in App.svelte, so
// that the line stays across the screens of a flow) and the controller the import code feeds (lib/import-progress.js).
import { createImportProgress, idleState } from './import-progress.js';

/** @type {import('./import-progress.js').ImportState} */
export const importState = $state(idleState());

export const importProgress = createImportProgress((s) => Object.assign(importState, s));

/**
 * The progress screen of a dive file (task 2026-12-16-609): `inline` counts the screens that draw it in place (the first
 * launch's step, components/FirstLaunchBenthic.svelte); while one does, it is not drawn over the app
 * (components/FileImportScreen.svelte).
 */
export const fileScreen = $state({ inline: 0 });
