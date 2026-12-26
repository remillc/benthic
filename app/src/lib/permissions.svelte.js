// @ts-check
// Permissions asked at first use, after an explanation (task 2026-12-26-679): the state of the screens drawn by
// components/PermissionHost.svelte, the system calls (BenthicCore.permissionStatus and requestAppPermission), the refusals,
// and the device's position. The rules are lib/permission-flow.js.
//
// Location: only while the app is in use, never in the background; asked by the position button of a map (Sites, the
// statistics' heat map, a site's place) and by « Utiliser ma position » of a new site. A screen that would only like the
// position (the nearest site, a new site's first place, the species near the diver) reads it when it is already allowed,
// and never asks.
import { Capacitor } from '@capacitor/core';
import { BenthicCore } from 'benthic-core';
import { t } from './i18n.js';
import { ios } from './layout.svelte.js';
import { firstStep } from './permission-flow.js';

/** @typedef {import('./permission-flow.js').PermissionKind} PermissionKind */
/** @typedef {{ latUdeg: number, lonUdeg: number }} Position */

/**
 * What PermissionHost shows: the explanation of a permission, and Android's « Autorisation refusée » screen of the gauge
 * camera.
 * @type {{ ask: PermissionKind|null, cameraDenied: boolean }}
 */
export const permissionUi = $state({ ask: null, cameraDenied: false });

/** @type {((yes: boolean) => void)|null} */
let answer = null;
/** @type {((how: 'manual'|'cancelled'|'granted') => void)|null} */
let deniedAnswer = null;

const native = () => Capacitor.isNativePlatform();

/**
 * The permission's state; the desktop app and a browser ask nothing of their own.
 * @param {'location'|'camera'} name
 * @returns {Promise<import('./permission-flow.js').PermissionState>}
 */
export async function permissionStatus(name) {
  if (!native()) return 'granted';
  try {
    return (await BenthicCore.permissionStatus({ name })).state;
  } catch (e) {
    console.error('Permission status', name, e);
    return 'prompt';
  }
}

/**
 * The system's request.
 * @param {'location'|'camera'} name
 * @returns {Promise<import('./permission-flow.js').PermissionState>}
 */
export async function requestAppPermission(name) {
  try {
    return (await BenthicCore.requestAppPermission({ name })).state;
  } catch (e) {
    console.error('Permission request', name, e);
    return 'denied';
  }
}

/**
 * Shows the explanation of `kind`; resolves true on « Continuer », false on « Plus tard » (or Back, the scrim).
 * @param {PermissionKind} kind
 * @returns {Promise<boolean>}
 */
export function explainPermission(kind) {
  answer?.(false);
  return new Promise((resolve) => {
    answer = resolve;
    permissionUi.ask = kind;
  });
}

/** The explanation's answer (PermissionHost). @param {boolean} yes */
export function answerExplanation(yes) {
  const a = answer;
  answer = null;
  permissionUi.ask = null;
  a?.(yes);
}

/**
 * The explanation then the system's request, as the state needs.
 * @param {'location'|'camera'} kind
 * @returns {Promise<'granted'|'later'|'refused'>}
 */
export async function askPermission(kind) {
  const step = firstStep(await permissionStatus(kind));
  if (step === 'use') return 'granted';
  if (step === 'refused') return 'refused';
  if (!(await explainPermission(kind))) return 'later';
  return (await requestAppPermission(kind)) === 'granted' ? 'granted' : 'refused';
}

/**
 * The location refused: nothing is blocked. Android: a snackbar with « Réglages »; iOS: the alert « Position non
 * autorisée » with « OK » and « Réglages ». Framework7 is loaded here only: the pure tests import this module.
 */
export async function showLocationRefused() {
  const settings = () => void BenthicCore.openAppSettings().catch(() => {});
  if (ios) {
    const { f7 } = await import('framework7-svelte');
    f7.dialog
      .create({
        title: t('permission.location.refusedTitle'),
        text: t('permission.location.refusedText'),
        buttons: [{ text: t('dialog.ok') }, { text: t('permission.settings'), bold: true, onClick: settings }],
      })
      .open();
  } else {
    const { showSnackbar } = await import('./snackbar.js');
    // On a tablet, over the map, right of the list (android-tablette-autorisation-localisation-refusee-paysage).
    const tablet = typeof window !== 'undefined' && window.innerWidth >= 768;
    showSnackbar(t('permission.location.refused'), { action: t('permission.settings'), onAction: settings, ...(tablet ? { placement: 'pane', hasFab: false } : {}) });
  }
}

/**
 * One reading of the device's position, or null (no fix in time). iOS reads it natively (CoreLocation): the web view's own
 * geolocation would ask a second time, for the page.
 * @param {{ highAccuracy?: boolean, timeoutMs?: number, maximumAgeMs?: number }} [options]
 * @returns {Promise<Position|null>}
 */
export function readPosition({ highAccuracy = true, timeoutMs = 15000, maximumAgeMs = 0 } = {}) {
  if (Capacitor.getPlatform() === 'ios') {
    return BenthicCore.currentPosition({ highAccuracy, timeoutMs, maximumAgeMs }).catch(() => null);
  }
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latUdeg: Math.round(pos.coords.latitude * 1e6), lonUdeg: Math.round(pos.coords.longitude * 1e6) }),
      () => resolve(null),
      { enableHighAccuracy: highAccuracy, timeout: timeoutMs, maximumAge: maximumAgeMs },
    );
  });
}

/**
 * The position button: the explanation and the request when needed, the refusal when refused.
 * @returns {Promise<{ position: Position|null, reason: 'found'|'later'|'refused'|'unavailable' }>}
 *   `unavailable`: allowed, but no fix (the caller says « Position de l’appareil indisponible »).
 */
export async function locateDevice() {
  const access = await askPermission('location');
  if (access === 'later') return { position: null, reason: 'later' };
  if (access === 'refused') {
    void showLocationRefused();
    return { position: null, reason: 'refused' };
  }
  const position = await readPosition();
  return { position, reason: position ? 'found' : 'unavailable' };
}

/**
 * The position when it is already allowed, else null: never asks.
 * @param {{ highAccuracy?: boolean, timeoutMs?: number, maximumAgeMs?: number }} [options]
 * @returns {Promise<Position|null>}
 */
export async function positionIfAllowed(options) {
  if ((await permissionStatus('location')) !== 'granted') return null;
  if (!native() && typeof navigator !== 'undefined' && navigator.permissions?.query) {
    // A browser or the desktop app: its own permission, read without asking.
    try {
      if ((await navigator.permissions.query({ name: 'geolocation' })).state !== 'granted') return null;
    } catch {
      return null;
    }
  }
  return readPosition(options);
}

/**
 * Android's « Autorisation refusée » of the gauge camera (autorisation-appareil-photo-refusee-android): resolves with what the
 * diver chose, or `granted` when the camera was allowed in the settings meanwhile.
 * @returns {Promise<'manual'|'cancelled'|'granted'>}
 */
export function showCameraDenied() {
  deniedAnswer?.('cancelled');
  return new Promise((resolve) => {
    deniedAnswer = resolve;
    permissionUi.cameraDenied = true;
  });
}

/** The refusal screen's answer (PermissionHost). @param {'manual'|'cancelled'|'granted'} how */
export function answerCameraDenied(how) {
  const a = deniedAnswer;
  deniedAnswer = null;
  permissionUi.cameraDenied = false;
  a?.(how);
}
