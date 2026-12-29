<script>
  // @ts-check
  // A `.benthic` file opened from the system (inbox task 2026-12-11-572; docs/mockups/*ouvrir-benthic*): « Importer un fichier
  // Benthic » with the file card, « Ce que le fichier contient » and « Que voulez-vous faire ? » (two rows, a check on the selected
  // one, never radio circles: « Ajouter à « … » » and « Remplacer « … » », red with a trash icon, greyed for the Benthic+ logbook and
  // a Subsurface cloud or git one); then the confirmation of the choice (`*-ajouter`, `*-remplacer`), the progress (`*-progres`)
  // and, for a file that cannot be read, the error (`*-erreur`). One dive shared as a file gets « Ajouter cette plongée ? »
  // (`*-plongee`). Four containers, as the mock-ups draw them: Android phone, a modal bottom sheet; Android tablet and desktop, a
  // centred Material dialog of 560 dp; iPhone, a sheet with its bar (Annuler, the title, Continuer); iPad, a form sheet of 540 pt
  // with the same bar. On iPhone and iPad the replace confirmation and the error are the system's alerts (lib/benthic-open.svelte.js).
  // The state and the actions are lib/benthic-open.svelte.js; the progress reads the run (lib/benthic-import.svelte.js).
  import { ios, layout } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { formatDepth, formatMinutes, formatNumber, formatWeekdayDate } from '../lib/format.js';
  import { contentsRows, exportDay, sizeText } from '../lib/benthic-import-text.js';
  import { addRows, hasBenthicData, openSteps } from '../lib/benthic-open.js';
  import { benthicRun } from '../lib/benthic-import.svelte.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { desktopApp } from '../lib/layout.svelte.js';
  import { importProgress, importState } from '../lib/import-progress.svelte.js';
  import { fileCardDetail, fileStepViews } from '../lib/file-import-steps.js';
  import { getLogbookName } from '../lib/settings.svelte.js';
  import {
    openDialog,
    choose,
    cancelOpen,
    backToChoice,
    continueOpen,
    confirmAdd,
    confirmReplace,
    confirmText,
    exportFirst,
    addDive,
    chooseOtherFile,
    errorTextKey,
    openBenthicFromFile,
  } from '../lib/benthic-open.svelte.js';

  const look = $derived(ios ? (layout.phone ? 'sheet' : 'form') : layout.phone ? 'bottom' : 'md');
  const id = `bc-open-benthic-${Math.random().toString(36).slice(2, 9)}`;
  /** @param {number} n */
  /** A count, or a size with its one decimal (« 1,2 Go »). @param {number} n */
  const format = (n) => formatNumber(n, Number.isInteger(n) ? 0 : 1);

  // The import of a dive file on an iPhone or an iPad (task 2026-12-16-609, ios-importer-fichier-progres,
  // tablette-importer-fichier-progres): this sheet's progress step, with the file's card and its steps (lib/file-import-steps.js);
  // « Annuler » stops the import and nothing is added. Android and the desktop draw BenthicImportOverlay.svelte.
  const fileRun = $derived(ios && !!importState.file && importState.active && importState.visible && !benthicRun.active && !openDialog.open);
  /** @param {number} bytes */
  const bytes = (bytes) => sizeText(bytes, t, format);
  const fileSteps = $derived(fileRun ? fileStepViews(importState, t, (n) => formatNumber(n), bytes) : []);
  const step = $derived(fileRun ? 'progress' : openDialog.step);
  const counts = $derived(openDialog.counts);
  const name = $derived(fileRun ? getLogbookName() || t('welcomeSteps.defaultName') : openDialog.logbookName);
  const rows = $derived(counts ? contentsRows(counts, t, format) : []);
  const added = $derived(counts ? addRows(counts, openDialog.plus, t, format) : []);
  const steps = $derived(
    counts
      ? openSteps(benthicRun.phase, { dives: counts.dives > 0, data: benthicRun.withData && hasBenthicData(counts), media: benthicRun.withMedia && counts.media > 0 })
      : [],
  );
  /** The iOS confirmation is the system's alert: the sheet steps aside meanwhile. */
  const shown = $derived(fileRun || (openDialog.open && !(ios && step === 'confirm') && !(ios && step === 'error')));
  /** « Annuler » of the progress: the dive file's import, else the .benthic run (lib/benthic-open.svelte.js). */
  const cancelProgress = () => (fileRun ? importProgress.cancel() : cancelOpen());
  const progressLocked = $derived(fileRun ? importState.cancelling || !importState.cancellable : benthicRun.cancelling || benthicRun.phase === 'write');

  const title = $derived.by(() => {
    if (step === 'add') return t('openBenthic.add', { logbook: name });
    if (step === 'confirm') return t('openBenthic.replaceTitle', { logbook: name });
    if (step === 'progress') return t(ios ? 'openBenthic.progressTitleIos' : 'openBenthic.progressTitle');
    if (step === 'error') return t('openBenthic.errorTitle');
    if (step === 'dive') return t(ios ? 'openBenthic.diveTitleIos' : 'openBenthic.diveTitle');
    return t(ios ? 'openBenthic.titleIos' : 'openBenthic.title');
  });
  const lead = $derived.by(() => {
    if (step === 'add') return t('openBenthic.addLead');
    if (fileRun) return t('openBenthic.progressAdd', { logbook: name });
    if (step === 'progress') return t(benthicRun.mode === 'replace' ? 'openBenthic.progressReplace' : 'openBenthic.progressAdd', { logbook: name });
    if (step === 'dive') return t(desktopApp ? 'openBenthic.diveLeadDesktop' : 'openBenthic.diveLead', { logbook: name });
    return '';
  });
  const cardDetail = $derived.by(() => {
    if (fileRun) return fileCardDetail(importState.file, t, bytes);
    if (step === 'dive') return t('openBenthic.diveCard');
    if (step === 'error') return t('openBenthic.errorCard', { size: sizeText(openDialog.fileSize, t, format) });
    return openDialog.exportedAt ? t('benthicImport.fileCardDetail', { date: exportDay(openDialog.exportedAt) }) : '';
  });

  /** The progress count of a step: dives done of the file's, bytes of the photos. @param {'verify'|'logbook'|'data'|'media'} key @param {string} state */
  function stepCount(key, state) {
    if (!counts) return '';
    if (key === 'logbook' && state === 'current') return t('benthicImport.progress.count', { done: format(Math.round(benthicRun.fraction * counts.dives)), total: format(counts.dives) });
    if (key === 'media') return sizeText(counts.mediaBytes, t, format);
    return '';
  }

  /** @param {'verify'|'logbook'|'data'|'media'} key */
  function stepTitle(key) {
    if (key === 'verify') return t('openBenthic.stepVerify');
    if (key === 'logbook') return t('openBenthic.stepDives');
    if (key === 'data') return t(benthicRun.mode === 'replace' ? 'openBenthic.stepDataReplace' : 'openBenthic.stepData');
    return t('openBenthic.stepMedia');
  }

  const diveLine = $derived.by(() => {
    const d = openDialog.dive;
    if (!d) return '';
    const site = d.site || openDialog.fileName.replace(/\.benthic$/i, '');
    return d.number ? t('openBenthic.diveNumber', { n: d.number, site }) : site;
  });
  const diveFigures = $derived.by(() => {
    const d = openDialog.dive;
    if (!d || d.maxDepthMm == null || d.durationS == null) return '';
    return t('openBenthic.diveFigures', { depth: formatDepth(d.maxDepthMm, logbook.prefs), time: formatMinutes(d.durationS) });
  });

  /** The scrim: closes like « Annuler », except while the import runs. */
  function scrim() {
    if (step !== 'progress' && !fileRun) cancelOpen();
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      back();
    };
    node.addEventListener('bc-cancel', cancel);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
        previous?.focus?.();
      },
    };
  }

  /** Back and Escape: one step back (a confirmation goes back to the choice), else closes. */
  function back() {
    if (fileRun) return void importProgress.cancel();
    if (step === 'add' || step === 'confirm') backToChoice();
    else cancelOpen();
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      back();
    }
  }

  // « Choisir un autre fichier »: the file input opens (it stays mounted when the dialog is closed).
  /** @type {HTMLInputElement|undefined} */
  let picker = $state();
  let seenRequests = 0;
  $effect(() => {
    const n = openDialog.pickRequests;
    if (n === seenRequests) return;
    seenRequests = n;
    picker?.click();
  });
  /** @param {Event} e */
  function picked(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    input.value = '';
    if (file) void openBenthicFromFile(file);
  }
