<script>
  // @ts-check
  // The Benthic server steps of the release edition's first launch (tasks 2026-11-16-259 and 260; mock-ups
  // docs/mockups/android-serveur-*.dc.html, android-tablette-serveur-*.dc.html, bureau-serveur-*.dc.html): the address,
  // the 6-digit code, « Le serveur ne répond pas » and the download. The title above each step and « Retour » are drawn
  // by FirstLaunchSteps.svelte. Sign-in is an e-mail code, no password (docs/architecture.md, section 11.2); the
  // session is kept in the platform's secure storage, never in the device store. The rules are in lib/server-signin.js.
  import { onDestroy } from 'svelte';
  import { rememberOfferSession } from '../lib/benthic-plus-billing.js';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import ReleaseField from './ReleaseField.svelte';
  import CodeField from './CodeField.svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import ProgressLine from './ProgressLine.svelte';
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import { flow, go, goBack, goBackTo, goOffer, goReplace, goServerLogbook } from '../lib/first-launch.svelte.js';
  import { readDeviceLogbook } from '../lib/server-create.js';
  import { getLogbookName } from '../lib/settings.svelte.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { ServerError, createServerApi, plausibleEmail } from '../lib/server-api.js';
  import { serverTransport } from '../lib/server-transport.js';
  import { serverUrl } from '../lib/server-url.js';
  import { currentDevice } from '../lib/device-session.js';
  import { ServerLogbookError, openServerLogbook } from '../lib/server-logbook.js';
  import { DOWNLOAD_START, downloadFinished, downloadRows, serverDownloadProgress } from '../lib/server-download-progress.js';
  import { codeScreen, formatCountdown, lockMinutes } from '../lib/server-signin.js';
  import { afterSubscribeSignIn, keepsFreeSession } from '../lib/benthic-plus.js';
  import { purchaseAfterSignIn } from '../lib/subscribe-direct.js';
  import { activationNoLogbook, activationSignIn } from '../lib/desktop-activation.js';
  import { keepFreeSession, saveServerSession, setBenthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import { deviceKind, deviceKey } from '../lib/first-launch-phone.js';
  import { currentLanguage, t } from '../lib/i18n.js';
  import { isRelease } from '../lib/edition.js';
  import { askUnlock, probeSignInKeys } from '../lib/account-sync-flows.svelte.js';

  /** @type {{ step: 'server'|'serverCode'|'serverOffline'|'serverDownload' }} */
  let { step } = $props();

  const s = flow.server;
  const api = createServerApi({ baseUrl: serverUrl(), transport: serverTransport });
  const kind = $derived(deviceKind({ phone: layout.narrow, ios, desktop: desktopApp }));

  let busy = $state(false);
  let now = $state(Date.now());
  /** Wide screens (tablet, desktop) keep the six boxes together at the start of the line, 12 dp apart. */
  const wide = $derived(!layout.narrow);

  // A timer repaints the countdown while the code step is shown; the time itself is computed (server-signin.js).
  const timer = setInterval(() => (now = Date.now()), 1000);
  onDestroy(() => clearInterval(timer));

  // --- The address ----------------------------------------------------------------------------------------

  const emailLive = liveError(
    () => s.email,
    (text) => (plausibleEmail(text) ? '' : t('serverSteps.invalidAddress')),
  );
  const emailError = $derived(s.emailError ? t('serverSteps.invalidAddress') : emailLive.error);

  /** What « Réessayer » of « Le serveur ne répond pas » repeats: the call that failed, or nothing (the download restarts by itself). */

  /** The step that failed is put back under « Le serveur ne répond pas »; « Réessayer » repeats its call. */
  function unreachable(/** @type {(() => Promise<void>)|null} */ again) {
    // Kept in the flow: each step mounts this component anew ({#key step}), so a local would be lost on the next screen.
    s.retry = again;
    s.answered = false;
    go('offline');
  }

  /** The server answered with an error: the same screen, « Erreur du serveur », never « Le serveur ne répond pas ». */
  function serverError(/** @type {(() => Promise<void>)|null} */ again) {
    s.retry = again;
    s.answered = true;
    go('offline');
  }

  /** « Recevoir un code »: asks for the code, then the code step. */
  async function requestCode() {
    if (busy || !s.email.trim()) return;
    if (!plausibleEmail(s.email)) {
      s.emailError = true;
      return;
    }
    busy = true;
    try {
      const sent = await api.requestCode(s.email, currentLanguage());
      s.resendAt = Date.now() + sent.resendAfterSeconds * 1000;
      s.code = '';
      s.error = '';
      go('code');
    } catch (e) {
      const code = e instanceof ServerError ? e.code : 'UNREACHABLE';
      if (code === 'INVALID_ADDRESS') s.emailError = true;
      else if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = 'TOO_MANY_ATTEMPTS';
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
        go('code');
      } else unreachable(requestCode);
    } finally {
      busy = false;
    }
  }

  // --- The code -------------------------------------------------------------------------------------------

  const secondsLeft = $derived(Math.max(0, Math.ceil((s.resendAt - now) / 1000)));
  const lockedMinutes = $derived(Math.max(1, Math.ceil((s.lockedUntil - now) / 60000)));
  const view = $derived(codeScreen({ code: s.code, error: s.error, resendLeft: secondsLeft, busy }));
  // The lock ends by itself: the screen then asks for the code again.
  $effect(() => {
    if (s.error === 'TOO_MANY_ATTEMPTS' && s.lockedUntil && now >= s.lockedUntil) {
      s.error = '';
      s.lockedUntil = 0;
    }
  });

  const codeError = $derived(
    s.error === 'WRONG_CODE'
      ? t('serverSteps.wrongCode')
      : s.error === 'CODE_EXPIRED'
        ? t('serverSteps.expiredCode')
        : s.error === 'TOO_MANY_ATTEMPTS'
          ? t('serverSteps.tooManyAttempts', { n: lockedMinutes })
          : '',
  );

  /** Typing again takes a wrong code's error away; an expired code or a lock stays until a new code is asked. */
  function codeTyped() {
    if (s.error === 'WRONG_CODE') s.error = '';
  }

  /** « Se connecter »: the code is checked, the session kept, then the download. */
  async function signIn() {
    if (busy || view.primaryDisabled || view.primary !== 'signIn') return;
    busy = true;
    try {
      const session = await api.verifyCode(s.email, s.code, await currentDevice());
      // The desktop app's activation screen (task 2026-12-03-483): the plan decides what follows.
      const activation = await activationSignIn(session);
      if (activation !== 'continue') {
        flow.plus.email = session.user.email;
        s.code = '';
        s.error = '';
        if (activation === 'download') go('session');
        return;
      }
      // An account without a subscription goes to the offer, and nothing of it is kept on this device (task 2026-11-17-265),
      // except for an account whose subscription ended: it stays signed in, not subscribed (to-do #239).
      const next = afterSubscribeSignIn(session.user, desktopApp, flow.subscribe);
      if (next !== 'download') {
        if (keepsFreeSession(session.user)) {
          flow.plus.email = session.user.email;
          await keepFreeSession(session);
        }
        // « S’abonner » buys for this account (lib/benthic-plus-billing.js); nothing more is kept on the device.
        rememberOfferSession(session);
        s.code = '';
        s.error = '';
        // « S’abonner » of the free account sheet (10 December 2026): the store's purchase sheet at once, not the offer.
        if (next === 'purchase') await purchaseAfterSignIn();
        else goOffer();
        return;
      }
      flow.plus.email = session.user.email;
      // The session this device held before (an earlier sign-in) is ended on the server, so the console lists the device once.
      await saveServerSession(session);
      s.code = '';
      s.error = '';
      go('session');
    } catch (e) {
      const code = e instanceof ServerError ? e.code : 'UNREACHABLE';
      if (code === 'WRONG_CODE' || code === 'CODE_EXPIRED') s.error = code;
      else if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = code;
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
      } else if (code === 'INVALID_ADDRESS') {
        s.emailError = true;
        goBack();
      } else unreachable(signIn);
    } finally {
      busy = false;
    }
  }

  /** « Renvoyer le code » and « Recevoir un nouveau code »: a new code replaces the old one. */
  async function sendAgain() {
    if (busy) return;
    busy = true;
    try {
      const sent = await api.requestCode(s.email, currentLanguage());
      s.resendAt = Date.now() + sent.resendAfterSeconds * 1000;
      s.code = '';
      s.error = '';
    } catch (e) {
      const code = e instanceof ServerError ? e.code : 'UNREACHABLE';
      if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = code;
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
      } else if (code !== 'RESEND_TOO_SOON') unreachable(sendAgain);
    } finally {
      busy = false;
    }
  }

  // --- « Le serveur ne répond pas » -----------------------------------------------------------------------

  function again() {
    const action = s.retry;
    s.retry = null;
    goBack();
    if (action) void action();
  }

  /** « Choisir un autre endroit »: back to the list the diver came from. */
  function otherPlace() {
    goBackTo('open');
  }

  /** « Revenir à l'accueil »: the first step. */
  function home() {
    goBackTo('start');
  }

  // --- The download ---------------------------------------------------------------------------------------

  // The steps follow lib/server-download-progress.js: the download while objects come from the network (a percentage),
  // then the copy on the device, which says nothing of how far it is, until the logbook is ready (7 December 2026: the
  // core's « 80 sur 80 » is not a count of dives, and it stood still for the bulk of a 1300-dive logbook).
  const d = $state({ refused: false, progress: /** @type {import('../lib/server-download-progress.js').ServerDownloadProgress} */ (DOWNLOAD_START) });
  const rows = $derived(downloadRows(d.progress));
  let cancelled = false;
  /** The desktop window without a logbook downloads when it opens the logbook: here the repository is only looked at. */
  const windowTakes = desktopApp && /** @type {any} */ (globalThis).benthicDesktop?.logbook === null;

  async function download() {
    cancelled = false;
    Object.assign(d, { refused: false, progress: DOWNLOAD_START });
    /** @type {{ remove: () => Promise<void> }|null} */
    let listener = null;
    try {
      const access = await BenthicCore.serverSessionAccess();
      listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
        d.progress = serverDownloadProgress(d.progress, message);
      });
      const opened = await openServerLogbook(BenthicCore, { repositoryUrl: access.repositoryUrl, branch: access.branch, username: access.username, token: access.token }, { download: !windowTakes });
      if (cancelled) return;
      if (opened.state === 'none') {
        // No logbook on the account: on the desktop app's activation screen, its plan line and the two choices (task
        // 2026-12-03-483). Elsewhere no choice screen (Christian, 9 December 2026; lib/server-create.js): the logbook of this
        // device is sent when it holds dives, else an empty logbook is created on the server. The desktop window without a
        // logbook holds none: an empty logbook, made by its main process.
        if (!activationNoLogbook()) {
          // The session is saved: the account is signed in and subscribed from here on (5 December 2026).
          if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
          const device = windowTakes ? null : await readDeviceLogbook(BenthicCore, getLogbookName() || t('welcomeSteps.defaultName'));
          if (cancelled) return;
          goServerLogbook(device);
        }
        return;
      }
      // Every step shows done before the next screen.
      if (d.progress.step !== 'listing') {
        d.progress = downloadFinished();
        await new Promise((resolve) => setTimeout(resolve, 300));
        if (cancelled) return;
      }
      Object.assign(flow.plus.counts, opened.counts);
      // A device without the account's data key shows the encrypted-data step, full screen, before « Votre carnet est prêt », which
      // follows once it is closed (inbox task 2026-12-01-466, every device).
      const probe = isRelease ? await probeSignInKeys() : { pairNeeded: false };
      if (cancelled) return;
      if (probe.pairNeeded) {
        // The encrypted-data step is drawn by AccountSyncHost, for a signed-in account only: mark the account signed in first,
        // else the step stays empty (5 December 2026, Android and iPhone).
        if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
        askUnlock();
        go('pair');
        return;
      }
      go('ready');
    } catch (e) {
      if (cancelled) return;
      if (e instanceof ServerLogbookError && e.code === 'REFUSED') {
        d.refused = true;
        return;
      }
      if (e instanceof ServerLogbookError && e.code !== 'UNREACHABLE') serverError(null);
      else unreachable(null);
    } finally {
      void listener?.remove();
    }
  }

  $effect(() => {
    if (step === 'serverDownload') void download();
    return () => {
      cancelled = true;
    };
  });

  /** « Annuler »: nothing was written, the diver chooses another place. */
  function cancel() {
    cancelled = true;
    otherPlace();
  }
