// The on-screen keyboard on a phone or tablet (app/src/lib/keyboard.js, SafeAreaInsets.java, capacitor.config.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKeyboard, applyKeyboard, isTextField, scrollDelta, installKeyboard, layoutSize, keyboardUp } from '../../app/src/lib/keyboard.js';
import { installSafeArea } from '../../app/src/lib/safe-area.js';

const read = (path) => readFileSync(new URL(`../../app/${path}`, import.meta.url), 'utf8');

function fakeRoot() {
  const props = new Map();
  const classes = new Set();
  return {
    props,
    classes,
    style: { setProperty: (k, v) => props.set(k, v) },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
  };
}

test('parseKeyboard reads the height of a native message, 0 otherwise', () => {
  assert.equal(parseKeyboard('{"top":24,"bottom":0,"keyboard":312.5}'), 312.5);
  assert.equal(parseKeyboard({ keyboard: 280 }), 280);
  assert.equal(parseKeyboard({ top: 24 }), 0);
  assert.equal(parseKeyboard({ keyboard: -5 }), 0);
  assert.equal(parseKeyboard('junk'), 0);
  assert.equal(parseKeyboard(null), 0);
});

test('applyKeyboard marks the document while the keyboard is open', () => {
  const root = fakeRoot();
  assert.equal(applyKeyboard(300, root), true);
  assert.ok(root.classes.has('bc-keyboard-open'));
  assert.equal(root.props.get('--bc-keyboard-height'), '300px');
  assert.equal(applyKeyboard(0, root), false);
  assert.ok(!root.classes.has('bc-keyboard-open'));
  assert.equal(root.props.get('--bc-keyboard-height'), '0px');
});

test('the Android insets message opens and closes the keyboard', () => {
  const root = fakeRoot();
  const win = { BenthicInsets: { get: () => '{"top":24,"bottom":48,"keyboard":0}' }, document: { documentElement: root }, dispatchEvent() {} };
  installSafeArea(win);
  assert.ok(!root.classes.has('bc-keyboard-open'));
  win.__bcSetInsets({ top: 24, bottom: 0, keyboard: 330 });
  assert.ok(root.classes.has('bc-keyboard-open'));
  assert.equal(root.props.get('--bc-safe-bottom'), '0px');
  win.__bcSetInsets({ top: 24, bottom: 48, keyboard: 0 });
  assert.ok(!root.classes.has('bc-keyboard-open'));
});

test('isTextField: fields the keyboard types into, not buttons, pickers or read-only fields', () => {
  assert.ok(isTextField({ tagName: 'INPUT', type: 'text' }));
  assert.ok(isTextField({ tagName: 'INPUT', type: 'number' }));
  assert.ok(isTextField({ tagName: 'TEXTAREA' }));
  assert.ok(isTextField({ tagName: 'DIV', isContentEditable: true }));
  assert.ok(!isTextField({ tagName: 'INPUT', type: 'checkbox' }));
  assert.ok(!isTextField({ tagName: 'INPUT', type: 'text', readOnly: true }));
  assert.ok(!isTextField({ tagName: 'BUTTON' }));
  assert.ok(!isTextField(null));
});

test('scrollDelta brings a field above the keyboard with some room, and leaves a seen field alone', () => {
  const area = { top: 56, bottom: 400 };
  assert.equal(scrollDelta({ top: 200, bottom: 240 }, area), 0);
  assert.equal(scrollDelta({ top: 500, bottom: 540 }, area), 156);
  assert.equal(scrollDelta({ top: 30, bottom: 70 }, area), -42);
  // Taller than the area: its top is shown.
  assert.equal(scrollDelta({ top: 300, bottom: 800 }, area), 228);
});

test('installKeyboard does nothing on the desktop and in a browser', () => {
  let listened = 0;
  const win = { addEventListener: () => listened++, document: { addEventListener: () => listened++ } };
  installKeyboard('web', win);
  assert.equal(listened, 0);
});

test('the native sides make room for the keyboard', () => {
  const java = read('android/app/src/main/java/app/benthicdivelog/SafeAreaInsets.java');
  assert.match(java, /WindowInsetsCompat\.Type\.ime\(\)/);
  assert.match(java, /bottomMargin = keyboard/);
  assert.match(java, /\\"keyboard\\":/);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:windowSoftInputMode="adjustResize"/);
  const config = JSON.parse(read('capacitor.config.json'));
  assert.equal(config.plugins.Keyboard.resize, 'native');
  assert.match(JSON.parse(read('package.json')).dependencies['@capacitor/keyboard'], /^\^7\./);
  assert.match(read('src/main.js'), /installKeyboard\(Capacitor\.getPlatform\(\)\);/);
  assert.match(read('src/theme.css'), /html\.bc-keyboard-open \.bc-navigation-bar \{\s*display: none;/);
});

test('layoutSize: the keyboard never shortens the window the layout reads (bug of 20 December 2026)', () => {
  const landscape = { width: 1280, height: 800 };
  // The keyboard opens: the same width, a lower window, the size before it kept.
  assert.deepEqual(layoutSize(landscape, { width: 1280, height: 420 }, true), landscape);
  // Without the keyboard (a split screen), the new height is taken.
  assert.deepEqual(layoutSize(landscape, { width: 1280, height: 420 }, false), { width: 1280, height: 420 });
  // A rotation, keyboard open or not, and a taller window are taken as they are.
  assert.deepEqual(layoutSize(landscape, { width: 800, height: 700 }, true), { width: 800, height: 700 });
  assert.deepEqual(layoutSize({ width: 1280, height: 420 }, landscape, true), landscape);
});

test('keyboardUp: the open keyboard, or a text field with the focus before its height arrives', () => {
  const doc = (open, active) => ({ documentElement: { classList: { contains: (c) => open && c === 'bc-keyboard-open' } }, activeElement: active });
  assert.equal(keyboardUp(doc(true, null)), true);
  assert.equal(keyboardUp(doc(false, { tagName: 'INPUT', type: 'text' })), true);
  assert.equal(keyboardUp(doc(false, { tagName: 'BUTTON' })), false);
  assert.equal(keyboardUp(doc(false, null)), false);
});

test('the panes and the orientation follow the window without the keyboard', () => {
  const layout = readFileSync(new URL('../../app/src/lib/layout.svelte.js', import.meta.url), 'utf8');
  assert.match(layout, /layoutSize\(shape, \{ width: window\.innerWidth, height: window\.innerHeight \}, !desktopApp && keyboardUp\(document\)\)/);
  assert.match(layout, /layout\.split = !!splitQuery\?\.matches && \(!androidPanes \|\| shape\.height >= splitMinHeight\)/);
  // The logbook's list width reads html.bc-portrait, not the orientation query the keyboard can flip.
  const app = readFileSync(new URL('../../app/src/App.svelte', import.meta.url), 'utf8');
  assert.ok(!/@media \(orientation: (portrait|landscape)\) \{\s*:global\([^)]*#view-logbook/.test(app));
});
