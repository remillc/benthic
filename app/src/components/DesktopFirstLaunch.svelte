<script>
  // @ts-check
  // « Pour commencer » of the release edition in the desktop app (task 2026-11-16-228; mock-ups
  // docs/mockups/bureau-premier-lancement-production*.dc.html, a 1440 x 900 window): what the window without a
  // logbook shows in the release edition, in place of components/DesktopLogbookStart.svelte (which the beta keeps,
  // task 2026-11-15-173). The blue panel (700 dp, the window's full height) is on the left, as on a tablet in
  // landscape (pages/WelcomeStartRelease.svelte), and the steps are on the right (components/FirstLaunchSteps.svelte).
  // It covers the whole window; it steps aside while a page is open under it (the token help) or Réglages is shown,
  // and keeps its state meanwhile. About is a popup and opens above it. The logbook the steps make is made by the main process, in place of
  // the one of this computer once the diver confirmed, and the window reloads on it (lib/desktop-first-launch.js).
  // After first use (the logbook was opened before; one logbook since 12 December 2026) the same window shows the logbook,
  // to open again, above the choices and the profile without its opening animation (task 2026-11-16-241); the first launch
  // keeps the screen of task 228. The right column waits for the list to choose.
  import { onMount } from 'svelte';
  import { f7, f7ready } from 'framework7-svelte';
  import ReleaseProfile from './ReleaseProfile.svelte';
  import FirstLaunchRays from './FirstLaunchRays.svelte';
  import BrandLockup from './BrandLockup.svelte';
  import BenthicPlusPanel from './BenthicPlusPanel.svelte';
  import { currentStep } from '../lib/first-launch.svelte.js';
  import FirstLaunchSteps from './FirstLaunchSteps.svelte';
  import { navigation } from '../lib/navigation.svelte.js';
  import { logbooks, refreshRecent } from '../lib/desktop-logbooks.svelte.js';
  import { flow } from '../lib/first-launch.svelte.js';
  import { activationScreen } from '../lib/desktop-access.svelte.js';
  import { signInAsked } from '../lib/desktop-sample.js';
  import { noLogbook } from '../lib/desktop-logbooks.svelte.js';
  import { t } from '../lib/i18n.js';
  import DesktopNoPlanAccount from './DesktopNoPlanAccount.svelte';
  import DesktopTransition from './DesktopTransition.svelte';
  import { desktopMas, masStore } from '../lib/desktop-store.svelte.js';

  /** A page is open over the start screen: the token help of the git step (About is a popup, above this screen). */
  let pushed = $state(false);
  const visible = $derived(navigation.section !== 'account' && !pushed);
  /** The screen: the first launch, or the recent logbooks; null until the list is read. */
  const plusPanel = $derived(currentStep() === 'benthicPlusReady');
  // Since 12 December 2026 the window without a logbook is « Carnet fermé » (components/DesktopLogbookClosed.svelte): this
  // screen shows only the first launch and the activation.
  const mode = 'first';
  // Task 2026-12-03-483: the activation. Nobody signed in, an account with no plan, or an account with a plan and no logbook yet:
  // the first step is components/DesktopActivation.svelte (« Pour commencer », « Aucun forfait actif », or the plan line). An
  // account with a plan and recent logbooks keeps the recent logbooks. The steps a sign-in started are never cut: only the
  // first step is set when the screen comes, and nothing is reset when it goes.
  const accessMode = $derived(activationScreen(noLogbook, logbooks.recent.length > 0));
  /** Benthic Bureau just bought in the Mac App Store: « Merci ! » on the panel (bureau-mas-achat-reussi). */
  const boughtPanel = $derived(desktopMas && masStore.bought && accessMode === 'plan' && flow.stack.length <= 1);
  /** The sample's « Se connecter » loaded the window again to sign in: the sign-in step opens once. */
  let signInPending = signInAsked;
  $effect(() => {
    if (accessMode && !flow.desktopAccess) {
      flow.desktopAccess = true;
      if (flow.stack.length <= 1) flow.stack = signInPending ? ['start', 'benthicPlusConnect'] : ['start'];
      signInPending = false;
    } else if (!accessMode && flow.desktopAccess) {
      flow.desktopAccess = false;
    }
  });

  /** The same router the pages use, read when it is needed (the views are built after this component). */
  const router = {
    navigate: (/** @type {string} */ url) => f7.views.main?.router.navigate(url),
  };

  onMount(() => {
    document.documentElement.classList.add('bc-no-logbook');
    void refreshRecent();
    const update = () => {
      const path = f7.views.get('#view-logbook')?.router?.currentRoute?.path ?? '/';
      pushed = path.startsWith('/welcome/');
    };
    let ready = false;
    // The views are built after this component: Framework7 is waited for.
    f7ready(() => {
      ready = true;
      f7.on('routeChanged', update);
      f7.on('pageAfterIn', update);
      f7.on('pageAfterOut', update);
      update();
    });
    return () => {
      document.documentElement.classList.remove('bc-no-logbook');
      if (!ready) return;
      f7.off('routeChanged', update);
      f7.off('pageAfterIn', update);
      f7.off('pageAfterOut', update);
    };
  });
