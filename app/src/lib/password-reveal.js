// @ts-check
// The show/hide button of a password field (to-do 356): its rules, shared by every field that can hold a password
// (components/PasswordToggle.svelte, used by ReleaseField, TextField, AccountField and the desktop's new logbook form).
// The password itself is never read here, never logged and never stored: only whether the field is empty.

/**
 * The input's type: a password field shows its text while the button is pressed; any other field keeps its type.
 * @param {string} type
 * @param {boolean} shown
 */
export function revealedType(type, shown) {
  return type === 'password' && shown ? 'text' : type;
}

/**
 * The button's accessible name: what pressing it does.
 * @param {boolean} shown
 */
export function revealLabelKey(shown) {
  return shown ? 'accountStep.hidePassword' : 'accountStep.showPassword';
}

/**
 * The icon: Material's visibility / visibility_off on Android and the desktop, an eye / an eye struck through
 * (SF Symbols' eye and eye.slash) on iOS. Both show what pressing the button does.
 * @param {boolean} shown
 * @param {boolean} ios
 */
export function revealIcon(shown, ios) {
  if (ios) return shown ? 'eyeSlash' : 'eye';
  return shown ? 'visibilityOff' : 'visibility';
}

/**
 * Whether the password stays shown: an emptied field (a form reset, a cleared credential) hides it again.
 * @param {boolean} shown
 * @param {string|null|undefined} value
 */
export function stillShown(shown, value) {
  return shown && !!value;
}
