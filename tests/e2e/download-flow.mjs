// SPDX-License-Identifier: GPL-2.0
// The download from a dive computer, step by step (tasks 2026-11-23-357 and 358), run by tests/e2e/navigation.mjs
// (`--download-only`). The page is the app's own; only what the dive computer would give is replaced, in the page:
// the Bluetooth status, the scan, the progress events, the end of the download (`BenthicCore`, the module the page
// imports). The remembered computer and the dives come through the app's own state. With BC_SHOTS=<folder> each step is
// also saved as a screenshot, for a look against the task's mock-ups.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function downloadFlows(h) {
  const { openTab, sleep, expect, shot } = h;

  /** Replaces what the dive computer gives, in the page, and returns the controls the flow drives. */
  const fake = (tab, { remembered, offer }) =>
    tab.run(
      async (remembered, offer) => {
        const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(n));
        const { BenthicCore: core } = await import(url);
        const { logbook } = await import('/src/lib/logbook.svelte.js');
        const { computerOffer } = await import('/src/lib/inventory.svelte.js');
        const listeners = {};
        const calls = { download: 0, keep: 0, scan: 0, settings: 0, ask: 0, enable: 0 };
        window.__dl = { listeners, calls, computerOffer, logbook, core };
        core.bluetoothStatus = async () => ({ bluetooth: 'on', permission: 'granted' });
        core.bluetoothModels = async () => [
          { vendor: 'Shearwater', products: [{ name: 'Perdix 2', ble: true, classic: false }, { name: 'Petrel 3', ble: true, classic: false }] },
          { vendor: 'Suunto', products: [{ name: 'D5', ble: true, classic: false }] },
        ];
        core.startBluetoothScan = async () => (calls.scan++, undefined);
        core.stopBluetoothScan = async () => undefined;
        core.addListener = async (name, fn) => ((listeners[name] ||= []).push(fn), { remove: async () => undefined });
        core.getPrefs = async () => logbook.prefs;
        core.cancelDownload = async () => undefined;
        core.downloadPartial = async ({ action }) => (action === 'keep' ? (calls.keep++, { downloaded: 2, undo: '', diveComputerList: [] }) : { dives: 2 });
        core.downloadDives = (options) =>
          new Promise((resolve, reject) => {
            calls.download++;
            calls.options = options;
            window.__dl.finish = resolve;
            window.__dl.fail = (code) => reject(Object.assign(new Error(code), { code }));
          });
        core.listLoadedDives = async () => logbook.dives;
        logbook.prefs = { ...logbook.prefs, diveComputers: remembered ? [{ slot: 1, vendor: 'Shearwater', product: 'Perdix 2', device: 'LE:AA:BB:CC:DD:EE:01', name: 'Perdix 2' }] : [] };
        window.__dl.emit = (name, payload) => (listeners[name] ?? []).forEach((fn) => fn(payload));
        window.__dl.dive = (n) => ({ date: `2026-11-2${n}T10:0${n}:00`, maxDepthMm: 18000 + n * 3000, durationSeconds: 2400 + n * 300, profile: [0, 0, 300, 5000, 1200, 18000, 2000, 12000, 2400, 0] });
        window.__dl.offer = offer;
        return 1;
      },
      remembered,
      offer,
    );

  /** Opens the download page in the view on screen. */
  const open = (tab) =>
    tab.run(() => {
      const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
      view.f7View.router.navigate('/download');
      return 1;
    });
  const emit = (tab, name, payload) => tab.run((n, p) => (window.__dl.emit(n, p), 1), name, payload);
  const read = () => {
    const page = document.querySelector('.page.bc-download');
    const text = (el) => el?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
    const box = (el) => {
      const r = el?.getBoundingClientRect();
      return r ? { width: Math.round(r.width), height: Math.round(r.height), left: Math.round(r.left), top: Math.round(r.top) } : null;
    };
    const buttons = [...(page?.querySelectorAll('button, a.link') ?? [])].filter((b) => b.getClientRects().length).map((b) => text(b) || b.getAttribute('aria-label') || '');
    return {
      open: !!page,
      text: text(page?.querySelector('.bc-download--content')),
      title: text(page?.querySelector('.navbar .title, .bc-download--dialog-head h1')),
      buttons,
      mine: box(page?.querySelector('.bc-download--mine')),
      primary: box(page?.querySelector('.bc-download--primary')),
      dialog: box(page?.querySelector('.bc-download--dialog')),
      bar: box(page?.querySelector('.bc-download--actions-bar')),
      content: box(page?.querySelector('.bc-download--content')),
      pageBox: box(page),
    };
  };
  /** Taps the first visible button whose text matches. */
  const tap = (tab, pattern) =>
    tab.run((p) => {
      const re = new RegExp(p);
      const page = document.querySelector('.page.bc-download') ?? document;
      const b = [...page.querySelectorAll('button, a.link')].find((x) => x.getClientRects().length && (re.test((x.innerText || '').trim()) || re.test(x.getAttribute('aria-label') || '')));
      if (!b) return false;
      b.click();
      return true;
    }, pattern);
  // The test host may lack an action of the newer core and open the error report sheet; it is closed first so the picture shows the page.
  const shots = async (tab, name) => {
    if (!process.env.BC_SHOTS) return;
    await tab.run(() => ([...document.querySelectorAll('.sheet-modal.modal-in button')].find((b) => /Ne pas envoyer/.test(b.innerText))?.click(), 1));
    await sleep(700);
    await shot(tab, `download-${name}`);
  };

  /** @param {string} name @param {number} w @param {number} h @param {{ theme: 'md'|'ios', desktop?: boolean, mobile?: boolean, kind: string }} o */
  const walk = async (name, w, hgt, o) => {
    console.log(`Download flow: ${name}`);
    const slug = name.replace(/\W+/g, '-');
    const tabOpts = { theme: o.theme };
    const near = { phone: 'du téléphone', iphone: 'de l’iPhone', tablet: 'de la tablette' }[o.kind];

    // First time: nothing remembered, nothing found.
    let tab = await openTab(w, hgt, o.mobile ?? true, false, !!o.desktop, tabOpts);
    await fake(tab, { remembered: false });
    await open(tab);
    await sleep(1200);
    let page = await tab.run(read);
    expect(`${name}: title`, { open: true }, page);
    if (!o.desktop) {
      expect(`${name}: the search step, three steps and the help button`, { steps: true, help: true, tapHint: true }, {
        steps: /Allumez l’ordinateur de plongée\./.test(page.text) && /Mettez-le en mode transfert Bluetooth\./.test(page.text) && new RegExp(`moins d’un mètre ${near}`).test(page.text),
        help: page.buttons.includes('Mon ordinateur n’apparaît pas'),
        tapHint: /Dès qu’il apparaît, touchez-le pour lancer le téléchargement\./.test(page.text),
      });
    }
    expect(`${name}: the page title`, { title: 'Télécharger des plongées' }, page);
    await shots(tab, `${slug}-1-search`);
    // Something nearby: the choice (known computer, unknown device).
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:02', name: 'Petrel 3', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Petrel 3' } });
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:03', name: 'XR-300', le: true, classic: false, computer: null });
    await tab.run(async () => ((await import('/src/lib/settings.svelte.js')).settings.showAllBluetooth = true, 1));
    await sleep(600);
    page = await tab.run(read);
    expect(`${name}: another computer nearby has its own « Télécharger », an unknown one « Choisir le modèle »`, { tonal: true, choose: true }, {
      tonal: page.buttons.filter((b) => b === 'Télécharger').length >= 1,
      choose: page.buttons.includes('Choisir le modèle'),
    });
    await shots(tab, `${slug}-1b-choice-others`);
    tab.ws.close();

    // A remembered computer in range: one tap starts the download.
    tab = await openTab(w, hgt, o.mobile ?? true, false, !!o.desktop, tabOpts);
    await fake(tab, { remembered: true });
    await open(tab);
    await sleep(1200);
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:02', name: 'Petrel 3', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Petrel 3' } });
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:03', name: 'XR-300', le: true, classic: false, computer: null });
    await sleep(700);
    page = await tab.run(read);
    expect(`${name}: the choice shows « Votre ordinateur », its state and the hint`, { mine: true, inRange: true, hint: true, noRetelecharger: true }, {
      mine: /Votre ordinateur/.test(page.text) && /Perdix 2/.test(page.text),
      inRange: /À portée, prêt/.test(page.text),
      hint: o.desktop ? /Branchez l’ordinateur de plongée en USB/.test(page.text) : new RegExp(`près ${near}\\.`).test(page.text),
      noRetelecharger: !/Tout retélécharger/.test(page.text) && !page.buttons.includes('Tout retélécharger'),
    });
    if (!o.desktop) expect(`${name}: the remembered computer's button is full width, ${o.theme === 'ios' ? 50 : 56} high`, { height: o.theme === 'ios' ? 50 : 56 }, page.primary ?? {});
    else expect(`${name}: the desktop button is 48 px`, { height: 48 }, page.primary ?? {});
    if (o.desktop) expect(`${name}: the dialog is 640 px wide`, { width: 640 }, page.dialog ?? {});
    await shots(tab, `${slug}-2-choice`);
    // The ⋮ menu: « Tout retélécharger », « Montrer tous les appareils Bluetooth », « Aide au téléchargement ».
    expect(`${name}: the ⋮ button exists`, { more: true }, { more: await tap(tab, '^Plus d’options$') });
    await sleep(500);
    const menu = await tab.run(() => [...document.querySelectorAll('.popover.modal-in .item-title, .popover.modal-in .item-inner')].map((e) => e.innerText.trim()).filter(Boolean));
    expect(`${name}: the menu has the three items`, { all: true }, {
      all: ['Tout retélécharger', 'Montrer tous les appareils Bluetooth', 'Aide au téléchargement'].every((x) => menu.some((m) => m.startsWith(x))),
    });
    await shots(tab, `${slug}-3-menu`);
    await tab.run(() => ((window.__dl.calls.download = 0), 1));
    // One tap starts it (a click on the page first closes a menu left open).
    await tab.run(() => (document.querySelectorAll('.popover.modal-in').forEach((p) => p.f7Modal?.close?.()), 1));
    await sleep(300);
    const started = await tap(tab, '^Télécharger depuis Perdix 2$');
    await sleep(500);
    expect(`${name}: one tap on « Télécharger » starts the download`, { started: true, calls: 1 }, { started, calls: await tab.run(() => window.__dl.calls.download) });
    await shots(tab, `${slug}-4-connecting`);
    page = await tab.run(read);
    if (!o.desktop) expect(`${name}: the connection step`, { text: true }, { text: /Connexion au Perdix 2…/.test(page.text) && /La première fois, .* demande le code affiché sur l’ordinateur\./.test(page.text) });
    // Progress, two dives.
    await emit(tab, 'downloadProgress', { state: 'connected', fraction: 0.34, dives: 1, newDives: [await tab.run(() => window.__dl.dive(1))] });
    await emit(tab, 'downloadProgress', { state: 'connected', fraction: 0.46, dives: 2, newDives: [await tab.run(() => window.__dl.dive(2))] });
    await sleep(900);
    page = await tab.run(read);
    // Task 2026-12-05-515: « Lecture du … » first, the count (no time left for a download this short), the pill that names the computer.
    const pill = await tab.run(() => !!document.querySelector('.bc-download--keep-near svg'));
    // The ring at 168 px, the dives as « Plongée N » rows in a white card, « Arrêter » at its text width.
    const shape = await tab.run(() => {
      const page = document.querySelector('.page.bc-download');
      const ring = page?.querySelector('.bc-download-ring')?.getBoundingClientRect();
      const card = page?.querySelector('.bc-download-dives');
      const stop = [...(page?.querySelectorAll('button') ?? [])].find((b) => /Arrêter le téléchargement/.test(b.innerText));
      return {
        ring: Math.round(ring?.width ?? 0),
        card: !!card && getComputedStyle(card).borderTopLeftRadius === '20px',
        numbered: [...(card?.querySelectorAll('.bc-download-dives--number') ?? [])].every((n) => /^Plongée \d+$/.test(n.innerText.trim())),
        hug: !!stop && stop.getBoundingClientRect().width < 300,
      };
    });
    expect(`${name}: in progress, the ring, the card and the button`, { ring: 168, card: true, numbered: true, hug: true }, shape);
    expect(`${name}: in progress`, { received: true, noTime: true, reading: true, near: true, pill: true, chip: true, stop: true }, {
      received: /2 plongées reçues/.test(page.text),
      noTime: !/restante/.test(page.text),
      reading: /Lecture du Perdix 2…/.test(page.text) && /Reçues jusqu’ici/.test(page.text),
      near: o.desktop ? /Gardez le Perdix 2 près de cet ordinateur/.test(page.text) : new RegExp(`Gardez ${o.kind === 'iphone' ? 'l’iPhone' : o.kind === 'tablet' ? 'la tablette' : 'le téléphone'} près du Perdix 2`).test(page.text),
      pill,
      chip: /Nouvelle/.test(page.text),
      stop: page.buttons.includes('Arrêter le téléchargement'),
    });
    await shots(tab, `${slug}-5-progress`);
    // Connection lost.
    await tab.run(() => (window.__dl.fail('FAILED'), 1));
    await sleep(900);
    page = await tab.run(read);
    expect(`${name}: connection lost keeps the dives and offers to try again`, { lost: true, retry: true, close: true, kept: true }, {
      lost: /Connexion perdue/.test(page.text) && /Les 2 plongées reçues sont gardées dans le carnet\. Rapprochez l’ordinateur : le téléchargement reprendra où il s’est arrêté\./.test(page.text),
      retry: page.buttons.includes('Réessayer'),
      close: page.buttons.includes('Fermer'),
      kept: (await tab.run(() => window.__dl.calls.keep)) === 1,
    });
    await shots(tab, `${slug}-6-lost`);
    // Try again, then nothing new.
    await tap(tab, '^Réessayer$');
    await sleep(500);
    await tab.run(() => (window.__dl.finish({ downloaded: 0, vendor: 'Shearwater', product: 'Perdix 2', serial: 1, firmware: 1, undo: '', diveComputerList: [] }), 1));
    await sleep(800);
    page = await tab.run(read);
    expect(`${name}: Réessayer reads on; finished with the 2 dives kept`, { done: true, see: true }, {
      done: /2 nouvelles plongées/.test(page.text) && /Téléchargées du Perdix 2 et ajoutées au carnet\./.test(page.text),
      see: page.buttons.includes('Voir dans le carnet'),
    });
    await shots(tab, `${slug}-7-done`);
    // The same screen with the new computer offer (Benthic+).
    await tab.run(() => ((window.__dl.computerOffer.computer = { vendor: 'Shearwater', model: 'Shearwater Petrel 3', serial: '1', firmware: '1' }), 1));
    await sleep(600);
    page = await tab.run(read);
    expect(`${name}: the offer card « Ajouter le … à votre équipement ? »`, { offer: true, later: true, add: true }, {
      offer: /Ajouter le Perdix 2 à votre équipement \?/.test(page.text),
      later: page.buttons.includes('Plus tard'),
      add: page.buttons.includes('Ajouter'),
    });
    if (o.desktop) expect(`${name}: with the offer the footer has only « Voir dans le carnet »`, { onlySee: true }, { onlySee: page.buttons.includes('Voir dans le carnet') && !page.buttons.includes('Terminer') });
    await shots(tab, `${slug}-8-done-offer`);
    await tab.run(() => ((window.__dl.computerOffer.computer = null), 1));
    tab.ws.close();

    // Nothing new.
    tab = await openTab(w, hgt, o.mobile ?? true, false, !!o.desktop, tabOpts);
    await fake(tab, { remembered: true });
    await tab.run(async () => ((await import('/src/lib/device-store.js')).deviceStore.setItem('bc.downloadHistory', JSON.stringify({ 'AA:BB:CC:DD:EE:01': { at: '2026-11-20T09:00:00Z', lastDive: '2026-11-19T15:30:00' } })), 1));
    await open(tab);
    await sleep(1200);
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
    await sleep(500);
    page = await tab.run(read);
    expect(`${name}: the card says the last download`, { last: true }, { last: /Shearwater · dernier téléchargement le /.test(page.text) });
    await tap(tab, '^Télécharger depuis Perdix 2$');
    await sleep(400);
    await emit(tab, 'downloadProgress', { state: 'connected', fraction: 0.9, dives: 0, newDives: [] });
    await tab.run(() => (window.__dl.finish({ downloaded: 0, vendor: 'Shearwater', product: 'Perdix 2', serial: 1, firmware: 1, undo: '', diveComputerList: [] }), 1));
    await sleep(900);
    page = await tab.run(read);
    expect(`${name}: nothing new`, { title: true, text: true, last: true, end: true, again: true }, {
      title: /Aucune nouvelle plongée/.test(page.text),
      text: /Le carnet est déjà à jour avec le Perdix 2\./.test(page.text),
      last: /Dernière plongée reçue : /.test(page.text),
      end: page.buttons.includes('Terminer'),
      again: page.buttons.includes('Tout retélécharger…'),
    });
    await shots(tab, `${slug}-9-nothing`);
    // « Terminer » leaves.
    await tap(tab, '^Terminer$');
    await sleep(900);
    expect(`${name}: « Terminer » closes the download`, { open: false }, await tab.run(read));
    tab.ws.close();
  };

  /** The four states that stop a download (task 2026-11-24-378): the flow's layout, each with its disc, title, text and buttons. */
  const readState = () => {
    const page = document.querySelector('.page.bc-download, .page.bc-download-failed');
    // The visible text: a button that leaves the app also carries the hidden « , Ouvre une autre app » of its mark (task 471).
    const text = (el) => el?.innerText?.replace(/\s+/g, ' ').replace(/, (Ouvre une autre app|Opens another app)$/, '').trim() ?? '';
    const box = (el) => {
      const r = el?.getBoundingClientRect();
      return r ? { width: Math.round(r.width), height: Math.round(r.height), left: Math.round(r.left), top: Math.round(r.top), bottom: Math.round(r.bottom) } : null;
    };
    const disc = page?.querySelector('.bc-download--disc, .bc-download-failed--disc');
    const heading = page?.querySelector('.bc-download--title, .bc-download-failed--content h1');
    const body = page?.querySelector('.bc-download--text, .bc-download-failed--text');
    const buttons = [...(page?.querySelectorAll('button, a.link') ?? [])].filter((b) => b.getClientRects().length).map((b) => ({ label: text(b) || b.getAttribute('aria-label') || '', box: box(b) }));
    const column = page?.querySelector('.bc-download--content, .bc-download-failed--frame, .bc-download-failed--scroll');
    return {
      disc: box(disc),
      discColor: disc ? getComputedStyle(disc).backgroundColor : '',
      title: text(heading),
      titleAlign: heading ? getComputedStyle(heading).textAlign : '',
      text: text(body),
      points: page ? page.querySelectorAll('.bc-download-failed--number').length : 0,
      buttons,
      labels: buttons.map((b) => b.label),
      column: box(column),
      pageBox: box(page),
      window: { width: innerWidth, height: innerHeight },
    };
  };
  const press = (tab, pattern) =>
    tab.run((p) => {
      const re = new RegExp(p);
      const page = document.querySelector('.page.bc-download, .page.bc-download-failed');
      const b = [...page.querySelectorAll('button, a.link')].find((x) => x.getClientRects().length && re.test((x.innerText || '').replace(/, (Ouvre une autre app|Opens another app)$/, '').trim()));
      if (!b) return false;
      b.click();
      return true;
    }, pattern);
  const setStatus = (tab, status) =>
    tab.run((st) => {
      const c = window.__dl.core;
      c.bluetoothStatus = async () => st;
      c.requestBluetoothPermission = async () => (window.__dl.calls.ask++, { permission: 'denied', bluetooth: 'on' });
      c.openAppSettings = async () => (window.__dl.calls.settings++, undefined);
      c.enableBluetooth = async () => (window.__dl.calls.enable++, undefined);
      return 1;
    }, status);

  const stateWalk = async (name, w, hgt, o) => {
    console.log('Download states: ' + name);
    const slug = 'states-' + name.replace(/\W+/g, '-');
    const tabOpts = { theme: o.theme };
    const system = o.theme === 'ios' ? 'iOS' : 'Android';
    const who = o.theme === 'ios' ? (o.kind === 'tablet' ? 'de l’iPad' : 'de l’iPhone') : 'd’Android';
    const nearOf = { phone: 'du téléphone', iphone: 'de l’iPhone', tablet: 'de la tablette', desktop: 'de cet ordinateur' }[o.kind];
    const device = { phone: 'Le téléphone', iphone: 'L’iPhone', tablet: 'La tablette', desktop: 'Cet ordinateur' }[o.kind];
    const open1 = async (status) => {
      const tab = await openTab(w, hgt, o.mobile ?? true, false, !!o.desktop, tabOpts);
      await fake(tab, { remembered: true });
      await setStatus(tab, status);
      await open(tab);
      await sleep(1200);
      return tab;
    };
    /** The disc is 96 px and centred in its column; the title is centred; on a tablet the column is at most 640 px. */
    const layoutOf = (st) => {
      const centre = (b) => b.left + b.width / 2;
      return Object.values({
        disc96: st.disc?.width === 96 && st.disc?.height === 96,
        centred: !!st.disc && !!st.column && Math.abs(centre(st.disc) - centre(st.column)) <= 2,
        titleCentred: st.titleAlign === 'center',
        column: o.kind === 'tablet' ? st.column.width <= 640 : true,
      }).every(Boolean);
    };
    const layoutExpected = true;
    /** The iPhone (task 679, ios-autorisation-bluetooth*): an explanation sheet before the system's request, an alert after a refusal. */
    const iphone = o.kind === 'iphone';
    const alertOk = (tab) =>
      tab.run(() => {
        const d = document.querySelector('.dialog.modal-in');
        const title = d?.querySelector('.dialog-title')?.textContent?.trim() ?? '';
        const ok = [...(d?.querySelectorAll('.dialog-button') ?? [])].find((b) => b.textContent.trim() === 'OK');
        ok?.click();
        return title;
      });
    if (iphone) {
      const tab = await open1({ bluetooth: 'on', permission: 'prompt' });
      const sheet = await tab.run(() => {
        const s = document.querySelector('.bc-permission-ask');
        return { title: s?.querySelector('h2, .bc-permission-ask--title')?.textContent?.trim() ?? '', action: !!s?.querySelector('.bc-permission-ask--action'), continue: !!s?.querySelector('.bc-permission-ask--continue'), later: !!s?.querySelector('.bc-permission-ask--later') };
      });
      expect(name + ': the explanation sheet comes before the system request', { title: 'Trouver votre ordinateur de plongée', action: true, continue: true, later: true }, sheet);
      await shots(tab, slug + '-0-explanation');
      await tab.run(() => document.querySelector('.bc-permission-ask--continue')?.click());
      await sleep(600);
      const refusedTitle = await alertOk(tab);
      await sleep(400);
      expect(name + ': « Continuer » asks the permission; a refusal shows the alert, then « Autorisation refusée »', { ask: 1, alert: 'Bluetooth non autorisé', denied: true }, { ask: await tab.run(() => window.__dl.calls.ask), alert: refusedTitle, denied: (await tab.run(readState)).title === 'Autorisation refusée' });
      tab.ws.close();
    }
    // 1. Allow Bluetooth.
    let tab = iphone ? null : await open1({ bluetooth: 'on', permission: 'prompt' });
    let st = iphone ? null : await tab.run(readState);
    if (!iphone) {
    expect(name + ': « Autoriser le Bluetooth », its text and its button', { title: 'Autoriser le Bluetooth', text: true, allow: true, blue: true, layout: layoutExpected }, {
      title: st.title,
      // The bold line under it on the Android phone and tablet (android-telechargement-autorisation, task 679).
      text: st.text === system + ' demande l’autorisation « Appareils à proximité » pour trouver l’ordinateur de plongée. Benthic ne s’en sert pas pour autre chose.' + (o.desktop ? '' : ' Touchez « Autoriser » pour lui permettre d’utiliser le Bluetooth.'),
      allow: st.labels.includes('Autoriser'),
      blue: st.discColor === 'rgb(31, 92, 153)',
      layout: layoutOf(st),
    });
    const bAllow = st.buttons.find((x) => x.label === 'Autoriser');
    if (o.desktop) expect(name + ': the button is in the dialog footer, right-aligned', { right: true }, { right: !!bAllow && bAllow.box.left + bAllow.box.width > st.pageBox.left + st.pageBox.width / 2 + 100 });
    else expect(name + ': « Autoriser » is at the bottom', { bottom: true }, { bottom: !!bAllow && bAllow.box.bottom > st.window.height - 60 });
    await shots(tab, slug + '-1-permission');
    await press(tab, '^Autoriser$');
    await sleep(500);
    expect(name + ': « Autoriser » asks the permission; a refusal shows « Autorisation refusée »', { ask: 1, denied: true }, { ask: await tab.run(() => window.__dl.calls.ask), denied: (await tab.run(readState)).title === 'Autorisation refusée' });
    tab.ws.close();
    }
    // 2. Refused (the iPhone shows its alert first).
    tab = await open1({ bluetooth: 'on', permission: 'denied' });
    if (iphone) {
      const title = await alertOk(tab);
      await sleep(400);
      expect(name + ': a refused permission shows the alert « Bluetooth non autorisé »', { alert: 'Bluetooth non autorisé' }, { alert: title });
    }
    st = await tab.run(readState);
    expect(name + ': « Autorisation refusée », its text and two buttons', { title: 'Autorisation refusée', text: true, open: true, again: true, layout: layoutExpected }, {
      title: st.title,
      text: st.text === 'Sans l’autorisation Bluetooth, Benthic ne peut pas trouver l’ordinateur de plongée. Vous pouvez la donner dans les réglages ' + who + ', rubrique Autorisations.',
      open: st.labels.includes('Ouvrir les réglages'),
      again: st.labels.includes('Demander à nouveau'),
      layout: layoutOf(st),
    });
    const bo = st.buttons.find((x) => x.label === 'Ouvrir les réglages');
    const ba = st.buttons.find((x) => x.label === 'Demander à nouveau');
    if (!o.desktop) expect(name + ': « Demander à nouveau » is under « Ouvrir les réglages »', { under: true }, { under: !!bo && !!ba && ba.box.top >= bo.box.bottom - 1 });
    else expect(name + ': the footer has « Demander à nouveau » left of « Ouvrir les réglages »', { left: true }, { left: !!bo && !!ba && ba.box.left < bo.box.left });
    await shots(tab, slug + '-2-denied');
    await press(tab, '^Ouvrir les réglages$');
    await press(tab, '^Demander à nouveau$');
    await sleep(400);
    expect(name + ': the buttons open the settings and ask again', { settings: 1, ask: 1 }, await tab.run(() => ({ settings: window.__dl.calls.settings, ask: window.__dl.calls.ask })));
    tab.ws.close();
    // 3. Bluetooth off.
    tab = await open1({ bluetooth: 'off', permission: 'granted' });
    st = await tab.run(readState);
    expect(name + ': « Bluetooth désactivé »', { title: 'Bluetooth désactivé', text: 'Activez le Bluetooth pour trouver l’ordinateur de plongée.', turnOn: true, layout: layoutExpected }, {
      title: st.title,
      text: st.text,
      turnOn: st.labels.includes('Activer le Bluetooth'),
      layout: layoutOf(st),
    });
    await shots(tab, slug + '-3-off');
    await press(tab, '^Activer le Bluetooth$');
    await sleep(400);
    expect(name + ': « Activer le Bluetooth » turns it on', { enable: 1 }, await tab.run(() => ({ enable: window.__dl.calls.enable })));
    tab.ws.close();
    // 4. Failed: the computer is out of reach.
    tab = await open1({ bluetooth: 'on', permission: 'granted' });
    await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
    await sleep(500);
    await tap(tab, '^Télécharger depuis Perdix 2$');
    await sleep(500);
    await tab.run(() => (window.__dl.fail('NOT_FOUND'), 1));
    await sleep(1200);
    st = await tab.run(readState);
    expect(name + ': « Perdix 2 introuvable », its text, three points and a red disc', { title: 'Perdix 2 introuvable', text: true, points: 3, red: true, checks: true, layout: layoutExpected }, {
      title: st.title,
      text: st.text === device + ' n’a pas trouvé l’ordinateur' + (o.kind === 'desktop' ? ' de plongée' : '') + '. Aucune plongée n’a été modifiée.',
      points: st.points,
      red: st.discColor === 'rgb(249, 222, 220)',
      checks: await tab.run((near) => {
        const t = document.querySelector('.page.bc-download-failed ol')?.innerText ?? '';
        return t.includes('L’ordinateur est allumé et en mode transfert Bluetooth.') && t.includes('Il est à moins d’un mètre ' + near + '.') && t.includes('Aucune autre app n’est connectée à l’ordinateur.');
      }, nearOf),
      layout: layoutOf(st),
    });
    const br = st.buttons.find((x) => x.label === 'Réessayer');
    const bc = st.buttons.find((x) => x.label === 'Choisir un autre ordinateur');
    expect(name + ': both buttons are there', { retry: true, other: true }, { retry: !!br, other: !!bc });
    if (!o.desktop) expect(name + ': « Choisir un autre ordinateur » is under « Réessayer »', { under: true }, { under: !!br && !!bc && bc.box.top >= br.box.bottom - 1 });
    else expect(name + ': the footer has « Choisir un autre ordinateur » left of « Réessayer »', { left: true }, { left: !!br && !!bc && bc.box.left < br.box.left && br.box.left + br.box.width > st.pageBox.left + st.pageBox.width / 2 + 100 });
    await shots(tab, slug + '-4-failed');
    // « Réessayer » starts the same attempt again.
    await tab.run(() => ((window.__dl.calls.download = 0), 1));
    await press(tab, '^Réessayer$');
    await sleep(1500);
    expect(name + ': « Réessayer » starts the download again', { download: 1 }, { download: await tab.run(() => window.__dl.calls.download) });
    tab.ws.close();
  };

  /**
   * The computer's clock after the download (task 2026-12-01-473): set with its difference, under a minute, a model
   * that cannot (first download from it, then the next), a failed write, the setting off.
   */
  const clockWalk = async (name, w, hgt, o) => {
    console.log('Download clock: ' + name);
    const slug = 'clock-' + name.replace(/\W+/g, '-');
    const tabOpts = { theme: o.theme };
    const tab = await openTab(w, hgt, o.mobile ?? true, false, !!o.desktop, tabOpts);
    await fake(tab, { remembered: true });
    await tab.run(async () => {
      (await import('/src/lib/device-store.js')).deviceStore.removeItem('bc.clockUnsupported');
      (await import('/src/lib/settings.svelte.js')).setAppSetting('syncComputerClock', true);
      return 1;
    });
    const readClock = () => {
      const page = document.querySelector('.page.bc-download');
      const card = page?.querySelector('.bc-download--clock');
      const heading = [...(page?.querySelectorAll('.bc-download--subheader') ?? [])].find((h) => h.getClientRects().length);
      const list = page?.querySelector('.bc-download--dives');
      const flat = (el) => el?.innerText?.replace(/[\s\u00a0\u202f]+/g, ' ').trim() ?? '';
      return {
        card: flat(card),
        green: !!card?.classList.contains('bc-download--clock-set'),
        heading: flat(heading),
        before: !!card && !!list && !!(card.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING),
        dives: page?.querySelectorAll('.bc-download-dives--row').length ?? 0,
        title: flat(page?.querySelector('.bc-download--title')),
        syncTime: window.__dl.calls.options?.syncTime,
      };
    };
    /** One download from the Perdix 2, two dives, the core answering `clock`. */
    const once = async (clock) => {
      await tab.run(() => {
        const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
        const page = document.querySelector('.page.bc-download');
        if (page) view.f7View.router.back();
        return 1;
      });
      await sleep(900);
      await open(tab);
      await sleep(1000);
      await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
      await sleep(400);
      await tap(tab, '^Télécharger depuis Perdix 2$');
      await sleep(400);
      await emit(tab, 'downloadProgress', { state: 'connected', fraction: 0.5, dives: 1, newDives: [await tab.run(() => window.__dl.dive(1))] });
      await emit(tab, 'downloadProgress', { state: 'connected', fraction: 0.9, dives: 2, newDives: [await tab.run(() => window.__dl.dive(2))] });
      await sleep(300);
      await tab.run((c) => (window.__dl.finish({ downloaded: 2, vendor: 'Shearwater', product: 'Perdix 2', serial: 4242, firmware: 1, undo: '', diveComputerList: [], ...(c ? { clock: c } : {}) }), 1), clock);
      await sleep(900);
      return tab.run(readClock);
    };
    // Christian's decision of 2 December 2026: the card no longer says how far the clock was.
    let c = await once({ status: 'set' });
    expect(name + ': clock set: the card above « Plongées reçues », its title alone', { syncTime: true, card: 'Horloge du Perdix 2 mise à l’heure', green: true, heading: 'Plongées reçues', before: true, dives: 2 }, c);
    await shots(tab, slug + '-1-set');
    c = await once({ status: 'unsupported' });
    expect(name + ': cannot be set, first download from it: the message', { card: 'Le Perdix 2 ne permet pas de régler son horloge depuis l’app Réglez l’heure sur l’ordinateur même. Ce message ne reviendra pas.', green: false, before: true }, c);
    await shots(tab, slug + '-2-unsupported');
    c = await once({ status: 'unsupported' });
    expect(name + ': cannot be set, the next download: no card', { card: '' }, c);
    c = await once({ status: 'failed' });
    expect(name + ': a failed write keeps the dives and says so', { card: 'L’horloge du Perdix 2 n’a pas pu être mise à l’heure', title: '2 nouvelles plongées', dives: 2 }, c);
    await shots(tab, slug + '-3-failed');
    await tab.run(async () => ((await import('/src/lib/settings.svelte.js')).setAppSetting('syncComputerClock', false), 1));
    c = await once(null);
    expect(name + ': setting off: nothing asked, no card', { syncTime: false, card: '' }, c);
    await tab.run(async () => ((await import('/src/lib/settings.svelte.js')).setAppSetting('syncComputerClock', true), 1));
    tab.ws.close();
  };

  /**
   * The pairing code of the desktop (task 2026-12-05-501, mock-ups bureau-telechargement-code*): the computer asks for a code
   * while the download runs ("bluetoothPairing"); the code field, « Appairer », a wrong code, « Annuler », a code to confirm.
   */
  const pairingWalk = async (name, w, hgt) => {
    console.log(`Download flow: pairing, ${name}`);
    const start = async () => {
      const tab = await openTab(w, hgt, false, false, true, { theme: 'md' });
      await fake(tab, { remembered: true });
      await tab.run(() => {
        window.__dl.answers = [];
        window.__dl.core.answerBluetoothPairing = async (o) => (window.__dl.answers.push(o), undefined);
        return 1;
      });
      await open(tab);
      await sleep(1200);
      await emit(tab, 'bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } });
      await sleep(300);
      await tap(tab, '^Télécharger depuis Perdix 2$');
      await sleep(400);
      return tab;
    };
    const field = () => {
      const input = document.querySelector('.bc-pairing-code--input');
      const boxes = [...document.querySelectorAll('.bc-pairing-code--box')];
      const pair = [...document.querySelectorAll('.bc-download--pair')].find((b) => b.getClientRects().length);
      return {
        focused: document.activeElement === input,
        value: input?.value ?? null,
        boxes: boxes.map((b) => b.textContent.trim()).join(','),
        count: boxes.length,
        active: boxes.findIndex((b) => b.classList.contains('bc-pairing-code--active')),
        error: !!document.querySelector('.bc-pairing-code--error'),
        readonly: !!input?.readOnly,
        pair: pair ? `${pair.innerText.trim()}|${pair.disabled ? 'disabled' : 'enabled'}` : '',
        // A number and its unit are joined by a no-break space (i18n.js keepUnits): read as a space.
        label: (input?.getAttribute('aria-label') ?? '').replace(/\s/g, ' '),
      };
    };
    /** Types text in the field as a keyboard does: one input event per character. */
    const type = (tab, text) =>
      tab.run((text) => {
        const input = document.querySelector('.bc-pairing-code--input');
        for (const c of text) {
          input.value += c;
          input.dispatchEvent(new InputEvent('input', { bubbles: true, data: c, inputType: 'insertText' }));
        }
        return 1;
      }, text);
    const key = (tab, k) =>
      tab.run((k) => {
        const target = document.activeElement ?? document.body;
        const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
        target.dispatchEvent(e);
        return 1;
      }, k);
    const paste = (tab, text) =>
      tab.run((text) => {
        const input = document.querySelector('.bc-pairing-code--input');
        const data = new DataTransfer();
        data.setData('text', text);
        input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        return 1;
      }, text);

    // 1. A code to type: the screen, the field focused in its first box, « Appairer » disabled.
    let tab = await start();
    await emit(tab, 'bluetoothPairing', { kind: 'providePin', pin: '' });
    await sleep(500);
    let page = await tab.run(read);
    let f = await tab.run(field);
    expect(`${name}: the code screen`, { title: true, text: true, help: true, note: true, cancel: true }, {
      title: /Entrez le code du Perdix 2/.test(page.text),
      text: /Le Perdix 2 demande un code pour s’appairer à cet ordinateur\./.test(page.text),
      help: /Les 6 chiffres affichés sur l’écran du Perdix 2\./.test(page.text),
      note: /Le Perdix 2 affiche le code pendant l’appairage\. Vous ne le saisissez qu’une fois : ensuite, cet ordinateur reconnaît le Perdix 2\./.test(page.text),
      cancel: page.buttons.includes('Annuler'),
    });
    expect(`${name}: six boxes, the first one active, « Appairer » disabled`, { focused: true, count: 6, active: 0, pair: 'Appairer|disabled', label: 'Code d’appairage, 6 chiffres' }, f);
    // Digits only, each one moves to the next box.
    await type(tab, '4a8-1');
    await sleep(100);
    f = await tab.run(field);
    expect(`${name}: only digits are kept, the next box becomes active`, { value: '481', boxes: '4,8,1,,,', active: 3 }, f);
    // Backspace takes the last digit.
    await key(tab, 'Backspace');
    await sleep(100);
    f = await tab.run(field);
    expect(`${name}: Backspace goes back one box`, { value: '48', active: 2 }, f);
    // Enter does nothing while the code is incomplete.
    await key(tab, 'Enter');
    await sleep(100);
    expect(`${name}: Enter with an incomplete code sends nothing`, { answers: 0, pair: 'Appairer|disabled' }, { answers: await tab.run(() => window.__dl.answers.length), pair: (await tab.run(field)).pair });
    // A paste fills every box.
    await paste(tab, '481 562');
    await sleep(150);
    f = await tab.run(field);
    expect(`${name}: a paste fills the boxes, « Appairer » enabled`, { value: '481562', boxes: '4,8,1,5,6,2', active: -1, pair: 'Appairer|enabled' }, f);
    // Enter sends it: the download goes on.
    await key(tab, 'Enter');
    await sleep(400);
    page = await tab.run(read);
    expect(`${name}: Enter sends the code, the download goes on`, { answers: JSON.stringify([{ confirmed: true, pin: '481562' }]), progress: true }, {
      answers: JSON.stringify(await tab.run(() => window.__dl.answers)),
      progress: /Aucune plongée reçue pour l’instant/.test(page.text) && page.buttons.includes('Arrêter le téléchargement'),
    });
    // 2. A wrong code: the connection fails after it.
    await tab.run(() => (window.__dl.fail('PAIRING_FAILED'), 1));
    await sleep(600);
    page = await tab.run(read);
    f = await tab.run(field);
    expect(`${name}: a wrong code shows the error`, { wrong: true, retry: true, error: true, boxes: '4,8,1,5,6,2' }, {
      wrong: /Ce code ne correspond pas\. Vérifiez les chiffres sur l’écran du Perdix 2 : s’il en affiche un nouveau, entrez celui-là\./.test(page.text),
      retry: page.buttons.includes('Réessayer'),
      error: f.error,
      boxes: f.boxes,
    });
    // « Réessayer » starts the download again, which asks again.
    await tab.run(() => ((window.__dl.calls.download = 0), 1));
    await tap(tab, '^Réessayer$');
    await sleep(500);
    expect(`${name}: « Réessayer » starts the pairing again`, { calls: 1 }, { calls: await tab.run(() => window.__dl.calls.download) });
    await emit(tab, 'bluetoothPairing', { kind: 'providePin', pin: '' });
    await sleep(400);
    f = await tab.run(field);
    expect(`${name}: the new request starts with empty boxes`, { value: '', error: false, active: 0 }, f);
    // 3. « Annuler »: the request is refused, then « Appairage annulé ».
    await tap(tab, '^Annuler$');
    await sleep(400);
    await tab.run(() => (window.__dl.fail('PAIRING_CANCELLED'), 1));
    await sleep(500);
    page = await tab.run(read);
    expect(`${name}: « Annuler » refuses the pairing and says so`, { answer: JSON.stringify({ confirmed: false }), title: true, text: true, buttons: true }, {
      answer: JSON.stringify(await tab.run(() => window.__dl.answers.at(-1))),
      title: /Appairage annulé/.test(page.text),
      text: /Le Perdix 2 n’est pas appairé à cet ordinateur\. Aucune plongée n’a été modifiée\./.test(page.text),
      buttons: page.buttons.includes('Choisir un autre ordinateur') && page.buttons.includes('Réessayer'),
    });
    // « Choisir un autre ordinateur »: back to the list.
    await tap(tab, '^Choisir un autre ordinateur$');
    await sleep(500);
    page = await tab.run(read);
    expect(`${name}: « Choisir un autre ordinateur » shows the list`, { list: true }, { list: /Votre ordinateur/.test(page.text) });
    tab.ws.close();

    // 4. Escape and ✕ cancel too.
    tab = await start();
    await emit(tab, 'bluetoothPairing', { kind: 'providePin', pin: '' });
    await sleep(400);
    await key(tab, 'Escape');
    await sleep(400);
    page = await tab.run(read);
    expect(`${name}: Escape cancels the pairing`, { answer: JSON.stringify({ confirmed: false }), cancelled: true }, { answer: JSON.stringify(await tab.run(() => window.__dl.answers.at(-1))), cancelled: /Appairage annulé/.test(page.text) });
    tab.ws.close();
    tab = await start();
    await emit(tab, 'bluetoothPairing', { kind: 'providePin', pin: '' });
    await sleep(400);
    await tab.run(() => (document.querySelector('.bc-download--dialog-head .bc-icon-button:last-child').click(), 1));
    await sleep(400);
    page = await tab.run(read);
    expect(`${name}: ✕ cancels the pairing`, { answer: JSON.stringify({ confirmed: false }), cancelled: true }, { answer: JSON.stringify(await tab.run(() => window.__dl.answers.at(-1))), cancelled: /Appairage annulé/.test(page.text) });
    tab.ws.close();

    // 5. A code to confirm: shown read-only, « Non » and « Oui, appairer ».
    tab = await start();
    await emit(tab, 'bluetoothPairing', { kind: 'confirmPin', pin: '204816' });
    await sleep(500);
    page = await tab.run(read);
    f = await tab.run(field);
    expect(`${name}: a code to confirm`, { question: true, boxes: '2,0,4,8,1,6', readonly: true, yes: true, no: true }, {
      question: /Le Perdix 2 affiche-t-il ce code \?/.test(page.text),
      boxes: f.boxes,
      readonly: f.readonly,
      yes: page.buttons.includes('Oui, appairer'),
      no: page.buttons.includes('Non'),
    });
    await tap(tab, '^Oui, appairer$');
    await sleep(300);
    expect(`${name}: « Oui, appairer » confirms without a code`, { answer: JSON.stringify({ confirmed: true }) }, { answer: JSON.stringify(await tab.run(() => window.__dl.answers.at(-1))) });
    tab.ws.close();
  };

  if (process.env.BC_PAIRING_ONLY) {
    await pairingWalk('desktop', 1440, 900);
    return;
  }

  if (process.env.BC_CLOCK_ONLY) {
    await clockWalk('phone md', 390, 844, { theme: 'md', kind: 'phone' });
    await clockWalk('phone ios', 390, 844, { theme: 'ios', kind: 'iphone' });
    await clockWalk('tablet md landscape', 1280, 800, { theme: 'md', kind: 'tablet', mobile: false });
    await clockWalk('desktop', 1400, 900, { theme: 'md', kind: 'desktop', mobile: false, desktop: true });
    return;
  }

  if (!process.env.BC_STATES_ONLY) {
  await walk('phone md', 390, 844, { theme: 'md', kind: 'phone' });
  await walk('phone ios', 390, 844, { theme: 'ios', kind: 'iphone' });
  await walk('tablet md landscape', 1280, 800, { theme: 'md', kind: 'tablet', mobile: false });
  await walk('tablet md portrait', 800, 1280, { theme: 'md', kind: 'tablet', mobile: false });
  await walk('desktop', 1400, 900, { theme: 'md', kind: 'desktop', mobile: false, desktop: true });
  }
  await stateWalk('phone md', 390, 844, { theme: 'md', kind: 'phone' });
  await stateWalk('phone ios', 390, 844, { theme: 'ios', kind: 'iphone' });
  await stateWalk('tablet md landscape', 1280, 800, { theme: 'md', kind: 'tablet', mobile: false });
  await stateWalk('tablet md portrait', 800, 1280, { theme: 'md', kind: 'tablet', mobile: false });
  await stateWalk('desktop', 1400, 900, { theme: 'md', kind: 'desktop', mobile: false, desktop: true });
  if (!process.env.BC_STATES_ONLY) await pairingWalk('desktop', 1440, 900);
  if (!process.env.BC_STATES_ONLY) {
    await clockWalk('phone md', 390, 844, { theme: 'md', kind: 'phone' });
    await clockWalk('phone ios', 390, 844, { theme: 'ios', kind: 'iphone' });
    await clockWalk('tablet md landscape', 1280, 800, { theme: 'md', kind: 'tablet', mobile: false });
    await clockWalk('desktop', 1400, 900, { theme: 'md', kind: 'desktop', mobile: false, desktop: true });
  }
}
