<script>
  // @ts-check
  import { setLogbookName } from '../lib/settings.svelte.js';
  // Creating a logbook on the Benthic server (task 2026-11-17-266; mock-ups docs/mockups-release/
  // android-serveur-creer-*, android-tablette-serveur-creer-*, bureau-serveur-creer-*): the name of a new logbook (the desktop
  // window's « Commencer un carnet sur cet ordinateur »), the upload with its progress, and the two stops (« Serveur
  // injoignable », « Envoi interrompu »). « Aucun carnet sur votre compte » and its choices are gone (Christian, 9 December
  // 2026): after a sign-in the app sends the device's logbook, or creates an empty one, by itself (lib/server-create.js). The
  // title above the name and the upload is drawn by FirstLaunchSteps.svelte. The logbook is a Subsurface git logbook made and
  // pushed by the core, like a personal git repository (lib/server-logbook.js); git resumes an interrupted push, so
  // « Reprendre l'envoi » pushes again. The logbook stays on the device too.
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import ProgressLine from './ProgressLine.svelte';
  import ReleaseField from './ReleaseField.svelte';
  import { flow, go, goReplace } from '../lib/first-launch.svelte.js';
  import { backHome } from '../lib/open-offer.svelte.js';
  import { logbook, importFile as importLogbookFile } from '../lib/logbook.svelte.js';
  import { ServerLogbookError, createServerLogbook, pushToServer } from '../lib/server-logbook.js';
  import { forgetDeviceAccount, rememberDeviceAccount } from '../lib/two-logbooks.js';
  import { nextProgress } from '../lib/sync-progress.js';
  import { stopScreen } from '../lib/server-create.js';
  import { logbookFileName, sanitiseLogbookName } from '../lib/logbook-name.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { deviceKind, deviceKey } from '../lib/first-launch-phone.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * `openInWindow`: the desktop window without a logbook: the main process creates the logbook in the repository (with
   * the dives of the file, imported once the window has reloaded on it); false when the diver cancelled.
   * `onfinished`: the logbook is on the server and opens. `onlater`: it opens, the sending goes on at the next sync.
   * `onstop`: nothing was sent (« Ne pas attendre » before the logbook was made, or the desktop window's creation cancelled):
   * the first launch closes when it came from a menu, else it goes back to its first step.
   * @type {{
   *   step: 'createName'|'createSend'|'createInterrupted'|'createOffline'|'createFailed',
   *   openInWindow: (file: File|null) => Promise<boolean>,
   *   onfinished: () => void,
   *   onlater: () => void,
   *   onstop: () => void,
   * }}
   */
  let { step, openInWindow, onfinished, onlater, onstop } = $props();

  const c = flow.create;
  const kind = $derived(deviceKind({ phone: layout.narrow, ios, desktop: desktopApp }));
  let busy = $state(false);
  let cancelled = false;
  /** The stage of the upload: bringing the dives in (reading the file), then sending them. */
  let stage = $state(/** @type {'importing'|'sending'} */ ('sending'));
  /** How far the push is (0 to 1), from the core's git messages, and the objects counted so far. */
  let fraction = $state(c.sent);
  let objects = $state({ n: 0, total: 0 });
  /** The desktop window without a logbook: its main process makes the logbook, the window reloads on it. */
  const windowTakes = desktopApp && /** @type {any} */ (globalThis).benthicDesktop?.logbook === null;

  const fileName = $derived(logbookFileName(c.name, []));
  const nameError = $derived(c.name.trim() && !fileName ? t('welcomeSteps.nameInvalid') : '');

  // --- « Nouveau carnet »: an empty logbook ---------------------------------------------------------------

  /**
   * What a failed creation shows: a snackbar for a refusal or a failure on this device, « Serveur injoignable » only when the
   * server could not be reached. An error that is not the server logbook's is a failure of the app (`FAILED`), never the network.
   * @param {unknown} e
   * @returns {boolean} whether the server was simply unreachable
   */
  function failedToCreate(e) {
    const code = e instanceof ServerLogbookError ? e.code : 'FAILED';
    console.error('Creating the logbook', code, e);
    if (code === 'REFUSED') showSnackbar(t('serverCreate.refused'));
    else if (code === 'NOT_EMPTY') showSnackbar(t('serverCreate.notEmpty'));
    else if (code === 'FAILED') showSnackbar(t('serverCreate.failed'));
    return code === 'UNREACHABLE';
  }

  /** « Créer le carnet »: the core creates the empty logbook on the server and this device keeps its copy. */
  async function createBlank() {
    if (busy || !fileName) return;
    busy = true;
    try {
      const access = await BenthicCore.serverSessionAccess();
      setLogbookName(sanitiseLogbookName(c.name)).catch(() => {});
      if (windowTakes) {
        await openInWindow(null);
        return;
      }
      await createServerLogbook(BenthicCore, access, { source: 'blank' });
      onfinished();
    } catch (e) {
      // Nothing was created: « Serveur injoignable » (a refusal only says so in a snackbar).
      if (failedToCreate(e)) {
        // Kept in the flow: each step mounts this component anew ({#key step}), so a local would be lost on « Serveur injoignable ».
        c.retry = () => {
          goReplace('createName');
          void createBlank();
        };
        go('offline');
      }
    } finally {
      busy = false;
    }
  }

  // --- « Envoi du carnet » -------------------------------------------------------------------------------

  async function send() {
    cancelled = false;
    fraction = 0;
    objects = { n: 0, total: 0 };
    stage = c.deviceReady || c.source === 'blank' ? 'sending' : 'importing';
    /** @type {{ remove: () => Promise<void> }|null} */
    let listener = null;
    try {
      /** @type {import('../lib/sync-progress.js').SyncProgress|null} */
      let progress = null;
      listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
        if (stage !== 'sending') return;
        progress = nextProgress(message, progress);
        fraction = progress?.fraction ?? fraction;
        const m = /\((\d+)\/(\d+)\)/.exec(message);
        if (m && Number(m[2]) > 0) objects = { n: Math.min(Number(m[1]), Number(m[2])), total: Number(m[2]) };
      });
      const name = sanitiseLogbookName(c.name);
      setLogbookName(name).catch(() => {});
      if (c.deviceReady) {
        // The logbook is made and saved here: pushing again sends what the server does not have yet.
        await pushToServer(BenthicCore);
      } else if (windowTakes) {
        if (!(await openInWindow(c.source === 'file' ? c.file : null))) onstop();
        return;
      } else if (c.source === 'blank') {
        // An empty logbook (the account holds none and this device has no dives): the core creates it and this device keeps its copy.
        const access = await BenthicCore.serverSessionAccess();
        await createServerLogbook(BenthicCore, access, { source: 'blank' });
        // « Ne pas conserver » (inbox task 2026-12-15-603): the empty logbook is on the server, the device's own is removed
        // from the app. Not after « Ne pas attendre »: nothing the diver stopped is undone behind the screen.
        if (c.dropDevice && !cancelled) {
          try {
            await BenthicCore.deviceLog({ action: 'remove' });
            forgetDeviceAccount();
          } catch (e) {
            // The empty logbook is the account's all the same; the next sign-in asks which logbook to keep.
            console.error('Removing the device logbook', e);
          }
        }
      } else {
        const access = await BenthicCore.serverSessionAccess();
        const file = c.file;
        await createServerLogbook(BenthicCore, access, {
          source: c.source === 'file' ? 'file' : 'device',
          importFile: file ? () => importLogbookFile(file) : undefined,
          onStage: (next) => {
            stage = next;
            if (next === 'sending') {
              c.deviceReady = true;
              // The device's logbook is now this account's (to-do #347): a later sign-in to it does not ask which one to keep.
              if (c.source === 'device') rememberDeviceAccount(access.repositoryUrl);
            }
          },
        });
      }
      if (cancelled) return;
      onfinished();
    } catch (e) {
      if (cancelled) return;
      stopped(e);
    } finally {
      void listener?.remove();
    }
  }

  /** The upload stopped: before the logbook was made on the server it is « Serveur injoignable », after, « Envoi interrompu ». @param {unknown} e */
  function stopped(e) {
    // Each step mounts this component anew: « Envoi interrompu » draws how far the upload went from the flow.
    c.sent = fraction;
    // An error that is not the server logbook's is a failure of the app on this device, never « Serveur injoignable ».
    const code = e instanceof ServerLogbookError ? e.code : 'FAILED';
    console.error('Sending the logbook', code, e);
    if (code === 'REFUSED') showSnackbar(t('serverCreate.refused'));
    else if (code === 'NOT_EMPTY') showSnackbar(t('serverCreate.notEmpty'));
    else if (code === 'FAILED' && c.deviceReady) showSnackbar(t('serverCreate.failed'));
    const screen = stopScreen(code, c.deviceReady);
    if (screen !== 'createInterrupted') c.retry = () => goReplace('createSend');
    goReplace(screen);
  }

  $effect(() => {
    if (step === 'createSend') {
      void send();
      return () => {
        cancelled = true;
      };
    }
  });

  /** « Ne pas attendre »: the logbook opens, and the sending goes on at the next sync (git sends what the server lacks). */
  function cancelSend() {
    cancelled = true;
    if (c.deviceReady) onlater();
    else onstop();
  }

  // --- The two stops ----------------------------------------------------------------------------------------

  /** « Revenir à l'accueil »: nothing was created. */
  function home() {
    logbook.welcomeHold = false;
    backHome();
  }

  function again() {
    const action = c.retry;
    c.retry = null;
    if (action) action();
  }

  const ratio = $derived(Math.min(1, fraction));
  /** Android draws the Material 3 Expressive wavy indicator (docs/system-design.md, « Wavy progress »); iOS and the desktop keep the flat bar of their mock-ups. */
  const wavy = !ios && !desktopApp;
