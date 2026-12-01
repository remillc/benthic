// @ts-check
// « Modifier le nom » on iPhone and iPad (task 2026-12-01-465; mock-ups compte-ios-nom, tablette-compte-nom): the iOS
// alert with a text field, Framework7's dialog (so Back and Escape close it like the other alerts, lib/back-button.js).
// The field is prefilled and focused, the caret after the text; « Enregistrer » is enabled only while the trimmed name is not
// empty, checked as it is typed. Android and the desktop use components/AccountNameDialog.svelte.
import { f7 } from 'framework7-svelte';
import { ACCOUNT_NAME_MAX, cleanAccountName } from './server-api.js';
import { t } from './i18n.js';

/**
 * @param {{ name: string, onsave: (name: string) => Promise<void> }} options `onsave` rejects when the name could not
 *   be saved: the alert then stays open
 */
export function askAccountNameIos({ name, onsave }) {
  let saving = false;
  /** @type {HTMLInputElement|null} */
  let input = null;
  /** @type {HTMLElement|null} */
  let saveButton = null;
  const sync = () => saveButton?.classList.toggle('bc-account-name-alert--off', !cleanAccountName(input?.value ?? '') || saving);

  async function save() {
    const clean = cleanAccountName(input?.value ?? '');
    if (!clean || saving) return;
    saving = true;
    sync();
    try {
      await onsave(clean);
      dialog.close();
    } catch {
      saving = false;
      sync();
    }
  }

  const dialog = f7.dialog.create({
    title: t('account.manage.nameTitle'),
    cssClass: 'bc-account-name-alert',
    destroyOnClose: true,
    content: '<div class="dialog-input-field input"><input type="text" class="dialog-input" autocomplete="name" autocapitalize="words"></div>',
    buttons: [{ text: t('dialog.cancel') }, { text: t('account.manage.nameSave'), close: false, onClick: () => void save() }],
    on: {
      open(/** @type {any} */ d) {
        const el = /** @type {HTMLElement} */ (d.el);
        input = el.querySelector('input');
        saveButton = /** @type {HTMLElement|null} */ (el.querySelectorAll('.dialog-button')[1] ?? null);
        if (input) {
          input.value = name;
          input.maxLength = ACCOUNT_NAME_MAX;
          input.setAttribute('aria-label', t('account.manage.nameField'));
          input.addEventListener('input', sync);
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void save();
            }
          });
        }
        sync();
      },
      opened() {
        input?.focus();
        // The caret after the text, nothing selected (Christian's decision of 1 December 2026).
        const end = input?.value.length ?? 0;
        input?.setSelectionRange(end, end);
      },
    },
  });
  dialog.open();
  return dialog;
}
