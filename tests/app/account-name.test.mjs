// The account's name in « Gérer le compte » (task 2026-12-01-465): the client reads `name` from GET /v1/account and saves
// it with PATCH /v1/account (benthic-server task 466); an empty name is refused before any call; a server without the
// route (404) fails the save, and the screen shows the e-mail alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanAccountName, createServerApi, overviewOf, ServerError } from '../../app/src/lib/server-api.js';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

test('the overview keeps a name, trimmed; no name, a blank one or a wrong type: no name', () => {
  assert.equal(overviewOf({ email: 'a@b.c', name: '  Valérie   Tremblay ' }).name, 'Valérie Tremblay');
  for (const name of [undefined, null, '', '   ', 42, {}]) assert.equal('name' in overviewOf({ email: 'a@b.c', name }), false, String(name));
});

test('cleanAccountName: trims, joins inner white space, keeps 80 characters at most', () => {
  assert.equal(cleanAccountName('\t Jean  \n Dupont '), 'Jean Dupont');
  assert.equal(cleanAccountName(''), '');
  assert.equal(cleanAccountName('   '), '');
  assert.equal(cleanAccountName(7), '');
  assert.equal([...cleanAccountName('é'.repeat(90))].length, 80);
});

test('renameAccount sends PATCH /v1/account with the clean name and answers the server\'s overview', async () => {
  const calls = [];
  const api = createServerApi({
    baseUrl: 'https://server.example',
    transport: async (req) => (calls.push(req), { status: 200, text: JSON.stringify({ email: 'a@b.c', name: 'Jean Dupont', signInMethod: 'email' }) }),
  });
  const overview = await api.renameAccount('tok', '  Jean   Dupont ');
  assert.deepEqual(calls, [{ method: 'PATCH', url: 'https://server.example/v1/account', body: { name: 'Jean Dupont' }, headers: { Authorization: 'Bearer tok' } }]);
  assert.equal(overview.name, 'Jean Dupont');
  assert.equal(overview.email, 'a@b.c');
});

// 2 December 2026 (Christian's decision): an empty name is sent and clears the account's name on the server (benthic-server
// 549b7b5); it used to be refused before any call.
test('an empty name is sent as empty: it clears the account name', async () => {
  /** @type {any[]} */
  const calls = [];
  const api = createServerApi({ baseUrl: 'https://server.example', transport: async (req) => (calls.push(req), { status: 200, text: JSON.stringify({ email: 'a@b.c' }) }) });
  for (const name of ['', '   ', '\n\t']) await api.renameAccount('tok', name);
  assert.deepEqual(calls.map((c) => c.body), [{ name: '' }, { name: '' }, { name: '' }]);
});

test('a server without the route (404) or refusing the name (400) fails the save', async () => {
  for (const status of [404, 400]) {
    const api = createServerApi({ baseUrl: 'https://server.example', transport: async () => ({ status, text: JSON.stringify({ error: { code: status === 400 ? 'INVALID_REQUEST' : 'NOT_FOUND' } }) }) });
    await assert.rejects(api.renameAccount('tok', 'Jean'), (e) => e instanceof ServerError);
  }
});

