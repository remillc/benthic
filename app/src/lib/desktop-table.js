// @ts-check
// The desktop logbook's table (task 2026-11-15-169): its columns, sorting, rows with
// expandable trips, multiple selection and the right-click menu's items. Pure functions:
// the component (components/DesktopLogbookTable.svelte) formats and draws.

import { markCards } from './logbook-cards.js';
import { monthKey } from './carnet-months.js';

/**
 * The extra values of a dive for the table (the core's dive_columns, benthic.h).
 * @typedef {{id: number, waterTempMk: number, airTempMk: number, meanDepthMm: number, sacMlMin: number,
 *   rating: number, buddies: string[], guides: string[], computer: string, suit: string, gases: string[],
 *   tags: string[], divemode: string, country: string}} DiveColumns
 */

/**
 * @typedef {{key: string, label: string, numeric: boolean, defaultShown: boolean,
 *   sortable?: boolean,
 *   value: (dive: import('benthic-core').Dive, extra: DiveColumns|undefined) => string|number}} Column
 */

/** Text of a list for sorting: « Anne, Marc ». */
const joined = (/** @type {string[]|undefined} */ list) => (list ?? []).join(', ');

/**
 * Every column, in the order they show. `label` is the i18n key of the header; `numeric`
 * columns are right-aligned with tabular figures. Sorting reads `value`: numbers for
 * numeric columns (0, unknown, sorts with the smallest), text otherwise.
 * @type {Column[]}
 */
export const COLUMNS = [
  { key: 'number', label: 'desktop.column.number', numeric: true, defaultShown: true, value: (d) => d.number },
  { key: 'date', label: 'desktop.column.date', numeric: false, defaultShown: true, value: (d) => d.date },
  { key: 'site', label: 'desktop.column.site', numeric: false, defaultShown: true, value: (d) => d.site },
  { key: 'maxDepth', label: 'desktop.column.maxDepth', numeric: true, defaultShown: true, value: (d) => d.maxDepthMm },
  { key: 'duration', label: 'desktop.column.duration', numeric: true, defaultShown: true, value: (d) => d.durationSeconds },
  { key: 'buddies', label: 'desktop.column.buddies', numeric: false, defaultShown: true, value: (_, x) => x?.buddies?.[0] ?? '' },
  // The small dive graphs (task 2026-11-18-279): off by default, chosen with the columns button; not sortable.
  { key: 'profile', label: 'desktop.column.profile', numeric: false, defaultShown: false, sortable: false, value: (d) => d.maxDepthMm },
  { key: 'waterTemp', label: 'desktop.column.waterTemp', numeric: true, defaultShown: false, value: (_, x) => x?.waterTempMk ?? 0 },
  { key: 'guides', label: 'desktop.column.guides', numeric: false, defaultShown: false, value: (_, x) => joined(x?.guides) },
  { key: 'computer', label: 'desktop.column.computer', numeric: false, defaultShown: false, value: (_, x) => x?.computer ?? '' },
  { key: 'gases', label: 'desktop.column.gases', numeric: false, defaultShown: false, value: (_, x) => joined(x?.gases) },
  { key: 'suit', label: 'desktop.column.suit', numeric: false, defaultShown: false, value: (_, x) => x?.suit ?? '' },
  { key: 'meanDepth', label: 'desktop.column.meanDepth', numeric: true, defaultShown: false, value: (_, x) => x?.meanDepthMm ?? 0 },
  { key: 'sac', label: 'desktop.column.sac', numeric: true, defaultShown: false, value: (_, x) => x?.sacMlMin ?? 0 },
  { key: 'airTemp', label: 'desktop.column.airTemp', numeric: true, defaultShown: false, value: (_, x) => x?.airTempMk ?? 0 },
  { key: 'rating', label: 'desktop.column.rating', numeric: true, defaultShown: false, value: (_, x) => x?.rating ?? 0 },
  { key: 'country', label: 'desktop.column.country', numeric: false, defaultShown: false, value: (_, x) => x?.country ?? '' },
  { key: 'tags', label: 'desktop.column.tags', numeric: false, defaultShown: false, value: (_, x) => joined(x?.tags) },
];

/** The narrowest a column reads well, in px (fluid layout: the columns that do not fit are left out). */
export const COLUMN_MIN_WIDTH = { number: 48, date: 170, profile: 88, maxDepth: 84, duration: 76, buddies: 116, waterTemp: 84, airTemp: 84, meanDepth: 84, rating: 84 };

