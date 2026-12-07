<script>
  // @ts-check
  // <SyncStatus> (spec, section 4, "EtatSynchro"): one line under the Logbook
  // title, never a window. An icon always goes with the color.
  import Icon from './Icon.svelte';
  import { logbook, syncFlavour, autoSyncing } from '../lib/logbook.svelte.js';
  import { t } from '../lib/i18n.js';
  import { formatShortAgo, formatTimeOfDay } from '../lib/format.js';
  import { useClock } from '../lib/clock.svelte.js';
  import { chooseAgain, choiceWaiting, joinWaiting, openJoin } from '../lib/account-sync-flows.svelte.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import { navigation, closeSidebar } from '../lib/navigation.svelte.js';

  /**
   * @type {{
   *   sync: import('../lib/logbook.svelte.js').SyncState,
   *   live?: boolean,
   *   pending?: number,
   *   progress?: import('../lib/sync-progress.js').SyncProgress|null,
   *   steady?: boolean,
   *   detail?: boolean|'inline',
   * }}
   * `live`: announced when it changes; false for the copy in the side menu.
   * `pending`: changes not sent, for the offline state.
   * `progress`: while syncing, the stage and a determinate bar (to-do #12),
   * in the bottom padding: the line keeps its height (to-do #2).
   * `steady`: room for two lines of text, whatever the state says, so that
   * what is under it never moves (narrow side menu).
   * `detail`: the account sheets (task 2026-11-23-356, part 2): there is no « Synchroniser » button, sync is automatic, so a
   * second line says so (« Automatique, dès qu’une modification est faite », or what happens to the waiting changes);
   * `'inline'` puts it on one line (« Synchronisé il y a 2 min, automatiquement », the tablet sheet's third line).
   * While « Jumeler cet appareil » waits for the diver (Christian's decision of 1 December 2026), the account sheets' line says
   * so (« En attente : jumeler cet appareil ») and a touch opens the join again; the dialog opens by itself only once.
   * While « Données d’un autre compte » waits for the diver (task 2026-12-06-520), the line reads « Synchronisation en pause » with
   * « Choisir », which reopens the dialog (compte-autre-choix-attente-*).
   */
  let { sync, live = true, pending = 0, progress = null, steady = false, detail = false } = $props();

  // « il y a N min » moves on while it is shown (lib/clock.svelte.js).
  const clock = useClock();

  const showProgress =$derived(sync === 'syncing' && !!progress);
  const percent = $derived(progress ? Math.round(progress.fraction * 100) : 0);

  /** @type {Record<string, {icon: 'check'|'offline'|'device'|'sync'|'cloud', text: string, pending: boolean}>} */
  const states = $derived({
    syncing: { icon: 'sync', text: t(`sync.syncing${syncFlavour()}`), pending: false },
    // With a known last sync: "Synchronisé il y a 2 min", as the side menu's mock-up says.
    cloud: {
      icon: logbook.lastSync ? 'cloud' : 'check',
      text: logbook.lastSync ? t('sync.syncedAgo', { ago: formatShortAgo(logbook.lastSync, clock.now) }) : t(`sync.cloud${syncFlavour()}`),
      pending: false,
    },
    offline: {
      icon: 'offline',
      text: pending ? t('sync.offlinePending', { n: pending }) : t('sync.offline'),
      pending: true,
    },
    local: { icon: 'device', text: t('sync.local'), pending: false },
  });
  // Changes wait: offline, or on a metered connection with « Seulement sur Wi-Fi ou câble ».
  const waiting = $derived(detail && !!logbook.email && pending > 0 && sync !== 'syncing' && (sync === 'offline' || !autoSyncing()));
  const base = $derived(states[sync]);
  const state = $derived.by(() => {
    if (waiting) return { icon: /** @type {const} */ ('offline'), text: t('nav.pendingChanges', { n: pending }), pending: true };
    // « Synchronisé il y a 2 min » only (task 2026-11-28-427): the sync mode is in the sync settings, not repeated here.
    if (detail === 'inline' && sync === 'cloud' && logbook.lastSync) {
      return { ...base, text: t('sync.syncedAgo', { ago: formatShortAgo(logbook.lastSync, clock.now) }) };
    }
    return base;
  });
  // The account's data waits for the join: on the account sheets only, never while a sync runs.
  const join = $derived(!!detail && sync !== 'syncing' && joinWaiting());
  // The account's data wait for the diver's choice between two accounts: on the account sheets only, whatever the logbook does.
  const paused = $derived(!!detail && choiceWaiting());
  // The look of the paused line (compte-autre-choix-attente-*): a plain row on the phones and the iPad, a tinted box on the
  // Android tablet, a tinted band on the desktop.
  const pausedLook = $derived(desktopApp ? 'band' : !ios && !layout.phone ? 'box' : 'row');
  /** « Choisir »: the sheet closes, the dialog opens again. */
  function choose() {
    navigation.accountOpen = false;
    closeSidebar();
    chooseAgain();
  }
  /** The sheet closes, the join's dialog opens in its place. */
  function pair() {
    navigation.accountOpen = false;
    closeSidebar();
    void openJoin();
  }
  /** The second line of the account sheets: the changes that wait, else the time of the last check of the server. */
  const second = $derived.by(() => {
    if (!detail || sync === 'syncing' || join || paused) return '';
    if (waiting) return detail === true ? t('sync.autoWaiting') : '';
    return sync === 'cloud' && logbook.lastCheck ? t('sync.lastCheck', { time: formatTimeOfDay(logbook.lastCheck) }) : '';
  });
</script>

