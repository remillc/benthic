// The diver's one name (Christian's decision of 1 December 2026): with an account the account's name (GET and PATCH
// /v1/account) is the name everywhere; the profile's own name moves to the account once, then the profile keeps none.
// Without an account the name stays in the profile, on the device. And « Jumeler cet appareil » opens by itself once per
// device and account, then the account sheets' sync line opens it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedNameOf, cachedNameValue, nameMigration, pickDiverName, sameAccount } from '../../app/src/lib/diver-name.js';
import { joinAskedFor, withJoinAsked } from '../../app/src/lib/account-sync-screens.js';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

test('the name shown: the account’s with an account (the profile’s until it moved), the profile’s without', () => {
  assert.equal(pickDiverName({ account: true, accountName: 'Tom', profileName: 'Christian' }), 'Tom');
  assert.equal(pickDiverName({ account: true, accountName: '', profileName: 'Christian' }), 'Christian');
  assert.equal(pickDiverName({ account: true, accountName: '', profileName: '' }), '');
  assert.equal(pickDiverName({ account: false, accountName: 'Tom', profileName: 'Christian' }), 'Christian');
  assert.equal(pickDiverName({ account: false, accountName: 'Tom', profileName: '' }), '');
});

test('the migration: an account without a name takes the profile’s; the profile’s own name is then removed', () => {
  assert.deepEqual(nameMigration({ accountName: '', profileName: 'Christian' }), { push: 'Christian', drop: true });
  assert.deepEqual(nameMigration({ accountName: 'Tom', profileName: 'Christian' }), { push: '', drop: true });
  assert.deepEqual(nameMigration({ accountName: 'Tom', profileName: '' }), { push: '', drop: false });
  assert.deepEqual(nameMigration({ accountName: '', profileName: '' }), { push: '', drop: false });
});

test('the remembered name belongs to one account', () => {
  const raw = cachedNameValue('Diver@Benthic.test', 'Tom');
  assert.equal(cachedNameOf(raw, 'diver@benthic.test'), 'Tom');
  assert.equal(cachedNameOf(raw, 'other@benthic.test'), '');
  assert.equal(cachedNameOf(null, 'diver@benthic.test'), '');
  assert.equal(cachedNameOf('{not json', 'diver@benthic.test'), '');
  assert.equal(sameAccount('', ''), false);
});

test('the join is remembered per account, once', () => {
  let raw = null;
  assert.equal(joinAskedFor(raw, 'a@b.c'), false);
  raw = withJoinAsked(raw, 'A@b.c');
  assert.equal(joinAskedFor(raw, 'a@b.c'), true);
  assert.equal(joinAskedFor(raw, 'other@b.c'), false);
  assert.equal(withJoinAsked(raw, 'a@b.c'), raw);
  raw = withJoinAsked(raw, 'other@b.c');
  assert.deepEqual(JSON.parse(raw), ['a@b.c', 'other@b.c']);
  assert.equal(joinAskedFor('broken', 'a@b.c'), false);
  assert.deepEqual(JSON.parse(withJoinAsked('broken', 'a@b.c')), ['a@b.c']);
});

test('one shared name: the server’s answer, the migration, a rename here and on another device, the free mode', async () => {
  const { useAccountApi, accountChanged } = await import('../../app/src/lib/benthic-plus-account.js');
  const { setBenthicPlusAccount, benthicPlusAccount } = await import('../../app/src/lib/benthic-plus-state.svelte.js');
  const { diver, changeProfile, loadProfile } = await import('../../app/src/lib/profile.svelte.js');
  const { emptyInfo } = await import('../../app/src/lib/profile.js');
  const { diverName, refreshAccountName, saveDiverName, accountIdentity } = await import('../../app/src/lib/diver-name.svelte.js');
  const { deviceStore } = await import('../../app/src/lib/device-store.js');

  let serverName = '';
  const calls = [];
  useAccountApi({
    sessionToken: async () => 'tok',
    api: {
      accountOverview: async () => (calls.push('GET'), { email: 'diver@benthic.test', ...(serverName ? { name: serverName } : {}) }),
      renameAccount: async (_session, name) => (calls.push(`PATCH ${name}`), (serverName = name), { email: 'diver@benthic.test', name }),
      deleteAccount: async () => {},
    },
  });
  try {
    // Free mode: the profile's name, on this device.
    setBenthicPlusAccount({ signedIn: false });
    await changeProfile((p) => p.saveInfo({ ...emptyInfo(), fullName: 'Christian Rémillard', bloodGroup: 'A+' }));
    assert.equal(diverName(), 'Christian Rémillard');
    await saveDiverName('Christian R.');
    assert.equal(diver.info.fullName, 'Christian R.', 'without an account the profile keeps the name');
    assert.deepEqual(calls, []);

    // Signed in, the account has no name: it takes the profile's, and the profile keeps none.
    setBenthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' });
    await refreshAccountName();
    assert.deepEqual(calls, ['GET', 'PATCH Christian R.']);
    await loadProfile();
    assert.equal(diver.info.fullName, '', 'the profile no longer keeps its own name');
    assert.equal(diver.info.bloodGroup, 'A+', 'the rest of the profile stays');
    assert.equal(diverName(), 'Christian R.');
    assert.equal(cachedNameOf(deviceStore.getItem('bc.accountName'), 'diver@benthic.test'), 'Christian R.');

    // A rename here: the account's name, at once.
    await saveDiverName('  Tom  ');
    assert.equal(serverName, 'Tom');
    assert.equal(diverName(), 'Tom');
    assert.equal(diver.info.fullName, '');

    // Renamed on another device: the push channel's account event reads it again.
    serverName = 'Thomas';
    accountChanged();
    for (let i = 0; i < 50 && accountIdentity.name !== 'Thomas'; i++) await new Promise((r) => setTimeout(r, 5));
    assert.equal(diverName(), 'Thomas');

    // A profile name that comes back (another device of an older version): the account's name wins, the profile's goes.
    await changeProfile((p) => p.saveInfo({ ...diver.info, fullName: 'Old Name' }));
    assert.equal(diverName(), 'Thomas');
    calls.length = 0;
    await refreshAccountName();
    assert.deepEqual(calls, ['GET'], 'an account that has a name is never renamed from the profile');
    assert.equal(diver.info.fullName, '');

    // Signed out: the device's own (empty) name again.
    setBenthicPlusAccount({ signedIn: false });
    assert.equal(diverName(), '');
    assert.equal(benthicPlusAccount.signedIn, false);
  } finally {
    useAccountApi(null);
    setBenthicPlusAccount({ signedIn: false });
  }
});

