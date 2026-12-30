// Text from elsewhere stays text in Framework7's dialogs, toasts and action sheets (security assessment of
// 6 December 2026, finding E1). Framework7 concatenates these texts into HTML; lib/f7-html-guard.js escapes them on
// the app's instance. The sources are checked too: a new HTML sink (innerHTML, {@html}, a dialog's raw `content`,
// trustedHtml) outside the files listed here fails, so that it is read before it is added to the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { escapeHtml, toHtml, trustedHtml } from '../../app/src/lib/html.js';
import { guardFramework7Html } from '../../app/src/lib/f7-html-guard.js';
import { retireSheetButtons } from '../../app/src/lib/action-sheet.js';
import Toast from '../../app/node_modules/framework7/components/toast/toast-class.js';

const ATTACK = '<img src=x onerror="document.title=\'XSS\'">';

test('escapeHtml turns markup into text, trustedHtml lets the app\'s own markup through', () => {
  assert.equal(escapeHtml(ATTACK), '&lt;img src=x onerror=&quot;document.title=&#39;XSS&#39;&quot;&gt;');
  assert.equal(escapeHtml('Plongée & café'), 'Plongée &amp; café');
  assert.equal(toHtml(ATTACK), escapeHtml(ATTACK));
  assert.equal(toHtml(trustedHtml('<br>')), '<br>');
  assert.equal(toHtml(undefined), undefined);
});

/** A Framework7 app reduced to what the guard wraps; the toast is rendered by Framework7's own template. */
function fakeF7() {
  const seen = { dialog: /** @type {any[]} */ ([]), alert: /** @type {any[]} */ ([]), actions: /** @type {any[]} */ ([]) };
  const f7 = {
    seen,
    dialog: {
      create: (/** @type {any} */ p) => seen.dialog.push(p),
      alert: (/** @type {any[]} */ ...a) => seen.alert.push(a),
      confirm: (/** @type {any[]} */ ...a) => seen.alert.push(a),
      prompt: (/** @type {any[]} */ ...a) => seen.alert.push(a),
    },
    toast: { create: (/** @type {any} */ params) => Toast.prototype.render.call({ params: { position: 'bottom', ...params }, app: { theme: 'md' } }) },
    actions: { create: (/** @type {any} */ p) => seen.actions.push(p) },
  };
  return f7;
}

test('without the guard, Framework7 renders a toast text as HTML (the flaw)', () => {
  const html = fakeF7().toast.create({ text: `Confirmée par ${ATTACK}` });
  assert.match(html, /<img src=x onerror=/);
});

test('with the guard, a signer name in a toast stays text', () => {
  const f7 = fakeF7();
  guardFramework7Html(f7);
  guardFramework7Html(f7); // twice: still escaped once
  const html = f7.toast.create({ text: `Confirmée par ${ATTACK}`, closeButtonText: 'Annuler' });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /Confirmée par &lt;img src=x onerror=&quot;/);
});