/**
 * The columns that fit in a table `width` px wide: N° and Date always, then the others in the diver's order while
 * they fit. The ones left out stay chosen; they come back when the pane is wider (docs/system-design.md,
 * section 7, « Fluid desktop layout »).
 * @param {Column[]} columns the shown columns, in order
 * @param {number} width the room the table has, in px; 0 when not measured yet
 * @param {Record<string, number>} [widths] the widths the diver gave to some columns (a column needs its own width)
 * @returns {Column[]}
 */
export function fittingColumns(columns, width, widths = {}) {
  if (!width) return columns;
  let used = 0;
  /** @type {Column[]} */
  const kept = [];
  for (const column of columns) {
    const need = widths[column.key] ?? /** @type {Record<string, number>} */ (COLUMN_MIN_WIDTH)[column.key] ?? 120;
    const required = column.key === 'number' || column.key === 'date';
    if (!required && used + need > width) continue;
    kept.push(column);
    used += need;
  }
  return kept;
}

/** The width the stylesheet gives a column when the diver gave none, in px (the others: 140). */
const COLUMN_DEFAULT_WIDTH = { number: 56, date: 188, profile: 96, site: 244, maxDepth: 84, duration: 76, buddies: 116, waterTemp: 84, airTemp: 84, meanDepth: 84, rating: 84 };

/**
 * The width a column has when every column has its own: the diver's, else the default.
 * @param {string} key
 * @param {Record<string, number>} [widths]
 * @returns {number}
 */
export const columnWidth = (key, widths = {}) => widths[key] ?? /** @type {Record<string, number>} */ (COLUMN_DEFAULT_WIDTH)[key] ?? 140;

/** The widest a column can be dragged to, in px. */
export const COLUMN_MAX_WIDTH = 640;

/** The narrowest width a column can be given (task 2026-11-15-181): its reading minimum, at least 48 px. @param {string} key */
export const minColumnWidth = (key) => (key === 'site' ? 96 : /** @type {Record<string, number>} */ (COLUMN_MIN_WIDTH)[key] ?? 72);

/**
 * A width the diver gave to a column, kept between its minimum and COLUMN_MAX_WIDTH.
 * @param {string} key
 * @param {number} width
 * @returns {number}
 */
export function clampColumnWidth(key, width) {
  return Math.round(Math.max(minColumnWidth(key), Math.min(COLUMN_MAX_WIDTH, width)));
}

/**
 * The remembered widths, cleaned: only known columns, finite numbers within the limits.
 * @param {unknown} stored
 * @returns {Record<string, number>}
 */
export function cleanColumnWidths(stored) {
  /** @type {Record<string, number>} */
  const out = {};
  if (!stored || typeof stored !== 'object') return out;
  for (const [key, value] of Object.entries(stored)) {
    if (COLUMNS.some((c) => c.key === key) && typeof value === 'number' && Number.isFinite(value)) out[key] = clampColumnWidth(key, value);
  }
  return out;
}

/** The columns shown when the diver has chosen none. */
export const DEFAULT_COLUMNS = COLUMNS.filter((c) => c.defaultShown).map((c) => c.key);

/**
 * The shown columns, in the diver's order (task 2026-11-15-181), from a remembered list:
 * unknown keys dropped, N° always first, Date always shown (so that a row can be found).
 * @param {string[]|null|undefined} keys
 * @returns {Column[]}
 */
export function shownColumns(keys) {
  const list = (keys?.length ? keys : DEFAULT_COLUMNS).filter((k, i, all) => all.indexOf(k) === i && k !== 'number');
  if (!list.includes('date')) list.unshift('date');
  return ['number', ...list].map((k) => COLUMNS.find((c) => c.key === k)).filter((c) => !!c);
}

/**
 * The column order after moving `key` so that it lands at `index` among the shown columns
 * (0 is N°, which never moves: an index of 0 means just after it).
 * @param {string[]} keys the shown columns, in order (N° first)
 * @param {string} key
 * @param {number} index where it lands, counted in the list without it
 * @returns {string[]}
 */
export function moveColumn(keys, key, index) {
  if (key === 'number' || !keys.includes(key)) return keys;
  const rest = keys.filter((k) => k !== key);
  const at = Math.max(1, Math.min(rest.length, index));
  return [...rest.slice(0, at), key, ...rest.slice(at)];
}

