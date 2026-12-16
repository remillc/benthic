<script>
  // @ts-check
  // The divelogs.de import of the release edition's first launch (task 2026-11-15-218; mock-ups
  // android-tablette-premier-lancement-production-importer-divelogs-paysage and -progres-paysage; the phone's
  // …-importer-divelogs and -lecture, task 2026-12-12-583): the user name
  // and the password, then the progress on a white paper card with three steps. The credentials live in the
  // form's state only until the download starts, and are never stored. Nothing is added to a logbook here:
  // the dives are read, then « Nouveau carnet » asks where to keep them (from the empty logbook's « Télécharger depuis
  // divelogs.de », they go into that logbook: FirstLaunchSteps.svelte, `divelogsIntoOpen`).
  import { onMount } from 'svelte';
  import { BenthicCore } from 'benthic-core';
  import ReleaseField from './ReleaseField.svelte';
  import Icon from './Icon.svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import ProgressLine from './ProgressLine.svelte';
  import { flow, go, goBack } from '../lib/first-launch.svelte.js';
  import { canResume, checkDivelogs, discardParts, downloadDivelogs, downloadDivelogsResumable, failureKind, readFraction } from '../lib/first-launch-import.js';
  import { errorCode } from '../lib/account.js';
  import { t } from '../lib/i18n.js';
  import { desktopApp } from '../lib/layout.svelte.js';

  /** @type {{ step: 'importDivelogs'|'importProgress', onread: (read: { path: string, dives: number }) => void }} */
  let { step, onread } = $props();

  const d = flow.divelogs;
  let busy = $state(false);
  let cancelled = false;
  /** The account's name shown on the first step of the progress, kept after the password is cleared. */
  let account = $state(d.user.trim());

  const calls = {
    check: (/** @type {any} */ o) => BenthicCore.divelogsCheck(o),
    download: (/** @type {any} */ o) => BenthicCore.divelogsDownload(o),
    count: (/** @type {any} */ o) => BenthicCore.importCount(o),
    discard: (/** @type {any} */ o) => BenthicCore.discardImport(o),
    // The download by batches of ids: the account's dives as the check lists them, then one request per batch, so that the
    // download step counts the dives as they come and a lost connection keeps the batches received.
    list: async (/** @type {any} */ o) => ({ ids: (await BenthicCore.divelogsCheck(o)).ids ?? [] }),
    downloadIds: (/** @type {any} */ o) => BenthicCore.divelogsDownload(o),
  };

  const ready = $derived(!!d.user.trim() && !!d.password && !busy);

  /** « Importer »: divelogs.de checks the credentials; accepted, the progress screen opens. */
  async function submit() {
    if (!ready) return;
    busy = true;
    d.error = '';
    try {
      d.total = await checkDivelogs(calls, { user: d.user, password: d.password });
      d.done = 0;
      d.phase = 'download';
      go('submit');
    } catch (e) {
      const code = errorCode(e);
      d.error = code === 'LOGIN_FAILED' ? t('welcomeSteps.divelogsDenied') : code === 'NETWORK' || code === 'NETWORK_LOST' ? t('importProgress.offline') : t('importProgress.downloadFailed');
    } finally {
      busy = false;
    }
  }

  /** The progress screen: the download, then the read; « Annuler » keeps nothing. */
  async function run() {
    cancelled = false;
    d.interrupted = false;
    const credentials = { user: d.user, password: d.password };
    const report = (/** @type {{ phase: 'download'|'read', done: number, total: number, read?: number }} */ s) => {
      d.phase = s.phase;
      d.done = s.done;
      d.total = s.total;
      // The read step's bar: the files counted (and, into the open logbook, imported next: FirstLaunchSteps.svelte).
      d.read = s.phase === 'read' ? readFraction('count', s.read ?? 0, flow.intoOpen) : 0;
    };
    try {
      const read = canResume(calls)
        ? await downloadDivelogsResumable(/** @type {any} */ (calls), credentials, d.progress, report, () => cancelled)
        : await downloadDivelogs(calls, credentials, d.total, report, () => cancelled);
      // The credentials are no longer needed.
      d.password = '';
      if (read) onread(read);
    } catch (e) {
      const code = errorCode(e);
      // Part of the dives came in and the connection was lost: the screen stops, the dives received are kept and
      // the password stays in memory for « Reprendre ».
      if (failureKind(code, d.progress.done) === 'interrupted') {
        d.interrupted = true;
        return;
      }
      d.password = '';
      d.error = code === 'NO_DIVES' ? t('importProgress.readFailed') : t('importProgress.downloadFailed');
      await discardParts(calls, d.progress);
      if (!cancelled) goBack();
    }
  }

  /** « Annuler »: keeps nothing, the dives already received are deleted. */
  function cancel() {
    cancelled = true;
    d.password = '';
    void discardParts(calls, d.progress);
    goBack();
  }

  /** « Reprendre »: only the dives still missing are downloaded. */
  function resume() {
    void run();
  }

  onMount(() => {
    // The step this instance was made for: while the column slides, the leaving step is drawn with the new `step`
    // (FirstLaunchSteps.svelte, {#key step}), and its end must not stop the download the new step runs.
    const shown = step;
    if (shown === 'importProgress' && !d.interrupted) void run();
    return () => {
      // The form is left for anything but the progress screen: the password is forgotten.
      if (shown === 'importDivelogs' && flow.stack[flow.stack.length - 1] !== 'importProgress') d.password = '';
      // Left in any way: the password never outlives the screen.
      if (shown === 'importProgress') {
        cancelled = cancelled || d.phase !== 'read';
        d.password = '';
        if (d.phase !== 'read') void discardParts(calls, d.progress);
      }
    };
  });
