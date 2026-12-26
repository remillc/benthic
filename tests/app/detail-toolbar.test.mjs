import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const src = readFileSync(new URL('../../app/src/pages/DiveDetail.svelte', import.meta.url), 'utf8');
const logbook = readFileSync(new URL('../../app/src/pages/Logbook.svelte', import.meta.url), 'utf8');
const lang = (l) => JSON.parse(readFileSync(new URL(`../../app/src/i18n/${l}.json`, import.meta.url), 'utf8'));

// Tasks 2026-11-24-382, 386 and 387: no floating action bar and no « Modifier » on a phone or a tablet; the actions are in the ⋮ menu
// at the top right and every field is edited in place. The checks below replace those of the floating toolbar (edit, plan, share, more).

test('the dive detail has no floating toolbar and no way to the edit screen; its ⋮ menu is in the top bar', () => {
  assert.doesNotMatch(src, /FloatingToolbar/);
  assert.doesNotMatch(src, /\/dives\/\$\{diveParam\}\/edit|href="\/dives\/\{diveParam\}\/edit"/);
  assert.match(src, /\{#snippet right\(\)\}\s*\{#if !desk\}\s*<Link iconOnly popoverOpen="#\{menuId\}" class="bc-dive-detail--more[^"]*"[^>]*aria-haspopup="menu"/);
  // Task 2026-12-01-468: on iOS the three dots without a circle (SF Symbols `ellipsis`), at a 28 px icon.
  assert.match(src, /<Icon name=\{theme\.ios \? 'ellipsis' : 'more'\} size=\{theme\.ios \? 28 : 24\} \/>/);
});

// Task 2026-12-18-622: six items in this order; « Faire signer » and « Retirer du voyage » are in Informations, not in the menu.
test('the ⋮ menu: plan, share, renumber, renumber from here, versions, a divider, delete', () => {
  const menu = src.slice(src.indexOf('<Popover id={menuId}'), src.indexOf('</Popover>'));
  // The last divider: iOS adds a group gap after « Partager » (detail2-ios-menu).
  const keys = ['detail.plan', 'share.title', 'renumberDive.title', 'renumberFrom.title', 'backup.dive.fromMenu', 'bc-menu-divider', 'detail.delete'].map((k) => (k === 'bc-menu-divider' ? menu.lastIndexOf(k) : menu.indexOf(k)));
  assert.ok(keys.every((i) => i >= 0), 'every item is there');
  assert.deepEqual([...keys].sort((a, b) => a - b), keys, 'in this order');
  assert.doesNotMatch(menu, /detail\.edit|validation\.menuOne|removeFromTrip|tripRemove/, 'neither « Modifier la plongée », « Faire signer » nor « Retirer du voyage »');
  assert.match(menu, /<MenuItem icon="delete" text=\{t\('detail\.delete'\)\} destructive onclick=\{confirmDelete\} \/>/, 'delete in the alarm colour on Android and iOS');
  assert.match(menu, /aria-label=\{t\('detail\.moreOptions'\)\}|<Popover id=\{menuId\}[^>]*aria-label/);
  assert.match(src, /f7router\.navigate\(`\/plan\/\$\{diveParam\}`\)/);
});

test('the ⋮ button reads the menu: « Plus d’options : planifier, partager, renuméroter, renuméroter à partir d’ici, versions, supprimer »', () => {
  const fr = lang('fr').detail;
  const items = ['moreItemPlan', 'moreItemShare', 'moreItemRenumber', 'moreItemRenumberFrom', 'moreItemVersions', 'moreItemDelete'];
  assert.equal(fr.moreOptionsList.replace('{items}', items.map((k) => fr[k]).join(', ')), 'Plus d’options : planifier, partager, renuméroter, renuméroter à partir d’ici, versions, supprimer');
  assert.equal(fr.moreOptions, "Plus d'options");
  const order = items.map((k) => src.indexOf(`t('detail.${k}')`));
  assert.ok(order.every((i) => i > 0), 'every item is named');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'in the menu order');
  for (const l of ['en', 'de', 'es']) for (const k of items) assert.ok(lang(l).detail[k], `${l} ${k}`);
});

test('no floating toolbar anywhere: the component is gone and the selection and the site sheet open their actions from ⋮', () => {
  const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
  const files = readdirSync(new URL('../../app/src/', import.meta.url), { recursive: true }).map(String).filter((p) => /\.(svelte|js|css)$/.test(p));
  for (const p of files) assert.doesNotMatch(read(p.replaceAll('\\', '/')), /FloatingToolbar|bc-floating-toolbar/, p);
  // The selection: ⋮ after the count on Android and iOS, its menu with create a trip, export and delete.
  const bar = logbook.slice(logbook.indexOf('class="bc-logbook--selection-bar"'), logbook.indexOf('{/snippet}', logbook.indexOf('class="bc-logbook--selection-bar"')));
  assert.ok(bar.indexOf('bc-logbook--selection-count') < bar.indexOf('bc-logbook--selection-more'), '⋮ follows the count');
  assert.doesNotMatch(bar, /\{#if theme\.ios\}\s*<!--[^]*?<a href="#" class="link icon-only popover-open bc-logbook--selection-more"/);
  const menu = logbook.slice(logbook.indexOf('<Popover class="bc-menu bc-logbook-menu"'), logbook.indexOf('</Popover>', logbook.indexOf('<Popover class="bc-menu bc-logbook-menu"')));
  assert.match(menu, /<MenuItem icon="plus" text=\{t\('logbook\.menuCreateTrip'\)\} onclick=\{createTrip\} \/>/);
  assert.match(menu, /text=\{t\('logbook\.menuExport'\)\}/);
  // Ink on Android, as carnet-selection-menu-android draws it; the alarm colour on iOS.
  assert.match(menu, /<MenuItem icon="delete" text=\{t\('logbook\.menuDelete'\)\} destructive=\{theme\.ios\} onclick=\{deleteChecked\} \/>/);
  // The site sheet: ⋮ in the top bar on Android, its menu Modifier, Partager, Fusionner, a divider, Supprimer.
  const site = read('pages/SiteSheet.svelte');
  assert.match(site, /<Link iconOnly popoverOpen="#\{menuId\}" class="bc-site-sheet--more[^"]*"[^>]*aria-haspopup="menu"/);
  const siteMenu = site.slice(site.indexOf('<Popover id={menuId}'), site.indexOf('</Popover>'));
  const keys = ['sites.edit', 'share.title', 'sites.mergeWithOther', 'bc-menu-divider', 'sites.deleteSite'].map((k) => siteMenu.indexOf(k));
  assert.ok(keys.every((i) => i >= 0));
  assert.deepEqual([...keys].sort((a, b) => a - b), keys);
});

test('checked dives on a tablet keep their actions in the top menu and add bulk delete', () => {
  assert.match(src, /const selectionMenuActive = \$derived\(layout\.split && !desk && !f7route\.params\.trip && logbook\.checkedDiveIds\.length > 0\)/);
  assert.match(src, /detail\.deleteSelected/);
  assert.match(src, /await deleteDives\(ids\)/);
  assert.match(logbook, /logbook\.checkedDiveIds = checkedIds/);
  for (const l of ['fr', 'en']) assert.ok(lang(l).detail.deleteSelected);
});

test('the tablet and the phone show the desktop’s tabs: the chosen one only, the phone’s row sticky (task 674)', () => {
  // Task 478: the Équipement tab tells the page when it is in two columns (the iPad tab row widens with it).
  assert.ok(src.includes('<DesktopDiveFields {...fieldProps} {tab} bind:readingWide={tabsWide} />'));
  assert.ok(src.includes('<DesktopDiveFields {...fieldProps} {tab} />'));
  assert.match(src, /role="tabpanel" data-panel=\{tab\}/);
  assert.match(src, /\.bc-dive-detail--tabs-wrap \{\s*position: sticky;\s*top: 0;/);
  assert.match(src, /choosePhoneTab\(key\)/);
  for (const l of ['fr', 'en']) {
    const d = lang(l);
    assert.ok(d.detail.tabs && d.tips.greyFields && d.desktop.tab.infoShort && d.desktopDetail.diveType.title, l);
  }
});

// Task 2026-11-26-400, then 2026-12-25-674: the phone shows one panel under the sticky bar, with no heading repeating the tab;
// the groups are level-3 card titles with an icon, never styled like a tab or a section title.
const fields = readFileSync(new URL('../../app/src/components/DesktopDiveFields.svelte', import.meta.url), 'utf8');
const detailTab = readFileSync(new URL('../../app/src/lib/detail-tab.js', import.meta.url), 'utf8');

// Task 2026-12-26-680: « Touchez un champ gris… » is a tip now, no longer a line atop the panel.
test('the phone shows one panel after the sticky bar, no hint line, no heading repeating the tab', () => {
  assert.match(detailTab, /DETAIL_TABS = .*\['info', 'equipment', 'gas', 'notes', 'map'\]/);
  const bar = src.indexOf('bc-dive-detail--tabs-wrap');
  const panel = src.indexOf('<div class="bc-dive-detail--panel"');
  assert.ok(bar > 0 && panel > bar, 'the panel comes after the tab bar');
  assert.equal(src.includes('fieldsHint'), false);
  assert.equal(src.includes('bc-dive-detail--group-title'), false);
});

test('the Informations cards come in the mock-up order and every card title is a level-3 heading with an icon', () => {
  const info = fields.slice(fields.indexOf("{#if tab === 'info'}"), fields.indexOf("{:else if tab === 'equipment'}"));
  const names = [...info.matchAll(/<DesktopEquipmentCard name="(\w+)"|<DiveSignatures/g)].map((m) => m[1] ?? 'signatures');
  const order = ['datetime', 'site', 'people', 'signatures', 'rating'];
  assert.deepEqual(names.filter((n) => order.includes(n)), order);
  // No « Plongée invalide » card (to-do 27): Benthic ignores the mark.
  assert.equal(names.includes('invalid'), false);
  const card = readFileSync(new URL('../../app/src/components/DesktopEquipmentCard.svelte', import.meta.url), 'utf8');
  assert.match(card, /<h3 class="bc-desktop-equipment-card--title"/);
  assert.match(card, /bc-desktop-equipment-card--icon/);
});