</script>

{#if step === 'server'}
  <h2 class="bc-first-launch-server--heading">{t('serverSteps.accountTitle')}</h2>
  <p class="bc-first-launch-server--lead">{t('serverSteps.accountHelp')}</p>
  <div class="bc-first-launch-server--field">
    <ReleaseField label={t('serverSteps.emailLabel')} type="email" autocomplete="email" bind:value={s.email} error={emailError} help={t(desktopApp && flow.desktopAccess ? 'serverSteps.emailHelpDesktop' : 'serverSteps.emailHelp')} oninput={() => (s.emailError = false)} onenter={requestCode} />
  </div>
  <button type="button" class="bc-first-launch-server--action" disabled={busy || !s.email.trim()} aria-busy={busy} onclick={requestCode}>{t('serverSteps.getCode')}</button>
{:else if step === 'serverCode'}
  <h2 class="bc-first-launch-server--heading">{t('serverSteps.codeTitle')}</h2>
  <p class="bc-first-launch-server--lead">{t('serverSteps.codeHelp', { email: s.email })}</p>
  <CodeField
    label={t('serverSteps.codeLabel')}
    accessibleLabel={t('serverSteps.codeAccessible')}
    bind:value={s.code}
    error={codeError}
    disabled={busy || s.error === 'TOO_MANY_ATTEMPTS'}
    gap={wide ? 12 : 8}
    spread={!wide}
    oninput={codeTyped}
    onsubmit={signIn}
  />
  {#if view.resend === 'countdown'}
    <p class="bc-first-launch-server--countdown" aria-live="off">{t('serverSteps.resendIn', { time: formatCountdown(secondsLeft) })}</p>
  {:else if view.resend === 'link'}
    <button type="button" class="bc-first-launch-server--link" disabled={view.resendDisabled} onclick={sendAgain}>{t('serverSteps.resend')}</button>
  {/if}
  <div class="bc-first-launch-server--space"></div>
  {#if view.primary === 'signIn'}
    <button type="button" class="bc-first-launch-server--action" disabled={view.primaryDisabled} aria-busy={busy} onclick={signIn}>{t('serverSteps.signIn')}</button>
  {:else}
    <button type="button" class="bc-first-launch-server--action" disabled={view.primaryDisabled} aria-busy={busy} onclick={sendAgain}>{t('serverSteps.newCode')}</button>
  {/if}
{:else if step === 'serverOffline'}
  <div class="bc-first-launch-server--offline">
    <span class="bc-first-launch-server--tile" aria-hidden="true"><Icon name="offline" size={28} weight={1.8} /></span>
    <h2 class="bc-first-launch-server--heading">{t(s.answered ? 'serverSteps.serverErrorTitle' : 'serverSteps.offlineTitle')}</h2>
    <p class="bc-first-launch-server--lead">{s.answered ? t('serverSteps.serverErrorHelp') : t(deviceKey('serverSteps.offlineHelp', kind))}</p>
    <div class="bc-first-launch-server--space"></div>
    <button type="button" class="bc-first-launch-server--action" onclick={again}>{t('serverSteps.retry')}</button>
    <button type="button" class="bc-first-launch-server--quiet bc-first-launch-server--home" onclick={home}>{t('serverSteps.backHome')}</button>
  </div>
{:else if step === 'serverDownload'}
  <div class="bc-first-launch-server--chip"><BenthicPlusChip onLight /></div>
  <h2 class="bc-first-launch-server--heading">{t('serverSteps.progressDownload')}</h2>
  <div class="bc-first-launch-server--paper">
    <div class="bc-first-launch-server--step">
      <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
      <span class="bc-first-launch-server--text">
        <span class="bc-first-launch-server--name">{t('serverSteps.progressConnect')}</span>
        <span class="bc-first-launch-server--detail">{s.email}</span>
      </span>
    </div>
    {#if d.refused}
      <div class="bc-first-launch-server--step" role="alert">
        <span class="bc-first-launch-server--mark bc-first-launch-server--failed"><span class="bc-first-launch-server--bang" aria-hidden="true">!</span></span>
        <span class="bc-first-launch-server--text">
          <span class="bc-first-launch-server--name bc-first-launch-server--name-failed">{t('serverSteps.refusedTitle')}</span>
          <span class="bc-first-launch-server--detail">{t('serverSteps.refusedDetail')}</span>
        </span>
      </div>
    {:else}
      {#if rows.download === 'current'}
        <div class="bc-first-launch-server--step">
          <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name bc-first-launch-server--name-current">{t('serverSteps.progressDownload')}</span>
            <span class="bc-first-launch-server--detail">
              {#if d.progress.step === 'download'}<ProgressLine done={Math.round(d.progress.received * 1000)} total={1000} count={t('serverSteps.progressPercent', { n: rows.percent })} />{:else}{t('serverSteps.progressListing')}{/if}
            </span>
          </span>
        </div>
        <div class="bc-first-launch-server--bar">
          <LinearWavyProgress value={d.progress.received} label={t('serverSteps.progressDownload')} />
        </div>
      {:else}
        <div class="bc-first-launch-server--step">
          <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name">{t('serverSteps.progressDownload')}</span>
          </span>
        </div>
      {/if}
    {/if}
    <div class="bc-first-launch-server--step">
      {#if rows.copy === 'done'}
        <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
      {:else if rows.copy === 'current' && !d.refused}
        <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
      {:else}
        <span class="bc-first-launch-server--mark"></span>
      {/if}
      <span class="bc-first-launch-server--text">
        <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={rows.copy === 'current' && !d.refused} class:bc-first-launch-server--waiting={rows.copy === 'waiting' || d.refused}>{t(deviceKey('serverSteps.progressCopy', kind))}</span>
      </span>
    </div>
    {#if rows.bar === 'copy' && !d.refused}
      <!-- Writing and reading the logbook on the device says nothing of how far it is: the bar moves without a value. -->
      <div class="bc-first-launch-server--bar">
        <LinearWavyProgress indeterminate label={t(deviceKey('serverSteps.progressCopy', kind))} />
      </div>
    {/if}
  </div>
  {#if d.refused}
    <div class="bc-first-launch-server--space"></div>
    <button type="button" class="bc-first-launch-server--action" onclick={otherPlace}>{t('serverSteps.otherPlace')}</button>
  {:else}
    <p class="bc-first-launch-server--help">{t('serverSteps.progressHelp')}</p>
    <button type="button" class="bc-first-launch-server--cancel" onclick={cancel}>{t('welcomeSteps.cancel')}</button>
  {/if}
{/if}

<style>
  @layer bc.components {
    .bc-first-launch-server--heading {
      margin: 0 0 6px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
      letter-spacing: -0.2px;
    }

    .bc-first-launch-server--lead {
      margin: 0 0 20px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-server--chip {
      margin: 2px 0 10px;
    }

    .bc-first-launch-server--field {
      margin-top: 14px;
    }

    .bc-first-launch-server--space {
      flex: none;
      height: 24px;
    }

    .bc-first-launch-server--tile {
      width: 56px;
      height: 56px;
      align-self: center;
      margin: 4px 0 16px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-error-container);
      color: var(--bc-error);
    }

    /* « Le serveur ne répond pas » (task 2026-11-22-322): the tile, the title, the text and the two buttons are one block,
       centred in the step's room (the stage centres it vertically), the texts and the buttons centred horizontally. */
    .bc-first-launch-server--offline {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;

      .bc-first-launch-server--action,
      .bc-first-launch-server--quiet {
        align-self: center;
      }

      @media (max-width: 767.98px) {
        .bc-first-launch-server--action {
          align-self: stretch;
        }
      }
    }

    /* « Renvoyer le code dans 0:42 »: not a button, the link comes back when the countdown ends. */
    .bc-first-launch-server--countdown {
      align-self: flex-start;
      display: flex;
      align-items: center;
      min-height: 48px;
      margin: 4px 0 -12px;
      padding: 0 4px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-server--link {
      align-self: flex-start;
      display: flex;
      align-items: center;
      min-height: 48px;
      margin: 4px 0 -12px;
      padding: 0 4px;
      border: none;
      background: transparent;
      color: var(--bc-release-row-main);
      font: inherit;
      font-size: 14px;
      line-height: 19px;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;

      &:disabled {
        opacity: 0.5;
        cursor: default;
      }
    }

    .bc-first-launch-server--action {
      width: auto;
      align-self: flex-end;
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 22px;
      height: 48px;
      padding: 0 24px;
      border: none;
      border-radius: 24px;
      background: var(--bc-text);
      color: var(--bc-background);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
      transition: opacity 0.15s;

      &:disabled {
        cursor: default;
        background: var(--bc-release-disabled-bg);
        color: var(--bc-release-disabled-text);
      }

      @media (hover: hover) {
        &:hover:not(:disabled) {
          opacity: 0.88;
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-first-launch-server--quiet {
      width: auto;
      align-self: flex-end;
      height: 48px;
      margin-top: 4px;
      padding: 0 12px;
      border: none;
      border-radius: 24px;
      background: transparent;
      color: var(--bc-release-row-main);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }
    }

    /* The download card, as the divelogs.de one (task 2026-11-16-230): three steps, the bar as wide as the text. */
    .bc-first-launch-server--paper {
      margin-top: 12px;
      padding: 20px 20px 22px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 20px;
      background: var(--bc-surface);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .bc-first-launch-server--step {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }

    .bc-first-launch-server--mark {
      flex: none;
      box-sizing: border-box;
      width: 28px;
      height: 28px;
      border: 2px solid var(--bc-release-pending);
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-release-on-panel);
    }

    .bc-first-launch-server--failed {
      border: none;
      background: var(--bc-alarm);
    }

    .bc-first-launch-server--bang {
      font-size: 15px;
      line-height: 16px;
      font-weight: 700;
    }

    .bc-first-launch-server--done {
      border: none;
      background: var(--bc-release-ok);
    }

    .bc-first-launch-server--current {
      border: 3px solid var(--bc-release-row-main);
    }

    .bc-first-launch-server--dot {
      width: 10px;
      height: 10px;
      border-radius: 5px;
      background: var(--bc-release-row-main);
    }

    .bc-first-launch-server--text {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 2px;
      padding-top: 4px;
      min-width: 0;
    }

    .bc-first-launch-server--name {
      font-size: 16px;
      line-height: 21px;
      font-weight: 500;
    }

    .bc-first-launch-server--name-current {
      font-weight: 600;
    }

    .bc-first-launch-server--name-failed {
      font-weight: 600;
      color: var(--bc-alarm);
    }

    .bc-first-launch-server--waiting {
      color: var(--bc-text-2);
    }

    .bc-first-launch-server--detail {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
      overflow-wrap: anywhere;
    }

    .bc-first-launch-server--bar {
      min-width: 0;
      max-width: calc(100% - 42px);
      overflow: hidden;
      margin: -4px 0 2px 42px;
      --bc-linear-wavy-progress-active: var(--bc-release-row-main);
      --bc-linear-wavy-progress-track: var(--bc-release-track);
    }

    .bc-first-launch-server--help {
      margin: 14px 0 22px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-server--cancel {
      width: auto;
      align-self: flex-end;
      height: 48px;
      padding: 0 22px;
      border: 1px solid var(--bc-release-field-border);
      border-radius: 24px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }
    }

    /* Phone: a button alone takes the width of the column (task 2026-11-16-227). */
    @media (max-width: 767.98px) {
      .bc-first-launch-server--action,
      .bc-first-launch-server--cancel,
      .bc-first-launch-server--quiet {
        align-self: stretch;
        justify-content: center;
      }

      .bc-first-launch-server--quiet {
        align-self: flex-end;
      }

      /* « Revenir à l'accueil » is centred under the two buttons on a phone. */
      .bc-first-launch-server--home {
        align-self: center;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-first-launch-server--action {
        transition: none;
      }
    }
  }
</style>
