// SPDX-License-Identifier: GPL-2.0
// Task 2026-12-26-679: every permission is asked at first use, after Benthic's explanation (lib/permission-flow.js,
// lib/permissions.svelte.js, components/PermissionAsk.svelte), never at first launch; the position only while the app is in
// use; photos through the system picker, without a photo-library permission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { cameraRoute, EXPLANATIONS, firstStep } from '../../app/src/lib/permission-flow.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh'];
const lang = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`app/src/i18n/${l}.json`))]));
const get = (root, path) => path.split('.').reduce((node, k) => node?.[k], root);

test('a use of the feature: granted is used, a first time explains, refused for good shows the refusal', () => {
  assert.equal(firstStep('granted'), 'use');
  assert.equal(firstStep('prompt'), 'explain');
  // Android: refused once, the system can still ask: « Plus tard » and a first refusal both ask again at the next use.
  assert.equal(firstStep('prompt-with-rationale'), 'explain');
  assert.equal(firstStep('denied'), 'refused');
});

test('the gauge camera: Android explains then refuses on its screen, the iPhone camera explains itself, the iPad camera shows the alert', () => {
  assert.equal(cameraRoute('android', 'granted'), 'open');
  assert.equal(cameraRoute('android', 'prompt'), 'explain');
  assert.equal(cameraRoute('android', 'denied'), 'refused');
  for (const state of ['granted', 'prompt', 'denied']) assert.equal(cameraRoute('iphone', state), 'open');
  assert.equal(cameraRoute('ipad', 'granted'), 'open');
  assert.equal(cameraRoute('ipad', 'prompt'), 'explain');
  assert.equal(cameraRoute('ipad', 'denied'), 'open');
});

test('every text of the explanations and refusals is in the eight languages', () => {
  const keys = [
    ...Object.values(EXPLANATIONS).flatMap((e) => [e.title, e.text, e.note, e.action]),
    'permission.continue', 'permission.later', 'permission.settings',
    'permission.location.refused', 'permission.location.refusedTitle', 'permission.location.refusedText',
    'permission.camera.screenTitle', 'permission.camera.deniedTitle', 'permission.camera.deniedText', 'permission.camera.openSettings',
    'permission.camera.manual', 'permission.camera.refusedTitle', 'permission.camera.refusedText',
    'permission.bluetooth.refusedTitle', 'permission.bluetooth.refusedText',
    'accountSync.push.askAction', 'gauge.permissionAction', 'download.permission.action', 'logbook.emptyLocalIphone', 'logbook.emptySample',
  ];
  for (const l of LANGS) for (const key of keys) assert.ok(typeof get(lang[l], key) === 'string' && get(lang[l], key).length, `${key} in ${l}`);
  assert.equal(lang.fr.permission.location.action, 'Touchez « Continuer » pour autoriser Benthic à utiliser votre position.');
  assert.equal(lang.fr.permission.camera.action, 'Touchez « Continuer » pour autoriser Benthic à utiliser l’appareil photo.');
  assert.equal(lang.fr.accountSync.push.askAction, 'Touchez « Continuer » pour autoriser Benthic à vous envoyer des notifications.');
});

test('the explanation: the icon centred with no background, the bold sentence, « Plus tard » and « Continuer »', () => {
  const ask = read('app/src/components/PermissionAsk.svelte');
  assert.match(ask, /centered="icon"/);
  assert.match(ask, /bc-permission-ask--action/);
  assert.match(ask, /data-action="later"/);
  assert.match(ask, /data-action="continue"/);
  // The notifications' explanation is the same one.
  assert.match(read('app/src/components/NotifyAskDialog.svelte'), /<PermissionAsk[\s\S]*icon="permissionBell"[\s\S]*accountSync\.push\.askAction/);
});

