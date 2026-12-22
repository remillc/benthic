// SPDX-License-Identifier: GPL-2.0
// Editing a site (30 November 2026), run by tests/e2e/navigation.mjs (`--site-edit-only`), on a phone (390x844), a tablet
// (1280x800) and the desktop (1400x900), from Sites, a site, « Modifier »:
//  - region: the name is shortened (select + Delete, Ctrl+X, and on the desktop after finding the site through the search,
//    which the shortened name no longer matches); then Région is tapped. The form must stay open with the shortened name;
//  - paste: coordinates pasted as « 19.7573, -70.5208 » (Sosúa) fill the country and the region;
//  - height: the form keeps its height while each field is typed in and while the position lookup runs (no hint under the
//    fields; the coordinates' error has its line reserved).

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function siteEditRegionFlows(h) {
  const { openTab, sleep, tapText, readStack, expect, shot } = h;
  const until = async (t, check, arg) => {
    for (let i = 0; i < 60; i++) {
      if (await t.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');
  const key = async (t, k, code, vk, modifiers = 0, commands) => {
    await t.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, ...(commands ? { commands } : {}) });
    await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  };
  /** Runs in the page: the visible input of the field called `label` (the desktop card's, or the form's). */
  const FIND = `(label) => {
    const card = { Nom: 'bc-card-name', 'Région': 'bc-card-region', Pays: 'bc-card-country', 'Coordonnées': 'bc-card-coords', Description: 'bc-card-description' }[label];
    if (document.querySelector('.bc-site-card--editing') && card) return document.getElementById(card);
    const box = [...document.querySelectorAll('.bc-text-field')].filter((b) => b.getClientRects().length).find((b) => b.querySelector('.bc-text-field--label')?.textContent.trim() === label);
    return box?.querySelector('input, textarea');
  }`;
  /** Runs `body` in the page, with `find(label)` and `arg` in scope. */
  const page = (t, body, arg) => t.run((src, a, f) => new Function('find', 'arg', f)(eval(src), a), FIND, arg, 'return ' + body);
  const read = (t, label) => page(t, '(find(arg)?.value ?? null)', label);
  const editing = (t) => page(t, '(!!document.querySelector(".bc-site-card--editing") || !!find("Nom"))');
  /** The height of the edit form: the desktop card, or the page's content. */
  const heightOf = (t) =>
    t.run(() => {
      const card = document.querySelector('.bc-site-card--editing');
      if (card) return Math.round(card.getBoundingClientRect().height);
      // The form's end, from the top of the scrolled content.
      const end = document.querySelector('.page-current .bc-site-edit--end');
      const content = end?.closest('.page-content');
      return end && content ? Math.round(end.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop) : -1;
    });
  const SCREENS = [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ];

  /** Opens Sites, a named site and « Modifier »; `query`: the first letters of its name are typed in the desktop search first. */
  const openEdit = async (label, width, height, mobile, desktop, query = false, theme = undefined) => {
    const tab = await openTab(width, height, mobile, false, desktop, theme ? { theme } : {});
    await until(tab, () => document.querySelectorAll('a[href^="/dives/"], .bc-desktop-logbook--row').length > 0);
    await sleep(500);
    const site = await tab.run(async () => {
      const { cachedSites } = await import('/src/lib/core-cache.js');
      const s = (await cachedSites()).find((x) => x.name && x.name.length > 6 && !/[\\^$.*+?()[\]{}|]/.test(x.name));
      return s ? { uuid: s.uuid, name: s.name } : null;
    });
    expect(`${label}: the logbook has a named site`, { ok: true }, { ok: !!site });
    if (!site) return {};
    await tapText(tab, '^\\s*Sites\\s*$', 'body');
    await until(tab, () => document.querySelectorAll('.bc-desktop-sites--row, .bc-sites--panel a').length > 0);
    await sleep(1200);
    // The site found by typing the part of its name that is then cut: the saved name no longer matches that search.
    if (query) {
      await tab.run((q) => {
        const i = document.querySelector('.bc-desktop-sites input[type="search"]');
        i.value = q;
        i.dispatchEvent(new Event('input', { bubbles: true }));
      }, site.name.slice(0, 3));
      await sleep(600);
    }
    if (desktop) await tab.run((name) => [...document.querySelectorAll('.bc-desktop-sites--row')].find((e) => e.textContent.includes(name))?.click(), site.name);
    else await tapText(tab, `^${site.name}`, '.page-current .bc-sites--panel');
    await sleep(1200);
    // Android's site sheet keeps its actions in the ⋮ menu (task 2026-12-18-622): « Modifier le site » there; the desktop card and
    // iOS have « Modifier » on screen.
    const more = await tab.run(() => {
      const button = document.querySelector('.page-current .bc-site-sheet--more');
      button?.click();
      return !!button;
    });
    if (more) {
      await sleep(600);
      await tapText(tab, '^\\s*Modifier le site\\s*$', 'body');
    } else await tapText(tab, '^\\s*Modifier\\s*$', 'body');
    await sleep(1200);
    expect(`${label}: « Modifier » opens the edit form`, { ok: true }, { ok: await editing(tab) });
    return { tab, site };
  };

  for (const [label, width, height, mobile, desktop] of SCREENS) {
    for (const how of desktop ? ['delete', 'ctrl-x', 'searched', 'paste', 'height', 'menu'] : ['delete', 'ctrl-x', 'paste', 'height', 'menu']) {
      console.log(`Site edit, ${label} ${width}x${height}, ${how}`);
      const { tab, site } = await openEdit(label, width, height, mobile, desktop, how === 'searched');
      if (!site) continue;
      if (how === 'paste') {
        // Coordinates pasted as written by a map (« lat, lon »): country and region are found from them (Sosúa, Dominican Republic).
        await page(tab, '(() => { const i = find("Coordonnées"); i.focus(); i.select(); return 1; })()');
        await tab.send('Input.insertText', { text: '19.7573, -70.5208' });
        await sleep(300);
        // Leaving the field keeps the position (Entrée does too).
        await page(tab, '(() => { find("Nom").focus(); return 1; })()');
        await sleep(2500);
        expect(`${label}, paste: the country and the region are found from the pasted position`, { country: 'République dominicaine', region: 'Puerto Plata' }, { country: await read(tab, 'Pays'), region: await read(tab, 'Région') });
        continue;
      }
      if (how === 'menu') {
        // The ⋮ of the edit: « Supprimer le site » asks first (Annuler keeps the form), then deletes the site and leaves the screen.
        const openMenu = async () => {
          const at = await tab.run((desktop) => {
            const b = document.querySelector(desktop ? '.bc-site-card-tools--more' : '.page-current .bc-site-edit--more');
            const r = b?.getBoundingClientRect();
            return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
          }, desktop);
          if (at) await tab.tapAt(at.x, at.y);
          await sleep(700);
          return at;
        };
        const items = () => tab.run(() => [...document.querySelectorAll('.bc-menu li a, .bc-context-menu [role="menuitem"]')].filter((e) => e.getClientRects().length).map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
        const chooseDelete = async () => {
          const at = await tab.run(() => {
            const el = [...document.querySelectorAll('.bc-menu li a, .bc-context-menu [role="menuitem"]')].filter((e) => e.getClientRects().length).find((e) => /^Supprimer le site/.test(e.textContent.trim()));
            const r = el?.getBoundingClientRect();
            return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
          });
          if (at) await tab.tapAt(at.x, at.y);
          await sleep(700);
        };
        const dialog = () => tab.run(() => ({ title: document.querySelector('.dialog.modal-in .dialog-title')?.textContent.trim() ?? null, buttons: [...document.querySelectorAll('.dialog.modal-in .dialog-button')].map((b) => b.textContent.trim()) }));
        const press = async (index) => {
          const at = await tab.run((index) => {
            const r = document.querySelectorAll('.dialog.modal-in .dialog-button')[index]?.getBoundingClientRect();
            return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
          }, index);
          if (at) await tab.tapAt(at.x, at.y);
          await sleep(1200);
        };
        if (process.env.BC_SHOTS) await shot(tab, `${label}-edit`);
        expect(`${label}: the edit has a ⋮ button`, { ok: true }, { ok: !!(await openMenu()) });
        if (process.env.BC_SHOTS) await shot(tab, `${label}-menu`);
        if (!desktop) expect(`${label}: no « Supprimer le site » row at the bottom, the ⋮ only`, false, await tab.run(() => !!document.querySelector('.page-current .bc-site-edit--delete')));
        expect(`${label}: the ⋮ menu offers the deletion`, { first: desktop ? 'Copier les coordonnées' : 'Supprimer le site', has: true }, { first: (await items())[0], has: (await items()).some((x) => /^Supprimer le site/.test(x)) });
        await chooseDelete();
        const asked = await dialog();
        expect(`${label}: « Supprimer le site » asks for a confirmation with Annuler and Supprimer`, { title: 'Supprimer le site ?', buttons: 'Annuler|Supprimer' }, { title: asked.title, buttons: asked.buttons.join('|') });
        await press(0);
        expect(`${label}: Annuler keeps the edit open and the site`, { open: true, site: true }, { open: await editing(tab), site: await tab.run(async (uuid) => (await (await import('/src/lib/core-cache.js')).cachedSites()).some((x) => x.uuid === uuid), site.uuid) });
        await openMenu();
        await chooseDelete();
        await press(1);
        await sleep(800);
        expect(`${label}: Supprimer deletes the site and leaves the edit`, { open: false, site: false, route: '/sites/' }, { open: await editing(tab), site: await tab.run(async (uuid) => (await import('/src/lib/core-cache.js')).cachedSites().then((l) => l.some((x) => x.uuid === uuid)), site.uuid), route: await route(tab) });
        continue;
      }
      if (how === 'height') {
        const base = await heightOf(tab);
        const heights = {};
        /** Types `text` in the field called `name` (its content selected first), then reads the height. */
        const typeIn = async (name, text, wait = 400) => {
          await page(tab, '(() => { const i = find(arg); i.scrollIntoView({ block: "center" }); i.focus(); i.select(); return 1; })()', name);
          await tab.send('Input.insertText', { text });
          await sleep(wait);
          heights[`${name} « ${text} »`] = await heightOf(tab);
        };
        await typeIn('Nom', 'Un autre nom');
        await typeIn('Coordonnées', 'pas des coordonnées', 1200);
        await typeIn('Coordonnées', '19.7573, -70.5208', 300);
        // The position lookup runs now (the field is left): the height is read while it runs and after it.
        await page(tab, '(() => { find("Nom").focus(); return 1; })()');
        for (let i = 0; i < 20; i++) {
          await sleep(150);
          heights[`lookup ${i}`] = await heightOf(tab);
        }
        await typeIn('Pays', 'Fr');
        await typeIn('Région', 'Pu');
        await typeIn('Description', 'Une ligne');
        const moved = Object.entries(heights).filter(([, v]) => v !== base);
        expect(`${label}: the form keeps its height (${base} px) while each field is typed in and while the position lookup runs`, { moved: '' }, { moved: moved.map(([k, v]) => `${k}: ${v}`).join('; ') });
        continue;
      }
      // Select the first three letters of the name, then cut them.
      await page(tab, '(() => { const i = find("Nom"); i.focus(); i.setSelectionRange(0, 3); return 1; })()');
      if (how !== 'ctrl-x') await key(tab, 'Delete', 'Delete', 46);
      else await key(tab, 'x', 'KeyX', 88, 2, ['cut']);
      await sleep(400);
      const shortened = site.name.slice(3);
      expect(`${label}, ${how}: three letters are gone from the name`, { name: shortened }, { name: await read(tab, 'Nom') });
      // Tap the Région field.
      const box = await page(tab, `(() => { const i = find('Région'); if (!i) return null; i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      expect(`${label}: the Région field is there`, { ok: true }, { ok: !!box });
      if (box && desktop) {
        // A mouse click: the press blurs the name (which saves it), the release lands where the field then is.
        await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
        await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
        await sleep(80);
        await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 });
      } else if (box) await tab.tapAt(box.x, box.y);
      await sleep(900);
      expect(`${label}, ${how}: tapping Région keeps the form open with the shortened name`, { open: true, name: shortened.trim() }, { open: await editing(tab), name: (await read(tab, 'Nom'))?.trim() });
      console.log('  route', await route(tab));
    }
  }
  // The iPhone look keeps its red « Supprimer le site » row at the bottom, with no ⋮ (screenshots only; BC_SHOTS).
  if (process.env.BC_SHOTS) {
    console.log('Site edit, iPhone 390x844');
    const tab = await openTab(390, 844, true, false, false, { theme: 'ios' });
    await until(tab, () => document.querySelectorAll('a[href^="/dives/"]').length > 0);
    const site = await tab.run(async () => {
      const { cachedSites } = await import('/src/lib/core-cache.js');
      return (await cachedSites())[0] ?? null;
    });
    if (site) {
      await tab.run((uuid) => import('/src/lib/navigation.svelte.js').then((n) => n.openOver(`/sites/${uuid}/edit`)), site.uuid);
      await sleep(2000);
      await tab.run(() => document.querySelector('.page-current .bc-site-edit--delete')?.scrollIntoView({ block: 'end' }));
      await sleep(500);
      await shot(tab, 'iphone-edit');
      expect('iphone: no ⋮ in the edit, the red row stays', { more: false, row: true }, { more: await tab.run(() => !!document.querySelector('.bc-site-edit--more')), row: await tab.run(() => !!document.querySelector('.bc-site-edit--delete-ios')) });
    }
  }
}
