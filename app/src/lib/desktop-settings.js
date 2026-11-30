// @ts-check
// The desktop Réglages (task 2026-11-15-202, mock-ups bureau-reglages*): the phone's settings
// shown as categories on the left and the chosen category's cards on the right, with a search
// across every category. Pure logic only (the rows themselves are the phone's, in
// pages/Settings.svelte).

/**
 * The categories, in the order of the left column. `groups` are the ids of the phone's groups of
 * rows (pages/Settings.svelte) and of the few blocks that are not rows (`unitSystem`,
 * `textSize`, `logbookFile` (with the start-up choice), `decoGas`, `computersKnown`, `reset`) shown in this category.
 * `icon`: the path of a 24 dp outline icon, as the desktop mock-ups draw them (bureau-reglages*).
 * @type {readonly { id: string, icon: string, groups: readonly string[] }[]}
 */
export const CATEGORIES = [
  { id: 'language', icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18', groups: ['language'] },
  { id: 'units', icon: 'M3 17l14-14 4 4L7 21H3z M7 13l2 2 M10 10l2 2 M13 7l2 2', groups: ['unitSystem', 'units', 'units2'] },
  { id: 'display', icon: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8 21h8 M12 17v4', groups: ['display', 'textSize', 'profileDisplay', 'po2Graph'] },
  { id: 'notifications', icon: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 20a2 2 0 0 0 4 0', groups: ['notifyMaintenance', 'notifyDocuments', 'notifyDive'] },
  { id: 'logbook', icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', groups: ['logbook', 'logbookFile'] },
  { id: 'equipment', icon: 'M11 7h2a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z M10 4h4 M12 4v3', groups: ['equipment', 'cylinderTypes', 'weightTypes'] },
  { id: 'decompression', icon: 'M3 6h4l4 10h4l3-6h3', groups: ['deco', 'decoGas', 'conditions', 'flight'] },
  { id: 'gases', icon: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M9 12h6 M12 9v6', groups: ['partialPressures'] },
  { id: 'rebreather', icon: 'M4 12a8 8 0 0 1 14-5 M20 12a8 8 0 0 1-14 5 M18 3v4h-4 M6 21v-4h4', groups: ['rebreather'] },
  { id: 'devices', icon: 'M9 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z M9 11a3 3 0 1 0 6 0a3 3 0 1 0-6 0', groups: ['computers', 'download', 'computersKnown'] },
  { id: 'advanced', icon: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M8 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', groups: ['reset'] },
];

/** The category that shows a group. @param {string} group @returns {string} */
export function categoryOf(group) {
  return CATEGORIES.find((c) => c.groups.includes(group))?.id ?? '';
}

/**
 * Text without accents and in lower case, to compare while typing.
 * @param {string} s
 */
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Whether a row answers the search: its label, its helper line or its current value contains
 * the words typed (accents and case ignored). Every word must be found.
 * @param {{ label: string, text?: string, value?: string }} row
 * @param {string} query already folded
 */
export function rowMatches(row, query) {
  const words = query.split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = fold([row.label, row.text ?? '', row.value ?? ''].join(' \n '));
  return words.every((w) => haystack.includes(w));
}

/**
 * The blocks of settings left by a search, and how many settings that is.
 * @template {{ id: string, rows: { label: string, text?: string, value?: string }[] }} B
 * @param {B[]} blocks every block of every category, in the order of the categories
 * @param {string} search what was typed
 * @returns {{ blocks: B[], count: number }}
 */
export function searchBlocks(blocks, search) {
  const query = fold(search.trim());
  if (!query) return { blocks, count: blocks.reduce((n, b) => n + b.rows.length, 0) };
  const found = blocks.map((b) => ({ ...b, rows: b.rows.filter((r) => rowMatches(r, query)) })).filter((b) => b.rows.length);
  return { blocks: found, count: found.reduce((n, b) => n + b.rows.length, 0) };
}

/**
 * A text cut into the parts that match the search words and the others, for the highlight of a
 * result. Accents and case are ignored; the parts put together give the text back.
 * @param {string} text
 * @param {string} search what was typed
 * @returns {{ text: string, hit: boolean }[]}
 */
export function highlightParts(text, search) {
  const words = fold(search.trim()).split(/\s+/).filter(Boolean);
  if (!words.length || !text) return [{ text, hit: false }];
  // The folded text, kept letter by letter so that its positions are the text's.
  let folded = '';
  /** @type {number[]} */
  const from = [];
  for (let i = 0; i < text.length; i++) {
    const piece = fold(text[i]);
    for (let k = 0; k < piece.length; k++) from.push(i);
    folded += piece;
  }
  const marked = new Array(text.length).fill(false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + 1)) {
      for (let k = at; k < at + word.length; k++) marked[from[k]] = true;
    }
  }
  /** @type {{ text: string, hit: boolean }[]} */
  const parts = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts.at(-1);
    if (last && last.hit === marked[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: marked[i] });
  }
  return parts;
}

/**
 * The categories a result list comes from, in the order of the left column, for « Dans A et B ».
 * @param {{ category: string }[]} blocks
 * @returns {string[]} category ids
 */
export function categoriesOf(blocks) {
  const ids = new Set(blocks.map((b) => b.category));
  return CATEGORIES.map((c) => c.id).filter((id) => ids.has(id));
}

/** The three sizes of « Taille du texte »: the window's zoom factor. */
export const TEXT_SIZES = /** @type {const} */ ([
  { id: 'small', zoom: 0.9 },
  { id: 'normal', zoom: 1 },
  { id: 'large', zoom: 1.15 },
]);

/** @param {unknown} id @returns {'small'|'normal'|'large'} */
export function textSizeOf(id) {
  return id === 'small' || id === 'large' ? id : 'normal';
}

/** @param {'small'|'normal'|'large'} id */
export const zoomOf = (id) => TEXT_SIZES.find((s) => s.id === id)?.zoom ?? 1;

/**
 * The size after Ctrl++ (direction 1) or Ctrl+- (direction -1); it stops at the ends.
 * @param {'small'|'normal'|'large'} current
 * @param {1|-1} direction
 */
export function stepTextSize(current, direction) {
  const at = TEXT_SIZES.findIndex((s) => s.id === current);
  return TEXT_SIZES[Math.max(0, Math.min(TEXT_SIZES.length - 1, at + direction))].id;
}
