// SPDX-License-Identifier: GPL-2.0
// Source contract: the end of the iPhone web view's content process (pure white screen, nothing answers) is recorded as a native crash
// report, and Capacitor's own recovery (reset + reload) still runs. Swift cannot run here; the sources are read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dir = new URL('../../plugins/benthic-core/ios/Plugin/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), 'utf8');

test('the watch writes the report, then hands the termination to Capacitor', () => {
  const watch = read('WebContentWatch.swift');
  const handler = watch.slice(watch.indexOf('func webViewWebContentProcessDidTerminate'));
  assert.match(handler, /CrashReporter\.write\(message: "WebContent process terminated"/);
  assert.ok(handler.indexOf('CrashReporter.write') < handler.indexOf('target.webViewWebContentProcessDidTerminate'), 'report first, Capacitor second');
  assert.match(watch, /didReceiveMemoryWarningNotification/);
  assert.match(watch, /forwardingTarget\(for/);
  assert.match(watch, /responds\(to selector/);
});

test('the plugin puts the watch in front of the web view and keeps it', () => {
  const plugin = read('BenthicCorePlugin.swift');
  assert.match(plugin, /private var webContentWatch: WebContentWatch\?/);
  assert.match(plugin, /webContentWatch = WebContentWatch\.install\(on: self\?\.webView\)/);
});

test('the crash reporter writes a message and a stack without an exception', () => {
  assert.match(read('CrashReporter.swift'), /static func write\(message: String, stack: String\)/);
});