/**
 * Where a dragged header lands, from the pointer's x and the headers' edges: the gap between
 * two columns nearest to the pointer, never before N°. Returns the index in the list without
 * the dragged column, and the neighbours' keys for the announcement.
 * @param {{key: string, left: number, right: number}[]} heads the shown headers, in order
 * @param {string} key the dragged column
 * @param {number} x
 * @returns {{index: number, before: string|null, after: string|null}}
 */
export function dropTarget(heads, key, x) {
  const rest = heads.filter((h) => h.key !== key);
  let index = rest.length;
  for (let i = 0; i < rest.length; i++) {
    if (x < (rest[i].left + rest[i].right) / 2) {
      index = i;
      break;
    }
  }
  index = Math.max(1, index);
  return { index, before: rest[index - 1]?.key ?? null, after: rest[index]?.key ?? null };
}

/**
 * The column list after the columns button adds or removes `key`.
 * @param {string[]} keys
 * @param {string} key
 * @returns {string[]}
 */
export function toggleColumn(keys, key) {
  if (key === 'number' || key === 'date') return keys;
  // The diver's order is kept: a removed column leaves its place, an added one goes last.
  return keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
}

/** @typedef {{key: string, descending: boolean}} Sort */

/** Date, newest first: the logbook's order. */
export const DEFAULT_SORT = { key: 'date', descending: true };

/**
 * The sort after a click on a column's header: the same column reverses; another
 * starts descending for numbers and dates (largest, newest first), ascending for text.
 * @param {Sort} sort
 * @param {string} key
 * @returns {Sort}
 */