test('the position: no screen reads it directly, only the buttons ask, a screen that would only like it never asks', () => {
  /** @param {string} dir @returns {string[]} */
  const files = (dir) => readdirSync(new URL(`../../${dir}`, import.meta.url)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(new URL(`../../${p}`, import.meta.url)).isDirectory() ? files(p) : /\.(js|svelte)$/.test(n) ? [p] : [];
  });
  for (const f of files('app/src')) {
    if (f.endsWith('lib/permissions.svelte.js')) continue;
    assert.ok(!/navigator\.geolocation/.test(read(f)), `${f} reads the position directly`);
  }
  assert.match(read('app/src/pages/Sites.svelte'), /async function centreOnDevice\(\) \{\s*\/\/?[^\n]*\n?\s*const \{ position, reason \} = await locateDevice\(\);|async function centreOnDevice\(\) \{\s*const \{ position, reason \} = await locateDevice\(\);/);
  assert.match(read('app/src/pages/SiteEdit.svelte'), /positionIfAllowed\(\)\.then/);
  assert.match(read('app/src/lib/site-choice.js'), /export function currentPosition\(\) \{\s*return positionIfAllowed\(/);
  assert.match(read('app/src/lib/species.svelte.js'), /positionIfAllowed\(\{ highAccuracy: false/);
});

test('nothing is asked at first launch: no request outside the features that need it', () => {
  for (const f of ['app/src/App.svelte', 'app/src/main.js']) {
    const source = read(f);
    assert.ok(!/requestPermissions\(|requestAppPermission\(|requestBluetoothPermission\(|getCurrentPosition\(/.test(source), f);
  }
});

test('Android: no background location, no photo-library permission; camera and location asked by alias', () => {
  const manifest = read('app/android/app/src/main/AndroidManifest.xml') + read('plugins/benthic-core/android/src/main/AndroidManifest.xml');
  assert.ok(!manifest.includes('ACCESS_BACKGROUND_LOCATION'));
  for (const p of ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED', 'READ_EXTERNAL_STORAGE']) assert.ok(!manifest.includes(p), p);
  const plugin = read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  assert.match(plugin, /Permission\(strings = \[Manifest\.permission\.CAMERA\], alias = "camera"\)/);
  assert.match(plugin, /alias = "location"\)/);
  assert.match(plugin, /fun permissionStatus\(call: PluginCall\)/);
  assert.match(plugin, /fun requestAppPermission\(call: PluginCall\)/);
});

test('iOS: the position while in use only, the same plugin methods, the camera alert', () => {
  const plist = read('app/ios/App/App/Info.plist');
  assert.match(plist, /<key>NSLocationWhenInUseUsageDescription<\/key>/);
  assert.ok(!/NSLocationAlways/.test(plist));
  const modes = plist.slice(plist.indexOf('<key>UIBackgroundModes</key>'));
  assert.ok(!/<string>location<\/string>/.test(modes.slice(0, modes.indexOf('</array>'))));
  const swift = read('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  for (const name of ['permissionStatus', 'requestAppPermission', 'currentPosition']) {
    assert.match(swift, new RegExp(`CAPPluginMethod\\(name: "${name}", returnType: CAPPluginReturnPromise\\)`), name);
    assert.match(swift, new RegExp(`@objc func ${name}\\(_ call: CAPPluginCall\\)`), name);
  }
  assert.match(read('plugins/benthic-core/ios/Plugin/DeviceLocation.swift'), /requestWhenInUseAuthorization\(\)/);
  assert.match(read('plugins/benthic-core/BenthicCore.podspec'), /'CoreLocation'/);
  assert.match(read('plugins/benthic-core/ios/Plugin/GaugeCameraController.swift'), /UIAlertController\(title: text\("refusedTitle"\)/);
});

test('the empty logbook: « Télécharger mes plongées » in Benthic blue, « Explorer un carnet d’exemple » opens the demo', () => {
  const page = read('app/src/pages/Logbook.svelte');
  const tablet = read('app/src/components/ReleaseEmptyLogbook.svelte');
  for (const source of [page, tablet]) {
    assert.match(source, /background: var\(--bc-empty-download\)/);
    assert.match(source, /onclick=\{\(\) => void tryDemo\(\)\}>\{t\('logbook\.emptySample'\)\}/);
  }
  assert.match(read('app/src/theme.css'), /--bc-empty-download: #114477;/);
});