test('the card shows the overview\'s name above the e-mail, with the pencil; the dialogs accept an empty name (2 December 2026)', () => {
  const manage = read('components/AccountManage.svelte');
  // The diver's one name (lib/diver-name.svelte.js, 1 December 2026).
  assert.match(manage, /const fullName = \$derived\(diverName\(\)\)/);
  assert.match(manage, /\{#if fullName\}<span class="bc-account-manage--name">\{fullName\}<\/span>\{\/if\}\s*<span class="bc-account-manage--email"/);
  assert.match(manage, /class="bc-account-manage--edit-name" aria-label=\{t\('account\.manage\.nameEdit'\)\} onclick=\{editName\}/);
  assert.match(manage, /if \(ios\) askAccountNameIos\(\{ name: fullName, onsave: saveName \}\);\s*else editingName = true;/);
  // Every place shows the server's answer at once: the name is saved through the shared module, which keeps the answer.
  assert.match(manage, /await saveDiverName\(name\);/);
  const shared = read('lib/diver-name.svelte.js');
  assert.match(shared, /keep\(email, \{ \.\.\.\(accountOverview\(\) \?\? \{\}\), \.\.\.answer, name: answer\.name \?\? '' \}\);/);
  // Renamed on another device: the push channel's account event reads the overview again.
  assert.match(shared, /onAccountChanged\(\(\) => void refreshAccountName\(\)\)/);
  const dialog = read('components/AccountNameDialog.svelte');
  assert.match(dialog, /disabled=\{saving\}/);
  const alert = read('lib/account-name.js');
  assert.match(alert, /bc-account-name-alert--off', saving\)/);
  // Focused, the caret after the text.
  for (const source of [dialog, alert]) assert.match(source, /input\?\.focus\(\);[\s\S]{0,200}input\?\.setSelectionRange\(end, end\);/);
});

// Christian's decisions of 1 December 2026: the caret after the name (nothing selected); the renewal on one line everywhere;
// the tablet and desktop dialog as high as its content; the classic iOS alert for every iOS alert.
test('no selection at opening, the renewal on one line, the dialog fits its content, the classic iOS alert', () => {
  for (const source of [read('components/AccountNameDialog.svelte'), read('lib/account-name.js')]) assert.ok(!source.includes('.select()'));
  const manage = read('components/AccountManage.svelte');
  assert.ok(!manage.includes("'account.manage.renews'"));
  assert.ok(manage.includes("t('account.manage.renewsBought', { date: formatDate(renews), store: storeName })"));
  assert.ok(read('components/AccountManageDialog.svelte').includes('const style = $derived(contentHeight ? `--f7-popup-tablet-height: min(${(ipad ? 56 : 64) + contentHeight}px, calc(100vh - 32px));` : \'\');'));
  const theme = read('theme.css');
  assert.match(theme, /\.ios \.dialog \{\s*--f7-dialog-width: 270px;\s*--f7-dialog-border-radius: 14px;/);
  assert.match(theme, /\.ios \.dialog \.dialog-buttons \{\s*gap: 0;\s*padding: 0;\s*border-top: 0\.5px solid var\(--bc-ios-alert-line\);/);
});

test('the desktop bridge sends PATCH and DELETE as themselves (they were GET)', () => {
  const bridge = readFileSync(new URL('../../desktop/bridge.cjs', import.meta.url), 'utf8');
  assert.match(bridge, /\['POST', 'PUT', 'PATCH', 'DELETE'\]\.includes\(request\?\.method\) \? request\.method : 'GET'/);
});

// Christian's decision of 1 December 2026: the iPhone's « Gérer le compte » is in iOS grouped lists (compte-ios-connecte).
test('the iPhone page uses the grouped lists, with « Le carnet reste sur cet iPhone » and no icon on the deletion row', () => {
  assert.match(read('pages/AccountManage.svelte'), /<AccountManage grouped=\{ios\} onclose=\{leave\} \/>/);
  const manage = read('components/AccountManage.svelte');
  assert.match(manage, /grouped && !columns \? 'account\.manage\.signOutTextIphone' : 'account\.manage\.signOutText'/);
  assert.ok(manage.includes('{#if icons.delete}<span class="bc-account-manage--tile bc-account-manage--tile-late">'));
  assert.match(manage, /iphone: \{[^}]*delete: '' \}/);
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8'));
  assert.equal(fr.account.manage.signOutTextIphone, 'Le carnet reste sur cet iPhone');
});

// Christian's decisions of 1 December 2026 (second round): the mock-ups' line icons on these screens, the used space in 600 on
// Android, tablet and desktop, the inset hairline on iPhone, the 0.2 dim behind iOS alerts, the red deletion action.
test('the mock-ups\' icons, the used space in 600, the iOS alert dim and the red deletion', () => {
  const manage = read('components/AccountManage.svelte');
  assert.ok(manage.includes("signOut: 'M10 17l5-5-5-5 M15 12H3 M14 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4'"), 'Android, tablet, desktop');
  assert.ok(manage.includes("signOut: 'M14 4h5v16h-5 M10 8l-4 4 4 4 M6 12h10'"), 'iPhone');
  assert.ok(manage.includes("signOut: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4 M14 8l4 4-4 4 M18 12H9'"), 'iPad');
  assert.ok(!/<Icon name="(download|logout|delete|chevron|openInNew)"/.test(manage));
  assert.match(manage, /<b class="bc-account-manage--used">\{formatStorageSize\(space\.used\)\}<\/b>/);
  assert.match(manage, /action: t\('account\.manage\.deleteConfirm'\),\s*danger: true,/);
  // The dim is the --bc-ios-alert-scrim variable (task 2026-12-02-479), black at 20 %.
  assert.match(read('theme.css'), /\.ios \.dialog-backdrop \{\s*background: var\(--bc-ios-alert-scrim\);/);
  assert.match(read('theme.css'), /--bc-ios-alert-scrim: rgb\(0 0 0 \/ 0\.2\);/);
});