test('every place shows and edits the one name', () => {
  for (const file of ['components/AccountSheet.svelte', 'components/DesktopAccountSheet.svelte']) {
    assert.match(read(file), /const fullName = \$derived\(benthicPlusAccount\.signedIn \? diverName\(\) : ''\);/, file);
  }
  for (const file of ['components/NavRailAccount.svelte', 'components/AccountAvatar.svelte']) {
    assert.match(read(file), /const who = \$derived\(\(benthicPlusAccount\.signedIn \? diverName\(\) : ''\) \|\| email\);/, file);
  }
  assert.match(read('components/ProfileNav.svelte'), /diverName\(\) \|\| hero\.name/);
  assert.match(read('pages/ProfileCerts.svelte'), /\{#if diverName\(\)\}/);
  for (const file of ['pages/EmergencySheet.svelte', 'pages/EmergencyContent.svelte']) {
    assert.match(read(file), /buildSheet\(\{ info: \{ \.\.\.diver\.info, fullName: diverName\(\) \}/, file);
  }
  const info = read('pages/ProfileInfo.svelte');
  assert.match(info, /fullName = diverName\(\);/);
  // An empty name is saved too (2 December 2026): it clears the account's name.
  assert.match(info, /if \(name !== accountName\(\)\) await saveDiverName\(name\);/);
  assert.match(info, /p\.saveInfo\(nameIsAccounts\(\) \? \{ \.\.\.draft, fullName: '' \} : draft\)/);
  // The data key missing: the name still shows under the amber card.
  assert.match(info, /\{#snippet locked\([\s\S]*?<LockedDataCard \/>[\s\S]*?\{@render nameRow\(\)\}/);
  assert.match(read('lib/validation.svelte.js'), /return \{ name: diverName\(\), role:/);
  assert.match(read('lib/share.js'), /\(await import\('\.\/diver-name\.svelte\.js'\)\)\.diverName\(\)/);
  assert.match(read('App.svelte'), /untrack\(\(\) => void refreshAccountName\(\)\)/);
});

test('no screen text says the name is encrypted', async () => {
  const fr = JSON.parse(read('i18n/fr.json'));
  const en = JSON.parse(read('i18n/en.json'));
  assert.ok(!fr.accountSync.encrypted.welcomeText.includes('(nom,'));
  assert.ok(!en.accountSync.encrypted.welcomeText.includes('(name,'));
  assert.match(fr.diverProfile.info.lockNoteAccountNoDate, /n’est pas chiffré/);
  assert.match(read('pages/ProfileInfo.svelte'), /'diverProfile\.info\.lockNoteAccountLegacyBirthDate' : 'diverProfile\.info\.lockNoteAccountNoDate'/);
});

test('the join opens by itself once per account; the sync line of the sheets opens it again', () => {
  const flows = read('lib/account-sync-flows.svelte.js');
  assert.match(flows, /open\('join'\);\s*deviceStore\.setItem\(JOIN_ASKED_KEY, withJoinAsked\(deviceStore\.getItem\(JOIN_ASKED_KEY\), benthicPlusAccount\.email\)\);/);
  assert.match(flows, /export const joinDue = \(\) => !asked\.join && !joinAskedFor\(deviceStore\.getItem\(JOIN_ASKED_KEY\), benthicPlusAccount\.email\);/);
  // resetQuestions (a new sync run) clears only this run's flag, never the remembered one.
  assert.match(flows, /export function resetQuestions\(\) \{\s*asked\.join = false;\s*asked\.different = false;\s*\}/);
  const status = read('components/SyncStatus.svelte');
  assert.match(status, /const join = \$derived\(!!detail && sync !== 'syncing' && joinWaiting\(\)\);/);
  assert.match(status, /<button type="button" class="bc-sync-status--line bc-sync-status--join" onclick=\{pair\}>/);
  assert.match(status, /navigation\.accountOpen = false;\s*closeSidebar\(\);\s*void openJoin\(\);/);
  const fr = JSON.parse(read('i18n/fr.json'));
  assert.equal(fr.accountSync.join.waiting, 'En attente : jumeler cet appareil');
  assert.equal(fr.accountSync.join.doneTitle, 'Appareil jumelé');
});