</script>

{#snippet logo()}
  <svg class="bc-open-benthic--logo" width="36" height="36" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M5 13q3.5-3 7 0t7 0" /></svg>
{/snippet}

{#snippet icon(/** @type {string} */ kind, size = 20)}
  <svg class="bc-open-benthic--icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    {#if kind === 'dives'}<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" />
    {:else if kind === 'equipment'}<rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    {:else if kind === 'profile'}<circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
    {:else if kind === 'media'}<rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 8" />
    {:else if kind === 'add'}<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    {:else if kind === 'trash'}<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    {:else if kind === 'check'}<path d="M5 12l5 5 9-10" />
    {:else if kind === 'export'}<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    {:else if kind === 'lock'}<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
    {:else if kind === 'info'}<circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" />{/if}
  </svg>
{/snippet}

{#snippet fileCard()}
  <div class="bc-open-benthic--file">
    <span class="bc-open-benthic--file-logo">
      {#if fileRun}<svg class="bc-open-benthic--file-icon" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z M14 3v4h4" /></svg>{:else}{@render logo()}{/if}
    </span>
    <span class="bc-open-benthic--file-text">
      <span class="bc-open-benthic--file-name">{fileRun ? (importState.file?.name ?? '') : openDialog.fileName}</span>
      {#if cardDetail}<span class="bc-open-benthic--file-detail">{cardDetail}</span>{/if}
    </span>
  </div>
{/snippet}

{#snippet note(/** @type {string} */ text)}
  <div class="bc-open-benthic--note" role="note">
    <span class="bc-open-benthic--note-icon">{@render icon('info', 16)}</span>
    <span>{text}</span>
  </div>
{/snippet}

{#snippet button(/** @type {string} */ label, /** @type {() => void} */ onclick, kind = '', action = '')}
  <button type="button" class="bc-open-benthic--button" class:bc-open-benthic--filled={kind === 'filled' || kind === 'primary'} class:bc-open-benthic--primary={kind === 'primary'} class:bc-open-benthic--danger={kind === 'danger'} data-action={action} disabled={openDialog.exporting} {onclick}>{label}</button>
{/snippet}

{#snippet exportLink(/** @type {string} */ label = '')}
  <button type="button" class="bc-open-benthic--export" class:bc-open-benthic--export-desktop={desktopApp} data-action="export" disabled={openDialog.exporting} onclick={exportFirst}>
    <!-- The desktop's link has no icon (bureau-ouvrir-benthic-choix-remplacer). -->
    {#if !desktopApp}{@render icon('export', 18)}{/if}
    <span>{label ? label : layout.phone && !ios ? t('openBenthic.exportFirstShort') : t('openBenthic.exportFirst', { logbook: name })}</span>
  </button>
{/snippet}

<input bind:this={picker} class="bc-open-benthic--picker" type="file" accept=".benthic,application/vnd.benthic+zip,application/zip,application/octet-stream" tabindex="-1" aria-hidden="true" onchange={picked} />

{#if shown}
  <!-- `bc-md3-dialog`: Back and Escape reach it as any of Benthic's own dialogs (lib/back-button.js sends « bc-cancel »). -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="bc-md3-dialog bc-open-benthic bc-open-benthic--{look} modal-in" class:bc-open-benthic--ios={ios} use:portal onkeydown={keydown}>
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="bc-open-benthic--scrim" onclick={scrim}></div>
    <div class="bc-open-benthic--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" data-step={step}>
      {#if look === 'sheet' || look === 'bottom'}<div class="bc-open-benthic--grabber" aria-hidden="true"></div>{/if}
      {#if ios}
        <div class="bc-open-benthic--bar">
          {#if step === 'add'}
            <button type="button" class="bc-open-benthic--bar-button" data-action="back" onclick={backToChoice}>‹ {t('openBenthic.back')}</button>
          {:else}
            <button type="button" class="bc-open-benthic--bar-button" data-action="cancel" disabled={step === 'progress' && progressLocked} onclick={step === 'progress' ? cancelProgress : cancelOpen}>{t('dialog.cancel')}</button>
          {/if}
          <h2 {id} class="bc-open-benthic--bar-title">{title}</h2>
          {#if step === 'choice'}
            <button type="button" class="bc-open-benthic--bar-button bc-open-benthic--bar-strong" data-action="continue" onclick={continueOpen}>{t('openBenthic.continue')}</button>
          {:else if step === 'add'}
            <button type="button" class="bc-open-benthic--bar-button bc-open-benthic--bar-strong" data-action="add" onclick={confirmAdd}>{t('openBenthic.addActionIos')}</button>
          {:else if step === 'dive'}
            <button type="button" class="bc-open-benthic--bar-button bc-open-benthic--bar-strong" data-action="add" onclick={addDive}>{t('openBenthic.diveAction')}</button>
          {/if}
        </div>
      {:else}
        <h2 {id} class="bc-open-benthic--title">{title}</h2>
      {/if}

      <div class="bc-open-benthic--body" data-bc-scroll>
        {#if lead}<p class="bc-open-benthic--lead">{lead}</p>{:else}<div class="bc-open-benthic--gap"></div>{/if}

        {#if step === 'choice'}
          {@render fileCard()}
          <h3 class="bc-open-benthic--section">{t('benthicImport.contentsTitle')}</h3>
          <ul class="bc-open-benthic--list">
            {#each rows as row (row.key)}
              <li class="bc-open-benthic--row" data-row={row.key}>
                {@render icon(row.key)}
                <span class="bc-open-benthic--row-label">{row.title}</span>
                {#if row.value}<span class="bc-open-benthic--row-value">{row.value}</span>{/if}
              </li>
            {/each}
          </ul>
          {#if !openDialog.plus}{@render note(t('openBenthic.freeNote'))}{/if}
          <h3 class="bc-open-benthic--section">{t('openBenthic.question')}</h3>
          <div class="bc-open-benthic--choices" role="radiogroup" aria-label={t('openBenthic.choices')}>
            <button type="button" class="bc-open-benthic--choice bc-open-benthic--choice-add" role="radio" aria-checked={openDialog.choice === 'add'} data-choice="add" onclick={() => choose('add')}>
              <span class="bc-open-benthic--tile">{@render icon('add')}</span>
              <span class="bc-open-benthic--choice-text">
                <span class="bc-open-benthic--choice-title">{t('openBenthic.add', { logbook: name })}</span>
                <span class="bc-open-benthic--choice-line">{t('openBenthic.addText')}</span>
              </span>
              {#if openDialog.choice === 'add'}<span class="bc-open-benthic--check">{@render icon('check')}</span>{/if}
            </button>
            <div class="bc-open-benthic--choice-divider"></div>
            <button
              type="button"
              class="bc-open-benthic--choice bc-open-benthic--choice-replace"
              role="radio"
              aria-checked={openDialog.choice === 'replace'}
              aria-disabled={!openDialog.replaceAllowed}
              data-choice="replace"
              onclick={() => choose('replace')}
            >
              <span class="bc-open-benthic--tile">{@render icon('trash')}</span>
              <span class="bc-open-benthic--choice-text">
                <span class="bc-open-benthic--choice-title">{t('openBenthic.replace', { logbook: name })}</span>
                <span class="bc-open-benthic--choice-line">{t(openDialog.plus ? 'openBenthic.replaceText' : 'openBenthic.replaceTextFree')}</span>
                {#if openDialog.lockKey}
                  <span class="bc-open-benthic--lock">{@render icon('lock', 14)}{t(openDialog.lockKey)}</span>
                {/if}
              </span>
              {#if openDialog.choice === 'replace'}<span class="bc-open-benthic--check">{@render icon('check')}</span>{/if}
            </button>
          </div>
          {#if ios && openDialog.choice === 'replace'}{@render exportLink()}{/if}
        {:else if step === 'add'}
          {@render fileCard()}
          <h3 class="bc-open-benthic--section">{t('openBenthic.added')}</h3>
          <ul class="bc-open-benthic--list">
            {#each added as row (row.key)}
              <li class="bc-open-benthic--row bc-open-benthic--row-tall" data-row={row.key}>
                {@render icon(row.key)}
                <span class="bc-open-benthic--row-texts">
                  <span class="bc-open-benthic--row-label">{row.title}</span>
                  <span class="bc-open-benthic--row-text">{row.text}</span>
                </span>
              </li>
            {/each}
          </ul>
        {:else if step === 'confirm'}
          <p class="bc-open-benthic--text">{confirmText()}</p>
        {:else if fileRun}
          {@render fileCard()}
          <div class="bc-open-benthic--gap"></div>
          <ul class="bc-open-benthic--list" aria-label={t('fileImport.group')}>
            {#each fileSteps as s (s.key)}
              <li class="bc-open-benthic--row bc-open-benthic--row-tall bc-open-benthic--step" data-step={s.key} data-state={s.state}>
                {#if s.state === 'done'}<span class="bc-open-benthic--done">{@render icon('check')}</span>
                {:else if s.state === 'current'}<span class="bc-open-benthic--spinner" aria-hidden="true"></span>
                {:else}<span class="bc-open-benthic--waiting" aria-hidden="true"></span>{/if}
                <span class="bc-open-benthic--row-texts">
                  <span class="bc-open-benthic--step-line">
                    <span class="bc-open-benthic--row-label">{s.title}</span>
                    {#if s.state === 'current' && (s.line || s.detail)}<span class="bc-open-benthic--step-count">{s.line ? s.line.count : s.detail}</span>{/if}
                  </span>
                  {#if s.state === 'current' && !s.indeterminate}
                    <span class="bc-open-benthic--bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(s.fraction * 100)} aria-label={s.title}>
                      <span class="bc-open-benthic--bar-fill" style:width="{Math.round(s.fraction * 100)}%"></span>
                    </span>
                  {/if}
                </span>
              </li>
            {/each}
          </ul>
          <p class="bc-open-benthic--ios-note">{t('openBenthic.progressNote')}</p>
        {:else if step === 'progress'}
          {@render fileCard()}
          <div class="bc-open-benthic--gap"></div>
          <ul class="bc-open-benthic--list" aria-label={t('benthicImport.progress.group')}>
            {#each steps as s (s.key)}
              <li class="bc-open-benthic--row bc-open-benthic--row-tall bc-open-benthic--step" data-step={s.key} data-state={s.state}>
                {#if s.state === 'done'}<span class="bc-open-benthic--done">{@render icon('check')}</span>
                {:else if s.state === 'current'}<span class="bc-open-benthic--spinner" aria-hidden="true"></span>
                {:else}<span class="bc-open-benthic--waiting" aria-hidden="true"></span>{/if}
                <span class="bc-open-benthic--row-texts">
                  <span class="bc-open-benthic--step-line">
                    <span class="bc-open-benthic--row-label">{stepTitle(s.key)}</span>
                    {#if stepCount(s.key, s.state)}<span class="bc-open-benthic--step-count">{stepCount(s.key, s.state)}</span>{/if}
                  </span>
                  {#if s.state === 'current' && s.key !== 'verify'}
                    <span class="bc-open-benthic--bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(benthicRun.fraction * 100)} aria-label={stepTitle(s.key)}>
                      <span class="bc-open-benthic--bar-fill" style:width="{Math.round(benthicRun.fraction * 100)}%"></span>
                    </span>
                  {/if}
                </span>
              </li>
            {/each}
          </ul>
          {#if ios}<p class="bc-open-benthic--ios-note">{t('openBenthic.progressNote')}</p>{/if}
        {:else if step === 'error'}
          {@render fileCard()}
          <p class="bc-open-benthic--text bc-open-benthic--error-text">{t(errorTextKey(openDialog.error))}</p>
        {:else if step === 'dive'}
          {@render fileCard()}
          <h3 class="bc-open-benthic--section">{t('openBenthic.diveSection')}</h3>
          <ul class="bc-open-benthic--list">
            <li class="bc-open-benthic--row" data-row="dive">
              {@render icon('dives')}
              <span class="bc-open-benthic--row-label">{diveLine}</span>
              {#if openDialog.dive?.date}<span class="bc-open-benthic--row-value">{formatWeekdayDate(openDialog.dive.date)}</span>{/if}
            </li>
            {#if diveFigures}
              <li class="bc-open-benthic--row" data-row="figures">
                {@render icon('info')}
                <span class="bc-open-benthic--row-label">{diveFigures}</span>
              </li>
            {/if}
            {#if openDialog.diveGear}
              <li class="bc-open-benthic--row" data-row="gear">
                {@render icon('equipment')}
                <span class="bc-open-benthic--row-label">{t('openBenthic.diveGear')}</span>
                <span class="bc-open-benthic--row-value">{t('benthicImport.pieces', { n: openDialog.diveGear })}</span>
              </li>
            {/if}
            {#if openDialog.divePhotos}
              <li class="bc-open-benthic--row" data-row="photos">
                {@render icon('media')}
                <span class="bc-open-benthic--row-label">{t('openBenthic.divePhotos')}</span>
                <span class="bc-open-benthic--row-value">{format(openDialog.divePhotos)}</span>
              </li>
            {/if}
          </ul>
          {@render note(t('openBenthic.diveNote'))}
        {/if}
      </div>

      {#if !ios}
        <div class="bc-open-benthic--actions">
          {#if step === 'choice'}
            {#if openDialog.choice === 'replace'}{@render exportLink()}{/if}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('dialog.cancel'), cancelOpen, '', 'cancel')}
            {@render button(t('openBenthic.continue'), continueOpen, 'primary', 'continue')}
          {:else if step === 'add'}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('openBenthic.back'), backToChoice, '', 'back')}
            {@render button(t('openBenthic.addAction'), confirmAdd, 'filled', 'add')}
          {:else if step === 'confirm' && desktopApp}
            <!-- One row (bureau-carnet-remplacer-benthic): the export on the left, « Remplacer » the filled primary button. -->
            {@render exportLink(t('replace.exportFirst'))}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('dialog.cancel'), cancelOpen, '', 'cancel')}
            {@render button(t('openBenthic.replaceAction'), confirmReplace, 'primary', 'replace')}
          {:else if step === 'confirm'}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('openBenthic.back'), backToChoice, '', 'back')}
            {@render button(t('openBenthic.replaceAction'), confirmReplace, 'danger', 'replace')}
          {:else if step === 'progress'}
            <span class="bc-open-benthic--spring bc-open-benthic--progress-note">{t('openBenthic.progressNote')}</span>
            <button type="button" class="bc-open-benthic--button" data-action="cancel" disabled={benthicRun.cancelling || benthicRun.phase === 'write'} onclick={cancelOpen}>
              {t(benthicRun.cancelling ? 'benthicImport.progress.cancelling' : 'benthicImport.progress.cancel')}
            </button>
          {:else if step === 'error'}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('openBenthic.otherFile'), chooseOtherFile, '', 'other')}
            {@render button(t('dialog.ok'), cancelOpen, 'filled', 'ok')}
          {:else if step === 'dive'}
            <span class="bc-open-benthic--spring"></span>
            {@render button(t('dialog.cancel'), cancelOpen, '', 'cancel')}
            {@render button(t('openBenthic.diveAction'), addDive, 'filled', 'add')}
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-open-benthic--picker {
      position: fixed;
      width: 1px;
      height: 1px;
      opacity: 0;
      pointer-events: none;
      left: -10px;
      top: -10px;
    }

    .bc-open-benthic {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: inherit;
    }

    .bc-open-benthic--sheet,
    .bc-open-benthic--bottom {
      align-items: flex-end;
    }

    .bc-open-benthic--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-open-benthic--sheet .bc-open-benthic--scrim {
      background: var(--bc-other-data-ios-scrim);
    }

    .bc-open-benthic--form .bc-open-benthic--scrim {
      background: var(--bc-ios-alert-scrim);
    }

    .bc-open-benthic--surface {
      position: relative;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      outline: none;
      color: var(--bc-text);
      text-align: start;
      background: var(--bc-background);
    }

    .bc-open-benthic--body {
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    button {
      font: inherit;
      cursor: pointer;
    }

    button:disabled {
      cursor: default;
      opacity: 0.6;
    }

    .bc-open-benthic--icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-open-benthic--logo {
      flex: none;

      & circle {
        fill: var(--bc-open-benthic-logo);
      }

      & path {
        fill: none;
        stroke: var(--bc-on-open-benthic-logo);
        stroke-width: 2.2;
        stroke-linecap: round;
      }
    }

    .bc-open-benthic--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-open-benthic--lead {
      margin: 4px 0 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-open-benthic--gap {
      height: 16px;
    }

    /* The file card: the logo alone, no tile (task 2026-12-15-604, as BenthicFileCard), the name on one line, what the file is. */
    .bc-open-benthic--file {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-open-benthic-card);
    }

    .bc-open-benthic--file-logo {
      width: 36px;
      height: 36px;
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-open-benthic--file-icon {
      fill: none;
      stroke: var(--bc-secondary);
      stroke-width: 1.8;
      stroke-linejoin: round;
    }

    .bc-open-benthic--tile {
      width: 36px;
      height: 36px;
      flex: none;
      border-radius: 10px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-open-benthic--file-text,
    .bc-open-benthic--choice-text,
    .bc-open-benthic--row-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .bc-open-benthic--file-name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-open-benthic--file-detail,
    .bc-open-benthic--choice-line,
    .bc-open-benthic--row-text {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-open-benthic--section {
      margin: 16px 0 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    /* The lists: « Ce que le fichier contient », « Ce qui est ajouté », the progress, the dive. */
    .bc-open-benthic--list {
      margin: 0;
      padding: 0;
      list-style: none;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-open-benthic--row {
      min-height: 40px;
      box-sizing: border-box;
      padding: 6px 16px;
      display: flex;
      align-items: center;
      gap: 14px;
      color: var(--bc-text-2);
    }

    /* The line between two rows starts after the icon (50 px). */
    .bc-open-benthic--list > .bc-open-benthic--row + .bc-open-benthic--row {
      background-image: linear-gradient(var(--bc-open-benthic-divider), var(--bc-open-benthic-divider));
      background-size: calc(100% - 50px) 1px;
      background-position: 50px 0;
      background-repeat: no-repeat;
    }

    .bc-open-benthic--row-tall {
      padding: 10px 16px;
      align-items: flex-start;
    }

    .bc-open-benthic--row-label {
      flex: 1;
      min-width: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text);
    }

    .bc-open-benthic--row-texts {
      gap: 2px;
    }

    .bc-open-benthic--row-value {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      text-align: end;
      white-space: nowrap;
    }

    .bc-open-benthic--note {
      margin-top: 12px;
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--bc-open-benthic-card);
      display: flex;
      gap: 10px;
      align-items: flex-start;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-open-benthic-note-ink);
    }

    [data-step='dive'] .bc-open-benthic--note {
      margin-top: 16px;
    }

    .bc-open-benthic--note-icon {
      margin-top: 1px;
      display: flex;
    }

    /* « Que voulez-vous faire ? »: two rows, the selected one tinted with a check; never radio circles. */
    .bc-open-benthic--choices {
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-open-benthic--choice {
      width: 100%;
      min-height: 64px;
      box-sizing: border-box;
      margin: 0;
      padding: 10px 16px;
      border: none;
      background: transparent;
      display: flex;
      align-items: center;
      gap: 14px;
      text-align: start;
      color: var(--bc-text);

      &[aria-checked='true'] {
        background: var(--bc-secondary-container);
      }

      &[aria-disabled='true'] {
        cursor: default;
      }
    }

    .bc-open-benthic--choice-divider {
      height: 1px;
      margin-left: 66px;
      background: var(--bc-open-benthic-divider);
    }

    .bc-open-benthic--choice-title {
      font-size: 15px;
      line-height: 20px;
    }

    .bc-open-benthic--choice[aria-checked='false'] .bc-open-benthic--tile {
      background: var(--bc-open-benthic-tile-idle);
    }

    .bc-open-benthic--choice-add .bc-open-benthic--tile {
      color: var(--bc-dialog-link);
    }

    .bc-open-benthic--choice-add[aria-checked='false'] .bc-open-benthic--tile {
      color: var(--bc-text-2);
    }

    .bc-open-benthic--choice-replace {
      & .bc-open-benthic--tile {
        color: var(--bc-open-benthic-danger);
      }

      &[aria-checked='false'] .bc-open-benthic--tile {
        background: var(--bc-open-benthic-danger-tile);
      }

      & .bc-open-benthic--choice-title {
        color: var(--bc-open-benthic-danger);
      }

      &[aria-disabled='true'] .bc-open-benthic--tile {
        background: var(--bc-open-benthic-tile-idle);
        color: var(--bc-open-benthic-disabled);
      }

      &[aria-disabled='true'] .bc-open-benthic--choice-title,
      &[aria-disabled='true'] .bc-open-benthic--choice-line {
        color: var(--bc-open-benthic-disabled);
      }
    }

    .bc-open-benthic--lock {
      margin-top: 4px;
      display: flex;
      gap: 6px;
      align-items: center;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-open-benthic--check {
      display: flex;
      color: var(--bc-dialog-link);

      & .bc-open-benthic--icon {
        stroke-width: 2.4;
      }
    }

    .bc-open-benthic--text {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-open-benthic--error-text {
      margin-top: 16px;
    }

    /* The progress: a check for a step done, a spinner for the current one (with its bar), a ring for one waiting. */
    .bc-open-benthic--done {
      display: flex;
      color: var(--bc-open-benthic-done);

      & .bc-open-benthic--icon {
        stroke-width: 2.4;
      }
    }

    .bc-open-benthic--spinner,
    .bc-open-benthic--waiting {
      width: 20px;
      height: 20px;
      flex: none;
      box-sizing: border-box;
      border-radius: 10px;
    }

    .bc-open-benthic--spinner {
      border: 2.5px solid var(--bc-open-benthic-spin-track);
      border-top-color: var(--bc-open-benthic-filled);
      animation: bc-open-benthic-spin 900ms linear infinite;
    }

    .bc-open-benthic--waiting {
      border: 2px solid var(--bc-open-benthic-waiting);
    }

    [data-state='waiting'] .bc-open-benthic--row-label {
      color: var(--bc-open-benthic-waiting-text);
    }

    .bc-open-benthic--step-line {
      display: flex;
      gap: 8px;
    }

    .bc-open-benthic--step-count {
      font-size: 13px;
      line-height: 20px;
      color: var(--bc-text-2);
      white-space: nowrap;
    }

    .bc-open-benthic--bar-track {
      display: block;
      margin-top: 8px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-open-benthic-bar-track);
      overflow: hidden;
    }

    .bc-open-benthic--bar-fill {
      display: block;
      height: 100%;
      background: var(--bc-open-benthic-filled);
      transition: width 200ms linear;
    }

    /* The buttons at the bottom (Android, desktop): text buttons, the confirmation filled. */
    .bc-open-benthic--actions {
      margin-top: 20px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-open-benthic--spring {
      flex: 1;
    }

    .bc-open-benthic--progress-note {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-open-benthic--button {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: transparent;
      display: inline-flex;
      align-items: center;
      flex: none;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-dialog-link);
    }

    .bc-open-benthic--filled,
    .bc-open-benthic--danger {
      padding: 0 20px;
      color: var(--bc-on-open-benthic-filled);
      background: var(--bc-open-benthic-filled);
    }

    .bc-open-benthic--primary {
      padding: 0 24px;
    }

    .bc-open-benthic--danger {
      color: var(--bc-on-open-benthic-danger);
      background: var(--bc-open-benthic-danger);
    }

    .bc-open-benthic--export.bc-open-benthic--export-desktop {
      font-size: 14px;
    }

    .bc-open-benthic--export {
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: transparent;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex: none;
      font-size: 15px;
      font-weight: 600;
      color: var(--bc-dialog-link);
    }

    /* The desktop's confirmation (bureau-carnet-remplacer-benthic): the export's label lines up with the text above. */
    [data-step='confirm'] {
      & .bc-open-benthic--export-desktop {
        margin-left: -12px;
      }

      &:has(.bc-open-benthic--export-desktop) {
        & .bc-open-benthic--gap {
          height: 8px;
        }

        & .bc-open-benthic--actions {
          margin-top: 24px;
        }
      }
    }

    .bc-open-benthic:not(.bc-open-benthic--ios) {
      button:focus-visible {
        outline: 2px solid var(--bc-secondary);
        outline-offset: 2px;
      }

      @media (hover: hover) and (pointer: fine) {
        button:not(:disabled):not([aria-disabled='true']):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }

    /* --- Android phone: a modal bottom sheet (android-ouvrir-benthic-*). */
    .bc-open-benthic--bottom .bc-open-benthic--surface {
      width: 100%;
      max-height: calc(100% - 48px);
      border-radius: 28px 28px 0 0;
      padding: 0 16px calc(24px + var(--bc-safe-bottom, 0px));
      animation: bc-open-benthic-rise var(--bc-motion-spatial-default-ms) var(--bc-motion-spatial-default) backwards;
    }

    .bc-open-benthic--bottom .bc-open-benthic--grabber {
      flex: none;
      width: 32px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-other-data-grabber);
      opacity: 0.6;
      margin: 16px auto 12px;
    }

    .bc-open-benthic--bottom .bc-open-benthic--title {
      font-size: 22px;
      line-height: 28px;
      padding: 0 8px;
    }

    /* --- Android tablet and desktop: a centred Material dialog of 560 dp (android-tablette-*, bureau-ouvrir-benthic-*). */
    .bc-open-benthic--md .bc-open-benthic--surface {
      width: min(560px, calc(100% - 32px));
      max-height: calc(100% - 48px);
      padding: 24px;
      border-radius: 28px;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
      animation:
        bc-open-benthic-grow var(--bc-motion-spatial-fast-ms) var(--bc-motion-spatial-fast) backwards,
        bc-open-benthic-fade var(--bc-motion-effects-default-ms) var(--bc-motion-effects-default) backwards;
    }

    /* --- iPhone (a sheet with its bar) and iPad (a form sheet of 540 pt): ios-ouvrir-benthic-*, tablette-ouvrir-benthic-*. */
    .bc-open-benthic--ios .bc-open-benthic--surface {
      background: var(--bc-other-data-ios-sheet);
    }

    .bc-open-benthic--sheet .bc-open-benthic--surface {
      width: 100%;
      height: calc(100% - var(--f7-safe-area-top, 0px));
      border-radius: 12px 12px 0 0;
      padding-bottom: calc(16px + var(--bc-safe-bottom, 0px));
      animation: bc-open-benthic-rise 300ms cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    .bc-open-benthic--form .bc-open-benthic--surface {
      width: 540px;
      max-width: calc(100% - 32px);
      max-height: calc(100% - 48px);
      border-radius: 13px;
      padding-bottom: 16px;
      box-shadow: 0 10px 40px rgb(0 0 0 / 0.2);
      animation: bc-open-benthic-fade 200ms ease-out backwards;
    }

    .bc-open-benthic--sheet .bc-open-benthic--grabber {
      flex: none;
      width: 36px;
      height: 5px;
      border-radius: 3px;
      background: var(--bc-other-data-ios-grabber);
      margin: 5px auto 0;
    }

    .bc-open-benthic--bar {
      flex: none;
      position: relative;
      height: 52px;
      display: flex;
      align-items: center;
      padding: 0 16px;
    }

    .bc-open-benthic--bar-button {
      width: auto;
      position: relative;
      z-index: 1;
      border: none;
      background: none;
      padding: 0;
      font-size: 17px;
      line-height: 22px;
      color: var(--bc-secondary);

      &:last-child {
        margin-left: auto;
      }
    }

    .bc-open-benthic--bar-strong {
      font-weight: 600;
    }

    .bc-open-benthic--bar-title {
      position: absolute;
      left: 90px;
      right: 90px;
      margin: 0;
      text-align: center;
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-open-benthic--ios {
      .bc-open-benthic--body {
        padding: 0 16px;
      }

      .bc-open-benthic--gap:first-child {
        height: 4px;
      }

      .bc-open-benthic--lead {
        margin: 4px 16px 12px;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-ios-secondary-label);
      }

      .bc-open-benthic--file {
        border-radius: 10px;
        background: var(--bc-surface);
      }

      .bc-open-benthic--file-detail,
      .bc-open-benthic--choice-line,
      .bc-open-benthic--row-text,
      .bc-open-benthic--row-value,
      .bc-open-benthic--step-count,
      .bc-open-benthic--section {
        color: var(--bc-ios-secondary-label);
      }

      .bc-open-benthic--list,
      .bc-open-benthic--choices,
      .bc-open-benthic--note {
        border-radius: 10px;
      }

      .bc-open-benthic--export {
        height: auto;
        margin: 16px 16px 0;
        padding: 0;
        font-weight: 400;
        color: var(--bc-secondary);
      }

      .bc-open-benthic--ios-note {
        margin: 12px 16px 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-ios-secondary-label);
      }
    }

    @keyframes bc-open-benthic-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @keyframes bc-open-benthic-grow {
      from {
        transform: scale(0.9);
      }
    }

    @keyframes bc-open-benthic-fade {
      from {
        opacity: 0;
      }
    }

    @keyframes bc-open-benthic-rise {
      from {
        transform: translateY(100%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-open-benthic--surface,
      .bc-open-benthic--spinner {
        animation: none !important;
      }
    }
  }
</style>
