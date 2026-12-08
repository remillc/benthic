<script>
  // @ts-check
  // « Découvrir Benthic+ » in the desktop app (task 2026-12-04-493, with 494; mock-ups docs/mockups/bureau-decouvrir-btplus.dc.html
  // for Windows and Linux, bureau-decouvrir-btplus-macos.dc.html for macOS): the sales page of Benthic+ in the right column of
  // components/DesktopFirstLaunch.svelte, which keeps its left panel. It is the `benthicPlusOffer` step of the first launch in the
  // desktop app (lib/first-launch-steps.js), so every « Découvrir Benthic+ » of the activation, of the plan line, of « Votre forfait »
  // and of the offline activation opens it, and « Retour » (components/FirstLaunchSteps.svelte) goes back to where it came from.
  // Benthic+ is sold in the stores only, never on the web: on Windows and Linux the price card sends the diver to the app on their
  // phone or tablet; on a Mac it opens Benthic+ in the App Store. « Déjà abonné ? Se connecter » opens « Se connecter ou créer un
  // compte »: under the card on Windows and Linux (task 2026-12-08-563), in it on a Mac. The price is the translations' (as on the mobile offer, components/FirstLaunchBenthicPlus.svelte) until a store
  // price can be read on the computer. The product keeps its name « Benthic Bureau » in English too (task 494).
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import ExternalMark from './ExternalMark.svelte';
  import Icon from './Icon.svelte';
  import { go } from '../lib/first-launch.svelte.js';
  import { BENTHIC_PLUS_APP_STORE } from '../lib/desktop-plan.js';
  import { desktopMac } from '../lib/layout.svelte.js';
  import { access } from '../lib/desktop-access.svelte.js';
  import { t } from '../lib/i18n.js';

  /** The four tiles: icon, colour of its square, title and text keys (`desktopPlan.discover`). */
  const TILES = /** @type {const} */ ([
    ['syncArrows', 'blue', 'sync'],
    ['backupShield', 'teal', 'backup'],
    ['cylinderTag', 'amber', 'gear'],
    ['certCard', 'violet', 'certifications'],
  ]);

  /** « Et aussi », in the order of the task; « Voyages » after « Fiche d’urgence » (task 2026-12-06-527). */
  const MORE = ['kits', 'otherGear', 'emergency', 'trips', 'encrypted', 'media', 'garmin', 'gasAnalysis', 'gaugePhoto', 'sitesMap', 'buddySignature', 'desktopApp'];

  /** « Déjà abonné ? Se connecter » is hidden when a Benthic Bureau account is already signed in (decision of 4 December 2026). */
  const signedIn = $derived(access.signedIn);

  const k = (/** @type {string} */ key) => `desktopPlan.discover.${key}`;
</script>

