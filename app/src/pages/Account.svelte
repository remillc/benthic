<script>
  // @ts-check
  import { addDeviceDives } from '../lib/account.js';
  // Account screen (docs/mockups/compte-*.dc.html; docs/agent-inbox.md, task
  // 2026-11-06-02): the Subsurface cloud account, or the choices to get one.
  // Change password is shown but not wired yet. Create and sign in open the
  // screens of first launch, whose actions are not built yet.
  import { Page, Navbar, Link, f7, theme } from 'framework7-svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import Icon from '../components/Icon.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import { bottomNav, layout, ios, deviceKind, desktopApp } from '../lib/layout.svelte.js';
  import { deviceSuffix } from '../lib/first-launch.js';
  import SectionBand from '../components/SectionBand.svelte';
  import BandBackdrop from '../components/BandBackdrop.svelte';
  import { BenthicCore } from 'benthic-core';
  import { logbook, signOut, syncNow, deviceDiveCount } from '../lib/logbook.svelte.js';
  import { showSection, navigation } from '../lib/navigation.svelte.js';

  /**
   * Android phone: back to the page Compte was opened over (the account sheet opens it over a
   * section); shown as a section itself (after signing in), back to the Carnet.
   */
  function leave() {
    const router = f7.views.current?.router;
    if (router && router.history.length > 1) router.back();
    else showSection('logbook');
  }
  import { formatDateTime, formatNumber, formatTimeOfDay } from '../lib/format.js';
  import { t, tIfExists } from '../lib/i18n.js';
  import { isRelease } from '../lib/edition.js';
  import { escapeHtml, trustedHtml } from '../lib/html.js';
  import { devAccounts } from '../lib/dev-switch.js';

  const signedIn = $derived(!!logbook.email);
  /** The logbook lives in the user's own git repository, not in the Subsurface cloud. */
  const git = $derived(logbook.mode === 'git');
  /** The git repository is the Benthic server account's (release edition): named « Serveur Benthic », not edited. */
  const server = $derived(git && logbook.benthicPlus);
  let serverEmail = $state('');
  $effect(() => {
    if (!server) return;
    BenthicCore.serverSessionInfo().then(
      (info) => (serverEmail = info.email),
      (e) => console.error('Reading the Benthic session', e),
    );
  });

  /** Branch of the connected repository (never its token). */
  let gitBranch = $state('');
  $effect(() => {
    if (!git) return;
    BenthicCore.gitConfig().then(
      (saved) => (gitBranch = saved.branch),
      (e) => console.error('Reading the connected repository', e),
    );
  });
  /** "owner/name", then "host · branch main" (spec, section 4, Compte in git mode). */
  const gitName = $derived(logbook.repository.split('/').slice(1).join('/').replace(/\.git$/, ''));
  const gitHost = $derived(logbook.repository.split('/')[0]);

  /** Dives logged on this device without an account, which the account can take (0: none). */
  let deviceCount = $state(0);
  /**
   * Counting reads the whole device logbook in the core (about 1.4 s on a tablet), and the core runs one call at a time:
   * done while the page is mounted but hidden (the Account tab, built at start), it delayed the first dive of the
   * logbook. Counted only when the page is on screen: its tab is shown, or it was opened over another section.
   */
  let inAccountTab = $state(true);
  /** @param {any} page */
  function pageInit(page) {
    inAccountTab = Boolean(page?.el?.closest?.('#view-account'));
  }
  const onScreen = $derived(!inAccountTab || navigation.section === 'account');
  $effect(() => {
    if (signedIn && !logbook.loading && onScreen) deviceDiveCount().then((n) => (deviceCount = n));
  });
  const count = $derived(logbook.dives.length);

  /** "today, 06:58", or the full date for an older sync. */
  const lastSync = $derived.by(() => {
    if (!logbook.lastSync) return t('account.lastSyncNever');
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return logbook.lastSync.startsWith(today)
      ? t('account.todayAt', { time: formatTimeOfDay(logbook.lastSync) })
      : formatDateTime(logbook.lastSync);
  });

  /** "Connected through the Europe server (ssrf-cloud-eu)": the host actually in use. */
  const serverCaption = $derived.by(() => {
    if (!logbook.server) return '';
    const host = logbook.server.split('.')[0];
    const code = host.match(/^ssrf-cloud-(\w+)$/)?.[1];
    const region = code ? tIfExists(`account.regions.${code}`) : undefined;
    return region ? t('account.server', { region, host }) : t('account.serverHost', { host });
  });

  /** The sign-out icon (Icon.svelte « logout ») and a cloud with an upward arrow, for the dialog's HTML. */
  const LOGOUT = 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 16l4-4-4-4M20 12H9';
  const CLOUD_UPLOAD = 'M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18zM12 15.5v-5M9.75 12.5 12 10.25l2.25 2.25';

  /**
   * "Sign out" (spec, section 4): always confirmed. With changes not sent, the
   * dialog says so and offers to sync first; deleting the device copy is only
   * possible once everything is sent.
   * @param {MouseEvent} e
   */
  function confirmSignOut(e) {
    e?.preventDefault();
    const pending = logbook.pending;
    // Phones and tablets keep a copy of the account's logbook, open without account (lib/sign-out-keep.js); the desktop does not.
    const kept = server && !desktopApp ? 'Kept' : '';
    const text = pending ? t(server ? `signOut.textPendingServer${kept}` : git ? 'signOut.textPendingGit' : 'signOut.textPending', { n: pending }) : t(server ? `signOut.textNoneServer${kept}` : git ? 'signOut.textNoneGit' : 'signOut.textNone');
    // The text follows « Effacer aussi la copie de cet appareil » (15 December 2026): checked, the device keeps no copy.
    const erasedText = t(server ? 'signOut.textNoneServerErased' : git ? 'signOut.textNoneGitErased' : 'signOut.textNoneErased');
    // Android, cloud (task 2026-11-14-165; compte-android-deconnexion.dc.html): the waiting changes
    // in a box of the pending family (bc-sign-out-dialog--pending), in place of the sentence.
    const box = pending && !git && !ios;
    const lead = box
      ? `<div class="bc-sign-out-dialog--pending">
          <svg class="bc-sign-out-dialog--pending-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${CLOUD_UPLOAD}"/></svg>
          <span><strong>${escapeHtml(t('signOut.pendingCount', { n: pending }))}</strong><br>${escapeHtml(t('signOut.pendingWhen', { n: pending }))}</span>
        </div>`
      : `<p class="bc-account--signout-text">${escapeHtml(text)}</p>`;
    const content = `
      ${lead}
      <label class="bc-account--signout-copy${pending ? ' disabled' : ''}">
        <span class="checkbox"><input type="checkbox"${pending ? ' disabled' : ''}><i class="icon-checkbox"></i></span>
        <span>${escapeHtml(t('signOut.deleteCopy'))}${pending ? `<span class="bc-account--signout-hint">${escapeHtml(t('signOut.deleteCopyHint'))}</span>` : ''}</span>
      </label>`;
    /** @param {any} dialog */
    const deleteCopy = (dialog) => !pending && dialog.$el.find('input[type="checkbox"]')[0]?.checked === true;
    const buttons = pending
      ? [
          { text: t('signOut.syncThenSignOut'), bold: true, onClick: () => syncThenSignOut() },
          { text: t('signOut.signOutAnyway'), onClick: () => runSignOut(false) },
          { text: t('signOut.cancel') },
        ]
      : [
          { text: t('signOut.cancel') },
          { text: t('signOut.confirm'), bold: true, onClick: (/** @type {any} */ dialog) => runSignOut(deleteCopy(dialog)) },
        ];
    const title = escapeHtml(t(server ? 'signOut.titleServer' : git ? 'signOut.titleGit' : 'signOut.title'));
    // Android: the Material 3 dialog with icon, the sign-out icon centred over a centred title; iOS keeps its alert.
    const heroTitle = ios ? title : `<svg class="bc-sign-out-dialog--icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${LOGOUT}"/></svg><span>${title}</span>`;
    const dialog = f7.dialog.create({ title: trustedHtml(heroTitle), content, buttons, verticalButtons: pending > 0, cssClass: `bc-account--signout${ios ? '' : ' bc-sign-out-dialog'}` });
    if (!pending) {
      const copyBox = /** @type {HTMLInputElement|undefined} */ (dialog.$el.find('input[type="checkbox"]')[0]);
      const paragraph = /** @type {HTMLElement|undefined} */ (dialog.$el.find('.bc-account--signout-text')[0]);
      copyBox?.addEventListener('change', () => {
        if (paragraph) paragraph.textContent = copyBox.checked ? erasedText : text;
      });
    }
    dialog.open();
  }

  /** @param {boolean} deleteCopy */
  async function runSignOut(deleteCopy) {
    try {
      await signOut({ deleteCopy });
      showSection('logbook');
    } catch (err) {
      console.error('Signing out', err);
      showSnackbar(t('signOut.failed'));
    }
  }

  async function syncThenSignOut() {
    await syncNow();
    if (logbook.pending > 0) {
      showSnackbar(t('signOut.syncFailed'));
      return;
    }
    await runSignOut(false);
  }

  /** Actions whose behaviour in Subsurface is still to be checked. */
  function notAvailable(/** @type {MouseEvent} */ e) {
    e.preventDefault();
    showSnackbar(t('account.notAvailable'));
  }
