<script>
  // @ts-check
  // <SyncStatus> (spec, section 4, "EtatSynchro"): one line under the Logbook
  // title, never a window. An icon always goes with the color.
  import Icon from './Icon.svelte';
  import { logbook, syncFlavour, autoSyncing } from '../lib/logbook.svelte.js';
  import { t } from '../lib/i18n.js';
  import { formatShortAgo, formatTimeOfDay } from '../lib/format.js';
  import { useClock } from '../lib/clock.svelte.js';
  import { joinWaiting, openJoin } from '../lib/account-sync-flows.svelte.js';
  import { navigation, closeSidebar } from '../lib/navigation.svelte.js';

  /**
   * @type {{
   *   sync: import('../lib/logbook.svelte.js').SyncState,
   *   live?: boolean,
   *   pending?: number,
   *   progress?: import('../lib/sync-progress.js').SyncProgress|null,
   *   steady?: boolean,
   *   detail?: boolean|'inline'|'row',
   * }}
   * `live`: announced when it changes; false for the copy in the side menu.
   * `pending`: changes not sent, for the offline state.
   * `progress`: while syncing, the stage and a determinate bar (to-do #12),
   * in the bottom padding: the line keeps its height (to-do #2).
   * `steady`: room for two lines of text, whatever the state says, so that
   * what is under it never moves (narrow side menu).
   * `detail`: the account sheets (task 2026-11-23-356, part 2): there is no « Synchroniser » button, sync is automatic, so a
   * second line says so (« Automatique, dès qu’une modification est faite », or what happens to the waiting changes);
   * `'inline'` puts it on one line (« Synchronisé il y a 2 min », the tablet sheet's third line).
   * `'row'`: the iPhone account sheet (ios-compte-abonne.dc.html, approved by Christian on 5 December 2026): a 22 pt icon
   * beside two lines, « Il y a 2 min » and « Automatique, dès qu’une modification est faite » (or what happens to the waiting
   * changes).
   * While « Jumeler cet appareil » waits for the diver (Christian's decision of 1 December 2026), the account sheets' line says
   * so (« En attente : jumeler cet appareil ») and a touch opens the join again; the dialog opens by itself only once.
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
  const row = $derived(detail === 'row');
  const state = $derived.by(() => {
    if (waiting) return { icon: /** @type {const} */ ('offline'), text: t('nav.pendingChanges', { n: pending }), pending: true };
    // « Synchronisé il y a 2 min » only (task 2026-11-28-427): the sync mode is in the sync settings, not repeated here.
    if (detail === 'inline' && sync === 'cloud' && logbook.lastSync) {
      return { ...base, text: t('sync.syncedAgo', { ago: formatShortAgo(logbook.lastSync, clock.now) }) };
    }
    // The iPhone sheet: « Il y a 2 min » under the sync arrows.
    if (row && sync === 'cloud' && logbook.lastSync) {
      const ago = formatShortAgo(logbook.lastSync, clock.now);
      return { ...base, icon: /** @type {const} */ ('sync'), text: ago.charAt(0).toLocaleUpperCase() + ago.slice(1) };
    }
    return base;
  });
  // The account's data waits for the join: on the account sheets only, never while a sync runs.
  const join = $derived(!!detail && sync !== 'syncing' && joinWaiting());
  /** The sheet closes, the join's dialog opens in its place. */
  function pair() {
    navigation.accountOpen = false;
    closeSidebar();
    void openJoin();
  }
  /** The second line of the account sheets: the changes that wait, else the time of the last check of the server. */
  const second = $derived.by(() => {
    if (!detail || sync === 'syncing' || join) return '';
    if (waiting) return detail === true || row ? t('sync.autoWaiting') : '';
    if (row) return sync === 'cloud' ? t('sync.autoLine') : '';
    return sync === 'cloud' && logbook.lastCheck ? t('sync.lastCheck', { time: formatTimeOfDay(logbook.lastCheck) }) : '';
  });
</script>

<div class="bc-sync-status" class:bc-sync-status--pending={state.pending || join} class:bc-sync-status--steady={steady} role={live ? 'status' : undefined}>
  {#if join}
    <button type="button" class="bc-sync-status--line bc-sync-status--join" onclick={pair}>
      <Icon name="link" size={18} />
      <span>{t('accountSync.join.waiting')}</span>
      <Icon name="chevron" size={18} />
    </button>
  {:else if row}
  <div class="bc-sync-status--row">
    <Icon name={state.icon} size={22} />
    <span class="bc-sync-status--texts">
      <span>{showProgress && progress ? t(`sync.stages.${progress.stage}${progress.stage === 'connect' ? syncFlavour() : ''}`) : state.text}</span>
      {#if second}<span class="bc-sync-status--second">{second}</span>{/if}
    </span>
  </div>
  {:else}
  <div class="bc-sync-status--line">
    <Icon name={state.icon} size={18} />
    <!-- The stage is announced, not each percent: the bar carries the value. -->
    <span>{showProgress && progress ? t(`sync.stages.${progress.stage}${progress.stage === 'connect' ? syncFlavour() : ''}`) : state.text}</span>
    {#if showProgress}<span class="bc-sync-status--percent bc-value" aria-hidden="true">{percent}&nbsp;%</span>{/if}
  </div>
  {/if}
  {#if second && !row}<div class="bc-sync-status--second">{second}</div>{/if}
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

    /* The iPhone sheet's row: the icon in the accent colour, centred beside the two lines. */
    .bc-sync-status--row {
      display: flex;
      align-items: center;
      gap: 12px;

      & > :global(.bc-icon) {
        flex: none;
        color: var(--bc-secondary);
      }

      .bc-sync-status--second {
        padding-left: 0;
        line-height: 16px;
      }
    }

    .bc-sync-status--pending .bc-sync-status--row > :global(.bc-icon) {
      color: inherit;
    }

    .bc-sync-status--texts {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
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
