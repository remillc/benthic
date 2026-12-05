<script>
  // @ts-check
  // « Ce téléphone n’a pas encore la clé de vos informations chiffrées » (inbox tasks 2026-11-23-338, 2026-12-01-467 and
  // 2026-12-05-500; Benthic+ only; mock-ups ios-chiffre-verrouille, android-chiffre-verrouille,
  // android-tablette-chiffre-verrouille-paysage, tablette-protege-verrouille, bureau-chiffre-verrouille): the card shown while this
  // device has no data key. A soft amber gradient; the lock in an amber circle with a halo beside the title and what the
  // encryption means; two tiles that say how the key comes (information only: side by side when wide, stacked on a phone); then,
  // centred, « Recevoir la clé sur … » (the encrypted-data step) and « Le reste de votre profil s’affiche normalement. »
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
  const Device = $derived(device.charAt(0).toLocaleUpperCase() + device.slice(1));
  const wide = $derived(!layout.phone || desktopApp);
</script>

<section class="bc-locked-card" class:bc-locked-card--wide={wide} data-locked-card>
  <div class="bc-locked-card--head">
    <span class="bc-locked-card--icon" aria-hidden="true"><Icon name="padlock" size={wide ? 30 : 22} /></span>
    <div class="bc-locked-card--texts">
      <h2 class="bc-locked-card--title">{t('accountSync.locked.title', { Device })}</h2>
      <p class="bc-locked-card--text">{t('accountSync.locked.text')}{#if wide}{' '}{t('accountSync.locked.textWide', { Device })}{/if}</p>
    </div>
  </div>
  <div class="bc-locked-card--ways">
    <div class="bc-locked-card--way">
      <span class="bc-locked-card--way-icon" aria-hidden="true"><Icon name="handset" size={22} /></span>
      <span class="bc-locked-card--way-texts">
        <span class="bc-locked-card--way-title">{t('accountSync.locked.otherTitle')}</span>
        <span class="bc-locked-card--way-text">{t('accountSync.locked.otherText')}</span>
      </span>
    </div>
    <div class="bc-locked-card--way">
      <span class="bc-locked-card--way-icon" aria-hidden="true"><Icon name="keyTilted" size={22} /></span>
      <span class="bc-locked-card--way-texts">
        <span class="bc-locked-card--way-title">{t('accountSync.locked.keyTitle')}</span>
        <span class="bc-locked-card--way-text">{t('accountSync.locked.keyText')}</span>
      </span>
    </div>
  </div>
  <div class="bc-locked-card--foot">
    <button type="button" class="bc-locked-card--open" data-action="pair" onclick={onpair}>{t('accountSync.locked.open', { device })}</button>
    <span class="bc-locked-card--rest">{t('accountSync.locked.rest')}</span>
  </div>
</section>

<style>
  @layer bc.components {
    .bc-locked-card {
      margin: 12px 16px 0;
      padding: 20px;
      border-radius: 28px;
      border: 1px solid var(--bc-locked-card-line);
      background: linear-gradient(160deg, var(--bc-locked-card-from) 0%, var(--bc-locked-card-mid) 55%, var(--bc-locked-card-to) 100%);
      color: var(--bc-text);
      display: flex;
      flex-direction: column;
      gap: 16px;
      text-align: start;
      line-height: normal;
    }

    .bc-locked-card--head {
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }

    .bc-locked-card--icon {
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--bc-encrypted-lost-badge);
      box-shadow: 0 0 0 5px var(--bc-locked-halo);
      color: var(--bc-encrypted-lost-icon);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-locked-card--texts {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-locked-card--title {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 19px;
      line-height: 25px;
      font-weight: 700;
    }

    .bc-locked-card--text {
      margin: 0;
      font-size: 15px;
      line-height: 22px;
      color: var(--bc-encrypted-text-2);
    }

    .bc-locked-card--ways {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-locked-card--way {
      flex: 1;
      display: flex;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 16px;
      border: 1px solid var(--bc-locked-tile-line);
      background: var(--bc-locked-tile);
    }

    .bc-locked-card--way-icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: var(--bc-locked-tile-icon-bg);
      color: var(--bc-encrypted-ink);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-locked-card--way-texts {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-locked-card--way-title {
      font-size: 15px;
      font-weight: 700;
    }

    .bc-locked-card--way-text {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-locked-card--foot {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }

    .bc-locked-card--open {
      width: auto;
      height: 48px;
      padding: 0 24px;
      border: none;
      border-radius: 24px;
      background: var(--bc-encrypted-ink);
      color: var(--bc-on-encrypted-ink);
      box-shadow: var(--bc-locked-button-shadow);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
    }

    .bc-locked-card--rest {
      font-size: 13px;
      color: var(--bc-encrypted-muted);
      text-align: center;
    }

    /* Tablet and desktop: more room, a 64 px lock with a wider halo, the tiles side by side. */
    .bc-locked-card--wide {
      padding: 28px;
      gap: 20px;

      & .bc-locked-card--head {
        gap: 20px;
      }

      & .bc-locked-card--icon {
        width: 64px;
        height: 64px;
        box-shadow: 0 0 0 8px var(--bc-locked-halo);
      }

      & .bc-locked-card--title {
        font-size: 22px;
        line-height: 28px;
      }

      & .bc-locked-card--ways {
        flex-direction: row;
        gap: 12px;
      }

      & .bc-locked-card--way {
        padding: 14px 16px;
      }
    }
  }
</style>
