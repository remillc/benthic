// SPDX-License-Identifier: GPL-2.0
// The diver's one name (Christian's decision of 1 December 2026) and « Équipement réuni » (task 2026-12-07-534), run by tests/e2e/navigation.mjs
// (`--one-name-only`) on the Android phone, the iPhone, the Android tablet, the iPad and the desktop:
//  - the account's name, answered by a fake server (`window.__accountApi`), shows in the account sheet (with the e-mail under
//    it), the Android avatar, the iPad sidebar's account row, Profil (hero), Informations, the emergency sheet and « Gérer le
//    compte »; edited in Informations it is sent to the server (PATCH) and every place shows it; renamed on another device (the
//    push channel's account event) every place follows; with the data key missing it still shows in Informations;
//  - the join asks nothing: after the sync joined this device's equipment, « Équipement réuni » shows once with the counts and
//    « OK »; a join with nothing to count shows nothing; no « En attente » line on the account sheet nor the iPad sidebar.
// With BC_SHOTS=<folder> each screen is also saved as a screenshot.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function oneNameFlows(h) {
  const { openTab, sleep, expect, shot } = h;
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `one-name-${name}`);
  };
  const EMAIL = 'diver@benthic.test';
  const waitFor = async (tab, fn, arg, tries = 40) => {
    for (let i = 0; i < tries; i++) {
      if (await tab.run(fn, arg)) return true;
      await sleep(200);
    }
    return false;
  };

  /** A fake server for the account: GET and PATCH /v1/account, the calls kept in `window.__nameCalls`. */
  const fakeServer = (tab, name) =>
    tab.run(
      async ({ name, email }) => {
        await import('/src/lib/benthic-plus-account.js');
        window.__serverName = name;
        window.__nameCalls = [];
        window.__accountApi({
          sessionToken: async () => 'e2e',
          api: {
            accountOverview: async () => (window.__nameCalls.push('GET'), { email, name: window.__serverName, signInMethod: 'email', subscription: { subscribed: true } }),
            renameAccount: async (_s, n) => (window.__nameCalls.push(`PATCH ${n}`), (window.__serverName = n), { email, name: n, signInMethod: 'email', subscription: { subscribed: true } }),
            deleteAccount: async () => {},
          },
        });
        return 1;
      },
      { name, email: EMAIL },
    );

  /** Opens or closes the account sheet; on the iPad the popover opens from the sidebar's account row, as a touch does. */
  const openSheet = async (tab, open, ipad = false) => {
    if (ipad && open) {
      // From 1180 pt the sidebar stays open, with no button (to-do #431).
      const folded = await tab.run(() => !document.documentElement.classList.contains('bc-sidebar-docked'));
      if (folded) {
        await tab.run(() => ([...document.querySelectorAll('.view.tab-active .bc-sidebar-button')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
        await waitFor(tab, () => !!document.querySelector('#bc-sidebar.panel-in'));
        await sleep(300);
      }
      await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('#bc-sidebar .bc-nav-rail-account'))?.click(), 1));
      await waitFor(tab, () => !!document.querySelector('.popover.bc-account-popover.modal-in'));
      await sleep(500);
      return;
    }
    await tab.run(async (o) => {
      const n = await import('/src/lib/navigation.svelte.js');
      n.navigation.accountOpen = o;
      if (!o) n.closeSidebar();
      return 1;
    }, open);
    await sleep(800);
  };
  /** What the open account sheet (or the desktop's) shows. */
  const readSheet = (tab) =>
    tab.run(() => {
      const root = document.querySelector('.bc-account-sheet.modal-in, .popover.bc-account-popover.modal-in, .bc-desktop-account');
      return { open: !!root, text: (root?.textContent ?? '').replace(/\s+/g, ' ') };
    });
  const goto = async (tab, path, selector) => {
    await tab.run(async (p) => (await import('/src/lib/navigation.svelte.js')).openOver(p), path);
    await waitFor(tab, (s) => !!document.querySelector(s), selector);
    await sleep(400);
  };
  const textOf = (tab, selector) => tab.run((s) => [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim()).join(' | '), selector);

  /** Every place that shows the name. */
  const checkPlaces = async (name, tab, expected, { phone, ipad, step }) => {
    await openSheet(tab, true, ipad);
    const sheet = await readSheet(tab);
    expect(`${name} (${step}): the account sheet shows the name, then the e-mail`, { open: true, name: true, email: true }, { open: sheet.open, name: sheet.text.includes(expected), email: sheet.text.includes(EMAIL) });
    if (step === 'server') await snap(tab, `${name}-sheet`);
    await openSheet(tab, false);
    if (phone && !ipad) expect(`${name} (${step}): the avatar has the name's initial`, expected.charAt(0), (await textOf(tab, '.bc-account-avatar--circle')).trim().charAt(0));
    if (ipad) expect(`${name} (${step}): the sidebar's account row shows the name`, expected, await tab.run(() => document.querySelector('.bc-nav-rail-account--name')?.textContent?.trim() ?? ''));
    await goto(tab, '/profile', '.page-current .bc-profile--name, .bc-profile-nav--name');
    expect(`${name} (${step}): Profil shows the name`, true, (await textOf(tab, '.page-current .bc-profile--name, .bc-profile-nav--name')).includes(expected));
    if (step === 'server') await snap(tab, `${name}-profile`);
    await goto(tab, '/profile/info', '.page-current .bc-profile-info--value');
    expect(`${name} (${step}): Informations shows the name`, expected, await tab.run(() => document.querySelector('.page-current .bc-profile-info--row-icon .bc-profile-info--value')?.textContent?.trim() ?? ''));
    await goto(tab, '/profile/emergency', '.page-current .bc-emergency--name');
    expect(`${name} (${step}): the emergency sheet shows the name`, expected, await tab.run(() => document.querySelector('.page-current .bc-emergency--name')?.textContent?.trim() ?? ''));
    if (step === 'server') await snap(tab, `${name}-emergency`);
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openManageAccount());
    await waitFor(tab, () => !!document.querySelector('.bc-account-manage--name'));
    await sleep(500);
    expect(`${name} (${step}): « Gérer le compte » shows the name`, expected, await tab.run(() => [...document.querySelectorAll('.bc-account-manage--name')].pop()?.textContent?.trim() ?? ''));
    if (step === 'server') await snap(tab, `${name}-manage`);
    await tab.run(async () => {
      const n = (await import('/src/lib/navigation.svelte.js')).navigation;
      n.manageOpen = false;
      return 1;
    });
    await sleep(500);
  };

  const walk = async (name, tab, { phone = false, ipad = false, edit = false } = {}) => {
    await sleep(1500);
    await fakeServer(tab, 'Valérie Tremblay');
    await tab.run(async (email) => {
      await import('/src/lib/benthic-plus-state.svelte.js');
      await import('/src/lib/diver-name.svelte.js');
      window.__benthicPlusAccount({ signedIn: true, subscribed: true, email });
      return 1;
    }, EMAIL);
    const loaded = await waitFor(tab, () => window.__diverName.diverName() === 'Valérie Tremblay');
    expect(`${name}: the account's name is read at sign-in`, true, loaded);
    await checkPlaces(name, tab, 'Valérie Tremblay', { phone, ipad, step: 'server' });

    if (edit) {
      // Edited in Informations: the account's name on the server, every place follows.
      await goto(tab, '/profile/info', '.page-current .bc-profile-info--edit-button');
      await tab.run(() => (document.querySelector('.page-current .bc-profile-info--edit-button').click(), 1));
      await waitFor(tab, () => !!document.querySelector('.page-current .bc-profile-info--editing input'));
      await tab.run(() => {
        const input = /** @type {HTMLInputElement} */ (document.querySelector('.page-current .bc-profile-info--editing input'));
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return 1;
      });
      await sleep(300);
      const emptied = await tab.run(() => !/** @type {HTMLButtonElement} */ (document.querySelector('.bc-profile-info--save')).disabled);
      // 2 December 2026: an empty name may be saved (it clears the account's name; the e-mail shows instead).
      expect(`${name}: an emptied name can be saved (« Enregistrer » on)`, true, emptied);
      await tab.run(() => {
        const input = /** @type {HTMLInputElement} */ (document.querySelector('.page-current .bc-profile-info--editing input'));
        input.value = 'Valérie T.';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return 1;
      });
      await sleep(300);
      await snap(tab, `${name}-info-edit`);
      await tab.run(() => (document.querySelector('.bc-profile-info--save').click(), 1));
      await waitFor(tab, () => !document.querySelector('.page-current .bc-profile-info--editing'));
      await sleep(400);
      expect(`${name}: the edit is sent to the account`, true, await tab.run(() => window.__nameCalls.includes('PATCH Valérie T.')));
      await checkPlaces(name, tab, 'Valérie T.', { phone, ipad, step: 'edited' });
    }

    // Renamed on another device: the push channel's account event.
    await tab.run(async () => {
      window.__serverName = 'Tom';
      (await import('/src/lib/benthic-plus-account.js')).accountChanged();
      return 1;
    });
    expect(`${name}: a rename on another device reaches this one`, true, await waitFor(tab, () => window.__diverName.diverName() === 'Tom'));
    await checkPlaces(name, tab, 'Tom', { phone, ipad, step: 'pushed' });

    // The data key missing: the name is not sealed, it still shows.
    await tab.run(async () => {
      (await import('/src/lib/locked-data.svelte.js')).accountLock.locked = true;
      return 1;
    });
    await goto(tab, '/profile/info', '.page-current [data-locked-card]');
    const locked = await tab.run(() => ({ card: !!document.querySelector('.page-current [data-locked-card]'), name: document.querySelector('.page-current .bc-profile-info--locked-name .bc-profile-info--value')?.textContent?.trim() ?? '' }));
    // A tablet and the desktop show the locked « Mon profil » in a full-page column instead of the Informations pane (task
    // 2026-12-05-500, *-chiffre-verrouille mock-ups): it has no name row; the phones keep the name under the card.
    expect(`${name}: data key missing, the name still shows in Informations`, { card: true, name: phone ? 'Tom' : '' }, locked);
    await snap(tab, `${name}-locked`);
    await tab.run(async () => {
      (await import('/src/lib/locked-data.svelte.js')).accountLock.locked = false;
      return 1;
    });

    // The sync joined this device's equipment by itself: « Équipement réuni », once, with the counts; nothing waits.
    await tab.run(async () => {
      const s = (await import('/src/lib/account-sync.svelte.js')).accountSync;
      // 'idle': the recovery key offer, due after a synced run, stays out of this check.
      s.status = 'idle';
      s.keyMissing = false;
      s.differentAccount = false;
      s.joined = { recognised: 12, added: 3, separate: 2 };
      return 1;
    });
    const shown = await waitFor(tab, () => !!document.querySelector('.bc-joined'));
    const dialog = await tab.run(() => {
      const d = document.querySelector('.bc-joined');
      return {
        title: d?.querySelector('h2')?.textContent?.trim() ?? '',
        texts: [...(d?.querySelectorAll('p') ?? [])].map((p) => p.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
        buttons: [...(d?.querySelectorAll('button') ?? [])].map((x) => x.textContent?.trim() ?? ''),
      };
    });
    expect(`${name}: « Équipement réuni » after the join`, {
      shown: true,
      title: 'Équipement réuni',
      texts: JSON.stringify([
        'L’équipement de cet appareil est maintenant dans votre compte et se synchronise avec vos autres appareils : 12 pièces reconnues, 3 ajoutées.',
        '2 pièces semblables sont gardées séparément. Si c’est la même pièce, fusionnez-les depuis leur fiche dans Équipement.',
      ]),
      buttons: JSON.stringify(['OK']),
    }, { shown, ...dialog, texts: JSON.stringify(dialog.texts), buttons: JSON.stringify(dialog.buttons) });
    await snap(tab, `${name}-joined`);
    await tab.run(() => (document.querySelector('.bc-joined [data-action="ok"]').click(), 1));
    await sleep(600);
    expect(`${name}: « OK » closes it for good`, { open: false, joined: null }, await tab.run(async () => ({
      open: !!document.querySelector('.bc-joined'),
      joined: (await import('/src/lib/account-sync.svelte.js')).accountSync.joined,
    })));
    // Nothing to count: no dialog.
    await tab.run(async () => {
      (await import('/src/lib/account-sync.svelte.js')).accountSync.joined = { recognised: 0, added: 0, separate: 0 };
      return 1;
    });
    await sleep(1000);
    expect(`${name}: no dialog when the join counted nothing`, false, await tab.run(() => !!document.querySelector('.bc-joined')));
    if (ipad) expect(`${name}: the sidebar's account row says nothing waits`, false, /En attente|Waiting:/.test(await tab.run(() => document.querySelector('.bc-nav-rail-account--line')?.textContent ?? '')));
    await openSheet(tab, true, ipad);
    expect(`${name}: no « En attente » line on the sheet`, false, await tab.run(() => !!document.querySelector('.bc-sync-status--join')));
    await tab.run(async () => {
      (await import('/src/lib/navigation.svelte.js')).navigation.accountOpen = false;
      return 1;
    });
    await sleep(300);
  };

  for (const [name, args, opts] of [
    ['android phone', [390, 844, true, false, false, { theme: 'md' }], { phone: true, edit: true }],
    ['iphone', [390, 844, true, false, false, { theme: 'ios' }], { phone: true }],
    ['android tablet', [1280, 800, false, false, false, { theme: 'md' }], {}],
    ['ipad', [1180, 820, false, false, false, { theme: 'ios' }], { ipad: true }],
    ['desktop', [1400, 900, false, false, true, { theme: 'md' }], { edit: true }],
  ]) {
    console.log(`One name: ${name}`);
    const tab = await openTab(...args);
    try {
      await walk(name, tab, opts);
    } finally {
      await tab.run(async () => {
        (await import('/src/lib/benthic-plus-account.js')).useAccountApi(null);
        return 1;
      }).catch(() => {});
      tab.ws.close();
    }
  }
}
