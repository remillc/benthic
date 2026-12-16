// @ts-check
// One choke point for the text Framework7 renders as HTML (security assessment of 6 December 2026, finding E1).
// Framework7 builds dialogs, toasts, action sheets and notifications by concatenating their texts into an HTML
// string ($jsx in framework7/shared/$jsx.js, then $(html)): a signer's name such as `<img src=x onerror=…>` would
// run as script. guardFramework7Html() wraps those creators once, on the app's instance, so that every text field
// (title, text, a button's text, the default value of a prompt) is escaped unless the app marked it as its own
// markup with trustedHtml() (lib/html.js). `content` (dialogs, popovers, action sheets) stays raw HTML by contract:
// the code that builds it escapes what it interpolates (tests/app/html-escape.test.mjs checks the sources).
import { toHtml } from './html.js';

const GUARDED = Symbol.for('bc.f7HtmlGuard');

/** @param {any} button */
const guardButton = (button) => (button && typeof button === 'object' ? { ...button, text: toHtml(button.text) } : button);

/** @param {any} buttons a list of buttons, or (action sheets) a list of groups */
const guardButtons = (buttons) => (Array.isArray(buttons) ? buttons.map((b) => (Array.isArray(b) ? b.map(guardButton) : guardButton(b))) : buttons);

/**
 * @param {Record<string, any>} params
 * @param {string[]} fields the fields Framework7 puts in its HTML as they are
 */
function guardParams(params, fields) {
  if (!params || typeof params !== 'object') return params;
  const out = { ...params };
  for (const f of fields) if (f in out) out[f] = toHtml(out[f]);
  if ('buttons' in out) out.buttons = guardButtons(out.buttons);
  if (out.content != null && typeof out.content === 'object') out.content = String(out.content);
  return out;
}

/** Shortcuts such as f7.dialog.alert(text, title, callback): every text argument is HTML. @param {any[]} args */
const guardArgs = (args) => args.map((a) => (typeof a === 'string' || (a != null && typeof a === 'object' && !Array.isArray(a)) ? toHtml(a) : a));

/**
 * @param {any} target an object of the Framework7 app (f7.dialog, f7.toast, …)
 * @param {string} name the method
 * @param {(fn: Function) => Function} wrap
 */
function wrapMethod(target, name, wrap) {
  if (!target || typeof target[name] !== 'function') return;
  target[name] = wrap(target[name].bind(target));
}

/**
 * Makes Framework7's text fields text again. Safe to call more than once.
 * @param {any} f7 the Framework7 app
 */
export function guardFramework7Html(f7) {
  if (!f7 || f7[GUARDED]) return;
  f7[GUARDED] = true;
  const create = (/** @type {string[]} */ fields) => (/** @type {Function} */ fn) => (/** @type {any} */ params, /** @type {any[]} */ ...rest) => fn(guardParams(params, fields), ...rest);
  const shortcut = (/** @type {Function} */ fn) => (/** @type {any[]} */ ...args) => fn(...guardArgs(args));

  wrapMethod(f7.dialog, 'create', create(['title', 'text']));
  for (const name of ['alert', 'confirm', 'prompt', 'login', 'password', 'preloader', 'progress']) wrapMethod(f7.dialog, name, shortcut);
  wrapMethod(f7.toast, 'create', create(['text', 'closeButtonText']));
  wrapMethod(f7.toast, 'show', create(['text', 'closeButtonText']));
  wrapMethod(f7.actions, 'create', create([]));
  wrapMethod(f7.notification, 'create', create(['title', 'titleRightText', 'subtitle', 'text']));
}