test('with the guard, dialog titles, texts, buttons and shortcut arguments stay text', () => {
  const f7 = fakeF7();
  guardFramework7Html(f7);
  f7.dialog.create({ title: `Supprimer ${ATTACK} ?`, text: ATTACK, content: '<div class="dialog-input-field"></div>', buttons: [{ text: ATTACK, onClick: () => {} }] });
  const [d] = f7.seen.dialog;
  for (const value of [d.title, d.text, d.buttons[0].text]) assert.doesNotMatch(value, /<img/);
  assert.equal(typeof d.buttons[0].onClick, 'function');
  assert.equal(d.content, '<div class="dialog-input-field"></div>', 'content is the app\'s markup, left as is');

  // f7.dialog.prompt(text, title, ok, cancel, defaultValue): the default value goes into an attribute.
  const ok = () => {};
  f7.dialog.prompt(ATTACK, 'Lieu', ok, undefined, `"><img src=x onerror=alert(1)>`);
  const [text, title, callback, , value] = f7.seen.alert[0];
  assert.doesNotMatch(text, /<img/);
  assert.equal(title, 'Lieu');
  assert.equal(callback, ok);
  assert.equal(value, '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
});

test('with the guard, action sheet buttons stay text, the app\'s own title line keeps its markup', () => {
  const f7 = fakeF7();
  guardFramework7Html(f7);
  const buttons = retireSheetButtons({ title: `Retirer ${ATTACK} ?`, text: 'Il quitte vos listes.', reasons: [{ reason: 'sold', label: ATTACK }], none: 'Sans raison', onPick: () => {}, cancel: 'Annuler' });
  f7.actions.create({ buttons });
  const [group] = f7.seen.actions[0].buttons;
  assert.match(group[0].text, /^<span class="bc-retire-sheet--title">Retirer &lt;img/);
  assert.doesNotMatch(group[0].text, /<img/);
  assert.doesNotMatch(group[1].text, /<img/);
});

// ---- The sources -------------------------------------------------------------------------------------------------

const root = new URL('../../app/src/', import.meta.url);
const read = (/** @type {string} */ path) => readFileSync(new URL(path, root), 'utf8');
const sources = ['', 'components/', 'pages/', 'lib/'].flatMap((dir) =>
  readdirSync(new URL(dir, root))
    .filter((f) => /\.(svelte|js)$/.test(f))
    .map((f) => [`${dir}${f}`, read(`${dir}${f}`).replace(/<style[\s\S]*?<\/style>/g, '')]),
);
// (the style blocks are left out: CSS has its own `content:`)
const users = (/** @type {RegExp} */ pattern) => sources.filter(([, text]) => pattern.test(text)).map(([path]) => path).sort();

test('the guard is installed on the app before any dialog can open', () => {
  const app = read('App.svelte');
  assert.match(app, /import \{ guardFramework7Html \} from '\.\/lib\/f7-html-guard\.js'/);
  const guard = app.indexOf('guardFramework7Html(f7)');
  assert.ok(guard > 0 && guard < app.indexOf('if (sideWindow)', guard - 400), 'guarded in onMount, before the side windows return');
});

test('Framework7\'s modal classes are only reached through the guarded app instance', () => {
  // framework7.js registers the components; nothing else imports their classes.
  assert.deepEqual(users(/framework7\/components\/(dialog|toast|actions|notification|popover)/), ['framework7.js']);
  // (`new Notification(` is the browser's, not Framework7's.)
  assert.deepEqual(users(/\bnew (Dialog|Toast|Actions)\s*\(/), []);
});

test('no new HTML sink appears outside the files read for it', () => {
  // Every interpolated value in these files goes through escapeHtml() (or is a constant of the app).
  assert.deepEqual(users(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(/), ['components/DesktopSitePosMap.svelte', 'lib/slate-share.js', 'pages/Logbook.svelte']);
  // {@html}: static icons, the app's own policy and terms files (Benthic+ and the free version), the escaped plan slate, and a
  // species' Wikipedia paragraphs (task 2026-12-30-692), sanitised by lib/species-article.js (tests/app/species-article.test.mjs).
  assert.deepEqual(users(/\{@html\s/), ['components/AccountManage.svelte', 'components/FirstLaunchBenthicPlus.svelte', 'components/FreeTermsDialog.svelte', 'components/PlanSlate.svelte', 'components/SharedSitesTerms.svelte', 'components/SpeciesArticle.svelte', 'pages/About.svelte', 'pages/AboutText.svelte', 'pages/Settings.svelte']);
  // A dialog's or popover's `content` is raw HTML (lib/kit-name-ios.js: a constant field; the kit's name goes in as the input's value).
  assert.deepEqual(users(/\bcontent:\s*[`'"]/), ['lib/account-name.js', 'lib/kit-name-ios.js', 'lib/popup-menu.js', 'lib/replace-logbook-ui.js', 'pages/Download.svelte', 'pages/Settings.svelte']);
  assert.deepEqual(users(/f7\.(dialog|popover|actions)\.create\(\{[^\n]*\bcontent[,\s}]/), ['pages/Account.svelte']);
  // trustedHtml(): markup of the app whose values are escaped.
  assert.deepEqual(users(/\btrustedHtml\(/), ['lib/action-sheet.js', 'lib/f7-html-guard.js', 'lib/html.js', 'pages/Account.svelte']);
  // No local copy of an escaping function that could drift: the dialogs and menus use lib/html.js.
  for (const path of ['lib/action-sheet.js', 'lib/popup-menu.js', 'lib/replace-logbook-ui.js', 'pages/Account.svelte']) assert.doesNotMatch(read(path), /const escape(Html)? = /, path);
});
