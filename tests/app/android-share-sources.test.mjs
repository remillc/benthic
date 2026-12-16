// Source checks of the Android plugin (security assessment F5 and F7): only the system authorities are trusted for git,
// and only the share folder of the cache is opened to other apps, the read grant going to the chosen app alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const plugin = read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');

test('F5: only the system authorities of AndroidCAStore are exported for libgit2', () => {
  const body = plugin.slice(plugin.indexOf('private fun exportSystemCertificates'));
  assert.match(body.slice(0, 2000), /aliases\(\)\.toList\(\)\.filter \{ it\.startsWith\("system:"\) \}/);
});

test('F7: the FileProvider opens only cache/share', () => {
  const paths = read('app/android/app/src/main/res/xml/file_paths.xml').replace(/<!--[\s\S]*?-->/g, '');
  const entries = [...paths.matchAll(/<([a-z-]+-path)\b([^>]*)\/>/g)];
  assert.equal(entries.length, 1, paths);
  assert.equal(entries[0][1], 'cache-path');
  assert.match(entries[0][2], /path="share\/"/);
});

test('F7: shared files are written in random subfolders of the share folder', () => {
  assert.match(plugin, /private fun newShareFile\(name: String\): File \{[\s\S]{0,200}UUID\.randomUUID\(\)/);
  // Every file the share sheet receives is made by newShareFile.
  assert.doesNotMatch(plugin, /File\(context\.cacheDir, SHARE_DIR\)\.apply \{ mkdirs\(\) \}\s*\n\s*val file = File\(dir/);
});

test('F7: the read grant goes to the chosen app only, never to every app that accepts ACTION_SEND', () => {
  const grant = plugin.slice(plugin.indexOf('fun grantShareFile'), plugin.indexOf('fun grantShareFile') + 2000);
  assert.doesNotMatch(grant, /queryIntentActivities/);
  assert.match(plugin, /EXTRA_CHOSEN_COMPONENT[\s\S]{0,600}grantUriPermission\(chosen\.packageName/);
  // The report of the chosen app needs this app's signature permission: another app cannot fake it.
  assert.match(plugin, /context\.packageName \+ "\.permission\.SHARE_TARGET"/);
  const manifest = read('plugins/benthic-core/android/src/main/AndroidManifest.xml');
  assert.match(manifest, /<permission android:name="\$\{applicationId\}\.permission\.SHARE_TARGET" android:protectionLevel="signature" \/>/);
});