export function nextSort(sort, key) {
  if (sort.key === key) return { key, descending: !sort.descending };
  const column = COLUMNS.find((c) => c.key === key);
  return { key, descending: !!column && (column.numeric || key === 'date') };
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * The dives sorted by `sort`; ties keep the logbook's order (date, then number), newest first.
 * Empty text sorts last whatever the direction, so that « Site à préciser » never heads the list.
 * @param {import('benthic-core').Dive[]} dives
 * @param {Map<number, DiveColumns>} extras
 * @param {Sort} sort
 * @returns {import('benthic-core').Dive[]}
 */
export function sortDives(dives, extras, sort) {
  const column = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[1];
  const sign = sort.descending ? -1 : 1;
  const tie = (/** @type {import('benthic-core').Dive} */ a, /** @type {import('benthic-core').Dive} */ b) =>
    b.date.localeCompare(a.date) || b.number - a.number;
  return [...dives].sort((a, b) => {
    const va = column.value(a, extras.get(a.id));
    const vb = column.value(b, extras.get(b.id));
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sign || tie(a, b);
    const sa = String(va);
    const sb = String(vb);
    if (!sa !== !sb) return sa ? -1 : 1;
    if (column.key === 'date') return sa.localeCompare(sb) * sign || tie(a, b);
    return collator.compare(sa, sb) * sign || tie(a, b);
  });
}

/**
 * The card flags of a row (lib/logbook-cards.js, markCards): the white block it belongs to, whether it opens or closes it,
 * and whether another block ends right above it (an 8 px gap).
 * @typedef {{card?: string, cardFirst?: boolean, cardLast?: boolean, gapBefore?: boolean}} CardFlags
 */

/**
 * @typedef {({type: 'dive', dive: import('benthic-core').Dive, inTrip: boolean, last?: boolean}
 *   | {type: 'trip', id: number, location: string, dives: import('benthic-core').Dive[], expanded: boolean}
 *   | {type: 'year', year: string, key: string, afterTrip?: boolean}) & CardFlags} TableRow
 */

/**
 * The table's rows. Sorted by date or number, the dives of a trip gather under one
 * expandable trip row (at the place of its first dive in that order); sorted by any other
 * column, the rows are the dives alone, since a trip's dives no longer follow each other.
 * A trip of one dive is no trip: its dive is a row of its own, as in the phone's logbook (lib/trip-shown.js).
 * @param {import('benthic-core').Dive[]} sorted
 * @param {Sort} sort
 * @param {Record<number, boolean>} collapsed trips the diver folded, by trip id
 * @returns {TableRow[]}
 */
export function tableRows(sorted, sort, collapsed) {
  if (sort.key !== 'date' && sort.key !== 'number') return sorted.map((dive) => ({ type: 'dive', dive, inTrip: false }));
  /** @type {Map<number, import('benthic-core').Dive[]>} */
  const byTrip = new Map();
  for (const d of sorted) {
    if (!d.trip) continue;
    const list = byTrip.get(d.trip.id);
    if (list) list.push(d);
    else byTrip.set(d.trip.id, [d]);
  }
  /** @type {TableRow[]} */
  const rows = [];
  const placed = new Set();
  for (const d of sorted) {
    if (!d.trip || (byTrip.get(d.trip.id)?.length ?? 0) < 2) {
      rows.push({ type: 'dive', dive: d, inTrip: false });
      continue;
    }
    if (placed.has(d.trip.id)) continue;
    placed.add(d.trip.id);
    const dives = byTrip.get(d.trip.id) ?? [d];
    const expanded = !collapsed[d.trip.id];
    rows.push({ type: 'trip', id: d.trip.id, location: d.trip.location, dives, expanded });
    // `last`: the dive that closes the trip's card (its bottom corners are the card's).
    if (expanded) dives.forEach((dive, i) => rows.push({ type: 'dive', dive, inTrip: true, last: i === dives.length - 1 }));
  }
  return rows;
}

/**
 * The table's rows in blocks (task 2026-12-08-564, as the tablet's list): each run of dives outside trips is a block, each
 * trip another (its row, and its dives when it is open); when the rows follow the dates (showsYears), a `year` heading
 * row comes before the first block of each year, and a year's blocks end at it. Each row gets the tablet's card flags
 * (markCards); the first row under the column titles gets `gapBefore` too, so that a block never touches them.
 * A heading is no dive and no trip: never a stop for the keyboard or a click (stepStop, rowDiveIds).
 * @param {TableRow[]} rows from tableRows
 * @param {Sort} sort
 * @returns {TableRow[]}
 */
export function blockRows(rows, sort) {
  const years = showsYears(sort);
  /** @type {TableRow[]} */
  const out = [];
  let year = '';
  let run = 0;
  let previous = '';
  for (const row of rows) {
    if (row.type === 'year') continue;
    const dive = row.type === 'trip' ? row.dives[0] : row.dive;
    // A trip row or a dive outside trips may start a year; a trip's own dives stay in its block.
    if (years && (row.type === 'trip' || !row.inTrip)) {
      const y = dive?.date?.slice(0, 4) ?? '';
      if (y && y !== year) {
        year = y;
        run += 1;
        out.push({ type: 'year', year: y, key: `y${y}:${dive.id}` });
      }
    }
    /** @type {string} */
    let card;
    if (row.type === 'trip') {
      card = `t${row.id}`;
      run += 1;
    } else if (row.inTrip) card = previous;
    else card = `r${run}`;
    previous = card;
    out.push({ ...row, card });
  }
  markCards(out, (r) => r.type === 'year');
  // A trip's block keeps its 8 px under it before a year heading too, as the mock-ups draw it (24 px above the year).
  for (let i = 1; i < out.length; i++) {
    const row = out[i];
    const before = out[i - 1];
    if (row.type === 'year' && (before.type === 'trip' || (before.type === 'dive' && before.inTrip))) row.afterTrip = true;
  }
  const first = out[0];
  if (first && first.type !== 'year') first.gapBefore = true;
  return out;
}

/** @typedef {{trip: number|string}|{dive: number}} Stop */

/**
 * The row ↑ or ↓ goes to (without Shift): every trip row and every dive row is a stop, as a click
 * reaches it. Past an open trip comes its first dive; past a closed one, the dive after it.
 * With nothing current, the first row. At either end, the same row.
 * @param {TableRow[]} rows
 * @param {Stop|null} current
 * @param {1|-1} step
 * @returns {Stop|null}
 */
export function stepStop(rows, current, step) {
  /** @type {Stop[]} */
  const stops = rows.flatMap((r) => (r.type === 'trip' ? [{ trip: r.id }] : r.type === 'dive' ? [{ dive: r.dive.id }] : []));
  if (!stops.length) return null;
  const at = !current
    ? -1
    : stops.findIndex((s) => ('trip' in current ? 'trip' in s && s.trip === current.trip : 'dive' in s && s.dive === current.dive));
  return stops[at < 0 ? 0 : Math.min(stops.length - 1, Math.max(0, at + step))];
}

/** The dives of the rows, in their order: what Shift+↑ ↓ and Shift+click walk through. */
export const rowDiveIds = (/** @type {TableRow[]} */ rows) => rows.flatMap((r) => (r.type === 'dive' ? [r.dive.id] : []));

/** @typedef {{ids: number[], anchor: number|null, focus: number|null}} Selection */

/** @type {Selection} */
export const EMPTY_SELECTION = { ids: [], anchor: null, focus: null };

/**
 * The selection after a click on a dive's row: a plain click selects that dive alone;
 * Ctrl (⌘ on macOS) adds or removes it; Shift selects from the anchor to it, in the rows'
 * order (with Ctrl too, added to what was selected).
 * @param {Selection} selection
 * @param {number} id
 * @param {{shift?: boolean, toggle?: boolean}} keys
 * @param {number[]} order the dives' ids in the rows' order
 * @returns {Selection}
 */
export function clickSelect(selection, id, keys, order) {
  if (keys.shift && selection.anchor !== null && order.includes(selection.anchor)) {
    const a = order.indexOf(selection.anchor);
    const b = order.indexOf(id);
    const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
    const ids = keys.toggle ? [...new Set([...selection.ids, ...range])] : range;
    return { ids, anchor: selection.anchor, focus: id };
  }
  if (keys.toggle) {
    const has = selection.ids.includes(id);
    const ids = has ? selection.ids.filter((x) => x !== id) : [...selection.ids, id];
    return { ids, anchor: id, focus: id };
  }
  return { ids: [id], anchor: id, focus: id };
}

/**
 * The selection after ↑ or ↓: the next dive in the rows' order, alone (with Shift, the
 * range from the anchor grows or shrinks). With nothing selected, the first dive.
 * @param {Selection} selection
 * @param {1|-1} step
 * @param {number[]} order
 * @param {boolean} [shift]
 * @returns {Selection}
 */
export function stepSelect(selection, step, order, shift = false) {
  if (!order.length) return selection;
  const at = selection.focus === null ? -1 : order.indexOf(selection.focus);
  const next = order[at < 0 ? 0 : Math.min(order.length - 1, Math.max(0, at + step))];
  if (shift) return clickSelect(selection.anchor === null ? { ...selection, anchor: next } : selection, next, { shift: true }, order);
  return { ids: [next], anchor: next, focus: next };
}

/**
 * The selection kept after the logbook changes (a reload, a deletion): the dives still there.
 * @param {Selection} selection
 * @param {number[]} order
 * @returns {Selection}
 */
export function keepSelection(selection, order) {
  const present = new Set(order);
  const ids = selection.ids.filter((id) => present.has(id));
  const keep = (/** @type {number|null} */ id) => (id !== null && present.has(id) ? id : (ids[0] ?? null));
  return { ids, anchor: keep(selection.anchor), focus: keep(selection.focus) };
}

/**
 * @typedef {{key: string, label: string, icon: string, shortcut?: string, danger?: boolean, disabled?: boolean, text?: string, hint?: string, badge?: string}
 *   | {key: 'separator'}} MenuEntry
 */

/** The signing dialog takes at most this many dives (the same limit as the phone's selection). */
export const MAX_SIGNED = 20;

/**
 * The right-click menu for the selected dives, in order (task 2026-11-15-169): only what
 * applies to them. `shortcut` names the keys in the platform's words (« Ctrl+E », « ⌘E »).
 * Merging needs two dives or more; « Modifier ensemble… » is « Modifier » for one dive.
 * `available` lists the actions the app can do; the others are left out. `mergeable` tells
 * whether the selected dives can be merged (task 2026-11-15-178, `canMerge` of lib/multi-dive.js):
 * when not, « Fusionner » stays in the menu, disabled, with its reason as a supporting line (`hint`,
 * a translation key).
 * @param {number} count number of dives selected (1 or more)
 * @param {{mac: boolean, available: Set<string>, mergeable?: boolean}} options
 * @returns {MenuEntry[]}
 */
export function contextMenuEntries(count, { mac, available, mergeable = true }) {
  if (count < 1) return [];
  const key = (/** @type {string} */ k, /** @type {boolean} */ shift = false) =>
    mac ? `${shift ? '⇧' : ''}⌘${k}` : `Ctrl+${shift ? 'Maj+' : ''}${k}`;
  /** @type {MenuEntry[][]} */
  const groups = [
    [
      count > 1
        ? { key: 'merge', label: 'desktop.menu.merge', icon: 'merge', shortcut: key('M'), ...(mergeable ? {} : { disabled: true, hint: 'multiDive.mergeBlocked' }) }
        : null,
      { key: 'addToTrip', label: 'desktop.menu.addToTrip', icon: 'trip' },
      count > 1
        ? { key: 'editTogether', label: 'desktop.menu.editTogether', icon: 'edit', shortcut: key('E') }
        : { key: 'edit', label: 'desktop.menu.edit', icon: 'edit', shortcut: key('E') },
      { key: 'shiftTime', label: 'desktop.menu.shiftTime', icon: 'history' },
      count > 1
        ? { key: 'sign', label: 'desktop.menu.sign', icon: 'seal', ...(count > MAX_SIGNED ? { disabled: true, hint: 'validation.tooMany' } : {}) }
        : null,
      count === 1 ? { key: 'renumberFrom', label: 'renumberFrom.title', icon: 'renumber' } : null,
    ].filter((e) => e !== null && available.has(e.key)),
    [
      { key: 'copy', label: 'desktop.menu.copy', icon: 'copy', shortcut: key('C') },
      { key: 'export', label: 'desktop.menu.export', icon: 'export', shortcut: key('E', true) },
      { key: 'share', label: 'desktop.menu.share', icon: 'share' },
    ].filter((e) => available.has(e.key)),
    [{ key: 'delete', label: 'desktop.menu.delete', icon: 'delete', shortcut: mac ? '⌫' : 'Suppr', danger: true }].filter((e) =>
      available.has(e.key),
    ),
  ].map((g) => /** @type {MenuEntry[]} */ (g));
  /** @type {MenuEntry[]} */
  const entries = [];
  for (const group of groups.filter((g) => g.length)) {
    if (entries.length) entries.push({ key: 'separator' });
    entries.push(...group);
  }
  return entries;
}

/**
 * The right-click menu of the table's empty area (task 2026-11-15-178): « Coller », disabled when
 * the clipboard holds no dives.
 * @param {{mac: boolean, canPaste: boolean}} options
 * @returns {MenuEntry[]}
 */
export function emptyAreaMenuEntries({ mac, canPaste }) {
  return [{ key: 'paste', label: 'desktopMultiDive.paste', icon: 'file', shortcut: mac ? '⌘V' : 'Ctrl+V', disabled: !canPaste }];
}

/**
 * What the detail pane says for several dives: their numbers (« 6 et 7 », « 2, 5 et 9 »,
 * long lists shortened by the caller), the time under water and the deepest depth.
 * @param {import('benthic-core').Dive[]} dives
 * @returns {{count: number, numbers: number[], seconds: number, maxDepthMm: number}}
 */
export function selectionSummary(dives) {
  return {
    count: dives.length,
    numbers: dives.map((d) => d.number).sort((a, b) => a - b),
    seconds: dives.reduce((s, d) => s + d.durationSeconds, 0),
    maxDepthMm: dives.reduce((m, d) => Math.max(m, d.maxDepthMm), 0),
  };
}

/**
 * The pane widths kept within the window: the table at least `minTable`, the detail at
 * least `minDetail`.
 * @param {number} wanted table width asked (dragging the handle, or remembered)
 * @param {number} available width of both panes together
 * @param {{minTable?: number, minDetail?: number}} [limits]
 * @returns {number}
 */
export function clampTableWidth(wanted, available, { minTable = 420, minDetail = 400 } = {}) {
  return Math.round(Math.max(minTable, Math.min(wanted, available - minDetail)));
}

/**
 * The width of the table's pane: where the diver dragged the handle, or, until then, 760 dp in a wide window and
 * 57 % of the view in a narrower one (fluid layout: the detail keeps its room in a 1200 dp window). The handle is
 * remembered as a share of the view, so the pane follows the window when it changes size (the caller keeps it
 * within clampTableWidth's bounds); a width in px (above 1) was remembered by an older version and stays as it is.
 * @param {number|null|undefined} stored the remembered share of the view (0 to 1), null when the diver never moved the handle
 * @param {number} available the width of the view
 * @returns {number}
 */
export function tableWidthFor(stored, available) {
  if (typeof stored === 'number') return stored <= 1 ? Math.round(stored * available) : stored;
  return Math.min(760, Math.round(available * 0.57));
}

/**
 * The trips the selected dives can join (task 2026-11-15-194, « Fusionner avec le voyage
 * précédent / suivant »): in the logbook's order, newest first, the selection must be one run
 * of consecutive dives; « previous » is the trip of the dive just above it (more recent), « next »
 * that of the dive just below, each only when the run is not already in that trip.
 * @param {import('benthic-core').Dive[]} dives every dive of the logbook
 * @param {number[]} ids the selected dives
 * @returns {{previous: {id: number, location: string}|null, next: {id: number, location: string}|null}}
 */
export function adjacentTrips(dives, ids) {
  const none = { previous: null, next: null };
  if (!ids.length) return none;
  const order = [...dives].sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number);
  const chosen = new Set(ids);
  const at = order.map((d, i) => (chosen.has(d.id) ? i : -1)).filter((i) => i >= 0);
  if (at.length !== ids.length) return none;
  const first = at[0];
  const last = at[at.length - 1];
  if (last - first + 1 !== at.length) return none;
  const inside = new Set(order.slice(first, last + 1).map((d) => d.trip?.id ?? null));
  /** @param {import('benthic-core').Dive|undefined} d */
  const tripOf = (d) => (d?.trip && !(inside.size === 1 && inside.has(d.trip.id)) ? { id: d.trip.id, location: d.trip.location } : null);
  return { previous: tripOf(order[first - 1]), next: tripOf(order[last + 1]) };
}

