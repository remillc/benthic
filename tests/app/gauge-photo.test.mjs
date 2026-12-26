// The gauge camera, page side (app/src/lib/gauge-photo.js): where it exists, what it sends to the native plugin
// (BenthicCore.gaugeCamera, the same call on Android and iOS) and how it ends; and the iOS side of the plugin
// (GaugeCameraController.swift), which must answer with the same shape as GaugeCameraActivity.kt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BenthicCore } from 'benthic-core';
import { gaugeCameraAvailable, runGaugeCamera } from '../../app/src/lib/gauge-photo.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the camera exists on Android and iOS, not on the desktop nor in a browser', () => {
  assert.equal(gaugeCameraAvailable('android'), true);
  assert.equal(gaugeCameraAvailable('ios'), true);
  assert.equal(gaugeCameraAvailable('web'), false);
  assert.equal(gaugeCameraAvailable('electron'), false);
  assert.equal(gaugeCameraAvailable(), false, 'Node runs as the web platform');
});

test('the plugin call carries every text, and a photo with nothing read reopens the camera on the alert', async () => {
  /** @type {any[]} */
  const calls = [];
  const answers = [
    { action: 'photo', thumbnail: 'AAA', blocks: [{ text: 'hello', left: 0, top: 0, right: 0.2, bottom: 0.1, confidence: 1 }] },
    { action: 'photo', thumbnail: 'BBB', blocks: [{ text: '200 bar', left: 0.4, top: 0.4, right: 0.6, bottom: 0.5, confidence: 1 }] },
  ];
  BenthicCore.gaugeCamera = async (options) => (calls.push(options), answers.shift());
  try {
    const decide = (blocks) => (blocks.some((b) => b.text.includes('200')) ? [{ mbar: 200000, unit: 'bar', value: 200, x: 0.5, confidence: 1 }] : []);
    const result = await runGaugeCamera({ field: 'start', cylinder: 'Bouteille 1', gas: 'Air', userUnit: 'bar', decide });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].nothingRead, false);
    assert.equal(calls[1].nothingRead, true);
    assert.equal(calls[0].subtitle, 'Bouteille 1 · Air');
    for (const key of ['title', 'hintMain', 'hintSub', 'flash', 'photos', 'photosDescription', 'shutter', 'manual', 'close', 'nothingTitle', 'nothingText', 'permissionReason', 'permissionButton', 'permissionDenied', 'permissionAction', 'refusedTitle', 'refusedText', 'settings', 'cameraFailed']) {
      assert.equal(typeof calls[0][key], 'string', key);
      assert.ok(calls[0][key].length > 0, key);
    }
    assert.equal(result.action, 'photo');
    assert.equal(result.thumbnail, 'BBB');
    assert.equal(result.readings.length, 1);
  } finally {
    delete BenthicCore.gaugeCamera;
  }
});

test('closing and « Saisir à la main » end the camera as they are', async () => {
  for (const action of ['cancelled', 'manual']) {
    BenthicCore.gaugeCamera = async () => ({ action });
    try {
      assert.deepEqual(await runGaugeCamera({ field: 'end', cylinder: 'B', gas: 'Air', userUnit: 'psi', decide: () => [] }), { action });
    } finally {
      delete BenthicCore.gaugeCamera;
    }
  }
});

test('iOS plugin: gaugeCamera is registered and answers as Android does, with boxes from the top left', () => {
  const plugin = read('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(plugin, /CAPPluginMethod\(name: "gaugeCamera", returnType: CAPPluginReturnPromise\)/);
  assert.match(plugin, /@objc func gaugeCamera\(_ call: CAPPluginCall\)/);
  assert.match(plugin, /GaugeCameraController\(options: options\)/);
  const camera = read('plugins/benthic-core/ios/Plugin/GaugeCameraController.swift');
  for (const action of ['cancelled', 'manual', 'photo']) assert.ok(camera.includes(`"action": "${action}"`), action);
  for (const key of ['text', 'left', 'top', 'right', 'bottom', 'confidence', 'thumbnail', 'blocks']) assert.ok(camera.includes(`"${key}":`), key);
  // Vision's boxes have their origin at the bottom left; ML Kit's (and gauge-reading.js) at the top left.
  assert.match(camera, /"top": clamp\(1 - box\.maxY\)/);
  assert.match(camera, /"bottom": clamp\(1 - box\.minY\)/);
  assert.match(camera, /VNRecognizeTextRequest\(\)/);
  // Every visible text comes from the page (the keys GaugeCameraOptions documents). Task 2026-12-26-679: a refused camera is the
  // alert « Appareil photo non autorisé » (refusedTitle, refusedText, « Saisir à la main » and settings), no longer the
  // permissionDenied line, which Android's camera keeps.
  for (const key of ['title', 'subtitle', 'hintMain', 'hintSub', 'flash', 'photos', 'photosDescription', 'shutter', 'manual', 'close', 'nothingTitle', 'nothingText', 'permissionReason', 'permissionButton', 'permissionAction', 'refusedTitle', 'refusedText', 'settings', 'cameraFailed']) {
    assert.ok(camera.includes(`text("${key}")`), key);
  }
  assert.match(camera, /options\["askNow"\] as\? Bool/);
  assert.match(camera, /options\["nothingRead"\] as\? Bool/);
  assert.match(read('app/ios/App/App/Info.plist'), /<key>NSCameraUsageDescription<\/key>\s*<string>[^<]*cylinder gauge/);
});
