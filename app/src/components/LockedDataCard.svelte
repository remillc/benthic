<script>
  // @ts-check
  // « Vos informations chiffrées ne sont pas encore sur cet iPhone » (inbox tasks 2026-11-23-338 and 2026-12-01-467; Benthic+ only;
  // mock-ups ios-chiffre-verrouille, android-chiffre-verrouille, android-tablette-chiffre-verrouille-paysage,
  // tablette-protege-verrouille, bureau-chiffre-verrouille): the amber card shown while this device has no data key. The lock in an
  // amber circle beside the title, what opens the data, and « Les ouvrir sur cet iPhone » (filled; the encrypted-data step). On a
  // phone it sits at the top of « Mon profil »; on a tablet and the desktop it stands in for the Informations and Brevets panes.
  // The sealed items are neither uploaded nor overwritten while it shows (docs/account-sync.md).
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { accountLock } from '../lib/locked-data.svelte.js';
  import { ownDeviceClass } from '../lib/account-sync-screens.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';

  /** onpair defaults to the shared action the sync's wiring sets (lib/locked-data.svelte.js). */
  /** @type {{ onpair?: () => void }} */
  let { onpair = () => accountLock.onpair() } = $props();

  const device = $derived(t(`accountSync.encrypted.this.${ownDeviceClass({ phone: layout.phone, ios, desktop: desktopApp })}`));
</script>

<div class="bc-locked-card" data-locked-card>
  <div class="bc-locked-card--head">
    <span class="bc-locked-card--icon" aria-hidden="true"><Icon name="padlock" size={22} /></span>
    <h2 class="bc-locked-card--title">{t('accountSync.locked.title', { device })}</h2>
  </div>
  <p class="bc-locked-card--text">{t('accountSync.locked.text')}</p>
  <button type="button" class="bc-locked-card--open" data-action="pair" onclick={onpair}>{t('accountSync.locked.open', { device })}</button>
</div>

<style>
  @layer bc.components {
    .bc-locked-card {
      margin: 12px 16px 0;
      padding: 18px 18px 18px;
      border-radius: 20px;
      background: var(--bc-surface);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    .bc-locked-card--head {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-locked-card--icon {
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: 22px;
      background: var(--bc-encrypted-lost-badge);
      color: var(--bc-encrypted-lost-icon);
      display: grid;
      place-items: center;
    }

    .bc-locked-card--title {
      margin: 0;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
    }

    .bc-locked-card--text {
      margin: 0;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text);
    }

    .bc-locked-card--open {
      width: auto;
      min-height: 44px;
      margin-top: 4px;
      padding: 0 20px;
      border: none;
      border-radius: 22px;
      background: var(--bc-encrypted-ink);
      color: var(--bc-on-encrypted-ink);
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
    }
  }
</style>
