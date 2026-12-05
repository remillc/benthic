// SPDX-License-Identifier: GPL-2.0
// Encrypted data on a device without the key (task 2026-12-01-467), run by tests/e2e/navigation.mjs (`--encrypted-only`) on
// the Android phone, the iPhone, the Android tablet, the iPad and the desktop: the Profil's amber card names this device and
// its button opens the step; the rows read « Chiffré »; « Saisir ma clé de secours » opens the key page, which groups the key by
// four as it is typed, counts it, refuses the characters outside base32 and enables « Ouvrir mes informations » at 26; the
// approving device's prompt names the requesting device by its kind and shows the code in tiles. The locked state and the request
// are driven through the app's own modules. With BC_SHOTS=<folder> each screen is also saved as a screenshot.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function encryptedDataFlows(h) {
  const { openTab, sleep, expect, shot } = h;
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `encrypted-${name}`);
  };

  const walk = async (name, tab, { wide = false } = {}) => {
    await sleep(1500);
    await tab.run(async () => {
      await import('/src/lib/benthic-plus-state.svelte.js');
      window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' });
      return 1;
    });
    await sleep(300);
    await tab.run(async () => {
      // The request of the last step exists only here: the app's own look for requests, which closes a prompt whose request left
      // the server, stays off while the sync reads « offline ».
      (await import('/src/lib/account-sync.svelte.js')).accountSync.status = 'offline';
      (await import('/src/lib/locked-data.svelte.js')).accountLock.locked = true;
      (await import('/src/lib/account-sync-flows.svelte.js')).wireLockActions();
      return 1;
    });
    // The phone's home page carries the card; on a wide screen it stands in for the Informations pane.
    await tab.run(async (w) => (await import('/src/lib/navigation.svelte.js')).openOver(w ? '/profile/info' : '/profile'), wide);
    // The Profil's pages load on demand: wait for the card (up to 8 s) rather than a fixed time.
    for (let i = 0; i < 40 && !(await tab.run(() => !!document.querySelector('.page-current [data-locked-card]'))); i++) await sleep(200);
    await sleep(400);
    const profile = await tab.run(() => {
      const card = document.querySelector('.page-current [data-locked-card]');
      const rows = [...document.querySelectorAll('.page-current .bc-locked-line')].map((r) => r.textContent.trim());
      const sections = [...document.querySelectorAll('.page-current [data-locked-section]')].map((el) => el.getAttribute('data-locked-section')).join(',');
      return { card: !!card, title: card?.querySelector('h2')?.textContent ?? '', button: card?.querySelector('button')?.textContent ?? '', rows: rows.length > 0 && rows.every((r) => /^(Chiffré|Encrypted)$/.test(r)), sections };
    });
    expect(`${name}: the amber card and the « Chiffré » rows`, { card: true, rows: true }, { card: profile.card, rows: profile.rows });
    // Task 2026-12-05-500: « Mon profil » shows the two locked sections under the card.
    expect(`${name}: the locked sections Fiche d'urgence and Brevets et documents`, 'emergency,certs', profile.sections);
    // The title now starts with the device (« Ce téléphone n’a pas encore… »): read without case.
    expect(`${name}: the card names this device`, true, /(cet|ce|cette|this) /i.test(profile.title) && /(cet|ce|cette|this) /i.test(profile.button));
    await snap(tab, `${name}-profile`);

    await tab.run(() => /** @type {HTMLElement} */ (document.querySelector('.page-current [data-locked-card] button')).click());
    await sleep(600);
    expect(`${name}: the card's button opens the step`, 'welcome', await tab.run(() => document.querySelector('.bc-encrypted-step')?.getAttribute('data-page') ?? ''));
    await tab.run(() => /** @type {HTMLElement} */ (document.querySelector('.bc-encrypted-step [data-action="recovery-key"]')).click());
    await sleep(400);
    expect(`${name}: « Saisir ma clé de secours » opens the key page`, 'key', await tab.run(() => document.querySelector('.bc-encrypted-step')?.getAttribute('data-page') ?? ''));

    const type = (text) =>
      tab.run((v) => {
        const input = /** @type {HTMLInputElement} */ (document.querySelector('#bc-encrypted-step-key'));
        input.focus();
        input.value = v;
        input.setSelectionRange(v.length, v.length);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return 1;
      }, text);
    const read = () =>
      tab.run(() => ({
        value: /** @type {HTMLInputElement} */ (document.querySelector('#bc-encrypted-step-key')).value,
        help: document.querySelector('.bc-encrypted-step--key-help')?.textContent?.trim() ?? '',
        error: !!document.querySelector('.bc-encrypted-step--key-error'),
        open: !/** @type {HTMLButtonElement} */ (document.querySelector('[data-action="key-open"]')).disabled,
      }));
    await type('k7qf2mxa7tre wd4hpn6c');
    await sleep(150);
    let key = await read();
    expect(`${name}: the key grouped by four, counted, not yet complete`, { value: 'K7QF 2MXA 7TRE WD4H PN6C', count: true, error: false, open: false }, { value: key.value, count: /\b20\s(sur|of)\s26\b/.test(key.help), error: key.error, open: key.open });
    await snap(tab, `${name}-key`);
    await type('K7QF 2MXA 7TRE WD4H PN6C 9');
    await sleep(150);
    key = await read();
    expect(`${name}: a character outside base32 is refused`, { error: true, open: false }, { error: key.error, open: key.open });
    await type('K7QF 2MXA 7TRE WD4H PN6C ABCDEF');
    await sleep(150);
    key = await read();
    expect(
      `${name}: 26 valid characters enable « Ouvrir mes informations »`,
      { error: false, open: true, count: true, value: 'K7QF 2MXA 7TRE WD4H PN6C ABCD EF' },
      { error: key.error, open: key.open, count: /\b26\s(sur|of)\s26\b/.test(key.help), value: key.value },
    );
    await tab.run(() => /** @type {HTMLElement} */ (document.querySelector('[data-action="key-back"]')).click());
    await sleep(300);
    expect(`${name}: « Retour » goes back to the first page`, 'welcome', await tab.run(() => document.querySelector('.bc-encrypted-step')?.getAttribute('data-page') ?? ''));
    await tab.run(async () => (await import('/src/lib/account-sync-flows.svelte.js')).closeEncryptedStep());
    await sleep(300);

    // The device that approves: the request of an iPad.
    // The start's sync run may still end here; when it does the device stops approving and its requests are dropped, the prompt
    // with them (watchRequests). The request is shown once the sync has settled, and the sync then reads « offline ».
    for (let i = 0; i < 50 && (await tab.run(async () => (await import('/src/lib/account-sync.svelte.js')).accountSync.status)) === 'syncing'; i++) await sleep(200);
    await tab.run(async () => {
      (await import('/src/lib/account-sync.svelte.js')).accountSync.status = 'offline';
      return 1;
    });
    await sleep(500);
    await tab.run(async () => {
      (await import('/src/lib/account-sync-flows.svelte.js')).askApproval({ id: 'e2e-request', deviceName: 'iPad', code: '482913' });
      return 1;
    });
    for (let i = 0; i < 40 && !(await tab.run(() => document.querySelectorAll('.bc-pair-confirm .bc-pair-confirm--tile').length === 6)); i++) await sleep(200);
    await sleep(300);
    const prompt = await tab.run(() => {
      const d = document.querySelector('.bc-pair-confirm');
      return {
        title: d?.querySelector('h2')?.textContent ?? '',
        tiles: [...(d?.querySelectorAll('.bc-pair-confirm--tile') ?? [])].map((t) => t.textContent).join(''),
        actions: [...(d?.querySelectorAll('.bc-md3-dialog--actions button') ?? [])].map((b) => b.getAttribute('data-action')).join(','),
      };
    });
    expect(`${name}: the prompt names the requesting device and shows the code in tiles`, { title: true, tiles: '482913', actions: 'mismatch,refuse,confirm' }, { title: /^(Votre iPad demande|Your iPad is asking)/.test(prompt.title), tiles: prompt.tiles, actions: prompt.actions });
    await snap(tab, `${name}-approve`);
    await tab.run(async () => (await import('/src/lib/account-sync-flows.svelte.js')).putAsideRequest());
    await sleep(300);
    await tab.run(async () => {
      (await import('/src/lib/locked-data.svelte.js')).accountLock.locked = false;
      return 1;
    });
    // Task 2026-12-05-500: once the key is here, the card and the locked sections go.
    await sleep(600);
    expect(`${name}: with the key, no locked card nor locked section`, false, await tab.run(() => !!document.querySelector('.page-current [data-locked-card], .page-current [data-locked-section]')));
  };

  for (const [name, args, opts] of [
    ['android phone', [390, 844, true, false, false, { theme: 'md' }], {}],
    ['iphone', [390, 844, true, false, false, { theme: 'ios' }], {}],
    ['android tablet', [1280, 800, false, false, false, { theme: 'md' }], { wide: true }],
    ['ipad', [1180, 820, false, false, false, { theme: 'ios' }], { wide: true }],
    ['desktop', [1400, 900, false, false, true, { theme: 'md' }], { wide: true }],
  ]) {
    console.log(`Encrypted data: ${name}`);
    const tab = await openTab(...args);
    await walk(name, tab, opts);
    tab.ws.close();
  }
}
