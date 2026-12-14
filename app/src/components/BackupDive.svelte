<script>
  // @ts-check
  // The versions of one dive (task 2026-11-19-290; sauvegarde-plongee-android, ios-sauvegarde-plongee): the dive chosen
  // (« Changer » goes back to the choice, BackupDivePick), the syncs that touched it with what each changed, and « Restaurer » on
  // each, which changes only that dive, as a new commit. Reached from « Une version d’une plongée » and from the dive's menu,
  // « Versions de cette plongée ».
  import { untrack } from 'svelte';
  import './backup.css';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import Icon from './Icon.svelte';
  import { ios } from '../lib/layout.svelte.js';
  import { backup, restoreOne, historyCore, freshenHistory } from '../lib/backup.svelte.js';
  import { doc } from '../lib/document-state.svelte.js';
  import { diveVersions, keyOfDate } from '../lib/backup-history.js';
  import { diveVersionLine, versionWhen, versionDay } from '../lib/backup-text.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { formatDate } from '../lib/format.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { t } from '../lib/i18n.js';

  /**
   * `startKey`: the dive to show, by its start time (`YYYY-MM-DD HH:MM:SS`). `onchange`: « Changer », back to the choice of a dive.
   * @type {{ startKey: string, onrestored?: () => void, onchange: () => void }}
   */
  let { startKey, onrestored, onchange } = $props();

  const key = $derived(startKey);
  /** @type {import('../lib/backup-history.js').DiveVersion[]|null} */
  let versions = $state(null);
  let failed = $state(false);
  /** The history is being read: the versions found so far are listed under a progress bar. */
  let reading = $state(false);

  const dive = $derived(logbook.dives.find((d) => keyOfDate(d.date) === key) ?? null);

  let run = 0;
  /** @param {string} wanted */
  async function read(wanted) {
    const mine = ++run;
    versions = null;
    failed = false;
    reading = !!wanted;
    if (!wanted) return;
    try {
      await freshenHistory();
      if (mine !== run) return;
      const all = await diveVersions(historyCore, wanted, { onfound: (v) => mine === run && (versions = v) });
      if (mine === run) versions = all;
    } catch (e) {
      console.error('Reading the versions of a dive', e);
      if (mine === run) failed = true;
    } finally {
      if (mine === run) reading = false;
    }
  }
  $effect(() => {
    const wanted = key;
    untrack(() => void read(wanted));
    return () => run++;
  });

  /** @param {import('benthic-core').Dive} d */
  function rowText(d) {
    const number = t('backup.version.number', { n: d.number });
    const date = formatDate(d.date);
    return d.site ? t('backup.dive.row', { number, site: d.site, date }) : t('backup.dive.rowNoSite', { number, date });
  }

  /** @param {import('../lib/backup-history.js').DiveVersion} v */
  async function restore(v) {
    if (!v.dir || backup.busy) return;
    const dir = v.dir;
    const day = versionDay(v.time);
    confirmAction({
      title: t('backup.dive.restore'),
      text: `${diveVersionLine(v)} (${versionWhen(v.time)}). ${t('backup.dive.note')}`,
      action: t('backup.dive.restore'),
      onConfirm: async () => {
        const ok = await restoreOne({ commit: v.id, dir, key, date: day });
        showSnackbar(t(ok ? 'backup.dive.restored' : 'backup.dive.restoreFailed'));
        if (ok) {
          onrestored?.();
          void read(key);
        }
      },
    });
  }
</script>

<div class="bc-backup bc-backup-dive">
    <h2 class="bc-backup--section">{t('backup.dive.pick')}</h2>
    <div class="bc-backup--dive-card">
      <span class="bc-backup--texts">
        <span class="bc-backup--row-title">{dive ? rowText(dive) : key}</span>
      </span>
      <button type="button" class="bc-backup--change" onclick={onchange}>{t('backup.dive.change')}{#if ios}<Icon name="chevron" size={14} />{/if}</button>
    </div>

    <h2 class="bc-backup--section">{t('backup.dive.versions')}</h2>
    {#if failed}
      <p class="bc-backup--error">{t('backup.versions.failed')}</p>
    {:else}
      {#if reading}
        <div class="bc-backup--progress" role="status">
          <span>{t('backup.versions.loading')}</span>
          <LinearWavyProgress indeterminate label="" />
        </div>
      {/if}
      {#if versions?.length}
      <div class="bc-backup--list" role="list">
        {#each versions as v (v.id)}
          <div class="bc-backup--row" role="listitem">
            <span class="bc-backup--texts">
              <span class="bc-backup--row-title">{versionWhen(v.time)}</span>
              <!-- The site as that version has it, above what the sync changed (Christian, 13 December 2026). -->
              {#if v.dir}<span class="bc-backup--row-site" class:bc-backup--row-site-none={!v.site}>{v.site || t('dive.siteNotSet')}</span>{/if}
              <span class="bc-backup--row-line">{diveVersionLine(v)}</span>
            </span>
            {#if v.current}
              <span class="bc-backup--chip">{t('backup.versions.current')}</span>
            {:else if v.dir}
              <button type="button" class="bc-backup--restore" disabled={backup.busy} onclick={() => restore(v)}>{t('backup.dive.restore')}</button>
            {/if}
          </div>
        {/each}
      </div>
      {:else if !reading}
        <p class="bc-backup--empty">{t('backup.dive.none')}</p>
      {/if}
    {/if}
    <p class="bc-backup--note">{t('backup.dive.note')}{#if !doc.on}{' '}{t('backup.media')}{/if}</p>
</div>
