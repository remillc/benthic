<script>
  // @ts-check
  // The dialogs of the logbook document of Benthic Desktop (task 2026-12-14-596; docs/mockups/bureau-enregistrer-*.dc.html), one at a time:
  // each answers the question lib/document-ui.svelte.js asked (`doc.dialog.done`), and the progress of a long save or opening. It also
  // gives that file the menu's commands and the moments the window's right or logbook becomes known. Mounted on the desktop only; for a
  // Benthic+ subscriber nothing here ever shows, but the move of a former document (DocumentTransfer.svelte).
  import { onMount, untrack } from 'svelte';
  import DocumentDialog from './DocumentDialog.svelte';
  import DocumentField from './DocumentField.svelte';
  import DocumentGit from './DocumentGit.svelte';
  import DocumentPlaces from './DocumentPlaces.svelte';
  import DocumentTransfer from './DocumentTransfer.svelte';
  import DocumentWebdav from './DocumentWebdav.svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import { t } from '../lib/i18n.js';
  import { access, checkDesktopAccess, mayHaveDocument } from '../lib/desktop-access.svelte.js';
  import { desktopDocument } from '../lib/desktop-document.svelte.js';
  import { noLogbook } from '../lib/desktop-logbooks.svelte.js';
  import { doc } from '../lib/document-state.svelte.js';
  import { documentCommand, documentGate, documentsOffered, errorText, offerTransfer, transferAgain, transferDone } from '../lib/document-ui.svelte.js';
  import { sizeText } from '../lib/benthic-import-text.js';
  import { formatNumber, formatTimeOfDay, formatWeekdayDate } from '../lib/format.js';
  import { loadLogbook, logbook } from '../lib/logbook.svelte.js';
  import { onMenuCommand } from '../lib/menu-commands.js';
  import { connection } from '../lib/online.svelte.js';
  import { desktopMac } from '../lib/layout.svelte.js';

  const dialog = $derived(doc.dialog);
  const props = $derived(dialog?.props ?? {});
  /** @param {any} answer */
  const done = (answer) => dialog?.done(answer);
  const cancel = () => done(null);

  onMount(() => {
    // The closed window has no logbook to load, so nothing else starts the document.
    if (noLogbook && mayHaveDocument()) void documentGate();
    return onMenuCommand(documentCommand);
  });

  // A right to Benthic Desktop that arrives while the window is open: the first launch, or a logbook already there.
  $effect(() => {
    if (!access.ready || !access.signedIn || access.plan !== 'bureau' || doc.on || logbook.loading) return;
    const { welcome, email, error } = logbook;
    untrack(() => {
      if (noLogbook) void documentGate();
      else if (welcome) documentsOffered();
      else if (!email && !error) void loadLogbook();
    });
  });

  // A Benthic Desktop buyer who has Benthic+ now: « Conserver « Mon carnet » ? » (task 2026-12-14-598), as soon as the logbook is there and
  // the server can answer.
  let seenOnline = false;
  $effect(() => {
    if (!connection.online) {
      if (seenOnline) transferAgain();
      return;
    }
    seenOnline = true;
    if (!doc.on || !access.ready || !access.signedIn || access.plan !== 'plus' || logbook.welcome || (!noLogbook && logbook.loading)) return;
    untrack(() => void offerTransfer());
  });
  $effect(() => {
    if (!doc.on && !noLogbook && !logbook.loading && !logbook.welcome && !logbook.error) untrack(() => void transferDone());
  });

  // The subscription is bought on the phone: the right is read again when the diver comes back to this window.
  let checked = Date.now();
  function focused() {
    if (!doc.on || access.plan !== 'bureau' || !connection.online || Date.now() - checked < 60000) return;
    checked = Date.now();
    void checkDesktopAccess();
  }

  // --- The last changes, in the diver's own date and time ---
  const when = $derived.by(() => {
    if (!props.at) return null;
    const at = new Date(props.at);
    const iso = new Date(at.getTime() - at.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    return { date: formatWeekdayDate(iso), time: formatTimeOfDay(iso) };
  });

  // --- The password asked again ---
  let secret = $state('');
  let secretError = $state('');
  let sending = $state(false);
  $effect(() => {
    if (dialog?.kind !== 'password') return;
    secret = '';
    secretError = '';
  });
  const where = $derived(props.place?.kind === 'git' ? String(props.place.url).replace(/^https?:\/\//, '') : (props.place?.host ?? ''));

  /** @param {SubmitEvent} e */
  async function sendSecret(e) {
    e.preventDefault();
    if (sending) return;
    if (!secret.trim()) return void (secretError = t('document.errors.required'));
    sending = true;
    secretError = '';
    try {
      await desktopDocument().credentials({ id: props.id, secret });
      secret = '';
      done(true);
    } catch (e2) {
      secretError = errorText(String(/** @type {any} */ (e2)?.code ?? 'FAILED'));
    } finally {
      sending = false;
    }
  }

  // --- The progress ---
  const progress = $derived(doc.progress);
  /** The archive's own steps (lib/full-export.js: logbook, data, finish) are « Préparation du fichier… ». */
  const phase = $derived(progress && ['send', 'fetch', 'verify', 'media', 'build'].includes(progress.phase) ? progress.phase : 'prepare');
  const known = $derived(!!progress?.total);
  const size = (/** @type {number} */ bytes) => sizeText(bytes, t, (/** @type {number} */ n) => formatNumber(n, Number.isInteger(n) ? 0 : 1));
</script>

<svelte:window onfocus={focused} />

{#snippet cancelButton()}<button type="button" onclick={cancel}>{t('dialog.cancel')}</button>{/snippet}

{#if dialog}
  {#key dialog.n}
    {#if dialog.kind === 'places'}
      <DocumentPlaces mode={props.mode} name={props.name} open={props.open} discard={props.discard} {done} />
    {:else if dialog.kind === 'git'}
      <DocumentGit mode={props.mode} {done} />
    {:else if dialog.kind === 'webdav'}
      <DocumentWebdav mode={props.mode} name={props.name} {done} />
    {:else if dialog.kind === 'question'}
      <DocumentDialog width={620} role="alertdialog" title={t('document.question.title', { name: props.name })} text={t(props.aside ? 'document.question.textAside' : props.never ? 'document.question.textNever' : 'document.question.text')} oncancel={cancel}>
        {#snippet actions()}
          <!-- Windows and Linux: « Annuler » and « Enregistrer » only (task 2026-12-29-689); macOS is not decided yet. -->
          {#if desktopMac}<button type="button" onclick={() => done('dont')}>{t('document.question.dont')}</button>{/if}
          {@render cancelButton()}
          <button type="button" class="bc-document-dialog--main" onclick={() => done('save')}>{t('document.save')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind === 'conflict'}
      {@const there = props.reason === 'exists'}
      <DocumentDialog
        width={600}
        role="alertdialog"
        title={there ? t('document.conflict.existsTitle') : t('document.conflict.title', { name: props.name })}
        text={t(!there ? 'document.conflict.text' : props.kind === 'git' ? 'document.conflict.existsTextGit' : 'document.conflict.existsText')}
        oncancel={cancel}
      >
        {#snippet actions()}
          {@render cancelButton()}
          <!-- Windows and Linux: « Annuler » and « Remplacer quand même », the filled primary button (task 2026-12-29-689); macOS is not
               decided yet. -->
          {#if desktopMac}<button type="button" onclick={() => done('as')}>{t('document.conflict.as')}</button>{/if}
          <button type="button" class={desktopMac ? 'bc-document-dialog--danger' : 'bc-document-dialog--main'} onclick={() => done('replace')}>{t('document.conflict.replace')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind === 'pending'}
      <DocumentDialog width={600} role="alertdialog" title={t('document.conflict.title', { name: props.name })} text={t('document.conflict.pendingText')} oncancel={cancel}>
        {#snippet actions()}
          {@render cancelButton()}
          <button type="button" onclick={() => done('theirs')}>{t('document.conflict.theirs')}</button>
          <button type="button" class="bc-document-dialog--main" onclick={() => done('mine')}>{t('document.conflict.mine')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind === 'recovery'}
      <!-- Escape answers nothing: « Ignorer » deletes the changes. -->
      <DocumentDialog role="alertdialog" title={t('document.recovery.title')} text={when ? t('document.recovery.text', { name: props.name, ...when }) : t('document.recovery.textNoTime', { name: props.name })}>
        {#snippet actions()}
          <button type="button" onclick={() => done('ignore')}>{t('document.recovery.ignore')}</button>
          <button type="button" class="bc-document-dialog--main" onclick={() => done('recover')}>{t('document.recovery.recover')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind === 'password'}
      <DocumentDialog title={t('document.password.title', { name: props.name })} text={props.place?.username ? t('document.password.text', { place: where, user: props.place.username }) : t('document.password.textNoUser', { place: where })} oncancel={cancel}>
        <form id="bc-document-password" class="bc-document-form" novalidate onsubmit={sendSecret}>
          <DocumentField label={t(props.place?.kind === 'git' ? 'document.git.token' : 'document.webdav.password')} type="password" bind:value={secret} error={secretError} focused />
        </form>
        {#snippet actions()}
          {@render cancelButton()}
          <button type="submit" form="bc-document-password" class="bc-document-dialog--main" disabled={sending}>{t('dialog.ok')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind === 'personal'}
      <DocumentDialog title={t('document.personal.title')} text={t('document.personal.text')} oncancel={cancel}>
        {#snippet actions()}
          {@render cancelButton()}
          <button type="button" class="bc-document-dialog--main" onclick={() => done(true)}>{t('document.save')}</button>
        {/snippet}
      </DocumentDialog>
    {:else if dialog.kind.startsWith('transfer')}
      <DocumentTransfer kind={dialog.kind} {props} {done} />
    {:else if dialog.kind === 'unreachable'}
      <DocumentDialog width={620} role="alertdialog" title={t('document.unreachable.title', { name: props.name })} text={props.text}>
        {#snippet actions()}
          <button type="button" onclick={() => done('close')}>{t('document.unreachable.others')}</button>
          <button type="button" onclick={() => done('as')}>{t('desktopLogbooks.menu.saveAs')}</button>
          <button type="button" class="bc-document-dialog--main" onclick={() => done(props.password ? 'password' : 'retry')}>{t(props.password ? 'document.webdav.password' : 'document.unreachable.retry')}</button>
        {/snippet}
      </DocumentDialog>
    {:else}
      <DocumentDialog role="alertdialog" title={props.title} text={props.kept ? `${props.text} ${t('document.errors.kept')}` : props.text} oncancel={cancel}>
        {#snippet actions()}
          <button type="button" class="bc-document-dialog--main" onclick={cancel}>{t('dialog.ok')}</button>
        {/snippet}
      </DocumentDialog>
    {/if}
  {/key}
{:else if progress?.shown}
  <DocumentDialog title={progress.kind === 'saving' ? t('document.progress.saving', { name: progress.name }) : t('document.progress.opening')}>
    <p class="bc-document-form--help" role="status">{t(`document.progress.${phase}`)}</p>
    <div class="bc-document-host--bar">
      <LinearWavyProgress value={known ? Math.min(1, progress.done / progress.total) : 0} indeterminate={!known} label={t(`document.progress.${phase}`)} />
    </div>
    <p class="bc-document-form--help">{known ? `${size(progress.done)} / ${size(progress.total)}` : '\u00a0'}</p>
    {#snippet actions()}
      {#if progress.cancel}<button type="button" onclick={() => progress.cancel?.()}>{t('dialog.cancel')}</button>{/if}
    {/snippet}
  </DocumentDialog>
{/if}

<style>
  @layer bc.components {
    .bc-document-host--bar {
      margin: 12px 0 8px;
    }
  }
</style>