// --- Windowing: the table draws only the rows in view. ----------------------------------------

/** A dive row and a trip row are 48 px, their 1 px separator inside (task 2026-12-08-564; the table's styles say the same). */
export const ROW_HEIGHT = 48;
export const TRIP_HEIGHT = 48;
/** The space above a block that follows another one. */
export const BLOCK_GAP = 8;
/** A year heading: 16 px above, its 20 px line, 8 px below. */
export const YEAR_HEIGHT = 44;
/** From the top of the table to the first row: the column titles' 36 px. */
export const BODY_TOP = 36;
/** Rows kept drawn above and below the view, so a fast scroll or a held key finds rows in place. */
export const OVERSCAN = 10;

/**
 * Where each row starts, in px from the first row's top; one more entry holds the total height. A row that opens a block
 * after another (`gapBefore`) is taller by the gap, which it draws above itself; so is a year heading right after a trip
 * (`afterTrip`).
 * @param {{type: string, gapBefore?: boolean, afterTrip?: boolean}[]} rows
 * @returns {Float64Array}
 */
export function rowOffsets(rows) {
  const out = new Float64Array(rows.length + 1);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const height = row.type === 'year'
      ? YEAR_HEIGHT + (row.afterTrip ? BLOCK_GAP : 0)
      : (row.type === 'trip' ? TRIP_HEIGHT : ROW_HEIGHT) + (row.gapBefore ? BLOCK_GAP : 0);
    out[i + 1] = out[i] + height;
  }
  return out;
}

