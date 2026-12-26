// @ts-check
// Reading a cylinder pressure from a photo, page side (docs/ui-specification.md,
// "Reading cylinder pressures from a photo"): opens the native gauge camera with
// the translated texts, and turns what it recognised into readings. The camera
// itself is native (plugins/benthic-core: GaugeCameraActivity on Android,
// GaugeCameraController on iPhone and iPad); the rules that decide what a reading
// is are in gauge-reading.js.
import { Capacitor } from '@capacitor/core';
import { BenthicCore } from 'benthic-core';
import { t } from './i18n.js';
import { ios, layout } from './layout.svelte.js';
import { cameraRoute } from './permission-flow.js';
import { explainPermission, permissionStatus, requestAppPermission, showCameraDenied } from './permissions.svelte.js';

/**
 * The camera exists in the Android and iOS apps; not in the desktop app nor in a browser.
 * @param {string} [platform] Capacitor's platform name, the running one by default
 */
export const gaugeCameraAvailable = (platform = Capacitor.getPlatform()) => platform === 'android' || platform === 'ios';

/**
 * The camera permission before the camera opens (task 2026-12-26-679, lib/permission-flow.js cameraRoute).
 * @returns {Promise<'open'|'askNow'|'cancelled'|'manual'>} askNow: the camera asks as it opens (iPad, after Benthic's explanation)
 */
async function cameraAccess() {
  const device = !ios ? 'android' : layout.phone ? 'iphone' : 'ipad';
  if (device === 'iphone') return 'open';
  const route = cameraRoute(device, await permissionStatus('camera'));
  if (route === 'open') return 'open';
  if (route === 'explain') {
    if (!(await explainPermission('camera'))) return 'cancelled';
    if (device === 'ipad') return 'askNow';
    if ((await requestAppPermission('camera')) === 'granted') return 'open';
  }
  // Android: « Autorisation refusée », the camera cannot work.
  const how = await showCameraDenied();
  return how === 'granted' ? 'open' : how;
}

/**
 * @typedef {Object} GaugePhoto
 * @property {import('./gauge-reading.js').GaugeReading[]} readings one or two, left to right
 * @property {string} thumbnail base64 JPEG of the analysed area (data URL without its prefix)
 */

/**
 * Opens the camera until it ends with something to use.
 * @param {{
 *   field: 'start'|'end',
 *   cylinder: string,
 *   gas: string,
 *   userUnit: 'bar'|'psi',
 *   decide: (blocks: import('benthic-core').GaugeTextBlock[], userUnit: 'bar'|'psi') => import('./gauge-reading.js').GaugeReading[],
 * }} options
 * @returns {Promise<{action: 'cancelled'|'manual'} | ({action: 'photo'} & GaugePhoto)>}
 *   decide: the rules (gauge-reading.js readGauges); a photo for which it finds nothing
 *   reopens the camera on the "nothing read" alert.
 */
export async function runGaugeCamera({ field, cylinder, gas, userUnit, decide }) {
  const access = await cameraAccess();
  if (access === 'cancelled' || access === 'manual') return { action: access };
  let askNow = access === 'askNow';
  let nothingRead = false;
  for (;;) {
    const result = await BenthicCore.gaugeCamera({
      title: t(field === 'start' ? 'gauge.titleStart' : 'gauge.titleEnd'),
      subtitle: `${cylinder} · ${gas}`,
      hintMain: t('gauge.hintMain'),
      hintSub: t('gauge.hintSub'),
      flash: t('gauge.flash'),
      photos: t('gauge.photos'),
      photosDescription: t('gauge.photosDescription'),
      shutter: t('gauge.shutter'),
      manual: t('gauge.manual'),
      close: t('dialog.close'),
      nothingTitle: t('gauge.nothingTitle'),
      nothingText: t('gauge.nothingText'),
      permissionReason: t('gauge.permissionReason'),
      permissionButton: t('gauge.permissionButton'),
      permissionDenied: t('gauge.permissionDenied'),
      permissionAction: t('gauge.permissionAction'),
      refusedTitle: t('permission.camera.refusedTitle'),
      refusedText: t('permission.camera.refusedText'),
      settings: t('permission.settings'),
      cameraFailed: t('gauge.cameraFailed'),
      nothingRead,
      askNow,
    });
    askNow = false;
    if (result.action !== 'photo') return { action: result.action };
    const readings = decide(result.blocks, userUnit);
    if (readings.length) return { action: 'photo', readings, thumbnail: result.thumbnail };
    nothingRead = true;
  }
}