</script>

{#if step === 'createName'}
  <ReleaseField label={t('welcomeSteps.nameLabel')} bind:value={c.name} tall error={nameError} help={t(deviceKey('serverCreate.nameHelp', kind))} onenter={createBlank} />
  <button type="button" class="bc-server-create--action" disabled={busy || !fileName} aria-busy={busy} onclick={createBlank}>{t('serverCreate.create')}</button>
{:else if step === 'createSend'}
  <p class="bc-server-create--name">{c.total ? t('serverCreate.sendingName', { name: sanitiseLogbookName(c.name), n: c.total }) : sanitiseLogbookName(c.name)}</p>
  {#if wavy}
    <!-- Nothing counted yet (reading the file, or before git's first message): the bar moves without a value. -->
    <div class="bc-server-create--wavy"><LinearWavyProgress value={ratio} indeterminate={ratio <= 0} label={t('serverCreate.sendingTitle')} /></div>
  {:else}
    <div class="bc-server-create--bar" role="progressbar" aria-label={t('serverCreate.sendingTitle')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(ratio * 100)}>
      <span class="bc-server-create--bar-fill" style:width="{ratio * 100}%"></span>
    </div>
  {/if}
  <div class="bc-server-create--counts">
    {#if stage === 'importing'}
      <span class="bc-server-create--count">{t(c.source === 'file' ? 'serverCreate.reading' : 'serverCreate.importing')}</span>
    {:else if objects.total}
      <ProgressLine done={objects.n} total={objects.total} count={t('serverCreate.objects', { n: objects.n, total: objects.total })} />
    {:else}
      <span class="bc-server-create--count">{t('serverCreate.sending')}</span>
    {/if}
  </div>
  <p class="bc-server-create--note">
    <Icon name={desktopApp ? 'desktop' : layout.narrow ? 'phone' : 'tablet'} size={20} />
    <span>{t(deviceKey('serverCreate.safe', kind))}</span>
  </p>
  <button type="button" class="bc-server-create--text" onclick={cancelSend}>{t('serverCreate.cancel')}</button>
{:else if step === 'createInterrupted'}
  <span class="bc-server-create--tile bc-server-create--tile-pending" aria-hidden="true"><Icon name="cloudUpload" size={28} weight={1.8} /></span>
  <h2 class="bc-server-create--heading">{t('serverCreate.interruptedTitle')}</h2>
  <p class="bc-server-create--lead">{t(deviceKey('serverCreate.interruptedHelp', kind))}</p>
  {#if wavy}
    <!-- The upload stopped: the wave stands still, in the colour of what waits. -->
    <div class="bc-server-create--wavy bc-server-create--bar-stopped"><LinearWavyProgress value={ratio} paused label={t('serverCreate.interruptedTitle')} /></div>
  {:else}
    <div class="bc-server-create--bar bc-server-create--bar-stopped" role="progressbar" aria-label={t('serverCreate.interruptedTitle')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(ratio * 100)}>
      <span class="bc-server-create--bar-fill" style:width="{ratio * 100}%"></span>
    </div>
  {/if}
  <div class="bc-server-create--buttons">
    <button type="button" class="bc-server-create--text" onclick={onlater}>{t('serverCreate.later')}</button>
    <button type="button" class="bc-server-create--action bc-server-create--action-inline" onclick={() => goReplace('createSend')}>{t('serverCreate.resume')}</button>
  </div>
{:else if step === 'createOffline'}
  <span class="bc-server-create--tile" aria-hidden="true"><Icon name="offline" size={28} weight={1.8} /></span>
  <h2 class="bc-server-create--heading">{t('serverCreate.offlineTitle')}</h2>
  <p class="bc-server-create--lead">{t(deviceKey('serverCreate.offlineHelp', kind))} {t('serverCreate.offlineNote')}</p>
  <div class="bc-server-create--buttons">
    <button type="button" class="bc-server-create--text" onclick={home}>{t('serverSteps.backHome')}</button>
    <button type="button" class="bc-server-create--action bc-server-create--action-inline" onclick={again}>{t('serverSteps.retry')}</button>
  </div>
{:else if step === 'createFailed'}
  <!-- The server answered, the logbook was not made: never « Serveur injoignable » (10 December 2026). -->
  <span class="bc-server-create--tile" aria-hidden="true"><Icon name="cloudUpload" size={28} weight={1.8} /></span>
  <h2 class="bc-server-create--heading">{t('serverCreate.failedTitle')}</h2>
  <p class="bc-server-create--lead">{t('serverCreate.failedHelp')}</p>
  <div class="bc-server-create--buttons">
    <button type="button" class="bc-server-create--text" onclick={home}>{t('serverSteps.backHome')}</button>
    <button type="button" class="bc-server-create--action bc-server-create--action-inline" onclick={again}>{t('serverSteps.retry')}</button>
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-server-create--lead {
      margin: 0 0 20px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-server-create--heading {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
      letter-spacing: -0.2px;
    }

    .bc-server-create--tile {
      width: 56px;
      height: 56px;
      margin: 4px 0 16px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-error-container);
      color: var(--bc-error);
    }

    .bc-server-create--tile-pending {
      background: var(--bc-plus-amber);
      color: var(--bc-plus-amber-icon);
    }

    .bc-server-create--name {
      margin: 0 0 14px;
      font-size: 16px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    /* iOS and the desktop: the flat bar of their mock-ups, determinate, the width says how many dives are on the server. */
    .bc-server-create--bar {
      height: 8px;
      border-radius: 4px;
      overflow: hidden;
      background: var(--bc-release-track);
    }

    .bc-server-create--bar-fill {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--bc-release-row-main);
      transition: width 0.3s;
    }

    /* Android: the wavy indicator (Christian, 10 December 2026), in the colours of the flat bar. */
    .bc-server-create--wavy {
      --bc-linear-wavy-progress-active: var(--bc-release-row-main);
      --bc-linear-wavy-progress-track: var(--bc-release-track);

      &.bc-server-create--bar-stopped {
        --bc-linear-wavy-progress-active: var(--bc-plus-amber-icon);
      }
    }

    .bc-server-create--bar-stopped .bc-server-create--bar-fill {
      background: var(--bc-plus-amber-icon);
    }

    .bc-server-create--counts {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin: 8px 0 20px;
      font-size: 15px;
      line-height: 20px;
    }

    .bc-server-create--count {
      color: var(--bc-text);
    }

    .bc-server-create--note {
      display: flex;
      gap: 14px;
      align-items: flex-start;
      margin: 0 0 20px;
      padding: 14px 16px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 20px;
      background: var(--bc-surface);
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text);

      & :global(svg) {
        flex: none;
        margin-top: 1px;
      }
    }

    .bc-server-create--buttons {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-top: 22px;
    }

    .bc-server-create--action {
      align-self: flex-end;
      height: 48px;
      margin-top: 22px;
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

    .bc-server-create--action-inline {
      margin-top: 0;
    }

    .bc-server-create--text {
      align-self: flex-end;
      height: 48px;
      padding: 0 16px;
      border: none;
      border-radius: 24px;
      background: transparent;
      color: var(--bc-release-row-main);
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-server-create--buttons .bc-server-create--text {
      color: var(--bc-text);
    }

    @media (max-width: 767.98px) {
      .bc-server-create--action:not(.bc-server-create--action-inline) {
        align-self: stretch;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-server-create--action,
      .bc-server-create--bar-fill {
        transition: none;
      }
    }
  }
</style>