<div class="bc-desktop-discover" class:bc-desktop-discover--mac={desktopMac}>
  <BenthicPlusChip label={t(k('pill'))} strong />
  <h2 class="bc-desktop-discover--title">{t(k('title'))}</h2>
  <p class="bc-desktop-discover--lead">{t(k('lead'))}</p>

  <ul class="bc-desktop-discover--tiles">
    {#each TILES as [icon, tone, key]}
      <li class="bc-desktop-discover--tile">
        <span class="bc-desktop-discover--tile-icon bc-desktop-discover--tile-icon-{tone}"><Icon name={icon} size={26} weight={1.9} /></span>
        <span class="bc-desktop-discover--tile-texts">
          <span class="bc-desktop-discover--tile-title">{t(k(key))}</span>
          <span class="bc-desktop-discover--tile-text">{t(k(`${key}Text`))}</span>
        </span>
      </li>
    {/each}
  </ul>

  <h3 class="bc-desktop-discover--more-title">{t(k('more'))}</h3>
  <ul class="bc-desktop-discover--more">
    {#each MORE as key}
      <li class="bc-desktop-discover--more-item"><Icon name="tick" size={14} weight={3} />{t(k(key))}</li>
    {/each}
  </ul>

  <div class="bc-desktop-discover--price">
    <span class="bc-desktop-discover--price-light" aria-hidden="true"></span>
    <div class="bc-desktop-discover--price-texts">
      <span class="bc-desktop-discover--plan">
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" /></svg>{t(k('planName'))}
      </span>
      <span class="bc-desktop-discover--price-line">
        <span class="bc-desktop-discover--price-amount">{t(k('price'))}</span>
        <span class="bc-desktop-discover--price-per">{t(k('per'))}</span>
      </span>
      <span class="bc-desktop-discover--price-detail">{t(k('priceDetail'), { monthly: t(k('monthly')) })}</span>
    </div>
    {#if desktopMac}
      <div class="bc-desktop-discover--subscribe">
        <a class="bc-desktop-discover--button bc-desktop-discover--button-store external" href={BENTHIC_PLUS_APP_STORE} target="_blank" rel="noopener noreferrer">{t(k('appStore'))}<ExternalMark size={18} /></a>
        {#if !signedIn}<button type="button" class="bc-desktop-discover--sign-in-link" onclick={() => go('signIn')}>{t(k('signIn'))}</button>{/if}
      </div>
    {:else}
      <div class="bc-desktop-discover--subscribe">
        <span class="bc-desktop-discover--on-device">{t(k('onDevice'))}</span>
      </div>
    {/if}
  </div>
  {#if !desktopMac && !signedIn}<button type="button" class="bc-desktop-discover--sign-in" onclick={() => go('signIn')}>{t(k('signIn'))}</button>{/if}
</div>

<style>
  @layer bc.components {
    /* The column of the mock-up: from the pill to the price card, which sits at the bottom of the window. */
    .bc-desktop-discover {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: stretch;

      :global(.bc-plus-chip) {
        align-self: flex-start;
      }

      /* Only the price card gives up height when the window is short. */
      > :global(*) {
        flex-shrink: 0;
      }

      > .bc-desktop-discover--price {
        flex: 0 1 auto;
      }
    }

    /* The mock-up's column is taller than its window, and the browser squeezes its pill box and its price card: the page keeps the
       places the mock-up shows (the title 33 dp under the pill's top; the card takes what is left above the help link, its
       content centred in it, never less than its content). */
    .bc-desktop-discover--title {
      margin: 5px 0 6px;
      font-size: 30px;
      line-height: 36px;
      font-weight: 800;
      letter-spacing: -0.6px;
      color: var(--bc-discover-title);
      white-space: nowrap;
    }

    .bc-desktop-discover--lead {
      margin: 0 0 20px;
      font-size: 17px;
      line-height: 24px;
      color: var(--bc-text-2);
    }

    .bc-desktop-discover--tiles {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .bc-desktop-discover--tile {
      display: flex;
      gap: 14px;
      padding: 16px;
      border-radius: 22px;
      background: var(--bc-discover-tile);
      box-shadow: var(--bc-discover-tile-shadow);
    }

    .bc-desktop-discover--tile-icon {
      flex: none;
      width: 48px;
      height: 48px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-discover-on-icon);
      box-shadow: var(--bc-discover-icon-shadow);
    }

    .bc-desktop-discover--tile-icon-blue {
      background: var(--bc-discover-icon-blue);
    }

    .bc-desktop-discover--tile-icon-teal {
      background: var(--bc-discover-icon-teal);
    }

    .bc-desktop-discover--tile-icon-amber {
      background: var(--bc-discover-icon-amber);
    }

    .bc-desktop-discover--tile-icon-violet {
      background: var(--bc-discover-icon-violet);
    }

    .bc-desktop-discover--tile-texts {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desktop-discover--tile-title {
      font-size: 17px;
      line-height: 22px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-desktop-discover--tile-text {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-desktop-discover--more-title {
      margin: 18px 0 0;
      font-size: 15px;
      line-height: 20px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-desktop-discover--more {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }

    .bc-desktop-discover--more-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 12px;
      border-radius: 16px;
      background: var(--bc-discover-more);
      font-size: 14px;
      font-weight: 500;
      color: var(--bc-discover-on-more);
      white-space: nowrap;

      :global(svg) {
        flex: none;
        color: var(--bc-discover-more-check);
      }
    }

    /* The price card: dark blue gradient, the price on the left, how to subscribe on the right. */
    .bc-desktop-discover--price {
      position: relative;
      overflow: hidden;
      margin-top: auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-sizing: border-box;
      min-height: 124px;
      gap: 24px;
      padding: 22px 24px;
      border-radius: 28px;
      background: var(--bc-discover-card);
      box-shadow: var(--bc-discover-card-shadow);
      color: var(--bc-discover-on-card);
    }

    .bc-desktop-discover--price-light {
      position: absolute;
      right: -60px;
      top: -80px;
      width: 220px;
      height: 220px;
      border-radius: 50%;
      background: var(--bc-discover-card-light);
    }

    .bc-desktop-discover--price-texts {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bc-desktop-discover--price-line {
      display: flex;
      align-items: baseline;
      gap: 8px;
      white-space: nowrap;
    }

    .bc-desktop-discover--price-amount {
      font-size: 40px;
      line-height: 44px;
      font-weight: 800;
      letter-spacing: -0.5px;
    }

    .bc-desktop-discover--price-per {
      font-size: 16px;
      color: var(--bc-discover-on-card-soft);
    }

    .bc-desktop-discover--price-detail {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-discover-on-card-soft);
    }

    /* « ✦ Benthic+ » above the price (task 2026-12-08-563). */
    .bc-desktop-discover--plan {
      align-self: flex-start;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      box-sizing: border-box;
      height: 26px;
      margin-bottom: 4px;
      padding: 0 11px 0 8px;
      border: 1px solid var(--bc-discover-card-pill-line);
      border-radius: 13px;
      background: var(--bc-discover-card-pill);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.3px;
      white-space: nowrap;

      svg {
        flex: none;
      }
    }

    .bc-desktop-discover--subscribe {
      position: relative;
      flex: none;
      width: 230px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .bc-desktop-discover--mac .bc-desktop-discover--subscribe {
      width: 262px;
      gap: 6px;
    }

    .bc-desktop-discover--on-device {
      font-size: 14px;
      line-height: 20px;
    }

    /* Windows and Linux: « Déjà abonné ? Se connecter » under the card, centred, outlined (task 2026-12-08-563). */
    .bc-desktop-discover--sign-in {
      align-self: center;
      box-sizing: border-box;
      width: auto;
      height: 40px;
      margin: 14px 0 0;
      padding: 0 20px;
      border: 1px solid var(--bc-discover-sign-in-line);
      border-radius: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      color: var(--bc-discover-on-sign-in);
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-discover-on-sign-in);
        outline-offset: 2px;
      }
    }

    .bc-desktop-discover--button {
      box-sizing: border-box;
      width: 100%;
      height: 48px;
      margin: 0;
      padding: 0 16px;
      border: 0;
      border-radius: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-discover-button);
      color: var(--bc-discover-on-button);
      font: inherit;
      font-size: 16px;
      font-weight: 700;
      text-decoration: none;
      box-shadow: var(--bc-discover-button-shadow);
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-discover-on-card);
        outline-offset: 2px;
      }
    }

    /* macOS: the App Store button is the main one, 56 dp high, with the « opens another app » mark. */
    .bc-desktop-discover--button-store {
      height: 56px;
      padding: 0 10px;
      border-radius: 28px;
      gap: 8px;
      font-size: 17px;
      white-space: nowrap;
    }

    .bc-desktop-discover--sign-in-link {
      height: 36px;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--bc-discover-on-card);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-discover-on-card);
        border-radius: 18px;
      }
    }
  }
</style>