</script>

<main class="bc-desktop-first-launch" class:bc-desktop-first-launch--away={!visible} aria-label={t('welcomeSteps.startTitle')}>
  <section class="bc-desktop-first-launch--panel" class:bc-desktop-first-launch--bought={boughtPanel}>
    <div class="bc-desktop-first-launch--panel-light" aria-hidden="true"></div>
    <div class="bc-desktop-first-launch--panel-rays"><FirstLaunchRays /></div>
    <div class="bc-desktop-first-launch--brand"><BrandLockup size="large" /></div>
    {#if plusPanel}
      <BenthicPlusPanel />
    {:else if boughtPanel}
      <BenthicPlusPanel bureau centered />
    {:else}
      <h1 class="bc-desktop-first-launch--headline">{t('welcomeRelease.headline')}</h1>
      <p class="bc-desktop-first-launch--intro">{t('welcomeRelease.intro')}</p>
      <div class="bc-desktop-first-launch--profile"><ReleaseProfile still={logbooks.transitionPending && !accessMode} chips={!logbooks.transitionPending || !!accessMode} /></div>
    {/if}
  </section>

  <div class="bc-desktop-first-launch--steps">
    {#if logbooks.transitionPending && !accessMode}<DesktopTransition />{:else if mode || accessMode}<FirstLaunchSteps f7router={router} />{/if}
    {#if accessMode === 'noPlan' && flow.stack.length <= 1}<DesktopNoPlanAccount />{/if}
  </div>
</main>

<style>
  @layer bc.components {
    .bc-desktop-first-launch {
      position: fixed;
      inset: 0;
      /* Above the rail (6000): the mock-ups show the first launch without it. */
      z-index: 6100;
      /* The band about the right to the desktop app sits above (components/DesktopAccessBanner.svelte). */
      top: var(--bc-window-top);
      display: flex;
      background: var(--bc-background);
      color: var(--bc-text);
    }

    .bc-desktop-first-launch--away {
      display: none;
    }

    /* The panel takes half of the window, whatever its width (Christian, 4 December 2026); the steps take the other
       half, their content kept at the mock-ups' 612 dp and centred in it (`--bc-first-launch-side` below). */
    .bc-desktop-first-launch--panel {
      position: relative;
      box-sizing: border-box;
      flex: none;
      width: 50%;
      overflow: hidden;
      padding: 80px 56px 0;
      display: flex;
      flex-direction: column;
      background: linear-gradient(
        180deg,
        var(--bc-release-panel-1) 0%,
        var(--bc-release-panel-2) 22%,
        var(--bc-release-panel-3) 70%,
        var(--bc-release-panel-4) 100%
      );
      color: var(--bc-release-on-panel);
    }

    .bc-desktop-first-launch--panel-light {
      position: absolute;
      inset: 0;
      background: radial-gradient(ellipse 70% 45% at 85% 0%, var(--bc-release-panel-light), transparent 70%);
    }

    .bc-desktop-first-launch--panel-rays {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .bc-desktop-first-launch--brand {
      position: relative;
    }

    /* « Merci ! » of Benthic Bureau bought in the Mac App Store (bureau-mas-achat-reussi): the large lockup at half its size, as
       the mock-up draws it (scale 0.5), the column centred. */
    .bc-desktop-first-launch--bought .bc-desktop-first-launch--brand :global(.bc-brand-lockup) {
      --bc-lockup-logo: 42px;
      --bc-lockup-gap: 10px;
      --bc-lockup-name: 26px;
      --bc-lockup-name-line: 27px;
      --bc-lockup-name-spacing: 0.15px;
      --bc-lockup-sub: 7.5px;
      --bc-lockup-sub-line: 9px;
      --bc-lockup-sub-spacing: 2px;
      --bc-lockup-sub-gap: 2px;
    }

    .bc-desktop-first-launch--bought {
      padding: 40px 40px 0;
    }

    .bc-desktop-first-launch--headline {
      position: relative;
      /* 48 dp under the 84 dp lockup: the mock-ups put it at 212 dp from the panel's top. */
      max-width: 540px;
      margin: 48px 0 0;
      font-size: 40px;
      line-height: 48px;
      font-weight: 400;
      letter-spacing: -0.5px;
      white-space: pre-line;
    }

    .bc-desktop-first-launch--intro {
      position: relative;
      max-width: 520px;
      margin: 10px 0 0;
      font-size: 16px;
      line-height: 22px;
      color: var(--bc-release-on-panel-soft);
    }

    /* The mock-ups' profile box: 300 dp high, 42 dp under the intro, the whole width of the blue panel (588 dp in the
       1440 dp mock-up docs/mockups/bureau-premier-lancement-production.dc.html, wider in a wider window); a short
       window shrinks it first. */
    .bc-desktop-first-launch--profile {
      position: relative;
      flex: 0 1 300px;
      min-height: 120px;
      margin: 42px 0 96px;
    }

    /* The steps: the tablet's column, in landscape whatever the window's shape. The portrait and phone rules of the
       column's CSS answer to the screen, not to the window: a desktop window is never a phone, but from 760 to
       767 dp wide it matches the phone query, so what those rules change is set again here. */
    .bc-desktop-first-launch--steps {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;

      /* The side padding centres a 612 dp column in a wide half, and never goes under the narrow windows' 32 dp
         (a percentage padding reads the half's width). */
      :global(.bc-first-launch) {
        --bc-first-launch-side: max(var(--bc-first-launch-side-min, 32px), calc((100% - 612px) / 2));
        padding: 54px var(--bc-first-launch-side) 76px;
        overflow: hidden;
      }

      /* « Découvrir Benthic+ » (task 2026-12-04-493, bureau-decouvrir-btplus*): a 626 dp column from 32 dp under the top, its price
         card 68 dp above the bottom, where the help link sits under it. */
      :global(.bc-first-launch.bc-first-launch--discover) {
        --bc-first-launch-side: max(var(--bc-first-launch-side-min, 32px), calc((100% - 626px) / 2));
        padding: 32px var(--bc-first-launch-side) 68px;

        /* The scrolling stage reaches into the padding so that the cards' shadows are not cut at its edges. */
        :global(.bc-first-launch--stage) {
          margin: 0 -40px -40px;
          padding: 0 40px 40px;
        }
      }

      :global(.bc-first-launch--stage) {
        overflow-y: auto;
      }

      :global(.bc-first-launch-git--action),
      :global(.bc-first-launch-webdav--action) {
        align-self: flex-end;
      }

      /* Pinned 28 dp above the bottom, as on a tablet. */
      :global(.bc-welcome-help-link) {
        position: absolute;
        left: 50%;
        bottom: 28px;
        margin: 0;
        padding: 6px 12px;
        transform: translateX(-50%);
        white-space: nowrap;
      }
    }

    /* A short or narrow window (down to 760 x 560): the panel keeps its brand and headline, smaller, and the profile
       gives up its room first. */
    @media (max-width: 1100px), (max-height: 760px) {
      .bc-desktop-first-launch--panel {
        padding: 40px 32px 0;
      }

      /* The phone's lockup sizes (52 dp logo, 30 dp name). */
      .bc-desktop-first-launch--brand :global(.bc-brand-lockup) {
        --bc-lockup-logo: 52px;
        --bc-lockup-gap: 10px;
        --bc-lockup-name: 30px;
        --bc-lockup-name-line: 32px;
        --bc-lockup-name-spacing: 0.2px;
        --bc-lockup-sub: 11px;
        --bc-lockup-sub-line: 14px;
        --bc-lockup-sub-spacing: 3px;
        --bc-lockup-sub-gap: 2px;
      }

      .bc-desktop-first-launch--headline {
        margin-top: 24px;
        font-size: 28px;
        line-height: 34px;
      }

      .bc-desktop-first-launch--intro {
        font-size: 14px;
        line-height: 20px;
      }

      .bc-desktop-first-launch--profile {
        min-height: 80px;
        margin: 24px 0 40px;
      }

      .bc-desktop-first-launch--steps :global(.bc-first-launch) {
        padding: 24px var(--bc-first-launch-side) 76px;
      }
    }

    @media (max-width: 900px) {
      .bc-desktop-first-launch--panel {
        padding: 32px 24px 0;
      }

      /* The compact lockup (48 dp logo, 26 dp name). */
      .bc-desktop-first-launch--brand :global(.bc-brand-lockup) {
        --bc-lockup-logo: 48px;
        --bc-lockup-gap: 8px;
        --bc-lockup-name: 26px;
        --bc-lockup-name-line: 28px;
        --bc-lockup-sub: 10px;
        --bc-lockup-sub-line: 13px;
        --bc-lockup-sub-spacing: 2.6px;
      }

      .bc-desktop-first-launch--headline {
        margin-top: 20px;
        font-size: 22px;
        line-height: 28px;
        letter-spacing: 0;
      }

      .bc-desktop-first-launch--intro {
        font-size: 13px;
        line-height: 18px;
      }
    }

    /* A short window (down to 560 dp tall): the column scrolls, and the help link follows it instead of floating
       over the choices. */
    @media (max-height: 700px) {
      .bc-desktop-first-launch--steps :global(.bc-first-launch) {
        padding: 16px var(--bc-first-launch-side) 4px;
      }

      .bc-desktop-first-launch--steps :global(.bc-welcome-help-link) {
        position: static;
        flex: none;
        margin: 4px auto 10px;
        transform: none;
      }
    }
  }
</style>