</script>

{#if step === 'importDivelogs'}
  <ReleaseField class="bc-first-launch-divelogs--user" label={t('welcomeSteps.divelogsUser')} inset bind:value={d.user} disabled={busy} autocomplete="username" />
  <ReleaseField label={t('welcomeSteps.divelogsPassword')} inset bind:value={d.password} type="password" disabled={busy} autocomplete="current-password" error={d.error} help={t('welcomeSteps.credentialsNote')} />
  <button type="button" class="bc-first-launch-divelogs--action" disabled={!ready} aria-busy={busy} onclick={submit}>{t('welcomeSteps.importAction')}</button>
{:else}
  <div class="bc-first-launch-divelogs--paper">
    <div class="bc-first-launch-divelogs--step">
      <span class="bc-first-launch-divelogs--mark bc-first-launch-divelogs--done"><Icon name="check" size={16} weight={2.6} /></span>
      <span class="bc-first-launch-divelogs--text">
        <span class="bc-first-launch-divelogs--name">{t('welcomeSteps.progressConnect')}</span>
        <span class="bc-first-launch-divelogs--detail">{t('welcomeSteps.progressAccount', { user: account })}</span>
      </span>
    </div>
    {#if d.interrupted}
      <!-- A lost connection with part of the dives kept (mock-up …-importer-divelogs-interrompu-paysage). -->
      <div class="bc-first-launch-divelogs--step" role="alert">
        <span class="bc-first-launch-divelogs--mark bc-first-launch-divelogs--failed"><span class="bc-first-launch-divelogs--bang" aria-hidden="true">!</span></span>
        <span class="bc-first-launch-divelogs--text">
          <span class="bc-first-launch-divelogs--name bc-first-launch-divelogs--name-failed">{t('welcomeSteps.interrupted')}</span>
          <span class="bc-first-launch-divelogs--detail">{t('welcomeSteps.interruptedDetail', { done: d.done, total: d.total })}</span>
        </span>
      </div>
    {:else}
      <div class="bc-first-launch-divelogs--step">
        <span class="bc-first-launch-divelogs--mark" class:bc-first-launch-divelogs--done={d.phase === 'read'} class:bc-first-launch-divelogs--current={d.phase === 'download'}>
          {#if d.phase === 'read'}<Icon name="check" size={16} weight={2.6} />{:else}<span class="bc-first-launch-divelogs--dot"></span>{/if}
        </span>
        <span class="bc-first-launch-divelogs--text">
          <span class="bc-first-launch-divelogs--name" class:bc-first-launch-divelogs--name-current={d.phase === 'download'}>{t('welcomeSteps.progressDownload')}</span>
          {#if d.phase === 'read'}
            <!-- Read (mock-up …-importer-divelogs-lecture): the number of dives downloaded, no bar. -->
            <span class="bc-first-launch-divelogs--detail">{t('welcomeSteps.progressDives', { n: d.done })}</span>
          {:else}
            <span class="bc-first-launch-divelogs--detail"><ProgressLine done={d.done} total={d.total} count={t('welcomeSteps.progressCount', { done: d.done, total: d.total })} /></span>
          {/if}
        </span>
      </div>
      {#if d.phase !== 'read'}
        <div class="bc-first-launch-divelogs--bar">
          <LinearWavyProgress value={d.total ? d.done / d.total : 0} label={t('welcomeSteps.progressDownload')} />
        </div>
      {/if}
    {/if}
    <div class="bc-first-launch-divelogs--step">
      <span class="bc-first-launch-divelogs--mark" class:bc-first-launch-divelogs--current={d.phase === 'read'}>
        {#if d.phase === 'read'}<span class="bc-first-launch-divelogs--dot"></span>{/if}
      </span>
      <span class="bc-first-launch-divelogs--text">
        <span class="bc-first-launch-divelogs--name" class:bc-first-launch-divelogs--name-current={d.phase === 'read'} class:bc-first-launch-divelogs--waiting={d.phase !== 'read'}>{t('welcomeSteps.progressRead')}</span>
      </span>
    </div>
    {#if d.phase === 'read' && !d.interrupted}
      <!-- The files of the download read one after the other (and, into the open logbook, imported): a determinate bar. -->
      <div class="bc-first-launch-divelogs--bar">
        <LinearWavyProgress value={d.read} label={t('welcomeSteps.progressRead')} />
      </div>
    {/if}
  </div>
  {#if d.interrupted}
    <p class="bc-first-launch-divelogs--help">{t('welcomeSteps.interruptedHelp', { n: d.done })}</p>
    <div class="bc-first-launch-divelogs--buttons">
      <button type="button" class="bc-first-launch-divelogs--cancel" onclick={cancel}>{t('welcomeSteps.cancel')}</button>
      <button type="button" class="bc-first-launch-divelogs--action bc-first-launch-divelogs--resume" onclick={resume}>{t('welcomeSteps.resume')}</button>
    </div>
  {:else}
    <!-- Into the open logbook (the empty logbook's « Télécharger depuis divelogs.de »), no « Nouveau carnet » follows: the desktop's text. -->
    <p class="bc-first-launch-divelogs--help">{t(desktopApp || flow.intoOpen ? 'welcomeSteps.progressHelpDesktop' : 'welcomeSteps.progressHelp')}</p>
    <button type="button" class="bc-first-launch-divelogs--cancel" onclick={cancel}>{t('welcomeSteps.cancel')}</button>
  {/if}
{/if}

<style>
  @layer bc.components {
    .bc-first-launch-divelogs--action {
      width: auto;
      align-self: flex-end;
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

      /* Empty fields: the Material disabled button, greyed (task 2026-12-15-604, …-importer-divelogs). */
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
    }

    /* The mock-ups (…-importer-divelogs, phone, tablet and desktop) put 12 dp under the title before the first
       field: 26 dp instead of the field's 14 (task 2026-12-12-583). The iPhone list keeps its own spacing. */
    :global(.bc-release-field.bc-first-launch-divelogs--user:not(.bc-release-field--ios)) {
      margin-top: 26px;
    }

    .bc-first-launch-divelogs--paper {
      margin-top: 12px;
      padding: 20px 20px 22px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 20px;
      background: var(--bc-surface);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .bc-first-launch-divelogs--step {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }

    .bc-first-launch-divelogs--mark {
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

    .bc-first-launch-divelogs--failed {
      border: none;
      background: var(--bc-alarm);
    }

    .bc-first-launch-divelogs--bang {
      font-size: 15px;
      line-height: 16px;
      font-weight: 700;
    }

    .bc-first-launch-divelogs--done {
      border: none;
      background: var(--bc-release-ok);
    }

    .bc-first-launch-divelogs--current {
      border: 3px solid var(--bc-release-row-main);
    }

    .bc-first-launch-divelogs--dot {
      width: 10px;
      height: 10px;
      border-radius: 5px;
      background: var(--bc-release-row-main);
    }

    .bc-first-launch-divelogs--text {
      display: flex;
      flex: 1;
      min-width: 0;
      flex-direction: column;
      gap: 2px;
      padding-top: 4px;
    }

    .bc-first-launch-divelogs--name {
      font-size: 16px;
      line-height: 21px;
      font-weight: 500;
    }

    .bc-first-launch-divelogs--name-current {
      font-weight: 600;
    }

    .bc-first-launch-divelogs--name-failed {
      font-weight: 600;
      color: var(--bc-alarm);
    }

    .bc-first-launch-divelogs--waiting {
      color: var(--bc-text-2);
    }

    .bc-first-launch-divelogs--detail {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    /* Inside the card at any width (task 2026-11-16-230): the bar is as wide as the text beside it, never wider. */
    .bc-first-launch-divelogs--bar {
      min-width: 0;
      max-width: calc(100% - 42px);
      overflow: hidden;
      margin: -4px 0 2px 42px;
      --bc-linear-wavy-progress-active: var(--bc-release-row-main);
      --bc-linear-wavy-progress-track: var(--bc-release-track);
    }

    .bc-first-launch-divelogs--help {
      margin: 14px 0 22px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-first-launch-divelogs--buttons {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }

    .bc-first-launch-divelogs--resume {
      margin-top: 0;
    }

    .bc-first-launch-divelogs--cancel {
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
      transition: background-color 0.15s;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }
    }

    /* Phone (task 2026-11-16-227): the buttons alone take the width of the column; side by side they keep their size. */
    @media (max-width: 767.98px) {
      .bc-first-launch-divelogs--action,
      .bc-first-launch-divelogs--cancel {
        align-self: stretch;
      }

      .bc-first-launch-divelogs--buttons {
        .bc-first-launch-divelogs--action,
        .bc-first-launch-divelogs--cancel {
          align-self: auto;
        }
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-first-launch-divelogs--action,
      .bc-first-launch-divelogs--cancel {
        transition: none;
      }
    }
  }
</style>
