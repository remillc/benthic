// @ts-check
// Text that goes into HTML (security assessment of 6 December 2026, finding E1). Framework7 builds its dialogs,
// toasts and action sheets from an HTML string: a name typed by someone else (a validation's signer, a shared file,
// a site) must stay text there. escapeHtml() makes any value text; trustedHtml() marks markup written by the app
// itself, the only HTML lib/f7-html-guard.js lets through unchanged.

/** @type {Record<string, string>} */
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * The value as HTML text: `& < > " '` become entities, so it can go between tags or inside a quoted attribute.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

/** Markup written by the app (an icon, a line break), whose interpolated values are already escaped. */
export class TrustedHtml {
  /** @param {string} html */
  constructor(html) {
    this.html = String(html);
  }
  toString() {
    return this.html;
  }
}

/**
 * Marks markup as the app's own: every value put into it must have gone through escapeHtml().
 * @param {string} html
 */
export function trustedHtml(html) {
  return new TrustedHtml(html);
}

/**
 * What a Framework7 HTML field receives: the app's own markup as is, anything else escaped.
 * @param {unknown} value
 * @returns {string|undefined}
 */
export function toHtml(value) {
  if (value == null) return undefined;
  if (value instanceof TrustedHtml) return value.html;
  return escapeHtml(value);
}
