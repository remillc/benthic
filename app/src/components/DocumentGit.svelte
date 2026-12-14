<script>
  // @ts-check
  // « Enregistrer dans un dépôt git », « Ouvrir depuis un dépôt git » (task 2026-12-14-596; docs/mockups/bureau-enregistrer-git.dc.html,
  // bureau-enregistrer-git-branche.dc.html). What is typed is checked as it is typed (lib/document-form.js); the server is asked once
  // the address and the token are there and the diver leaves the field or pastes, never at each letter, which would be a refused
  // sign-in each time. Its branches then go to the suggestions, and a public repository is said, without blocking.
  import DocumentDialog from './DocumentDialog.svelte';
  import DocumentField from './DocumentField.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { desktopDocument } from '../lib/desktop-document.svelte.js';
  import { addressError, branchError } from '../lib/document-form.js';
  import { errorText } from '../lib/document-ui.svelte.js';
  import { liveError } from '../lib/live-validation.svelte.js';

  /** @type {{ mode: 'save'|'open', done: (answer: any) => void }} */
  let { mode, done } = $props();

  const save = $derived(mode === 'save');
  const form = `bc-document-git-${Math.random().toString(36).slice(2, 9)}`;
  let url = $state('');
  let branch = $state('main');
  let username = $state('');
  let token = $state('');
  /** The branch the diver chose stays; else the repository's own one takes the place of « main ». */
  let given = 'main';

  /** What the server answered, and for what. @type {{ for: string, choice: string, visibility: string, branches: string[], defaultBranch: string }|null} */
  let seen = $state(null);
  /** @type {{ for: string, code: string }|null} */
  let refused = $state(null);
  let checking = $state(false);
  let busy = $state(false);
  let pressed = $state(false);

  const key = $derived(JSON.stringify([url.trim(), username.trim(), token.trim()]));
  const now = $derived(seen?.for === key ? seen : null);
  const code = $derived(refused?.for === key ? refused.code : '');
  const liveUrl = liveError(() => url, (text) => addressError(text, 'git'));
  const liveBranch = liveError(() => branch, branchError);
  const ready = $derived(!!url.trim() && !!token.trim() && !addressError(url, 'git'));

  /** @param {string} text */
  const missing = (text) => (pressed && !text.trim() ? t('document.errors.required') : '');
  const secret = $derived(code === 'BAD_CREDENTIALS' || code === 'CREDENTIALS_NEEDED');
  const urlError = $derived(liveUrl.error ? errorText(liveUrl.error) : pressed && url.trim() && addressError(url, 'git') ? errorText(addressError(url, 'git')) : code && !secret && code !== 'BAD_BRANCH' ? errorText(code) : missing(url));
  const branchWrong = $derived(code === 'BAD_BRANCH' || liveBranch.error || (pressed && branch.trim() && branchError(branch)) ? errorText('BAD_BRANCH') : missing(branch));
  const list = $derived({
    label: t('document.git.branches'),
    button: t('document.git.suggestions'),
    options: (now?.branches ?? []).map((b) => ({ value: b, note: b === now?.defaultBranch ? t('document.git.default') : '' })),
  });

  /** One question at a time; the answer of an address that changed since is dropped. @returns {Promise<boolean>} */
  async function check() {
    if (now) return true;
    if (!ready || checking) return false;
    checking = true;
    const asked = key;
    try {
      const answer = await desktopDocument().checkGit({ url, username, token, write: save });
      seen = { for: asked, ...answer };
      refused = null;
      if (branch === given && answer.defaultBranch) branch = given = answer.defaultBranch;
      return key === asked;
    } catch (e) {
      refused = { for: asked, code: String(/** @type {any} */ (e)?.code ?? 'FAILED') };
      return false;
    } finally {
      checking = false;
    }
  }

  /** @param {SubmitEvent} e */
  async function submit(e) {
    e.preventDefault();
    pressed = true;
    if (busy || !ready || branchError(branch)) return;
    busy = true;
    try {
      // A check already on its way is waited for.
      while (checking) await new Promise((r) => setTimeout(r, 50));
      if (!(await check()) || !now) return;
      const { choice } = await desktopDocument().target({ choice: now.choice, branch: branch.trim() });
      done(choice);
    } catch (e2) {
      refused = { for: key, code: String(/** @type {any} */ (e2)?.code ?? 'FAILED') };
    } finally {
      busy = false;
    }
  }
</script>

<DocumentDialog title={t(save ? 'document.git.saveTitle' : 'document.git.openTitle')} oncancel={() => done(null)}>
  <form id={form} class="bc-document-form" novalidate onsubmit={submit}>
    <DocumentField label={t('document.git.address')} type="url" bind:value={url} error={urlError} onchange={() => void check()} onpaste={() => void check()} focused />
    <DocumentField label={t('document.git.branch')} bind:value={branch} error={branchWrong} {list} />
    <DocumentField label={t('document.git.username')} bind:value={username} onchange={() => void check()} />
    <DocumentField label={t('document.git.token')} type="password" bind:value={token} error={secret ? errorText(code) : missing(token)} onchange={() => void check()} onpaste={() => void check()} />
  </form>
  {#if save}<p class="bc-document-form--note">{t('document.git.note')} {t('document.git.media')}</p>{/if}
  <div role="status">
    {#if checking || busy}<p class="bc-document-form--note">{t('document.checking')}</p>{/if}
    {#if save && now?.visibility === 'public'}
      <p class="bc-document-form--warning"><Icon name="warning" size={20} /><span>{t('document.git.public')}</span></p>
    {/if}
  </div>
  {#snippet actions()}
    <button type="button" onclick={() => done(null)}>{t('dialog.cancel')}</button>
    <button type="submit" {form} class="bc-document-dialog--main" disabled={busy}>{t(save ? 'document.save' : 'document.open')}</button>
  {/snippet}
</DocumentDialog>
