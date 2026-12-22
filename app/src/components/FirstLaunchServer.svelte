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
  import { flow, go, goBack, goBackTo, goOffer, goReplace, goServerLogbook, newTwoLogbooks, resetFlow } from '../lib/first-launch.svelte.js';
  import { afterServerLookup, readDeviceLogbook } from '../lib/server-create.js';
  import { accountChanged, backupFileName, deviceLogbookAccount, failureCode, forgetDeviceAccount, keepAccount, keepDevice, logbookSummary, placeKey, rememberDeviceAccount, sameAccount } from '../lib/two-logbooks.js';
  import { exportFileName, exportLogbook, writeDeviceBackup } from '../lib/two-logbooks-file.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { pushToServer } from '../lib/server-logbook.js';
  import { nextProgress } from '../lib/sync-progress.js';
  import { formatTimeAgo } from '../lib/format.js';
  import { accountReady, logbook, signOut, startWithoutAccount } from '../lib/logbook.svelte.js';
  import { getLogbookName } from '../lib/settings.svelte.js';
  import { liveError } from '../lib/live-validation.svelte.js';
  import { ServerError, createServerApi, plausibleEmail } from '../lib/server-api.js';
  import { failureOf } from '../lib/failure-kind.js';
  import { serverTransport } from '../lib/server-transport.js';
  import { serverUrl } from '../lib/server-url.js';
  import { doc } from '../lib/document-state.svelte.js';
  import { signedInOverDocument } from '../lib/document-ui.svelte.js';
  import { currentDevice } from '../lib/device-session.js';
  import { ServerLogbookError, isServerRepository, openServerLogbook } from '../lib/server-logbook.js';
  import { DOWNLOAD_START, downloadFinished, downloadRows, serverDownloadProgress } from '../lib/server-download-progress.js';
  import { codeScreen, formatCountdown, lockMinutes } from '../lib/server-signin.js';
  import { afterSubscribeSignIn, keepsFreeSession } from '../lib/benthic-plus.js';
  import { backHome } from '../lib/open-offer.svelte.js';
  import { purchaseAfterSignIn } from '../lib/subscribe-direct.js';
  import { activationNoLogbook, activationSignIn } from '../lib/desktop-activation.js';
  import { keepFreeSession, saveServerSession, setBenthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import { deviceKind, deviceKey } from '../lib/first-launch-phone.js';
  import { currentLanguage, currentLocale, t } from '../lib/i18n.js';
  import { isRelease } from '../lib/edition.js';
  import { askUnlock, probeSignInKeys } from '../lib/account-sync-flows.svelte.js';

  /** @type {{ step: 'server'|'serverCode'|'serverOffline'|'serverDownload'|'serverTwoLogbooks' }} */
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

  /**
   * The step that failed is put back under the failure's screen; « Réessayer » repeats its call. The screen says « Le serveur ne
   * répond pas » only when the server gave no answer; an error it answered with is « Erreur du serveur », a failure of the app on
   * this device « Erreur de l’app » (lib/failure-kind.js, 12 December 2026).
   * @param {'unreachable'|'server'|'local'} kind
   * @param {(() => Promise<void>)|null} again
   */
  function failed(kind, again) {
    // Kept in the flow: each step mounts this component anew ({#key step}), so a local would be lost on the next screen.
    s.retry = again;
    s.failure = kind;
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
      const { kind, code } = failureOf('Asking for a sign-in code', e);
      if (kind !== 'known') failed(kind, requestCode);
      else if (code === 'INVALID_ADDRESS') s.emailError = true;
      else if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = 'TOO_MANY_ATTEMPTS';
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
        go('code');
      } else failed('server', requestCode);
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
      const { kind, code } = failureOf('Signing in', e);
      if (kind !== 'known') failed(kind, signIn);
      else if (code === 'WRONG_CODE' || code === 'CODE_EXPIRED') s.error = code;
      else if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = code;
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
      } else if (code === 'INVALID_ADDRESS') {
        s.emailError = true;
        goBack();
      } else failed('server', signIn);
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
      const { kind, code } = failureOf('Asking for a new sign-in code', e);
      if (kind !== 'known') failed(kind, sendAgain);
      else if (code === 'TOO_MANY_ATTEMPTS') {
        s.error = code;
        s.lockedUntil = Date.now() + lockMinutes(e instanceof ServerError ? e.retryAfterSeconds : undefined) * 60000;
        s.code = '';
      } else if (code !== 'RESEND_TOO_SOON') failed('server', sendAgain);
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
    // Opened over a logbook, the list of places is not behind this step.
    if (flow.origin === 'menu') backHome();
    else goBackTo('open');
  }

  /** « Revenir à l'accueil »: the first step, or the logbook the sign-in was opened over. */
  function home() {
    backHome();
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
    flow.lookupFailed = false;
    // A document of Benthic Desktop is open: the diver says first whether it is kept (task 2026-12-14-598).
    if (doc.on && (await signedInOverDocument(flow.plus.email))) return;
    /** @type {{ remove: () => Promise<void> }|null} */
    let listener = null;
    try {
      const access = await BenthicCore.serverSessionAccess();
      listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
        d.progress = serverDownloadProgress(d.progress, message);
      });
      // The logbook kept on this device, read before the account's is downloaded (the core then holds the account's).
      // « Se reconnecter » to the same account: its logbook is the open one, nothing else is looked at.
      const reconnecting = flow.reconnect && isServerRepository(logbook.repository, { signedIn: true, repositoryUrl: access.repositoryUrl });
      const device = windowTakes || reconnecting ? null : await readDeviceLogbook(BenthicCore, getLogbookName() || t('welcomeSteps.defaultName'));
      if (cancelled) return;
      const opened = await openServerLogbook(BenthicCore, { repositoryUrl: access.repositoryUrl, branch: access.branch, username: access.username, token: access.token }, { download: !windowTakes });
      if (cancelled) return;
      if (opened.state === 'none') {
        // No logbook on the account: on the desktop app's activation screen, its plan line and the two choices (task
        // 2026-12-03-483). Elsewhere (Christian, 9 December 2026; lib/server-create.js) an empty logbook is created on the server
        // when this device holds no dives. A device logbook with dives: the desktop app sends it at once; phones and tablets ask
        // first, « Conserver votre carnet ? » (inbox task 2026-12-15-603). The desktop window without a logbook holds none: an
        // empty logbook, made by its main process.
        if (!activationNoLogbook()) {
          if (!desktopApp && device && device.dives > 0) {
            flow.two = {
              ...newTwoLogbooks(),
              single: true,
              device: { name: device.name, dives: device.dives, sites: device.sites, last: device.last, changed: device.changed },
            };
            goReplace('serverTwoLogbooks');
            return;
          }
          // The session is saved: the account is signed in and subscribed from here on (5 December 2026).
          if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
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
      // The account and this device each hold a different logbook (to-do #347): « Quel carnet gardez-vous ? ». A device logbook
      // last synced with this same account is not different: it is synced as before.
      const same = sameAccount(deviceLogbookAccount(), access.repositoryUrl);
      if (!windowTakes && device && afterServerLookup({ serverHasLogbook: true, deviceDives: device.dives, sameAccount: same }) === 'choose') {
        // When the account's logbook last changed: its newest version, read while the core holds it (before the dives below).
        const changed = await accountChanged(BenthicCore);
        const rows = (await BenthicCore.listCloudDives({ cached: true })).dives ?? [];
        if (cancelled) return;
        flow.two = {
          ...newTwoLogbooks(),
          account: { name: t('twoLogbooks.accountName'), ...logbookSummary(rows), changed },
          device: { name: device.name, dives: device.dives, sites: device.sites, last: device.last, changed: device.changed },
          fileName: backupFileName(t, currentLocale()),
        };
        goReplace('serverTwoLogbooks');
        return;
      }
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
      // A code of the server's logbook the screen has no text for (`NOT_EMPTY`) is an error the server answered with.
      const { kind } = failureOf('Downloading the logbook', e);
      flow.lookupFailed = true;
      failed(kind === 'known' ? 'server' : kind, null);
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

  // --- « Quel carnet gardez-vous ? » (to-do #347, lib/two-logbooks.js) ------------------------------------------------

  const two = flow.two;
  /** The device the texts name: the five forms of twoLogbooks.device (an iPad is not « cette tablette »). */
  const twoKind = $derived(kind === 'tablet' && ios ? 'ipad' : kind);
  const dk = (/** @type {string} */ key) => `twoLogbooks.device.${twoKind}.${key}`;
  /** The place and the name of the file, as the cards and the ends say them. */
  const place = $derived(t(placeKey(two.file?.place ?? (ios ? 'files' : 'downloads'))));
  const fileShown = $derived(two.file?.name ?? two.fileName);
  /** Android draws the Material 3 Expressive wavy indicator; iOS and the desktop the flat bar (10 December 2026). */
  const wavy = !ios && !desktopApp;
  const twoRows = $derived(downloadRows(two.progress));
  let twoBusy = $state(false);

  /** @param {{ dives: number, sites: number, last: string }} log */
  function countsOf(log) {
    return `${t('twoLogbooks.dives', { n: log.dives })} · ${t('twoLogbooks.sites', { n: log.sites })}`;
  }

  /** The way's work reads the account's access each time: « Réessayer » may come after the session was refreshed. */
  async function accessNow() {
    const a = await BenthicCore.serverSessionAccess();
    return { repositoryUrl: a.repositoryUrl, branch: a.branch, username: a.username, token: a.token };
  }

  /** « Garder ce carnet »: the way of the card picked. */
  async function keepPicked() {
    if (twoBusy || !two.pick) return;
    twoBusy = true;
    two.way = two.pick;
    /** @type {{ remove: () => Promise<void> }|null} */
    let listener = null;
    try {
      const access = await accessNow();
      if (two.pick === 'account') {
        two.phase = 'account';
        two.progress = DOWNLOAD_START;
        listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
          if (two.stage === 'download') two.progress = serverDownloadProgress(two.progress, message);
        });
        await keepAccount(
          {
            // The desktop app writes the device's logbook to Downloads first; phones and tablets write no file (inbox task
            // 2026-12-15-603): « Exporter ce carnet » on each card is the diver's own copy.
            writeDeviceFile: desktopApp ? () => writeDeviceBackup(BenthicCore, two.fileName) : null,
            downloadAccount: () => openServerLogbook(BenthicCore, access),
            removeDeviceLogbook: () => BenthicCore.deviceLog({ action: 'remove' }),
            forgetDeviceAccount: () => forgetDeviceAccount(),
          },
          {
            file: two.file,
            onStage: (stage, file) => {
              two.stage = stage;
              if (file) two.file = file;
            },
          },
        );
        two.progress = downloadFinished();
        two.phase = 'accountDone';
      } else {
        two.phase = 'device';
        two.sent = 0;
        two.objects = { n: 0, total: 0 };
        /** @type {import('../lib/sync-progress.js').SyncProgress|null} */
        let progress = null;
        listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
          if (two.stage !== 'send') return;
          progress = nextProgress(message, progress);
          two.sent = progress?.fraction ?? two.sent;
          const m = /\((\d+)\/(\d+)\)/.exec(message);
          if (m && Number(m[2]) > 0) two.objects = { n: Math.min(Number(m[1]), Number(m[2])), total: Number(m[2]) };
        });
        await keepDevice(
          {
            connectAccount: () => openServerLogbook(BenthicCore, access),
            history: (action, args) => BenthicCore.history(action, args),
            push: () => pushToServer(BenthicCore),
            rememberDeviceAccount: () => rememberDeviceAccount(access.repositoryUrl),
          },
          { onStage: (stage) => (two.stage = stage) },
        );
        two.phase = 'deviceDone';
      }
    } catch (e) {
      // Nothing was erased (lib/two-logbooks.js): the device's logbook is still in the app; a file written stays where it is.
      console.error('Keeping a logbook', two.way, failureCode(e));
      two.phase = 'failed';
    } finally {
      twoBusy = false;
      void listener?.remove();
    }
  }

  /**
   * « Exporter ce carnet » of a card (inbox task 2026-12-15-603): that logbook as a .benthic file, through the system's save
   * dialog; then this screen as it was, with « Carnet exporté : « … » ». A closed dialog changes nothing and says nothing. The
   * card is not picked by it (the footer is outside the radio).
   * @param {'account'|'device'} which
   */
  async function exportCard(which) {
    if (twoBusy || two.exporting) return;
    two.exporting = which;
    try {
      const log = which === 'account' ? two.account : two.device;
      const result = await exportLogbook(BenthicCore, which, exportFileName(log.name, t('twoLogbooks.accountName')));
      if (result.saved) showSnackbar(t('twoLogbooks.exported', { file: result.name }), { placement: 'column' });
    } catch (e) {
      console.error('Exporting a logbook', which, failureCode(e), e);
      showSnackbar(t('twoLogbooks.exportFailed'), { placement: 'column' });
    } finally {
      two.exporting = '';
    }
  }

  /** « Conserver »: the account holds no logbook, this device's is sent to it (the upload, with its progress and stops). */
  function keepOne() {
    if (twoBusy || two.exporting) return;
    if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
    goServerLogbook({ name: two.device.name, dives: two.device.dives });
  }

  /** « Ne pas conserver »: an empty logbook is made on the account, and the device's is removed from the app once it is there. */
  function dropOne() {
    if (twoBusy || two.exporting) return;
    if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
    goServerLogbook({ name: two.device.name, dives: two.device.dives }, { drop: true });
  }

  /**
   * A count of a card with its number in bold, as the mock-ups draw it (« **312** plongées »): the text before the number, the
   * number, the text after.
   * @param {string} key
   * @param {number} n
   */
  function countParts(key, n) {
    const text = t(key, { n });
    const at = text.indexOf(String(n));
    return at < 0 ? [text, '', ''] : [text.slice(0, at), String(n), text.slice(at + String(n).length)];
  }

  /** « Réessayer »: back to the choice, the card of the way that failed picked. */
  function twoAgain() {
    two.pick = two.way;
    two.stage = '';
    two.phase = 'choose';
  }

  /**
   * « Annuler la connexion » and « Revenir au carnet de … »: the account is signed out (the server's session ends too)
   * and the device's logbook opens as it was.
   */
  async function twoSignOut() {
    if (twoBusy) return;
    twoBusy = true;
    /** @type {'welcome'|'keep'|'device'} */
    let after = 'welcome';
    try {
      after = await signOut({ deleteCopy: false });
    } catch (e) {
      console.error('Signing out', e);
      // The sign-in is cancelled all the same: the session it saved is forgotten on this device.
      await BenthicCore.serverSessionClear().catch(() => {});
      setBenthicPlusAccount({ signedIn: false });
    }
    try {
      // The phones and tablets already opened the device's logbook while signing out.
      if (after === 'welcome') await startWithoutAccount();
    } finally {
      twoBusy = false;
      resetFlow();
    }
  }

  /** « Ouvrir le carnet »: the account's logbook opens (after the encrypted-data step when this device lacks the data key). */
  async function twoOpen() {
    if (twoBusy) return;
    twoBusy = true;
    try {
      const probe = isRelease ? await probeSignInKeys() : { pairNeeded: false };
      if (probe.pairNeeded) {
        if (flow.plus.email) setBenthicPlusAccount({ signedIn: true, email: flow.plus.email, subscribed: true });
        askUnlock();
        go('pair');
        return;
      }
      await accountReady();
      resetFlow();
    } finally {
      twoBusy = false;
    }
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
    <h2 class="bc-first-launch-server--heading">{t(s.failure === 'server' ? 'serverSteps.serverErrorTitle' : s.failure === 'local' ? 'serverSteps.localErrorTitle' : 'serverSteps.offlineTitle')}</h2>
    <p class="bc-first-launch-server--lead">{s.failure === 'server' ? t('serverSteps.serverErrorHelp') : s.failure === 'local' ? t('serverSteps.localErrorHelp') : t(deviceKey('serverSteps.offlineHelp', kind))}</p>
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
{:else if step === 'serverTwoLogbooks'}
  {#if two.phase === 'choose' && !desktopApp}
    <!-- Phones and tablets (inbox task 2026-12-15-603; mock-ups docs/mockups/*-serveur-conserver*, *-serveur-deux-carnets*):
         « Conserver votre carnet ? » (the account holds no logbook: the device's card alone, « Conserver », « Ne pas conserver »)
         or « Quel carnet gardez-vous ? » (two cards picked by a tap, the account's first). Each card: its icon, what it holds,
         what keeping it does, and « Exporter ce carnet » in its footer, outside the radio. -->
    <div class="bc-first-launch-server--chip"><BenthicPlusChip onLight /></div>
    {#if two.single}
      <h2 class="bc-first-launch-server--heading">{t('twoLogbooks.oneTitle')}</h2>
      <p class="bc-two-logbooks--one-lead">{t(dk('oneLead'))}</p>
      <div class="bc-two-logbooks bc-two-logbooks--cards">{@render card('device')}</div>
      <button type="button" class="bc-first-launch-server--action bc-two-logbooks--wide" disabled={!!two.exporting} onclick={keepOne}>{t('twoLogbooks.oneKeep')}</button>
      <button type="button" class="bc-two-logbooks--outlined bc-two-logbooks--wide" disabled={!!two.exporting} onclick={dropOne}>{t('twoLogbooks.oneDrop')}</button>
    {:else}
      <h2 class="bc-first-launch-server--heading bc-two-logbooks--heading">{t('twoLogbooks.title')}</h2>
      <div class="bc-two-logbooks bc-two-logbooks--cards" role="radiogroup" aria-label={t('twoLogbooks.title')}>
        {@render card('account')}
        {@render card('device')}
      </div>
      <button type="button" class="bc-first-launch-server--action bc-two-logbooks--wide" disabled={!two.pick || twoBusy || !!two.exporting} aria-busy={twoBusy} onclick={keepPicked}>{t(two.pick === 'account' ? 'twoLogbooks.accountKeep' : two.pick === 'device' ? dk('keepDevice') : 'twoLogbooks.keep')}</button>
      <button type="button" class="bc-first-launch-server--quiet bc-two-logbooks--wide bc-two-logbooks--cancel-line" disabled={twoBusy || !!two.exporting} onclick={twoSignOut}>{t('twoLogbooks.cancel')}</button>
    {/if}
  {:else if two.phase === 'choose'}
    <!-- The desktop app (unchanged by inbox task 2026-12-15-603): « Quel carnet gardez-vous ? » (to-do #347; mock-ups
         docs/mockups/bureau-serveur-deux-carnets*): two cards picked by a tap, the account's first; under each, what becomes of
         the other logbook. -->
    <div class="bc-first-launch-server--chip"><BenthicPlusChip onLight /></div>
    <h2 class="bc-first-launch-server--heading bc-two-logbooks--heading">{t('twoLogbooks.title')}</h2>
    <div class="bc-two-logbooks" role="radiogroup" aria-label={t('twoLogbooks.title')}>
      {#each /** @type {const} */ (['account', 'device']) as which (which)}
        {@const log = which === 'account' ? two.account : two.device}
        {@const picked = two.pick === which}
        <button type="button" role="radio" aria-checked={picked} class="bc-two-logbooks--card" class:bc-two-logbooks--picked={picked} onclick={() => (two.pick = which)}>
          <span class="bc-two-logbooks--radio" aria-hidden="true">{#if picked}<Icon name="check" size={16} weight={2.6} />{/if}</span>
          <span class="bc-two-logbooks--text">
            <span class="bc-two-logbooks--label">{which === 'account' ? t('twoLogbooks.accountLabel', { email: s.email || flow.plus.email }) : t(dk('label'))}</span>
            <span class="bc-two-logbooks--name">{log.name}</span>
            <span class="bc-two-logbooks--counts">{countsOf(log)}{#if log.last}{' ·'}<br /><span class="bc-two-logbooks--last">{t('twoLogbooks.last', { ago: formatTimeAgo(log.last) })}</span>{/if}</span>
            <span class="bc-two-logbooks--note">{which === 'account' ? t(dk('accountNote'), { place, file: fileShown }) : t('twoLogbooks.deviceNote')}</span>
          </span>
        </button>
      {/each}
    </div>
    <button type="button" class="bc-first-launch-server--action bc-two-logbooks--keep" disabled={!two.pick || twoBusy} aria-busy={twoBusy} onclick={keepPicked}>{t('twoLogbooks.keep')}</button>
    <button type="button" class="bc-first-launch-server--quiet bc-two-logbooks--cancel" disabled={twoBusy} onclick={twoSignOut}>{t('twoLogbooks.cancel')}</button>
  {:else if two.phase === 'account' || two.phase === 'device'}
    <div class="bc-first-launch-server--chip"><BenthicPlusChip onLight /></div>
    <h2 class="bc-first-launch-server--heading">{t(two.phase === 'account' ? 'serverSteps.progressDownload' : 'serverCreate.sendingTitle')}</h2>
    <div class="bc-first-launch-server--paper">
      {#if two.phase === 'account'}
        <!-- The desktop app saves the device's logbook to Downloads first; phones and tablets write no file (inbox task
             2026-12-15-603): no « Enregistrement du carnet de … » step. -->
        {@const saving = desktopApp && (two.stage === 'saving' || two.stage === '')}
        {#if desktopApp}
        <div class="bc-first-launch-server--step">
          {#if saving}
            <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          {:else}
            <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
          {/if}
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={saving}>{t(dk('saving'))}</span>
            {#if two.file}<span class="bc-first-launch-server--detail">{t('twoLogbooks.filePath', { place, file: two.file.name })}</span>{/if}
          </span>
        </div>
        {#if saving}
          <div class="bc-first-launch-server--bar">{@render bar(0, true, t(dk('saving')))}</div>
        {/if}
        {/if}
        {@const downloading = (two.stage === 'download' || (!desktopApp && two.stage === '')) && twoRows.download === 'current'}
        <div class="bc-first-launch-server--step">
          {#if saving}
            <span class="bc-first-launch-server--mark"></span>
          {:else if downloading}
            <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          {:else}
            <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
          {/if}
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={downloading} class:bc-first-launch-server--waiting={saving}>{t('twoLogbooks.downloadStep')}</span>
            {#if downloading}
              <span class="bc-first-launch-server--detail">
                {#if two.progress.step === 'download'}<ProgressLine done={Math.round(two.progress.received * 1000)} total={1000} count={t('serverSteps.progressPercent', { n: twoRows.percent })} />{:else}{t('serverSteps.progressListing')}{/if}
              </span>
            {/if}
          </span>
        </div>
        {#if downloading}
          <div class="bc-first-launch-server--bar">{@render bar(two.progress.received, two.progress.step !== 'download', t('twoLogbooks.downloadStep'))}</div>
        {/if}
        {@const copying = !saving && !downloading}
        <div class="bc-first-launch-server--step">
          {#if copying}
            <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          {:else}
            <span class="bc-first-launch-server--mark"></span>
          {/if}
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={copying} class:bc-first-launch-server--waiting={!copying}>{t(dk('copy'))}</span>
          </span>
        </div>
        {#if copying}
          <div class="bc-first-launch-server--bar">{@render bar(0, true, t(dk('copy')))}</div>
        {/if}
      {:else}
        {@const connecting = two.stage !== 'send'}
        <div class="bc-first-launch-server--step">
          {#if connecting}
            <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          {:else}
            <span class="bc-first-launch-server--mark bc-first-launch-server--done"><Icon name="check" size={16} weight={2.6} /></span>
          {/if}
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={connecting}>{t('serverSteps.progressConnect')}</span>
            <span class="bc-first-launch-server--detail">{s.email || flow.plus.email}</span>
          </span>
        </div>
        <div class="bc-first-launch-server--step">
          {#if connecting}
            <span class="bc-first-launch-server--mark"></span>
          {:else}
            <span class="bc-first-launch-server--mark bc-first-launch-server--current"><span class="bc-first-launch-server--dot"></span></span>
          {/if}
          <span class="bc-first-launch-server--text">
            <span class="bc-first-launch-server--name" class:bc-first-launch-server--name-current={!connecting} class:bc-first-launch-server--waiting={connecting}>{t(dk('sending'))}</span>
            {#if !connecting && two.objects.total}
              <span class="bc-first-launch-server--detail"><ProgressLine done={two.objects.n} total={two.objects.total} count={t('serverCreate.objects', { n: two.objects.n, total: two.objects.total })} /></span>
            {/if}
          </span>
        </div>
        {#if !connecting}
          <div class="bc-first-launch-server--bar">{@render bar(Math.min(1, two.sent), two.sent <= 0, t(dk('sending')))}</div>
        {/if}
      {/if}
    </div>
    <p class="bc-first-launch-server--help">{t('twoLogbooks.keepOpen')}</p>
  {:else}
    <!-- The ends and the failure: a tile, the title, what happened, the buttons. -->
    {@const failed = two.phase === 'failed'}
    <div class="bc-two-logbooks--end">
      <span class="bc-first-launch-server--tile" class:bc-two-logbooks--tile-done={!failed} aria-hidden="true"><Icon name={failed ? 'wifiOff' : 'check'} size={28} weight={failed ? 1.8 : 2.4} /></span>
      {#if failed}
        <h2 class="bc-first-launch-server--heading">{t('serverSteps.offlineTitle')}</h2>
        <p class="bc-two-logbooks--lead">{t(dk('failed'))}</p>
        <p class="bc-two-logbooks--lead">{t(dk('check'))}</p>
        <button type="button" class="bc-first-launch-server--action bc-two-logbooks--end-action" disabled={twoBusy} onclick={twoAgain}>{t('serverSteps.retry')}</button>
        <button type="button" class="bc-first-launch-server--quiet bc-two-logbooks--back" disabled={twoBusy} onclick={twoSignOut}>{t(dk('back'))}</button>
      {:else}
        <h2 class="bc-first-launch-server--heading">{t(two.phase === 'accountDone' ? 'twoLogbooks.accountDoneTitle' : 'twoLogbooks.deviceDoneTitle')}</h2>
        <p class="bc-two-logbooks--lead">{two.phase === 'accountDone' ? (desktopApp ? t(dk('accountDone'), { place, file: fileShown }) : t(dk('removed'))) : t(dk('deviceDone'))}</p>
        <button type="button" class="bc-first-launch-server--action bc-two-logbooks--end-action" disabled={twoBusy} aria-busy={twoBusy} onclick={twoOpen}>{t('twoLogbooks.open')}</button>
      {/if}
    </div>
  {/if}
{/if}

{#snippet card(/** @type {'account'|'device'} */ which)}
  <!-- One logbook's card on phones and tablets (inbox task 2026-12-15-603): the upper part is the radio (none in « Conserver votre
       carnet ? »), the footer « Exporter ce carnet » is apart, so that a tap on it never picks the card. -->
  {@const log = which === 'account' ? two.account : two.device}
  {@const picked = !two.single && two.pick === which}
  {@const when = log.changed || log.last}
  {@const dives = countParts('twoLogbooks.dives', log.dives)}
  {@const sites = countParts('twoLogbooks.sites', log.sites)}
  {@const warn = two.single || which === 'account'}
  <div class="bc-two-logbooks--card" class:bc-two-logbooks--picked={picked} class:bc-two-logbooks--single={two.single}>
    {#snippet body()}
      <span class="bc-two-logbooks--head">
        <span class="bc-two-logbooks--tile" aria-hidden="true"><Icon name={which === 'account' ? 'cloudLine' : 'phoneLine'} size={24} weight={1.9} /></span>
        <span class="bc-two-logbooks--text">
          <span class="bc-two-logbooks--label" id="bc-two-logbooks-{which}">{which === 'account' ? t('twoLogbooks.accountLabel', { email: s.email || flow.plus.email }) : t(dk('label'))}</span>
          <span class="bc-two-logbooks--name">{log.name}</span>
          <span class="bc-two-logbooks--counts">{dives[0]}<strong>{dives[1]}</strong>{dives[2]} · {sites[0]}<strong>{sites[1]}</strong>{sites[2]}</span>
          {#if when}<span class="bc-two-logbooks--changed">{t('twoLogbooks.changed', { ago: formatTimeAgo(when) })}</span>{/if}
        </span>
      </span>
      <span class="bc-two-logbooks--consequence" class:bc-two-logbooks--warn={warn}>
        <Icon name={warn ? 'warningLine' : 'historyLine'} size={18} weight={2} />
        <span>{two.single ? t('twoLogbooks.oneNote') : which === 'account' ? t(dk('keepNote')) : t('twoLogbooks.deviceKeepNote')}</span>
      </span>
    {/snippet}
    {#if two.single}
      <div class="bc-two-logbooks--choice">{@render body()}</div>
    {:else}
      <button type="button" role="radio" aria-checked={picked} class="bc-two-logbooks--choice" disabled={twoBusy} onclick={() => (two.pick = which)}>
        <span class="bc-two-logbooks--radio" aria-hidden="true">{#if picked}<Icon name="check" size={16} weight={2.6} />{/if}</span>
        {@render body()}
      </button>
    {/if}
    <div class="bc-two-logbooks--foot">
      <button type="button" class="bc-two-logbooks--export" aria-describedby="bc-two-logbooks-{which}" disabled={twoBusy || !!two.exporting} aria-busy={two.exporting === which} onclick={() => exportCard(which)}>
        <Icon name="exportLine" size={20} weight={2} />
        <span>{t('twoLogbooks.export')}</span>
      </button>
    </div>
  </div>
{/snippet}

{#snippet bar(/** @type {number} */ value, /** @type {boolean} */ indeterminate, /** @type {string} */ label)}
  {#if wavy}
    <LinearWavyProgress {value} {indeterminate} {label} />
  {:else}
    <!-- iOS and the desktop: the flat bar (moving while nothing is counted). -->
    <div class="bc-two-logbooks--flat" class:bc-two-logbooks--flat-moving={indeterminate} role="progressbar" aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={indeterminate ? undefined : Math.round(value * 100)}>
      <span class="bc-two-logbooks--flat-fill" style:width={indeterminate ? '30%' : `${value * 100}%`}></span>
    </div>
  {/if}
{/snippet}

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

    /* « Quel carnet gardez-vous ? » (to-do #347; mock-ups docs/mockups/*-serveur-deux-carnets*). */
    .bc-first-launch-server--heading.bc-two-logbooks--heading {
      margin-bottom: 16px;
    }

    .bc-two-logbooks {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
    }

    .bc-two-logbooks--card {
      display: flex;
      gap: 14px;
      align-items: flex-start;
      width: 100%;
      padding: 16px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 20px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    /* The card picked: a 2 dp border in the selection blue (the padding keeps the content in place). */
    .bc-two-logbooks--picked {
      padding: 15px;
      border: 2px solid var(--bc-release-row-main);
      background: var(--bc-release-hero);
    }

    .bc-two-logbooks--radio {
      flex: none;
      box-sizing: border-box;
      width: 24px;
      height: 24px;
      border: 2px solid var(--bc-release-pending);
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-release-on-panel);

      .bc-two-logbooks--picked & {
        border: none;
        background: var(--bc-release-row-main);
      }
    }

    .bc-two-logbooks--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-two-logbooks--label {
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-text-2);
      overflow-wrap: anywhere;
    }

    .bc-two-logbooks--name {
      font-size: 18px;
      line-height: 24px;
      font-weight: 600;
    }

    .bc-two-logbooks--counts {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-two-logbooks--last {
      white-space: nowrap;
    }

    .bc-two-logbooks--note {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--bc-surface-container-highest);
      font-size: 14px;
      line-height: 19px;
    }

    .bc-first-launch-server--action.bc-two-logbooks--keep {
      margin-top: 0;
    }

    /* Phones and tablets (inbox task 2026-12-15-603; mock-ups docs/mockups/*-serveur-conserver*, *-serveur-deux-carnets*): the
       cards redrawn, the buttons as wide as the column on every size. The desktop keeps the cards above. */
    .bc-two-logbooks--one-lead {
      margin: 0 0 16px;
      font-size: 16px;
      line-height: 23px;
      color: var(--bc-text-2);
    }

    .bc-two-logbooks.bc-two-logbooks--cards {
      gap: 16px;
      margin-bottom: 24px;

      .bc-two-logbooks--card {
        display: block;
        position: relative;
        box-sizing: border-box;
        padding: 16px;
        overflow: hidden;
        cursor: default;
      }

      .bc-two-logbooks--picked {
        padding: 15px;
      }

      .bc-two-logbooks--choice {
        display: block;
        position: relative;
        box-sizing: border-box;
        width: 100%;
        margin: 0;
        padding: 0;
        border: none;
        border-radius: 12px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;

        &:focus-visible {
          outline: 2px solid var(--bc-release-row-main);
          outline-offset: 4px;
        }
      }

      div.bc-two-logbooks--choice {
        cursor: default;
      }

      .bc-two-logbooks--radio {
        position: absolute;
        top: -2px;
        right: -2px;
      }

      .bc-two-logbooks--head {
        display: flex;
        gap: 14px;
        align-items: flex-start;
        padding-right: 32px;
      }

      .bc-two-logbooks--single .bc-two-logbooks--head {
        padding-right: 0;
      }

      .bc-two-logbooks--tile {
        flex: none;
        width: 44px;
        height: 44px;
        border-radius: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--bc-two-logbooks-tile);
        color: var(--bc-two-logbooks-tile-icon);
      }

      .bc-two-logbooks--picked .bc-two-logbooks--tile {
        background: var(--bc-two-logbooks-tile-picked);
      }

      .bc-two-logbooks--label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        overflow-wrap: normal;
      }

      .bc-two-logbooks--name {
        font-size: 19px;
        line-height: 25px;
      }

      .bc-two-logbooks--counts {
        margin-top: 2px;
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-text);

        strong {
          font-weight: 700;
        }
      }

      .bc-two-logbooks--changed {
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-two-logbooks-changed);
      }

      .bc-two-logbooks--consequence {
        margin-top: 12px;
        display: flex;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 12px;
        background: var(--bc-two-logbooks-note);
        color: var(--bc-two-logbooks-note-text);
        font-size: 14px;
        line-height: 19px;

        :global(.bc-icon) {
          margin-top: 1px;
          color: var(--bc-two-logbooks-note-icon);
        }
      }

      .bc-two-logbooks--warn {
        background: var(--bc-two-logbooks-warn);
        color: var(--bc-two-logbooks-warn-text);

        :global(.bc-icon) {
          color: var(--bc-two-logbooks-warn-icon);
        }
      }

      /* « Exporter ce carnet »: the card's footer, across its whole width, under a line. */
      .bc-two-logbooks--foot {
        display: flex;
        align-items: center;
        height: 48px;
        margin: 14px -16px -16px;
        padding: 0 16px;
        border-top: 1px solid var(--bc-two-logbooks-foot-line);
      }

      .bc-two-logbooks--picked .bc-two-logbooks--foot {
        margin: 14px -15px -15px;
        padding: 0 15px;
        border-top-color: var(--bc-two-logbooks-foot-line-picked);
      }

      .bc-two-logbooks--export {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        margin-left: -10px;
        padding: 0 10px;
        border: none;
        border-radius: 20px;
        background: transparent;
        color: var(--bc-release-row-main);
        font: inherit;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;

        &:disabled {
          cursor: default;
          opacity: 0.5;
        }

        &[aria-busy='true'] {
          opacity: 1;
        }

        @media (hover: hover) {
          &:hover:not(:disabled) {
            background: var(--bc-release-hover);
          }
        }

        &:focus-visible {
          outline: 2px solid var(--bc-release-row-main);
          outline-offset: 2px;
        }
      }
    }

    /* The buttons under the cards: as wide as the column, 52 dp, on every size. */
    .bc-first-launch-server--action.bc-two-logbooks--wide {
      align-self: stretch;
      justify-content: center;
      height: 52px;
      margin-top: 0;
      border-radius: 26px;
      font-size: 16px;
    }

    .bc-two-logbooks--outlined {
      align-self: stretch;
      height: 52px;
      margin-top: 10px;
      border: 1px solid var(--bc-two-logbooks-outline);
      border-radius: 26px;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      font-weight: 500;
      cursor: pointer;

      &:disabled {
        cursor: default;
        opacity: 0.5;
      }

      @media (hover: hover) {
        &:hover:not(:disabled) {
          background: var(--bc-release-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-first-launch-server--quiet.bc-two-logbooks--cancel-line {
      align-self: stretch;
      margin-top: 6px;
    }

    /* The ends and the failure: centred in the step's room, the texts centred, the buttons at the end of the line. */
    .bc-two-logbooks--end {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: center;
      padding-bottom: 72px;

      .bc-first-launch-server--tile {
        align-self: center;
      }
    }

    .bc-first-launch-server--tile.bc-two-logbooks--tile-done {
      background: var(--bc-encrypted-done-badge);
      color: var(--bc-release-ok);
    }

    .bc-two-logbooks--lead {
      margin: 0 0 12px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-server--action.bc-two-logbooks--end-action {
      margin-top: 8px;
    }

    /* iOS and the desktop: the flat bar of the other Benthic+ steps. */
    .bc-two-logbooks--flat {
      position: relative;
      height: 8px;
      margin: 2px 0;
      border-radius: 4px;
      overflow: hidden;
      background: var(--bc-release-track);
    }

    .bc-two-logbooks--flat-fill {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: 4px;
      background: var(--bc-release-row-main);
      transition: width 0.3s;
    }

    .bc-two-logbooks--flat-moving .bc-two-logbooks--flat-fill {
      animation: bc-two-logbooks-move 1.4s ease-in-out infinite;
    }

    @keyframes bc-two-logbooks-move {
      from {
        left: -30%;
      }
      to {
        left: 100%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-two-logbooks--flat-moving .bc-two-logbooks--flat-fill {
        animation: none;
        left: 0;
      }
    }

    /* Phone: every button of these screens takes the width of the column (the mock-ups). */
    @media (max-width: 767.98px) {
      .bc-two-logbooks--keep,
      .bc-two-logbooks--end-action,
      .bc-two-logbooks--cancel,
      .bc-two-logbooks--back {
        align-self: stretch;
        justify-content: center;
      }
    }
  }
</style>
