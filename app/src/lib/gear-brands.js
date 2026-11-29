// @ts-check
// Brand names offered as suggestions in the « Marque » field of a piece (to-do 243). Brand names are data: they are not
// translated. The field still takes any text; the diver's own brands of the same type come after the list.

/**
 * Makers of scuba regulators, checked on 29 November 2026 against the makers' catalogues, Wikipedia's list of diving
 * equipment manufacturers and the retailers' and buyers' guides: current brands first as a diver knows them, then the
 * brands now owned by another maker that are still sold or found second-hand.
 */
export const REGULATOR_BRANDS = [
  'Aeris',
  'Akona',
  'Apeks',
  'Aqua Lung',
  'Atomic Aquatics',
  'Beuchat',
  'Cressi',
  'Dacor',
  'Deep6',
  'Dive Rite',
  'Halcyon',
  'HOG',
  'Hollis',
  'Mares',
  'Oceanic',
  'Poseidon',
  'Scubapro',
  'Seac',
  'Sherwood',
  'Subgear',
  'Technisub',
  'Tecline',
  'Tusa',
  'U.S. Divers',
  'XS Scuba',
  'Zeagle',
];

/** Lower case without accents, to tell « Scubapro » from « ScubaPro ». @param {string} s */
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();

/**
 * The brands to suggest for a type: the list of the type, then the brands already typed on pieces of that type that the list
 * does not have (a spelling already in the list is not offered twice). Empty for a type without a list.
 * @param {string} type
 * @param {{ type: string, brand?: string }[]} pieces
 * @returns {string[]}
 */
export function brandSuggestions(type, pieces) {
  if (type !== 'regulator') return [];
  const seen = new Set(REGULATOR_BRANDS.map(fold));
  /** @type {string[]} */
  const own = [];
  for (const g of pieces) {
    const brand = (g.brand ?? '').trim();
    if (g.type !== type || !brand || seen.has(fold(brand))) continue;
    seen.add(fold(brand));
    own.push(brand);
  }
  return [...REGULATOR_BRANDS, ...own.sort((a, b) => a.localeCompare(b))];
}
