<script>
  // @ts-check
  // « Enregistrer sur un serveur WebDAV », « Ouvrir depuis un serveur WebDAV » (task 2026-12-14-596;
  // docs/mockups/bureau-enregistrer-webdav.dc.html). As for git, the server is asked when the diver leaves a field, pastes or presses a
  // button, never at each letter. « Parcourir… » shows the server's folders in the same dialog, in the rows of « Enregistrer où ? ».
  import DocumentDialog from './DocumentDialog.svelte';
  import DocumentField from './DocumentField.svelte';
  import Icon from './Icon.svelte';
  import { currentLanguage, t } from '../lib/i18n.js';
  import { siteUrl } from '../lib/site-address.js';
  import { desktopDocument } from '../lib/desktop-document.svelte.js';
  import { addressError, joinRemote, remoteFileError, remoteFileName, splitRemote } from '../lib/document-form.js';
  import { errorText } from '../lib/document-ui.svelte.js';
  import { liveError } from '../lib/live-validation.svelte.js';

  /** @type {{ mode: 'save'|'open', name: string, done: (answer: any) => void }} */
  let { mode, name, done } = $props();

  const save = $derived(mode === 'save');
  const form = `bc-document-webdav-${Math.random().toString(36).slice(2, 9)}`;
  let server = $state('');
  // svelte-ignore state_referenced_locally
  let file = $state(mode === 'save' ? remoteFileName(name) : '');
  let username = $state('');
  let password = $state('');

  /** @type {{ for: string, choice: string }|null} */
  let seen = $state(null);
  /** @type {{ for: string, code: string }|null} */
  let refused = $state(null);
  let checking = $state(false);
  let busy = $state(false);
  let pressed = $state(false);
  /** « Parcourir… » was pressed: the account is needed, not the file. */
  let wanted = $state(false);

  const key = $derived(JSON.stringify([server.trim(), username.trim(), password]));
  const now = $derived(seen?.for === key ? seen : null);
  const code = $derived(refused?.for === key ? refused.code : '');
  const liveServer = liveError(() => server, (text) => addressError(text, 'webdav'));
  const liveFile = liveError(() => file, remoteFileError);
  const ready = $derived(!!server.trim() && !!username.trim() && !!password && !addressError(server, 'webdav'));

  /** @param {string} text */
  const missing = (text) => ((pressed || wanted) && !text.trim() ? t('document.errors.required') : '');
  const secret = $derived(code === 'BAD_CREDENTIALS' || code === 'CREDENTIALS_NEEDED');
  const serverError = $derived(
    liveServer.error ? errorText(liveServer.error) : (pressed || wanted) && server.trim() && addressError(server, 'webdav') ? errorText(addressError(server, 'webdav')) : code && !secret && code !== 'NOT_FOUND' ? errorText(code) : missing(server),
  );
  const fileError = $derived(liveFile.error || (pressed && file.trim() && remoteFileError(file)) ? t('document.errors.fileName') : code === 'NOT_FOUND' ? errorText(code) : pressed && !file.trim() ? t('document.errors.required') : '');

  /** @returns {Promise<boolean>} */
  async function check() {
    if (now) return true;
    if (!ready || checking) return false;
    checking = true;
    const asked = key;
    try {
      const { choice } = await desktopDocument().checkWebdav({ server, username, password });
      seen = { for: asked, choice };
      refused = null;
      return key === asked;
    } catch (e) {
      refuse(e, asked);
      return false;
    } finally {
      checking = false;
    }
  }

  /** @param {unknown} e @param {string} [asked] */
  const refuse = (e, asked = key) => (refused = { for: asked, code: String(/** @type {any} */ (e)?.code ?? 'FAILED') });

  /** The server's answer, waited for. @param {() => Promise<void>} work */
  async function connected(work) {
    if (busy || !ready) return;
    busy = true;
    try {
      while (checking) await new Promise((r) => setTimeout(r, 50));
      if ((await check()) && now) await work();
    } catch (e) {
      refuse(e);
    } finally {
      busy = false;
    }
  }

  /** @param {SubmitEvent} e */
  function submit(e) {
    e.preventDefault();
    pressed = true;
    if (remoteFileError(file)) return;
    void connected(async () => {
      const { choice, exists } = await desktopDocument().target({ choice: /** @type {any} */ (now).choice, ...splitRemote(file) });
      if (!save && !exists) refuse({ code: 'NOT_FOUND' });
      else done(choice);
    });
  }

  // --- « Parcourir… » ---
  let browsing = $state(false);
  let folder = $state('');
  /** @type {{ folders: string[], files: { name: string }[] }|null} */
  let content = $state(null);
  let folderError = $state('');
  let turn = 0;

  function browse() {
    wanted = true;
    void connected(async () => {
      // The folder of the field, or the first one when it does not exist.
      const from = splitRemote(file).folder;
      browsing = true;
      await look(from);
      if (folderError && from) await look('');
    });
  }

  /** @param {string} path */
  async function look(path) {
    const mine = ++turn;
    folder = path;
    content = null;
    folderError = '';
    try {
      const found = await desktopDocument().listFolder({ choice: /** @type {any} */ (now).choice, folder: path });
      if (mine === turn) content = found;
    } catch (e) {
      if (mine === turn) folderError = errorText(String(/** @type {any} */ (e)?.code ?? 'FAILED'));
    }
  }

  /** @param {string} fileName */
  function take(fileName) {
    file = joinRemote(folder, fileName);
    browsing = false;
  }
  const keptName = () => splitRemote(file).fileName || remoteFileName(name);
