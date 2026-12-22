// @ts-check
// The release notes as a screen or a page shows them (app/src/release-notes.js holds the texts): the app's
// « Nouveautés », the site's « Quoi de neuf ? » (site/build.mjs) and TestFlight's « What to Test »
// (native/ios/testflight-distribute.mjs) all read them here, so the same platform always gets the same groups, labels
// and words. Pure functions, tested in tests/app/release-notes.test.mjs.
import { PLUS_FIRST, RELEASE_NOTES } from '../release-notes.js';
import { NBSP } from './nbsp.js';

/** The labels, in the order of the lines of a group; their words are `about.releaseLabels` in app/src/i18n. */
export const LABELS = /** @type {const} */ (['new', 'improved', 'fixed']);
/** The languages of the notes; fr-CA reads French, any other language English. */
export const NOTE_LANGUAGES = /** @type {const} */ (['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']);

/**
 * Who reads the notes: the desktop app and the Benthic Desktop page, the phone and tablet app and the Benthic page, the
 * Benthic+ page.
 * @typedef {'desktop'|'mobile'|'plus'} Audience
 */
/** @typedef {{ title: string, lines: { label: 'new'|'improved'|'fixed', text: string }[] }} NotesGroup */

/** Non-breaking spaces inside « » and, in French, before « : ? ! ; ». @param {string} text @param {string} language */
function typeset(text, language) {
  const t = text.replace(/« /g, `«${NBSP}`).replace(/ »/g, `${NBSP}»`);
  return language === 'fr' ? t.replace(/ ([:?!;])/g, `${NBSP}$1`) : t;
}

/**
 * The notes of a version for an audience: Benthic+ sees every line, the others the lines without a marker and their
 * own. Lines sorted new, improved, fixed; a group without any line left is not there. Benthic+ has its own first groups
 * (PLUS_FIRST).
 * @param {string} version @param {Audience} audience @param {string} language @param {typeof RELEASE_NOTES} [source]
 * @returns {NotesGroup[]}
 */
export function releaseNotes(version, audience, language, source = RELEASE_NOTES) {
  const base = /** @type {(typeof NOTE_LANGUAGES)[number]} */ (language.split('-')[0]);
  const lang = NOTE_LANGUAGES.includes(base) ? base : 'en';
  const first = audience === 'plus' ? [...PLUS_FIRST.keys()] : [];
  const rank = (/** @type {{ title: object }} */ g) => (first.findIndex((t) => t === g.title) + 1) || first.length + 1;
  return [...(source[version] ?? [])]
    .sort((a, b) => rank(a) - rank(b))
    .map(({ title, lines }) => ({
      title: typeset(((audience === 'plus' && PLUS_FIRST.get(title)) || title)[lang], lang),
      lines: lines
        .filter((l) => audience === 'plus' || !l.only || l.only === audience)
        .sort((a, b) => LABELS.indexOf(a.label) - LABELS.indexOf(b.label))
        .map((l) => ({ label: l.label, text: typeset(l[lang], lang) })),
    }))
    .filter((g) => g.lines.length);
}

/**
 * The three highlights of a card of « Quoi de neuf ? »: the first « Nouveau » lines; a version with fewer is completed
 * with its « Amélioré » lines, then its « Corrigé » ones.
 * @param {NotesGroup[]} groups @param {number} [count] @returns {string[]}
 */
export function highlights(groups, count = 3) {
  const lines = groups.flatMap((g) => g.lines);
  return LABELS.flatMap((label) => lines.filter((l) => l.label === label)).slice(0, count).map((l) => l.text);
}

/** The version as the site writes it: « 0.11 » for 0.11.0, « 0.11.2 » for a patch. @param {string} version */
export const shortVersion = (version) => version.replace(/^(\d+\.\d+)\.0$/, '$1');
