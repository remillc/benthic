<script>
  // @ts-check
  // Android phone: the account avatar at the right of a section's top bar, before the page's ⋮
  // (task 2026-11-14-120). A 48 dp circle (task 2026-12-04-497) with the account's initial (the generic account icon
  // without an account), which is also its 48 dp target; it opens the account sheet. A small badge says that
  // something waits: changes not sent or a map update (tertiary), a sync error (alarm).
  import Icon from './Icon.svelte';
  import { benthicPlusAccount, benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { bottomNav, layout, ios, desktopApp } from '../lib/layout.svelte.js';

  /** rail: at the bottom of the Android tablet rail (task 2026-11-14-126), a 64 dp circle. always: shown on every device (the
      first launch's « Aucun carnet sur votre compte », 5 December 2026). */
  let { rail = false, always = false } = $props();
  const shown = $derived(always || (rail ? layout.rail && !ios : bottomNav()));
  import { t } from '../lib/i18n.js';
  import { isRelease } from '../lib/edition.js';
  import { accountEmail, sheetVariant } from '../lib/account-sheet.js';
  import { diverName } from '../lib/diver-name.svelte.js';

  const email = $derived(accountEmail(benthicPlusAccount, logbook));
  // The diver's one name (lib/diver-name.svelte.js), else the e-mail: its initial in the circle, as in the account sheet.
  const who = $derived((benthicPlusAccount.signedIn ? diverName() : '') || email);
  const initial = $derived(who.trim().charAt(0).toLocaleUpperCase());
  /** '' when nothing waits; else the badge's role. */
  const badge = $derived(
    logbook.syncFailure || (logbook.conflict && logbook.conflictLater) ? 'alarm' : logbook.pending > 0 ? 'waiting' : '',
  );
  /** What waits, in words, after the account (task 2026-11-14-126): « 3 modifications non envoyées ». */
  const waiting = $derived(logbook.pending > 0 ? t('nav.pendingChanges', { n: logbook.pending }) : '');
  // Free version (task 2026-11-18-281): the silhouette in the same disc, named by what the sheet holds.
  const free = $derived(sheetVariant({ release: isRelease, subscriber: benthicPlusSubscriber(), email: logbook.email }) === 'free');
  /** iPhone: the Benthic+ mark on the circle (ios-carnet, Benthic — Téléphone of 6 December 2026). */
  const plusMark = $derived(ios && !rail && layout.phone && benthicPlusSubscriber());
  const label = $derived(
    free ? t('nav.accountLabelFree') + (waiting ? `. ${waiting}` : '') : t('nav.accountLabel', { name: who || t('menu.noAccount') }) + (waiting ? `. ${waiting}` : ''),
  );
</script>

{#if shown}
  <button type="button" class="bc-account-avatar" class:bc-account-avatar--rail={rail} class:bc-account-avatar--tablet={rail && !desktopApp} class:bc-account-avatar--ios={ios} aria-label={label} aria-haspopup="dialog" onclick={() => (navigation.accountOpen = true)}>
    <span class="bc-account-avatar--circle">
      {#if initial}{initial}{:else}<Icon name="account" size={rail ? (desktopApp ? 38 : 44) : 30} weight={2} />{/if}
    </span>
    {#if badge}<span class="bc-account-avatar--badge bc-account-avatar--{badge}" aria-hidden="true"></span>{/if}
    <!-- iPhone (ios-carnet): a « + » at the circle's bottom right for a Benthic+ subscriber. -->
    {#if plusMark}<span class="bc-account-avatar--plus" aria-hidden="true">+</span>{/if}
  </button>
{/if}

<style>
  @layer bc.components {
    .bc-account-avatar {
      position: relative;
      flex: none;
      width: 48px;
      height: 48px;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    /* Android phone, the last item of the bar (Statistiques, Outils): the bar leaves 4 dp, Material 3's compact margin is 16 dp
       from the circle to the screen's edge (task 2026-12-04-497). Before a ⋮ the avatar keeps its place beside it. */
    .bc-account-avatar:last-child:not(.bc-account-avatar--rail, .bc-account-avatar--ios) {
      margin-right: 12px;
    }

    .bc-account-avatar--circle {
      width: 48px;
      height: 48px;
      border-radius: 24px;
      background: var(--bc-band-avatar);
      color: var(--bc-nav-avatar-ink);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 21px;
      line-height: 1;
      font-weight: 600;
    }

    /* The rail (Android tablet and desktop): a 64 dp circle in the secondary colour, in an 80 dp target, on the rail's light surface (the rail is 96 dp wide). */
    .bc-account-avatar--rail {
      width: 80px;
      height: 80px;
      border-radius: 40px;

      .bc-account-avatar--circle {
        width: 64px;
        height: 64px;
        border-radius: 32px;
        background: var(--bc-nav-avatar-ink);
        color: #FFFFFF;
        font-size: 28px;
      }

      .bc-account-avatar--badge {
        top: 12px;
        right: 12px;
        box-shadow: 0 0 0 2px var(--bc-background);
      }
    }

    .bc-account-avatar--tablet {
      .bc-account-avatar--circle {
        width: 72px;
        height: 72px;
        border-radius: 36px;
        font-size: 32px;
      }

      .bc-account-avatar--badge {
        top: 8px;
        right: 8px;
      }
    }

    /* iPhone (task 2026-11-14-127): a circle in the secondary colour, white initial; 48 pt since task 2026-12-04-497. */
    .bc-account-avatar--ios {
      width: 48px;
      height: 48px;

      .bc-account-avatar--circle {
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);
        font-size: 22px;
      }

      .bc-account-avatar--badge {
        top: 4px;
        right: 4px;
        box-shadow: 0 0 0 2px var(--bc-background);
      }
    }

    /* 16 pt pill, the band's pale blue with the ocean-night ink and a 1.5 pt rim, its centre past the circle's edge. */
    .bc-account-avatar--plus {
      position: absolute;
      right: -9px;
      bottom: -3px;
      min-width: 16px;
      height: 16px;
      padding: 0 3px;
      box-sizing: border-box;
      border-radius: 8px;
      background: var(--bc-on-band-2);
      color: var(--bc-nav-avatar-ink);
      border: 1.5px solid var(--bc-band-plus-rim);
      font-size: 12px;
      font-weight: 700;
      line-height: 13px;
      text-align: center;
    }

    /* Mouse: the Material 3 hover layer, 8 % of the circle's content colour, over the circle. */
    @media (hover: hover) and (pointer: fine) {
      .bc-account-avatar--circle {
        position: relative;
        &::after {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background: currentColor;
          opacity: 0;
          transition: opacity 120ms linear;
        }
      }
      .bc-account-avatar:hover .bc-account-avatar--circle::after {
        opacity: 0.08;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-account-avatar--circle::after {
        transition: none;
      }
    }

    /* A small dot at the top right of the circle; its meaning is also in the sheet, in words. */
    .bc-account-avatar--badge {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 10px;
      height: 10px;
      border-radius: 5px;
      box-shadow: 0 0 0 2px var(--bc-band-control);

      &.bc-account-avatar--waiting {
        background: var(--bc-tertiary);
      }

      &.bc-account-avatar--alarm {
        background: var(--bc-alarm);
      }
    }
  }
</style>