</script>

<Page class="bc-account" onPageInit={pageInit}>
  <Navbar large={theme.ios && !bottomNav()} class={theme.ios ? 'bc-ios-bar' : 'bc-band-bar'} title={t('account.title')}>
    {#snippet left()}
      {#if bottomNav()}
        <!-- Android phone: Compte opens from the account sheet, over a section (task 2026-11-14-120). -->
        <Link iconOnly onClick={leave}>
          <i class="icon icon-back"></i>
          <span class="bc-sr-only">{t('detail.back')}</span>
        </Link>
      {:else}
        <MenuButton />
      {/if}
    {/snippet}
  </Navbar>

  <!-- Android: the band and its wave stay at the top while the page scrolls, as on Statistics and Tools. -->
  {#if !theme.ios}<BandBackdrop short />{/if}
  <SectionBand bare={!theme.ios} summary={t(signedIn ? (server ? 'account.bandServer' : git ? 'account.bandGit' : 'account.bandSignedIn') : 'account.bandNone')} />

  {#if signedIn}
    <div class="bc-account--identity">
      {#if server}
        <span class="bc-account--avatar"><Icon name="cloud" size={28} /></span>
        <span class="bc-account--text">
          <span class="bc-account--name">{t('account.serverName')}</span>
          <span class="bc-account--status">{serverEmail}</span>
        </span>
      {:else if git}
        <span class="bc-account--avatar"><Icon name="git" size={28} /></span>
        <span class="bc-account--text">
          <span class="bc-account--name">{gitName}</span>
          <span class="bc-account--status">{t('account.gitCaption', { host: gitHost, branch: gitBranch })}</span>
        </span>
      {:else}
        <span class="bc-account--avatar"><Icon name="account" size={28} /></span>
        <span class="bc-account--text">
          <span class="bc-account--name">{logbook.email}</span>
          <span class="bc-account--status"><Icon name="cloud" size={16} />{t('account.cloudLine')}</span>
        </span>
      {/if}
    </div>

    <div class="block-title">{t('account.syncGroup')}</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        {#if logbook.pending > 0}
          <li>
            <div class="item-content">
              <div class="item-inner">
                <div class="item-title">{t('account.pending')}</div>
                <div class="item-after bc-value" class:bc-account--pending={logbook.pending > 0}>{formatNumber(logbook.pending)}</div>
              </div>
            </div>
          </li>
        {/if}
        <li>
          <div class="item-content">
            <div class="item-inner">
              <div class="item-title">
                {t('account.lastSync')}
                <!-- Only while changes wait (task 2026-11-28-427: no « Automatique… » line under the last sync). -->
                {#if logbook.pending > 0}<div class="item-footer">{t('sync.autoWaiting')}</div>{/if}
              </div>
              <div class="item-after bc-value">{lastSync}</div>
            </div>
          </div>
        </li>
        <li>
          <div class="item-content">
            <div class="item-inner">
              <div class="item-title">{t(server ? 'account.serverDives' : git ? 'account.gitDives' : 'account.cloudDives')}</div>
              <div class="item-after bc-value">{formatNumber(count)}</div>
            </div>
          </div>
        </li>
        {#if deviceCount}
          <li>
            <a href="#device-dives" class="item-link item-content external no-chevron" role="button" onclick={(e) => { e.preventDefault(); addDeviceDives(); }}>
              <div class="item-inner">
                <div class="item-title">
                  {t('account.addDeviceDives')}
                  <div class="item-footer">{t('account.addDeviceDivesText', { n: deviceCount })}</div>
                </div>
              </div>
            </a>
          </li>
        {/if}
      </ul>
    </div>

    {#if server}
      <!-- The Benthic server: the repository is the account's, there is nothing to edit here. -->
    {:else if git && !isRelease}
      <!-- « Modifier le dépôt »: the alpha's. The beta never offers the personal git repository. -->
      <div class="block-title">{t('account.gitGroup')}</div>
      <div class="list list-strong inset list-dividers">
        <ul>
          <li>
            <a href="/account/git" class="item-link item-content" role="button">
              <div class="item-inner">
                <div class="item-title">
                  {t('account.gitEdit')}
                  <div class="item-footer">{t('account.gitEditText')}</div>
                </div>
              </div>
            </a>
          </li>
        </ul>
      </div>
    {:else if !git}
      <div class="block-title">{t('account.subsurfaceGroup')}</div>
      <div class="list list-strong inset list-dividers">
        <ul>
          <li>
            <a href="#password" class="item-link item-content external no-chevron" role="button" onclick={notAvailable}>
              <div class="item-inner">
                <div class="item-title">
                  {t('account.changePassword')}
                  <div class="item-footer">{t('account.changePasswordText')}</div>
                </div>
              </div>
            </a>
          </li>
        </ul>
      </div>
    {/if}

    {#if git}
      <!-- The git repository: signing out only (there is no account to delete); under the group,
           apart from it (tasks 2026-11-14-132 and 133). -->
      <div class="bc-account--leave bc-account--sign-out">
        <button type="button" class="bc-outlined-button" onclick={confirmSignOut}>{t(server ? 'account.serverSignOut' : 'account.gitSignOut')}</button>
        <span class="bc-account--consequence">{t(server ? 'account.serverSignOutText' : 'account.gitSignOutText')}</span>
      </div>
      {#if devAccounts && server}
        {#await import('../components/DevDeleteAccount.svelte') then dev}
          {@const DevDeleteAccount = dev.default}
          <DevDeleteAccount email={serverEmail || logbook.email} />
        {/await}
      {/if}
    {:else}
      <!-- « Quitter le cloud » (task 2026-11-14-164): both ways out side by side, so that they are
           compared at a glance. The danger is carried by the alarm colour, the icon and
           « définitivement », not by a heading. Signing out opens a dialog (no chevron); deleting
           opens a page (a chevron). -->
      <h2 class="block-title">{t('account.leaveGroup')}</h2>
      <div class="bc-account-leave">
        <button type="button" class="bc-account-leave--row bc-account-leave--sign-out" aria-haspopup="dialog" onclick={confirmSignOut}>
          <Icon name="logout" size={24} />
          <span class="bc-account-leave--texts">
            <span class="bc-account-leave--label">{t('account.signOutDevice')}</span>
            <span class="bc-account-leave--supporting">{t(`account.signOutKeeps${deviceSuffix(deviceKind())}`)}</span>
          </span>
        </button>
        <button type="button" class="bc-account-leave--row bc-account-leave--delete" onclick={() => f7.views.current?.router.navigate('/account/delete')}>
          <Icon name="delete" size={24} />
          <span class="bc-account-leave--texts">
            <span class="bc-account-leave--label">{t('account.delete')}</span>
            <span class="bc-account-leave--supporting">{t(`account.deleteKeeps${deviceSuffix(deviceKind())}`)}</span>
          </span>
          <span class="bc-account-leave--chevron"><Icon name="chevron" size={20} /></span>
        </button>
      </div>
    {/if}

    {#if serverCaption && !git}<p class="bc-account--caption">{serverCaption}</p>{/if}
  {:else}
    <div class="bc-account--identity">
      <span class="bc-account--avatar"><Icon name="device" size={26} /></span>
      <span class="bc-account--text">
        <span class="bc-account--name">{t('account.noAccount')}</span>
        <span class="bc-account--status">{t('account.deviceDives', { n: count })}</span>
      </span>
    </div>
    <!-- The beta has none of these: no Subsurface cloud, no personal git repository (the Benthic+ server is signed in to from the first launch). -->
    {#if !isRelease}
    <p class="bc-account--pitch">{t('account.pitch')}</p>
    <!-- Three choices, each with its consequence and a decorative icon (task 2026-11-14-135,
         compte-android-sans-compte.dc.html); the git repository is the third, on no background. -->
    <div class="bc-account--choices">
      <a href="/account/create" class="bc-account--choice bc-account--primary">
        <Icon name="personAdd" />
        <span class="bc-account--choice-texts">
          <span class="bc-account--label">{t('account.create')}</span>
          <span class="bc-account--consequence">{t('account.createText', { n: count })}</span>
        </span>
      </a>
      <a href="/account/sign-in" class="bc-account--choice">
        <Icon name="login" />
        <span class="bc-account--choice-texts">
          <span class="bc-account--label">{t('account.signIn')}</span>
          <span class="bc-account--consequence">{t('account.signInText', { n: count })}</span>
        </span>
      </a>
      <a href="/account/git/new" class="bc-account--choice bc-account--third">
        <Icon name="git" />
        <span class="bc-account--choice-texts">
          <span class="bc-account--label">{t('account.ownGit')}</span>
          <span class="bc-account--consequence">{t('account.ownGitText', { n: count })}</span>
        </span>
      </a>
    </div>
    {/if}
  {/if}
</Page>

<style>
  @layer bc.components {
    .bc-account--identity {
      margin: 16px 16px 0;
      padding: 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      gap: 14px;

      :global(.ios) & {
        border-radius: 10px;
      }
    }

    .bc-account--avatar {
      flex: none;
      width: 52px;
      height: 52px;
      border-radius: 26px;
      background: var(--bc-surface-2);
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-account--text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .bc-account--name {
      font-size: 17px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .bc-account--status {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .item-footer {
      white-space: normal;
    }

    .bc-account--pending {
      color: var(--bc-tertiary);
    }

    /* Sign-out dialog (outside this page in the document): fully global selectors. */
    :global(.bc-account--signout .bc-account--signout-text) {
      margin: 0 0 12px;
    }

    :global(.bc-account--signout .bc-account--signout-copy) {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      text-align: start;
    }

    /* The check box keeps its 18 dp: never shrunk by the text beside it. */
    :global(.bc-account--signout .bc-account--signout-copy .checkbox) {
      flex: none;
      margin-top: 2px;
    }

    :global(.bc-account--signout .bc-account--signout-copy.disabled) {
      opacity: 0.55;
    }

    /* Android (task 2026-11-14-165): the icon and the title centred, Material 3 « dialog with icon ». */
    :global(.bc-sign-out-dialog .dialog-title) {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      text-align: center;
    }

    :global(.bc-sign-out-dialog .bc-sign-out-dialog--icon) {
      fill: none;
      stroke: var(--bc-secondary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The waiting changes: a 16 dp box of the pending family (tertiary container, pending text). */
    :global(.bc-sign-out-dialog .bc-sign-out-dialog--pending) {
      margin: 0 0 12px;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-tertiary-container);
      color: var(--bc-pending);
      display: flex;
      align-items: flex-start;
      gap: 12px;
      text-align: start;
      font-size: 14px;
      line-height: 20px;

      :global(strong) {
        font-weight: 600;
      }
    }

    :global(.bc-sign-out-dialog .bc-sign-out-dialog--pending-icon) {
      flex: none;
      margin-top: 1px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The checkbox: 18 dp in a 48 dp target (MD3). */
    :global(.bc-sign-out-dialog .bc-account--signout-copy) {
      align-items: center;
      min-height: 48px;
    }

    :global(.bc-account--signout .bc-account--signout-hint) {
      display: block;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-account--leave {
      margin: 0 16px 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;

      .bc-account--consequence {
        max-width: 300px;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-text-2);
        text-align: center;
      }
    }

    /* 32 dp between the account group and « Se déconnecter » (task 2026-11-14-133). */
    .bc-account--sign-out {
      margin-top: 32px;
    }

    /* « Quitter le cloud »: one card of two list rows (task 2026-11-14-164). */
    .bc-account-leave {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      :global(.ios) & {
        border-radius: 10px;
      }
    }

    .bc-account-leave--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 72px;
      padding: 12px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;

      :global(.bc-icon) {
        flex: none;
      }

      & + .bc-account-leave--row {
        border-top: 1px solid var(--bc-row-divider);
      }

      :global(.ios) & {
        min-height: 60px;
        padding: 10px 16px;
      }
    }

    .bc-account-leave--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-account-leave--label {
      font-size: 16px;
      line-height: 24px;

      :global(.ios) & {
        font-size: 17px;
        line-height: 22px;
      }
    }

    .bc-account-leave--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* Deleting: the alarm colour on the icon and the label, medium weight. */
    .bc-account-leave--delete {
      > :global(.bc-icon),
      .bc-account-leave--label {
        color: var(--bc-alarm);
      }

      .bc-account-leave--label {
        font-weight: 500;
      }
    }

    .bc-account-leave--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    /* The server in use, set apart in small type (task 2026-11-14-134). */
    .bc-account--caption {
      margin: 24px 20px;
      font-size: 11px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-account--pitch {
      margin: 18px 20px 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
    }

    .bc-account--choice-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .bc-account--choices {
      margin: 16px 16px 24px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .bc-account--choice {
      padding: 14px 16px;
      border-radius: 20px;
      border: 1px solid var(--bc-separator);
      background: var(--bc-surface);
      color: var(--bc-text);
      text-decoration: none;
      display: flex;
      align-items: flex-start;
      gap: 14px;

      /* The 24 dp icon on the left, aligned with the title. */
      :global(.bc-icon) {
        flex: none;
        margin-top: 0;
      }

      /* The git repository: the third choice, on no background. */
      &.bc-account--third {
        background: transparent;
      }

      :global(.ios) & {
        border-radius: 10px;
      }

      &.bc-account--primary {
        border-color: var(--bc-primary-action);
        background: var(--bc-primary-action);
        color: var(--bc-on-primary-action);

        .bc-account--consequence {
          color: inherit;
          opacity: 0.85;
        }
      }
    }

    .bc-account--label {
      font-size: 17px;
      font-weight: 700;
    }

    .bc-account--consequence {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }


    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-account--choice {
        transition: box-shadow 120ms linear;
        &:hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-account--choice {
        transition: none;
      }
    }
  }
</style>