</script>

{#snippet row(/** @type {string} */ icon, /** @type {string} */ text, /** @type {() => void} */ act, /** @type {boolean} */ more)}
  <button type="button" class="bc-document-folder--row" onclick={act}>
    <span class="bc-document-folder--icon"><Icon name={/** @type {any} */ (icon)} size={22} /></span>
    <span class="bc-document-folder--name">{text}</span>
    {#if more}<Icon name="chevronThin" size={20} weight={2} />{/if}
  </button>
{/snippet}

{#if browsing}
  <DocumentDialog title={t(save ? 'document.webdav.folderTitle' : 'document.webdav.fileTitle')} text={`/${folder}`} oncancel={() => (browsing = false)}>
    <div class="bc-document-folder">
      {#if folder}{@render row('arrowUp', t('document.webdav.up'), () => void look(folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : ''), false)}{/if}
      {#if content}
        {#each content.folders as one (one)}{@render row('folder', one, () => void look(joinRemote(folder, one)), true)}{/each}
        {#each content.files as one (one.name)}{@render row('benthicFile', one.name, () => take(one.name), false)}{/each}
        {#if !content.folders.length && !content.files.length}<p class="bc-document-folder--line">{t('document.webdav.empty')}</p>{/if}
      {:else}
        <p class="bc-document-folder--line" role="status">{folderError || t('document.webdav.loading')}</p>
      {/if}
    </div>
    {#snippet actions()}
      <button type="button" onclick={() => (browsing = false)}>{t('dialog.cancel')}</button>
      {#if save}<button type="button" class="bc-document-dialog--main" disabled={!content} onclick={() => take(keptName())}>{t('document.webdav.choose')}</button>{/if}
    {/snippet}
  </DocumentDialog>
{:else}
  <DocumentDialog title={t(save ? 'document.webdav.saveTitle' : 'document.webdav.openTitle')} oncancel={() => done(null)}>
    <form id={form} class="bc-document-form" novalidate onsubmit={submit}>
      <DocumentField label={t('document.webdav.address')} type="url" placeholder={t('document.webdav.example')} bind:value={server} error={serverError} onchange={() => void check()} onpaste={() => void check()} focused>
        {#snippet below()}
          <!-- The site's Aide page, where each kind of server is explained (task 2026-12-14-599). -->
          <a class="bc-document-form--link external" href={siteUrl(currentLanguage(), 'help', 'webdav')} target="_blank" rel="noopener noreferrer">{t('document.webdav.where')}</a>
        {/snippet}
      </DocumentField>
      <DocumentField label={t('document.webdav.file')} bind:value={file} error={fileError}>
        {#snippet beside()}
          <button type="button" class="bc-document-form--browse" disabled={busy} onclick={browse}>{t('document.webdav.browse')}</button>
        {/snippet}
      </DocumentField>
      <DocumentField label={t('document.webdav.username')} bind:value={username} error={missing(username)} onchange={() => void check()} />
      <DocumentField label={t('document.webdav.password')} type="password" bind:value={password} error={secret ? errorText(code) : missing(password)} onchange={() => void check()} onpaste={() => void check()} />
    </form>
    <div role="status">{#if checking || busy}<p class="bc-document-form--note">{t('document.checking')}</p>{/if}</div>
    {#snippet actions()}
      <button type="button" onclick={() => done(null)}>{t('dialog.cancel')}</button>
      <button type="submit" {form} class="bc-document-dialog--main" disabled={busy}>{t(save ? 'document.save' : 'document.open')}</button>
    {/snippet}
  </DocumentDialog>
{/if}

<style>
  @layer bc.components {
    .bc-document-folder {
      min-height: 120px;
      border-radius: 16px;
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-document-folder--row {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 48px;
      box-sizing: border-box;
      padding: 8px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      text-align: start;
      cursor: pointer;

      & + & {
        border-top: 1px solid var(--bc-field-rest);
      }

      &:focus-visible {
        outline: 2px solid var(--bc-dialog-link);
        outline-offset: -2px;
      }

      @media (hover: hover) {
        &:hover {
          background: color-mix(in srgb, var(--bc-text) 5%, transparent);
        }
      }
    }

    .bc-document-folder--icon {
      color: var(--bc-secondary);
    }

    .bc-document-folder--name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-document-folder--line {
      margin: 0;
      padding: 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
