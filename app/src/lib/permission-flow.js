// @ts-check
// Permissions asked at first use, after an explanation (task 2026-12-26-679): the pure part, tested in
// tests/app/permission-flow.test.mjs. The screens and the system calls are lib/permissions.svelte.js.
//
// No permission is asked at first launch. Each one is asked the first time a feature needs it: Benthic's explanation
// first (components/PermissionAsk.svelte), then the system's request after « Continuer ». « Plus tard » closes the
// explanation and the next use asks again. A permission refused for good shows the refusal (a snackbar or a full screen on
// Android, an alert on iOS) without the explanation, since the system would not ask again.

/** @typedef {'location'|'camera'|'bluetooth'} PermissionKind */
/** @typedef {'granted'|'denied'|'prompt'} PermissionState */

/**
 * What a use of the feature does first, from the permission's state.
 * @param {PermissionState|string} state
 * @returns {'use'|'explain'|'refused'}
 */
export function firstStep(state) {
  if (state === 'granted') return 'use';
  if (state === 'denied') return 'refused';
  // 'prompt', and Android's 'prompt-with-rationale' (refused once, the system can still ask).
  return 'explain';
}

/**
 * The texts of each explanation: the icon, then the keys of the title, what Benthic does with it, what it does not do,
 * and the bold sentence.
 * @type {Record<PermissionKind, { icon: 'permissionPin'|'permissionCamera'|'permissionBluetooth', title: string, text: string, note: string, action: string }>}
 */
export const EXPLANATIONS = {
  location: {
    icon: 'permissionPin',
    title: 'permission.location.title',
    text: 'permission.location.text',
    note: 'permission.location.note',
    action: 'permission.location.action',
  },
  camera: {
    icon: 'permissionCamera',
    title: 'permission.camera.title',
    text: 'permission.camera.text',
    note: 'permission.camera.note',
    action: 'permission.camera.action',
  },
  bluetooth: {
    icon: 'permissionBluetooth',
    title: 'permission.bluetooth.title',
    text: 'permission.bluetooth.text',
    note: 'permission.bluetooth.note',
    action: 'permission.bluetooth.action',
  },
};

/**
 * How the gauge camera is reached on each device (« Photo du manomètre »). Android: Benthic's explanation over the dive, the
 * system's request, then Benthic's refusal screen. iPhone: the native camera explains and asks itself
 * (ios-manometre-autorisation). iPad: Benthic's explanation over the dive, then the camera opens and asks at once
 * (tablette-autorisation-appareil-photo-systeme); a refusal is the camera's alert.
 * @param {'android'|'iphone'|'ipad'} device
 * @param {PermissionState|string} state
 * @returns {'open'|'explain'|'refused'}
 */
export function cameraRoute(device, state) {
  if (device === 'iphone') return 'open';
  const step = firstStep(state);
  if (step === 'use') return 'open';
  if (step === 'explain') return 'explain';
  // iPad: the camera shows its alert « Appareil photo non autorisé ».
  return device === 'ipad' ? 'open' : 'refused';
}
