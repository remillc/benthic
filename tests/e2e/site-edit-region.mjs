// SPDX-License-Identifier: GPL-2.0
// Editing a site, then reaching the Région field (30 November 2026), run by tests/e2e/navigation.mjs (`--site-edit-only`).
// On a phone (390x844), a tablet (1280x800) and the desktop (1400x900): open Sites, a site, « Modifier »; cut a part of the
// name (select + Delete, then Ctrl+X); tap Région. The form must stay open with the shortened name.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function siteEditRegionFlows(h) {
  const { openTab, sleep, tapText, readStack, expect } = h;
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
    const card = { Nom: 'bc-card-name', 'Région': 'bc-card-region', Pays: 'bc-card-country', 'Coordonnées': 'bc-card-coords' }[label];
    if (document.querySelector('.bc-site-card--editing') && card) return document.getElementById(card);
    const box = [...document.querySelectorAll('.bc-text-field')].filter((b) => b.getClientRects().length).find((b) => b.querySelector('.bc-text-field--label')?.textContent.trim() === label);
    return box?.querySelector('input');
  }`;
  /** Runs `body` in the page, with `find(label)` and `arg` in scope. */
  const page = (t, body, arg) => t.run((src, a, f) => new Function('find', 'arg', f)(eval(src), a), FIND, arg, 'return ' + body);
  const read = (t, label) => page(t, '(find(arg)?.value ?? null)', label);
  const editing = (t) => page(t, '(!!document.querySelector(".bc-site-card--editing") || !!find("Nom"))');

  for (const [label, width, height, mobile, desktop] of [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ]) {
    for (const how of desktop ? ['delete', 'ctrl-x', 'searched', 'paste'] : ['delete', 'ctrl-x', 'paste']) {
      console.log(`Site edit then Région, ${label} ${width}x${height}, ${how}`);
      const tab = await openTab(width, height, mobile, false, desktop);
      await until(tab, () => document.querySelectorAll('a[href^="/dives/"], .bc-desktop-logbook--row').length > 0);
      await sleep(500);
      const site = await tab.run(async () => {
        const { cachedSites } = await import('/src/lib/core-cache.js');
        const s = (await cachedSites()).find((x) => x.name && x.name.length > 6 && !/[\\^$.*+?()[\]{}|]/.test(x.name));
        return s ? { uuid: s.uuid, name: s.name } : null;
      });
      expect(`${label}: the logbook has a named site`, { ok: true }, { ok: !!site });
      if (!site) continue;
      await tapText(tab, '^\\s*Sites\\s*$', 'body');
      await until(tab, () => document.querySelectorAll('.bc-desktop-sites--row, .bc-sites--panel a').length > 0);
      await sleep(1200);
      // « searched »: the site was found by typing the part of its name that is then cut; the saved name no longer matches that search.
      if (how === 'searched') await tab.run((q) => { const i = document.querySelector('.bc-desktop-sites input[type="search"]'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, site.name.slice(0, 3));
      if (how === 'searched') await sleep(600);
      if (desktop) await tab.run((name) => [...document.querySelectorAll('.bc-desktop-sites--row')].find((e) => e.textContent.includes(name))?.click(), site.name);
      else await tapText(tab, `^${site.name}`, '.page-current .bc-sites--panel');
      await sleep(1200);
      await tapText(tab, '^\\s*Modifier\\s*$', 'body');
      await sleep(1200);
      expect(`${label}: « Modifier » opens the edit form`, { ok: true }, { ok: await editing(tab) });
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
}
