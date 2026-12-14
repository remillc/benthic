// To-do #356: every password field of the app has a show/hide button (components/PasswordToggle.svelte, its rules in
// lib/password-reveal.js): the type switches, the button's name says what it does, an emptied field hides the password again.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { revealIcon, revealLabelKey, revealedType, stillShown } from '../../app/src/lib/password-reveal.js';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('the type switches between password and text; other fields keep theirs', () => {
  assert.equal(revealedType('password', false), 'password');
  assert.equal(revealedType('password', true), 'text');
  assert.equal(revealedType('email', true), 'email');
  assert.equal(revealedType('text', false), 'text');
});

test('the button is named after what it does, in the four languages', () => {
  assert.equal(revealLabelKey(false), 'accountStep.showPassword');
  assert.equal(revealLabelKey(true), 'accountStep.hidePassword');
  const expected = {
    fr: ['Afficher le mot de passe', 'Masquer le mot de passe'],
    en: ['Show password', 'Hide password'],
    de: ['Passwort anzeigen', 'Passwort ausblenden'],
    es: ['Mostrar contraseña', 'Ocultar contraseña'],
  };
  for (const [lang, [show, hide]] of Object.entries(expected)) {
    const strings = JSON.parse(read(`app/src/i18n/${lang}.json`));
    assert.equal(strings.accountStep.showPassword, show, lang);
    assert.equal(strings.accountStep.hidePassword, hide, lang);
  }
});

test('the icon: Material visibility on Android and the desktop, the eye of SF Symbols on iOS', () => {
  assert.equal(revealIcon(false, false), 'visibility');
  assert.equal(revealIcon(true, false), 'visibilityOff');
  assert.equal(revealIcon(false, true), 'eye');
  assert.equal(revealIcon(true, true), 'eyeSlash');
});

test('an emptied field (a reset) hides the password again', () => {
  assert.equal(stillShown(true, 'secret'), true);
  assert.equal(stillShown(true, ''), false);
  assert.equal(stillShown(true, undefined), false);
  assert.equal(stillShown(false, 'secret'), false);
});

test('the button: a real toggle button, keyboard reachable, keeps the focus in the field, never logs the value', () => {
  const src = read('app/src/components/PasswordToggle.svelte');
  assert.match(src, /<button\s+type="button"/);
  assert.match(src, /aria-pressed=\{shown\}/);
  assert.match(src, /aria-label=\{t\(revealLabelKey\(shown\)\)\}/);
  assert.match(src, /aria-controls=\{controls\}/);
  assert.doesNotMatch(src, /tabindex/, 'reachable with Tab like any button');
  assert.match(src, /onpointerdown=[\s\S]*e\.preventDefault\(\)/, 'a press does not take the focus from the field');
  assert.match(src, /field\.focus\(\)/);
  assert.match(src, /\$effect\(\(\) => \{\s*if \(!stillShown\(shown, value\)\) shown = false;/);
  assert.doesNotMatch(src, /console\.|localStorage|device-store/);
  // Targets: the 48 dp of .bc-icon-button on Android, 44 pt on iOS.
  assert.match(src, /class="bc-icon-button bc-password-toggle/);
  assert.match(src, /\.bc-password-toggle--ios \{\s*width: 44px;\s*height: 44px;/);
  assert.match(read('app/src/theme.css'), /\.bc-icon-button \{\s*width: 48px;\s*height: 48px;/);
});

/** Every .svelte file under a folder. */
function svelteFiles(dir) {
  const out = [];
  for (const name of readdirSync(new URL(dir, root))) {
    const p = `${dir}${name}`;
    if (statSync(new URL(p, root)).isDirectory()) out.push(...svelteFiles(`${p}/`));
    else if (name.endsWith('.svelte')) out.push(p);
  }
  return out;
}

test('every password field of the app has the button', () => {
  // The field components that take type="password" render the toggle for it.
  const fields = {
    'app/src/components/ReleaseField.svelte': /\{#if type === 'password'\}<PasswordToggle/,
    'app/src/components/TextField.svelte': /\{:else if type === 'password' && !multiline\}\s*<div class="bc-text-field--trailing"><PasswordToggle/,
    'app/src/components/AccountField.svelte': /\{#if type === 'password'\}<PasswordToggle/,
  };
  for (const [file, re] of Object.entries(fields)) {
    const src = read(file);
    assert.match(src, re, file);
    assert.match(src, /type=\{revealedType\(type, shown\)\}/, file);
  }
  // The desktop's document dialogs (task 2026-12-14-596): a field of text or of password.
  const documentField = read('app/src/components/DocumentField.svelte');
  assert.match(documentField, /\{#if type === 'password'\}\s*<PasswordToggle/);
  assert.match(documentField, /type=\{revealedType\(type === 'password' \? 'password' : 'text', shown\)\}/);
  // AccountField's iOS row and outlined field each have one; its filled field is TextField's.
  assert.equal(read('app/src/components/AccountField.svelte').match(/<PasswordToggle/g)?.length, 2);
  // A raw <input type="password"> anywhere else would have no button.
  for (const file of svelteFiles('app/src/')) {
    const src = read(file);
    for (const m of src.matchAll(/<input\b[^>]*>/g)) {
      assert.doesNotMatch(m[0], /type="password"/, `${file}: a raw password input without its show/hide button`);
    }
    if (/type="password"/.test(src)) {
      assert.match(src, /<(ReleaseField|TextField|AccountField|DocumentField)\b/, `${file} uses a field component with the button`);
    }
  }
});