/**
 * The first row whose bottom is below `y` (px from the first row's top); the row count when none.
 * @param {Float64Array} offsets from rowOffsets
 * @param {number} y
 */
export function rowAt(offsets, y) {
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (offsets[mid + 1] > y) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * The rows to draw for a scroll position: those in view plus the overscan, and the height of the
 * two spacer rows that stand for the others.
 * @param {Float64Array} offsets from rowOffsets
 * @param {number} scrollTop
 * @param {number} viewHeight the scroll area's height; unknown (0) counts as a tall screen
 * @param {number} [bodyTop] from the top of the table to the first row
 * @returns {{start: number, end: number, padTop: number, padBottom: number}}
 */
export function windowRange(offsets, scrollTop, viewHeight, bodyTop = BODY_TOP) {
  const n = offsets.length - 1;
  const top = scrollTop - bodyTop;
  const start = Math.max(0, rowAt(offsets, top) - OVERSCAN);
  const end = Math.min(n, rowAt(offsets, top + (viewHeight || 900)) + 1 + OVERSCAN);
  return {
    start,
    end,
    padTop: start > 0 ? offsets[start] : 0,
    padBottom: end < n ? offsets[n] - offsets[end] : 0,
  };
}

/**
 * The scroll position that brings row `index` fully into view (under the sticky header), the current one when it already is.
 * @param {Float64Array} offsets from rowOffsets
 * @param {number} index
 * @param {number} scrollTop
 * @param {number} viewHeight
 * @param {number} [bodyTop] from the top of the table to the first row (the sticky column titles' height)
 */
export function scrollForRow(offsets, index, scrollTop, viewHeight, bodyTop = BODY_TOP) {
  if (index < 0 || index >= offsets.length - 1) return scrollTop;
  const top = bodyTop + offsets[index];
  const bottom = top + (offsets[index + 1] - offsets[index]);
  const head = bodyTop;
  if (top - head < scrollTop) return Math.max(0, top - head);
  if (bottom > scrollTop + viewHeight) return bottom - viewHeight;
  return scrollTop;
}

/**
 * The same for a row of the table: the first row of a year brings its heading into view with it.
 * @param {{type: string}[]} rows from blockRows
 * @param {Float64Array} offsets from rowOffsets
 * @param {number} index
 * @param {number} scrollTop
 * @param {number} viewHeight
 * @param {number} [bodyTop]
 */
export function scrollForStop(rows, offsets, index, scrollTop, viewHeight, bodyTop = BODY_TOP) {
  const above = rows[index - 1]?.type === 'year' ? scrollForRow(offsets, index - 1, scrollTop, viewHeight, bodyTop) : scrollTop;
  return scrollForRow(offsets, index, above, viewHeight, bodyTop);
}

/** The rows follow the dates (or the numbers, which follow them): the table shows a heading per year. @param {Sort} sort */
export const showsYears = (sort) => sort.key === 'date' || sort.key === 'number';

// --- The blue band while the table scrolls, as the Android tablet's (components/BandBackdrop.svelte) ---------------------

/**
 * The band once collapsed: its top padding (4), the title row (8 + 64, the tablet's bar) and the tablet's collapsed band
 * under the bar (64: the month line, the faint profile and the wave).
 */
export const BAND_COLLAPSED = 4 + 8 + 64 + 64;
/** As on the tablet: over how many px the band's texts fade out and the month fades in. */
export const BAND_FADE = 40;

/**
 * The band at a scroll position, with the tablet's figures: it rises with the rows (`rise`, 1 px per px) until it is
 * BAND_COLLAPSED high; its counts rise with the rows too and fade out while the month fades in, both over BAND_FADE px
 * centred on the end of the rise (never before the top). `travel` is how far it can rise.
 * @param {number} height the band's full height (px)
 * @param {number} scrollTop
 * @returns {{travel: number, rise: number, textOpacity: number, textShift: number, monthOpacity: number}}
 */
export function bandCollapse(height, scrollTop) {
  const clamp = (/** @type {number} */ v) => Math.min(1, Math.max(0, v));
  const travel = Math.max(0, Math.round(height) - BAND_COLLAPSED);
  const top = Math.max(0, scrollTop);
  // The tablet's band rises far more than BAND_FADE / 2: there the fade never starts before the scroll does. Here it may,
  // so it starts at 0 at the earliest (the counts are whole at the top).
  const start = Math.max(0, travel - BAND_FADE / 2);
  const end = travel + BAND_FADE / 2;
  return {
    travel,
    rise: Math.min(top, travel),
    textOpacity: clamp((end - top) / (end - start)),
    // Once faded out, the counts stop rising: they stay inside the band.
    textShift: Math.min(top, end),
    monthOpacity: clamp((top - start) / (end - start)),
  };
}

/**
 * The month of each row ("2025-08", lib/carnet-months.js monthKey) and the dive count of each month, as the tablet groups
 * them (groupByMonth): a trip belongs to the month of its oldest dive, with all its dives; its dives' rows, to that month
 * too; a year heading, to the row after it. Sorted by a column other than the date or the number, the rows follow no month:
 * null.
 * @param {TableRow[]} rows from blockRows
 * @param {Sort} sort
 * @returns {{months: string[], counts: Map<string, number>}|null}
 */
export function rowMonths(rows, sort) {
  if (!showsYears(sort)) return null;
  /** @type {string[]} */
  const months = new Array(rows.length).fill('');
  /** @type {Map<string, number>} */
  const counts = new Map();
  const add = (/** @type {string} */ key, /** @type {number} */ n) => {
    if (key) counts.set(key, (counts.get(key) ?? 0) + n);
  };
  let trip = '';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.type === 'trip') {
      const oldest = row.dives.reduce((a, d) => (d.date < a ? d.date : a), row.dives[0]?.date ?? '');
      trip = monthKey(oldest);
      months[i] = trip;
      add(trip, row.dives.length);
    } else if (row.type === 'dive') {
      if (row.inTrip) months[i] = trip;
      else {
        months[i] = monthKey(row.dive.date);
        add(months[i], 1);
      }
    }
  }
  for (let i = rows.length - 2; i >= 0; i--) if (rows[i].type === 'year') months[i] = months[i + 1];
  return { months, counts };
}

/**
 * The month shown in the band (the tablet's stickyMonth): the month of the row at the line under the column titles, once the
 * band is collapsed and the first row has passed that line; null before.
 * @param {string[]} months from rowMonths
 * @param {Float64Array} offsets from rowOffsets
 * @param {number} y the line, in px from the first row's top: the scroll position less the band's travel
 * @returns {string|null}
 */
export function bandMonth(months, offsets, y) {
  if (!months.length || y <= 0) return null;
  const i = Math.min(rowAt(offsets, y), months.length - 1);
  return months[i] || null;
}