<div class="bc-sync-status" class:bc-sync-status--pending={state.pending || join} class:bc-sync-status--steady={steady} class:bc-sync-status--paused-host={paused} role={live ? 'status' : undefined}>
  {#if paused}
    <div class="bc-sync-status--paused bc-sync-status--paused-{pausedLook}">
      <svg class="bc-sync-status--paused-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z" /></svg>
      <span class="bc-sync-status--paused-texts">
        <span class="bc-sync-status--paused-title">{t('accountSync.different.paused')}</span>
        <span class="bc-sync-status--paused-text">{t('accountSync.different.pausedText')}</span>
      </span>
      <button type="button" class="bc-sync-status--choose" data-action="choose" onclick={choose}>{t('accountSync.different.choose')}</button>
    </div>
  {:else if join}
    <button type="button" class="bc-sync-status--line bc-sync-status--join" onclick={pair}>
      <Icon name="link" size={18} />
      <span>{t('accountSync.join.waiting')}</span>
      <Icon name="chevron" size={18} />
    </button>
  {:else}
  <div class="bc-sync-status--line">
    <Icon name={state.icon} size={18} />
    <!-- The stage is announced, not each percent: the bar carries the value. -->
    <span>{showProgress && progress ? t(`sync.stages.${progress.stage}${progress.stage === 'connect' ? syncFlavour() : ''}`) : state.text}</span>
    {#if showProgress}<span class="bc-sync-status--percent bc-value" aria-hidden="true">{percent}&nbsp;%</span>{/if}
  </div>
  {/if}
  {#if second}<div class="bc-sync-status--second">{second}</div>{/if}
  {#if showProgress}
    <!-- MD3 linear progress indicator, determinate: 4 dp, rounded. -->
    <div class="bc-sync-status--bar" role="progressbar" aria-label={t('sync.syncing')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}>
      <div class="bc-sync-status--fill" style:width="{percent}%"></div>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-sync-status {
      position: relative;
      padding: 8px 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--f7-md-on-surface-variant, var(--f7-list-item-text-text-color));

      :global(.ios) & {
        font-size: 13px;
        color: var(--f7-list-item-text-text-color);
      }

      &.bc-sync-status--pending {
        color: var(--bc-tertiary);
      }
    }

    .bc-sync-status--line {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* Two lines of text in any state: nothing under it moves. */
    .bc-sync-status--steady .bc-sync-status--line {
      min-height: 40px;
    }

    /* Under the state, indented past its icon (18 dp + 8 dp gap), in the secondary text colour. */
    .bc-sync-status--second {
      padding-left: 26px;
      font-size: 13px;
      line-height: 18px;
      color: var(--f7-list-item-text-text-color, var(--f7-md-on-surface-variant));
    }

    /* « En attente : jumeler cet appareil »: the whole line is the button, the chevron at its end. */
    .bc-sync-status--join {
      width: 100%;
      margin: 0;
      padding: 0;
      border: none;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;

      & > span {
        flex: 1;
      }

      &:focus-visible {
        outline: 2px solid var(--bc-secondary);
        outline-offset: 2px;
        border-radius: 4px;
      }
    }

    /* « Synchronisation en pause » (compte-autre-choix-attente-*): the cloud in the tertiary colour, the title in the pending colour,
       « Choisir » filled on Android and the desktop, a plain link on iOS. */
    .bc-sync-status--paused-host {
      padding: 0;
    }

    .bc-sync-status--paused {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
    }

    .bc-sync-status--paused-box {
      margin: 0 12px 12px;
      padding: 12px;
      border-radius: 16px;
      background: var(--bc-pending-container);
    }

    .bc-sync-status--paused-band {
      min-height: 56px;
      box-sizing: border-box;
      gap: 10px;
      padding: 10px 12px 10px 16px;
      background: var(--bc-pending-container);
    }

    .bc-sync-status--paused-icon {
      flex: none;
      fill: none;
      stroke: var(--bc-tertiary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-sync-status--paused-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-sync-status--paused-title {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-pending);
    }

    .bc-sync-status--paused-text {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-sync-status--choose {
      flex: none;
      width: auto;
      display: inline-flex;
      align-items: center;
      height: 36px;
      margin: 0;
      padding: 0 16px;
      border: none;
      border-radius: 18px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-secondary);
        outline-offset: 2px;
      }
    }

    .bc-sync-status--paused-band .bc-sync-status--choose {
      height: 32px;
      border-radius: 16px;
    }

    :global(.ios) .bc-sync-status--paused {
      padding: 11px 16px;
    }

    :global(.ios) .bc-sync-status--paused-title {
      font-size: 15px;
      line-height: 20px;
    }

    :global(.ios) .bc-sync-status--paused-text {
      font-size: 13px;
      line-height: 16px;
      color: var(--bc-ios-secondary-label);
    }

    :global(.ios) .bc-sync-status--choose {
      height: auto;
      padding: 0;
      border-radius: 0;
      background: none;
      color: var(--bc-secondary);
      font-size: 17px;
      font-weight: 400;
    }

    .bc-sync-status--percent {
      margin-left: auto;
    }

    /* In the bottom padding, under the text: the line keeps its height. */
    .bc-sync-status--bar {
      position: absolute;
      left: 16px;
      right: 16px;
      bottom: 2px;
      height: 4px;
      border-radius: 2px;
      /* The progress colours of every linear indicator, never black (task 2026-11-14-130). */
      background: var(--bc-progress-track);
      overflow: hidden;
    }

    .bc-sync-status--fill {
      height: 100%;
      border-radius: 2px;
      background: var(--bc-progress-active);
      transition: width 200ms linear;
    }
  }
</style>
