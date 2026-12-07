// @ts-check
// The desktop Réglages (task 2026-11-15-202, mock-ups bureau-reglages*): the phone's settings
// shown as categories on the left and the chosen category's cards on the right, with a search
// across every category. Pure logic only (the rows themselves are the phone's, in
// pages/Settings.svelte).

/**
 * The categories, in the order of the left column, in three groups as the desktop mock-ups draw them
 * (bureau-reglages*, task 2026-11-30-461): each group has a bold heading and its categories on one white card.
 * `groups` are the ids of the phone's groups of rows (pages/Settings.svelte) and of the few blocks that are not
 * rows (`unitSystem`, `textSize`, `logbookFile` (with the start-up choice), `decoGas`, `computersKnown`,
 * `reset`) shown in this category. `section`: the phone's subpage that shows the same settings (/settings/<section>).
 * `icon`: the inner elements of a 24 dp outline icon, copied from the mock-ups. `look`: how the category's mock-up draws
 * its rows: « tall » (72 px rows, 4 px inside the card), « compact » (56 px rows). Notifications takes « tall » (decided on 30 November 2026).
 * @typedef {{ id: string, look: 'tall'|'compact', section: string, icon: string, groups: readonly string[] }} Category
 * @type {readonly { id: string, categories: readonly Category[] }[]}
 */
export const MENU = [
  {
    id: 'general',
    categories: [
      { id: 'display', look: 'tall', section: 'display', icon: '<rect x="3" y="4" width="18" height="13" rx="2"></rect><path d="M8 21h8 M12 17v4"></path>', groups: ['display', 'textSize', 'profileDisplay', 'po2Graph'] },
      { id: 'language', look: 'compact', section: 'language', icon: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18"></path>', groups: ['language'] },
      { id: 'notifications', look: 'tall', section: 'notifications', icon: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"></path><path d="M10 20a2 2 0 0 0 4 0"></path>', groups: ['notifyMaintenance', 'notifyDocuments', 'notifyDive'] },
      { id: 'units', look: 'tall', section: 'units', icon: '<path d="M3 17l14-14 4 4L7 21H3z M7 13l2 2 M10 10l2 2 M13 7l2 2"></path>', groups: ['unitSystem', 'units', 'units2'] },
    ],
  },
  {
    id: 'diving',
    categories: [
      { id: 'logbook', look: 'tall', section: 'logbook', icon: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"></path>', groups: ['logbook', 'logbookFile'] },
      { id: 'equipment', look: 'tall', section: 'equipment', icon: '<rect x="8" y="7" width="8" height="14" rx="3"></rect><path d="M10 4h4 M12 4v3"></path>', groups: ['equipment', 'cylinderTypes', 'weightTypes'] },
      // « Attente avant l’avion » ends the page (task 2026-11-30-461).
      { id: 'decompression', look: 'compact', section: 'decompression', icon: '<path d="M3 6h4l4 10h4l3-6h3"></path>', groups: ['deco', 'decoGas', 'flight'] },
      // One page: Pressions partielles, then Recycleur (task 2026-11-30-461, bureau-reglages-gaz).
      { id: 'gases', look: 'compact', section: 'gases', icon: '<circle cx="12" cy="12" r="8"></circle><path d="M9 12h6 M12 9v6"></path>', groups: ['partialPressures', 'rebreather'] },
      // Type d’eau and Altitude (bureau-reglages-outils).
      { id: 'tools', look: 'compact', section: 'tools', icon: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"></path>', groups: ['conditions'] },
    ],
  },
  {
    id: 'devices',
    categories: [
      { id: 'devices', look: 'compact', section: 'download', icon: '<rect x="6" y="3" width="12" height="18" rx="3"></rect><circle cx="12" cy="11" r="3"></circle>', groups: ['computers', 'download', 'computersKnown'] },
      { id: 'advanced', look: 'compact', section: 'advanced', icon: '<path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8"></path><circle cx="16" cy="7" r="2"></circle><circle cx="10" cy="17" r="2"></circle>', groups: ['privacy', 'reset'] },
    ],
  },
];

/** Every category, in the order of the left column. */
export const CATEGORIES = MENU.flatMap((group) => group.categories);

/**
 * The category that shows a group of rows, or the one of a phone subpage (its `section`).
 * @param {string} group
 * @returns {string}
 */
export function categoryOf(group) {
  return (CATEGORIES.find((c) => c.groups.includes(group)) ?? CATEGORIES.find((c) => c.section === group))?.id ?? '';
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
