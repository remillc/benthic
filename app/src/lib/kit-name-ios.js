// @ts-check
// « Nouveau kit » from a dive's equipment on iPhone and iPad (task 2026-12-26-681; mock-ups ios-kit-enregistrer-nom,
// ipad-kit-enregistrer-nom): the iOS alert with its first sentence and a text field, Framework7's dialog (so Back and Escape
// close it like the other alerts, lib/back-button.js). The field is prefilled and its text selected so it can be retyped;
// « Enregistrer » is enabled only while the trimmed name is not empty and no other kit has it. Android and the desktop use
// components/KitNameDialog.svelte.
import { f7 } from 'framework7-svelte';
import { t } from './i18n.js';

/**
 * @param {{ name: string, count: number, taken: string[], onsave: (name: string) => Promise<void> }} options `onsave`
 *   rejects when the kit could not be saved: the alert then stays open
 */
export function askKitNameIos({ name, count, taken, onsave }) {
  let saving = false;
  /** @type {HTMLInputElement|null} */
  let input = null;
  /** @type {HTMLElement|null} */
  let saveButton = null;
  const clean = () => (input?.value ?? '').trim();
  const usable = () => {
    const c = clean().toLocaleLowerCase();
    return !!c && !taken.some((n) => n.trim().toLocaleLowerCase() === c);
  };
  const sync = () => saveButton?.classList.toggle('bc-kit-name-alert--off', saving || !usable());

  async function save() {
    if (saving || !usable()) return;
    saving = true;
    sync();
    try {
      await onsave(clean());
      dialog.close();
    } catch {
      saving = false;
      sync();
    }
  }

  const dialog = f7.dialog.create({
    title: t('gear.kit.newTitle'),
    text: t('desktopDetail.kitSave.textIos', { n: count }),
    cssClass: 'bc-kit-name-alert',
    destroyOnClose: true,
    content: '<div class="dialog-input-field input"><input type="text" class="dialog-input" autocapitalize="sentences"></div>',
    buttons: [{ text: t('dialog.cancel') }, { text: t('gear.kit.save'), close: false, onClick: () => void save() }],
    on: {
      open(/** @type {any} */ d) {
        const el = /** @type {HTMLElement} */ (d.el);
        input = el.querySelector('input');
        saveButton = /** @type {HTMLElement|null} */ (el.querySelectorAll('.dialog-button')[1] ?? null);
        if (input) {
          input.value = name;
          input.setAttribute('aria-label', t('gear.kit.name'));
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
        input?.select();
      },
    },
  });
  dialog.open();
  return dialog;
}
