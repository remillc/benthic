<script>
  // @ts-check
  // Android phone: the account sheet, opened by the avatar of a section's top bar (task
  // 2026-11-14-120, docs/mockups/nav-option-barre-compte-android.dc.html). Everything the side
  // menu held that is not a section: the account (« Gérer le compte » opens Compte), the sync
  // line with « Synchroniser », Réglages and À propos.
  // Compte, Réglages and À propos open over the current section, with a back arrow.
  // iPad (task 2026-11-30-463, docs/mockups/tablette-compte.dc.html): the iPhone's content in a popover beside the sidebar,
  // its arrow at the sidebar's account row, without Réglages and À propos (they are in the sidebar).
  import { Popover, Sheet } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import SyncStatus from './SyncStatus.svelte';
  import SyncFailureRow from './SyncFailureRow.svelte';
  import { benthicPlusAccount, benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { navigation, openOver, openSettings, openAbout, closeSidebar } from '../lib/navigation.svelte.js';
  import { t } from '../lib/i18n.js';
  import { accountLock } from '../lib/locked-data.svelte.js';
  import { layout, ios, desktopApp } from '../lib/layout.svelte.js';
  import { choiceWaiting } from '../lib/account-sync-flows.svelte.js';
  import { isRelease } from '../lib/edition.js';
  import { devAccounts } from '../lib/dev-switch.js';
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import { openManageAccount } from '../lib/navigation.svelte.js';
  import { openBenthicPlus } from '../lib/open-offer.svelte.js';
  import { subscribeFromAccount } from '../lib/subscribe-direct.js';
  import { openBackup } from '../lib/navigation.svelte.js';
  import { loadProfile } from '../lib/profile.svelte.js';
  import { diverName } from '../lib/diver-name.svelte.js';
  import { accountEmail as emailOfAccount, sheetVariant } from '../lib/account-sheet.js';

  const email = $derived(emailOfAccount(benthicPlusAccount, logbook));
  // An account shows the diver's one name first (the account's, lib/diver-name.svelte.js) and the e-mail under it, in smaller
  // grey text (tasks 2026-11-19-312 and 1 December 2026); no name: the e-mail alone.
  const fullName = $derived(benthicPlusAccount.signedIn ? diverName() : '');
  const initial = $derived((fullName || email) ? (fullName || email).trim().charAt(0).toLocaleUpperCase() : '');
  const accountName = $derived(fullName || email || t('menu.noAccount'));
  const accountEmail = $derived(fullName ? email : '');
  // Android tablet (android-tablette-compte-autre-choix-attente-paysage, task 2026-12-06-520): the paused sync, right under the
  // account and before « Gérer le compte ».
  const pausedFirst = $derived(layout.rail && !ios && !desktopApp && choiceWaiting() && !logbook.loading && !logbook.error);
  const accountLine = $derived(
    t(logbook.email ? (logbook.mode === 'git' ? (logbook.benthicPlus ? 'menu.serverDives' : 'menu.gitDives') : 'menu.cloudDives') : 'menu.localDives', { n: logbook.dives.length }),
  );
  // iPad popover (tablette-compte.dc.html, task 2026-11-30-463) and iPhone sheet (ios-compte-abonne.dc.html): a logbook on the
  // Benthic server reads « Cloud · N plongées ».
  const iosLine = $derived(
    logbook.email && logbook.mode === 'git' && logbook.benthicPlus ? t('menu.cloudDives', { n: logbook.dives.length }) : accountLine,
  );

  // The three versions of the sheet (task 2026-11-18-281): without a Benthic+ account (the release edition's free
  // version), with one, and the alpha's or a cloud account's, which keeps what it had.
  const variant = $derived(sheetVariant({ release: isRelease, subscriber: benthicPlusSubscriber(), email: logbook.email }));
  const free = $derived(variant === 'free');
  const subscriber = $derived(variant === 'subscriber');
  // The diver's name is read when the sheet opens.
  $effect(() => {
    if (navigation.accountOpen && subscriber) loadProfile().catch((e) => console.error('Reading the profile', e));
  });

  // Back closes the sheet through the app's one Back dispatcher (lib/back-button.js), like every other sheet. The
  // sheet used to add « #compte » to the browser's history (task 2026-11-18-281, point 5); the routers own the history
  // and nothing is written to the browser's any more (docs/architecture.md, section 13).

  /** « Gérer le compte »: the new screen for a Benthic+ account, the account page for the others. */
  function manage() {
    navigation.accountOpen = false;
    closeSidebar();
    if (subscriber) openManageAccount();
    else openOver('/account');
  }

  /** The free sheet's doors into the Benthic+ screens. @param {'offer'|'signIn'} screen */
  function plus(screen) {
    navigation.accountOpen = false;
    closeSidebar();
    openBenthicPlus(screen, 'account');
  }

  /**
   * « S'abonner » (Christian, 10 December 2026): straight to the subscription, not the offer: the store's purchase sheet for a
   * signed-in account, else the e-mail sign-in first (lib/subscribe-direct.js). The Benthic+ rows still open the offer.
   */
  function subscribe() {
    void subscribeFromAccount({
      desktop: desktopApp,
      close: () => {
        navigation.accountOpen = false;
        closeSidebar();
      },
    });
  }

  /**
   * Closes the sheet, then opens a page over the current section.
   * @param {() => void} open
   */
  function go(open) {
    navigation.accountOpen = false;
    // iPad: the popover opened from the open sidebar, which folds with it (task 2026-12-01-470).
    closeSidebar();
    open();
  }

  /** iPad: the popover's arrow, measured from its bottom edge, points at the middle of the sidebar's account row. */
  const ARROW_FROM_BOTTOM = 46;

  /**
   * Places the iPad popover beside the sidebar, its arrow at the account row (Framework7 would put it above the row,
   * over the sidebar). It replaces the popover's own placement, which Framework7 runs again when the window changes size.
   * @param {any} popover a Framework7 popover
   */
  function place(popover) {
    const el = /** @type {HTMLElement|undefined} */ (popover?.el);
    const row = document.querySelector('.bc-nav-rail-account');
    const nav = row?.closest('.bc-nav-rail');
    if (!el || !row || !nav) return;
    const r = row.getBoundingClientRect();
    const center = r.top + r.height / 2;
    const height = el.offsetHeight;
    const top = Math.max(8, Math.min(center + ARROW_FROM_BOTTOM - height, window.innerHeight - height - 8));
    el.style.left = `${nav.getBoundingClientRect().right + 16}px`;
    el.style.top = `${top}px`;
    el.style.setProperty('--bc-account-popover-arrow', `${center - top}px`);
    el.style.transformOrigin = `0 ${center - top}px`;
  }

  /** @param {any} popover */
  function popoverOpen(popover) {
    popover.resize = () => place(popover);
  }
</script>

{#snippet iosBody(/** @type {boolean} */ popover)}
  <!-- iPhone (task 2026-11-14-127, appbar-tiroir-ios-ouvert.dc.html): a page sheet « Compte » with
       OK, in grouped lists: the account, the sync, then Réglages and À propos. The iPad's popover (`popover`): no OK, no
       Réglages and À propos. Its rows are buttons: `data-row` names
       them as the Android rows' addresses do (« #backup » there, data-row="backup" here), for the navigation tests. -->
  <div class="bc-account-sheet--ios" class:bc-account-sheet--ios-popover={popover}>
    <div class="bc-account-sheet--ios-bar">
      <span class="bc-account-sheet--ios-title">{t('account.title')}</span>
      {#if !popover}<button type="button" class="bc-account-sheet--ios-ok" onclick={() => (navigation.accountOpen = false)}>{t('dialog.ok')}</button>{/if}
    </div>
    {#if free}
      <!-- Free version (ios-compte-gratuit.dc.html, task 289): the logbook on this iPhone, « S'abonner », « Déjà abonné ? »,
           then the two Benthic+ rows that open the offer. -->
      <div class="bc-account-sheet--ios-group bc-account-sheet--ios-free">
        <div class="bc-account-sheet--ios-row bc-account-sheet--ios-identity">
          <span class="bc-account-sheet--initial bc-account-sheet--silhouette" aria-hidden="true"><Icon name="person" size={26} weight={2} /></span>
          <span class="bc-account-sheet--texts">
            <span class="bc-account-sheet--name">{t(popover ? 'account.free.deviceIpad' : 'account.free.deviceIos')}</span>
            <span class="bc-account-sheet--line">{t('logbook.count', { n: logbook.dives.length })}</span>
          </span>
        </div>
        <div class="bc-account-sheet--ios-offer">
          <button type="button" class="bc-account-sheet--subscribe" onclick={subscribe}>{t('benthicPlus.offer.subscribe')}</button>
          <span class="bc-account-sheet--already">{t('benthicPlus.offer.already')}&nbsp;<button type="button" class="bc-account-sheet--sign-in" onclick={() => plus('signIn')}>{t('benthicPlus.offer.signIn')}</button></span>
          {#if benthicPlusAccount.signedIn}<button type="button" class="bc-outlined-button bc-account-sheet--manage-expired" data-row="manage-expired" onclick={() => go(openManageAccount)}>{t('nav.manageAccount')}</button>{/if}
        </div>
      </div>
      {#if devAccounts}{#await import('./DevToolsRow.svelte') then dev}{@const DevToolsRow = dev.default}<DevToolsRow />{/await}{/if}
      <div class="bc-account-sheet--ios-group">
        <button type="button" class="bc-account-sheet--ios-row" data-row="offer-sync" onclick={() => plus('offer')}>
          <Icon name="cloudOutline" size={22} weight={2} />
          <span class="bc-account-sheet--row-label">
            <BenthicPlusChip onSheet ios />
            {t('account.free.sync')}
            <span class="bc-account-sheet--row-line">{t('account.free.syncText')}</span>
          </span>
          <Icon name="chevron" size={20} />
        </button>
        <button type="button" class="bc-account-sheet--ios-row" data-row="offer-profile" onclick={() => plus('offer')}>
          <Icon name="person" size={22} weight={2} />
          <span class="bc-account-sheet--row-label">
            <BenthicPlusChip onSheet ios />
            {t('gear.profile.title')}
            <span class="bc-account-sheet--row-line">{t('gear.profile.cardLine')}</span>
          </span>
          <Icon name="chevron" size={20} />
        </button>
      </div>
    {:else}
        <!-- An account (ios-compte-abonne.dc.html): the e-mail, with the « + » chip for Benthic+, « Gérer le compte », the
           sync state with its second line (« Synchronisé il y a … », « Dernière vérification à … », task 427); no
           « Synchroniser ». -->
      <div class="bc-account-sheet--ios-group">
        <div class="bc-account-sheet--ios-row bc-account-sheet--ios-identity">
          <span class="bc-account-sheet--initial" aria-hidden="true">
            {#if initial}{initial}{:else}<Icon name="account" size={22} weight={2} />{/if}
          </span>
          <span class="bc-account-sheet--texts">
            <span class="bc-account-sheet--name">
              {accountName}
              {#if subscriber}<span class="bc-account-sheet--plus-dot" aria-hidden="true">+</span><span class="bc-sr-only">{t('benthicPlus.chipName')}</span>{/if}
            </span>
            {#if accountEmail}<span class="bc-account-sheet--email">{accountEmail}</span>{/if}
            <span class="bc-account-sheet--line">{iosLine}</span>
          </span>
        </div>
        <button type="button" class="bc-account-sheet--ios-row bc-account-sheet--ios-link" onclick={manage}>
          <Icon name="account" />
          <span class="bc-account-sheet--row-label">{t('nav.manageAccount')}</span>
          <Icon name="chevron" size={20} />
        </button>
        {#if !logbook.loading && !logbook.error}
          {#if logbook.syncFailure}
            <div class="bc-account-sheet--ios-row"><SyncFailureRow /></div>
          {:else if logbook.conflict && logbook.conflictLater}
            <div class="bc-account-sheet--ios-row"><SyncFailureRow conflict /></div>
          {:else}
            <div class="bc-account-sheet--ios-row bc-account-sheet--ios-sync">
              <SyncStatus sync={logbook.sync} pending={logbook.pending} progress={logbook.syncProgress} live={false} detail />
            </div>
          {/if}
        {/if}
      </div>
      {#if devAccounts}{#await import('./DevToolsRow.svelte') then dev}{@const DevToolsRow = dev.default}<DevToolsRow />{/await}{/if}
      {#if isRelease && !desktopApp}
        <!-- « Sauvegarde et restauration » (tasks 290, 291): the diver profile is a main destination now (task 2026-11-23-347). -->
        <div class="bc-account-sheet--ios-group">
          {#if subscriber}
            <!-- « Sauvegarde et restauration » (task 290; ios-compte-abonne): its own page. -->
            <button type="button" class="bc-account-sheet--ios-row" data-row="backup" onclick={() => go(openBackup)}>
              <Icon name="history" />
              <span class="bc-account-sheet--row-label">
                {t('account.sheet.backup')}
                <span class="bc-account-sheet--row-line">{t('account.sheet.backupText')}</span>
              </span>
              <Icon name="chevron" size={20} />
            </button>
            {#if accountLock.locked}
              <button type="button" class="bc-account-sheet--ios-row" data-row="pair" onclick={() => go(accountLock.onpair)}>
                <Icon name="lock" />
                <span class="bc-account-sheet--row-label">
                  {t('accountSync.pair.lockedEntry')}
                  <span class="bc-account-sheet--row-line bc-account-sheet--row-line-locked">{t('accountSync.pair.lockedLine')}</span>
                </span>
                <Icon name="chevron" size={20} />
              </button>
            {/if}
          {/if}
        </div>
      {/if}
    {/if}
    {#if !popover}
    <div class="bc-account-sheet--ios-group">
      <button type="button" class="bc-account-sheet--ios-row" data-row="settings" onclick={() => go(openSettings)}>
        <Icon name="settings" />
        <span class="bc-account-sheet--row-label">{t('settings.title')}</span>
        <Icon name="chevron" size={20} />
      </button>
      <button type="button" class="bc-account-sheet--ios-row" onclick={() => go(openAbout)}>
        <Icon name="info" />
        <span class="bc-account-sheet--row-label">{t('about.title')}</span>
        <Icon name="chevron" size={20} />
      </button>
    </div>
    {/if}
  </div>
{/snippet}

{#if ios && layout.rail}
<!-- iPad: a popover beside the sidebar (Framework7's, placed by `place`), with no dimmed backdrop, as iPadOS draws one. -->
<Popover
  class="bc-account-popover"
  opened={navigation.accountOpen}
  backdrop={false}
  closeByOutsideClick
  onPopoverOpen={popoverOpen}
  onPopoverClosed={() => (navigation.accountOpen = false)}
  aria-label={t(free ? 'nav.accountLabelFree' : 'nav.accountSheet')}
>
  {@render iosBody(true)}
</Popover>
{:else}
<!-- Tablet (task 2026-11-14-126): a 360 dp panel next to the rail, over the scrim. -->
<Sheet
  class="bc-account-sheet{layout.rail ? ' bc-account-sheet--floating' : ''}"
  opened={navigation.accountOpen}
  onSheetClosed={() => (navigation.accountOpen = false)}
  backdrop
  swipeToClose
  push={false}
  aria-label={t(free ? 'nav.accountLabelFree' : 'nav.accountSheet')}
>
  {#if ios}
  {@render iosBody(false)}
  {:else}
  <!-- Tablet (task 2026-12-07-547, android-tablette-compte-gratuit-paysage): the phone's menu with a larger header, white boxes
       with 16 dp corners 12 dp from both sides, a full-width line between two items of a box. -->
  <div class="bc-account-sheet--content" class:bc-account-sheet--wide={layout.rail}>
    <div class="bc-account-sheet--head">
      <span aria-hidden="true"></span>
      <!-- Centred on the sheet's width: an empty 48 dp slot on the left balances the ✕ on the right (task 2026-11-18-281).
           The simple logo with relief (the same drawing in both files, no inline gradient to share) (task 2026-11-14-123). -->
      <span class="bc-account-sheet--brand">
        <img class="bc-account-sheet--logo bc-account-sheet--light" src="/logo-light.svg" alt="" width="24" height="24" />
        <img class="bc-account-sheet--logo bc-account-sheet--dark" src="/logo-dark.svg" alt="" width="24" height="24" />
        <!-- A subscriber's sheet: a small round « + » after the name, read « Benthic Plus » (task 2026-11-18-282). -->
        {#if subscriber}
          <span class="bc-account-sheet--title"><span aria-hidden="true">{t('menu.title')}<span class="bc-account-sheet--plus-dot">+</span></span><span class="bc-sr-only">{t('benthicPlus.chipName')}</span></span>
        {:else}
          <span class="bc-account-sheet--title">{t('menu.title')}</span>
        {/if}
      </span>
      <button type="button" class="bc-account-sheet--close" onclick={() => (navigation.accountOpen = false)}>
        <Icon name="close" /><span class="bc-sr-only">{t('nav.close')}</span>
      </button>
    </div>

    {#if free}
    <!-- Free version (docs/mockups-release/nav-compte-gratuit-android.dc.html): the logbook on this device, the offer, and
         the two Benthic+ rows that open it. No e-mail, no sync line. -->
    <div class="bc-account-sheet--card bc-account-sheet--identity bc-account-sheet--free">
      <div class="bc-account-sheet--account">
        <span class="bc-account-sheet--initial bc-account-sheet--silhouette" aria-hidden="true"><Icon name="account" size={22} weight={2} /></span>
        <span class="bc-account-sheet--texts">
          <span class="bc-account-sheet--name">{t('account.free.device')}</span>
          <span class="bc-account-sheet--line">{logbook.dives.length ? t('logbook.count', { n: logbook.dives.length }) : t('welcomeSteps.bandNoDives')}</span>
        </span>
      </div>
      <div class="bc-account-sheet--offer">
        <button type="button" class="bc-account-sheet--subscribe" onclick={subscribe}>{t('benthicPlus.offer.subscribe')}</button>
        <span class="bc-account-sheet--already">{t('benthicPlus.offer.already')}&nbsp;<button type="button" class="bc-account-sheet--sign-in" onclick={() => plus('signIn')}>{t('benthicPlus.offer.signIn')}</button></span>
        {#if benthicPlusAccount.signedIn}<button type="button" class="bc-outlined-button bc-account-sheet--manage-expired" data-row="manage-expired" onclick={() => go(openManageAccount)}>{t('nav.manageAccount')}</button>{/if}
      </div>
    </div>
    {#if devAccounts}{#await import('./DevToolsRow.svelte') then dev}{@const DevToolsRow = dev.default}<DevToolsRow />{/await}{/if}
    {#if isRelease && !desktopApp}
      <div class="bc-account-sheet--card">
        <a href="#offer-sync" class="bc-press bc-account-sheet--row bc-account-sheet--plus-row" onclick={(e) => (e.preventDefault(), plus('offer'))}>
          <Icon name="cloudDownload" />
          <span class="bc-account-sheet--row-label">
            <BenthicPlusChip onSheet />
            <span class="bc-account-sheet--row-title">{t('account.free.sync')}</span>
            <span class="bc-account-sheet--row-line">{t('account.free.syncText')}</span>
          </span>
          <Icon name="chevron" size={20} />
        </a>
        <div class="bc-account-sheet--divider bc-account-sheet--margin"></div>
        <a href="#offer-profile" class="bc-press bc-account-sheet--row bc-account-sheet--plus-row" onclick={(e) => (e.preventDefault(), plus('offer'))}>
          <Icon name="briefcase" />
          <span class="bc-account-sheet--row-label">
            <BenthicPlusChip onSheet />
            <span class="bc-account-sheet--row-title">{t('gear.profile.title')}</span>
            <span class="bc-account-sheet--row-line">{t('gear.profile.cardLine')}</span>
          </span>
          <Icon name="chevron" size={20} />
        </a>
      </div>
    {/if}
    {:else}
    <div class="bc-account-sheet--card bc-account-sheet--identity">
      <div class="bc-account-sheet--account">
        <span class="bc-account-sheet--initial" aria-hidden="true">
          {#if initial}{initial}{:else}<Icon name="account" size={22} weight={2} />{/if}
        </span>
        <span class="bc-account-sheet--texts">
          <span class="bc-account-sheet--name">{accountName}</span>
          {#if accountEmail}<span class="bc-account-sheet--email">{accountEmail}</span>{/if}
          <span class="bc-account-sheet--line">{accountLine}</span>
        </span>
      </div>
      {#if !pausedFirst}
        <div class="bc-account-sheet--manage">
          <button type="button" class="bc-outlined-button" onclick={manage}>{t('nav.manageAccount')}</button>
        </div>
      {/if}
      {#if !logbook.loading && !logbook.error}
        {#if !pausedFirst}<div class="bc-account-sheet--divider"></div>{/if}
        <div class="bc-account-sheet--sync">
          {#if logbook.syncFailure}
            <SyncFailureRow />
          {:else if logbook.conflict && logbook.conflictLater}
            <SyncFailureRow conflict />
          {:else}
            <!-- The state under « Gérer le compte », after a divider; on a tablet on one line (to-do #236). On the phone, under it,
                 what sync does by itself: no « Synchroniser » button (task 2026-11-23-356). -->
            <SyncStatus sync={logbook.sync} pending={logbook.pending} progress={logbook.syncProgress} live={false} detail={layout.rail ? 'inline' : true} />
          {/if}
        </div>
      {/if}
      {#if pausedFirst}
        <div class="bc-account-sheet--manage">
          <button type="button" class="bc-outlined-button" onclick={manage}>{t('nav.manageAccount')}</button>
        </div>
      {/if}
    </div>

    {#if devAccounts}{#await import('./DevToolsRow.svelte') then dev}{@const DevToolsRow = dev.default}<DevToolsRow />{/await}{/if}

    <!-- Release edition: for a Benthic+ account « Sauvegarde et restauration » (tasks 290 and 291); « Mon profil de plongeur » left
         the sheet for the Profil destination of the navigation (task 2026-11-23-347). -->
    {#if isRelease && !desktopApp}
      <div class="bc-account-sheet--card">
        {#if subscriber}
          <a href="#backup" class="bc-press bc-account-sheet--row bc-account-sheet--profile" onclick={(e) => (e.preventDefault(), go(openBackup))}>
            <Icon name="history" />
            <span class="bc-account-sheet--row-label">
              {t('account.sheet.backup')}
              <span class="bc-account-sheet--row-line">{t('account.sheet.backupText')}</span>
            </span>
            <Icon name="chevron" size={20} />
          </a>
          {#if accountLock.locked}
            <div class="bc-account-sheet--divider bc-account-sheet--margin"></div>
            <a href="#pair" class="bc-press bc-account-sheet--row bc-account-sheet--profile" data-row="pair" onclick={(e) => (e.preventDefault(), go(accountLock.onpair))}>
              <Icon name="lock" />
              <span class="bc-account-sheet--row-label">
                {t('accountSync.pair.lockedEntry')}
                <span class="bc-account-sheet--row-line bc-account-sheet--row-line-locked">{t('accountSync.pair.lockedLine')}</span>
              </span>
              <Icon name="chevron" size={20} />
            </a>
          {/if}
        {/if}
      </div>
    {/if}
    {/if}

    <!-- Desktop: Réglages and À propos leave the sheet (rail, or the Mac's menu bar; task 2026-11-15-169). -->
    {#if !desktopApp}
    <div class="bc-account-sheet--card">
      <a href="#settings" class="bc-press bc-account-sheet--row" onclick={(e) => (e.preventDefault(), go(openSettings))}>
        <Icon name="settings" />
        <span class="bc-account-sheet--row-label">{t('settings.title')}</span>
        <Icon name="chevron" size={20} />
      </a>
      <div class="bc-account-sheet--divider bc-account-sheet--inset"></div>
      <a href="#about" class="bc-press bc-account-sheet--row" onclick={(e) => (e.preventDefault(), go(openAbout))}>
        <Icon name="info" />
        <span class="bc-account-sheet--row-label">{t('about.title')}</span>
        <Icon name="chevron" size={20} />
      </a>
    </div>
    {/if}
  </div>
  {/if}
</Sheet>
{/if}

<style>
  @layer bc.components {
    :global(.sheet-modal.bc-account-sheet) {
      --f7-sheet-bg-color: var(--bc-drawer);
      height: auto;
      /* 36 dp corners (task 2026-11-14-158). */
      border-radius: 36px 36px 0 0;
    }

    :global(.sheet-modal.bc-account-sheet.bc-account-sheet--floating) {
      left: calc(var(--bc-nav-width) + var(--bc-safe-left) + 8px);
      bottom: calc(16px + var(--bc-safe-bottom));
      /* As wide as its longest text, so that every line holds on one line (to-do #212): at least 360 dp, at most the
         room beside the rail. */
      width: max-content;
      min-width: 360px;
      max-width: calc(100vw - var(--bc-nav-width) - var(--bc-safe-left) - var(--bc-safe-right) - 24px);
      border-radius: 36px;
      box-shadow: 0 2px 6px rgb(0 0 0 / 0.15), 0 8px 24px rgb(0 0 0 / 0.12);

      .bc-account-sheet--content {
        padding-bottom: 12px;
      }
    }

    /* iPhone: grouped lists on the grouped background, 10 pt corners at the top. */
    :global(.ios .sheet-modal.bc-account-sheet) {
      --f7-sheet-bg-color: var(--bc-background);
      border-radius: 10px 10px 0 0;
    }

    .bc-account-sheet--ios {
      padding: 0 16px calc(16px + var(--bc-safe-bottom));
    }

    /* Title centred, « OK » at the end: three columns. */
    .bc-account-sheet--ios-bar {
      height: 56px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
    }

    .bc-account-sheet--ios-title {
      grid-column: 2;
      font-size: 17px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-account-sheet--ios-ok {
      grid-column: 3;
      justify-self: end;
      /* Its own width, « OK » against the right margin (Framework7 gives a button the column's width). */
      width: auto;
      min-width: 44px;
      height: 44px;
      padding: 0;
      text-align: end;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 17px;
      font-weight: 600;
    }

    /* ios-compte-abonne / ios-compte-gratuit: 8 pt under the bar, 24 pt between the groups. */
    .bc-account-sheet--ios-group {
      margin-top: 24px;
      border-radius: 10px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-account-sheet--ios-row {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      padding: 10px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 17px;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 12px;

      /* The separator starts under the text, 52 pt from the group's edge (the mock-ups' inset). */
      & + .bc-account-sheet--ios-row {
        position: relative;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 52px;
          right: 0;
          height: 0.5px;
          background: var(--bc-separator);
        }
      }

      :global(.bc-sync-status) {
        padding: 0;
        font-size: 15px;
      }
    }

    .bc-account-sheet--ios-bar + .bc-account-sheet--ios-group {
      margin-top: 8px;
    }

    .bc-account-sheet--ios-sync {
      justify-content: space-between;
      padding-block: 6px;
    }

    .bc-account-sheet--ios-identity {
      min-height: 72px;
      padding-block: 12px;
    }

    /* The identity of the mock-ups: a 48 pt avatar, the name in 17 pt semibold, the line in 13 pt. */
    .bc-account-sheet--ios {
      .bc-account-sheet--name {
        font-size: 17px;
        font-weight: 600;
      }

      .bc-account-sheet--texts {
        gap: 1px;
      }

      .bc-account-sheet--line {
        font-size: 13px;
      }

      .bc-account-sheet--initial {
        width: 48px;
        height: 48px;
        border-radius: 24px;
        font-size: 21px;
      }

      /* The « + » after the e-mail: a 16 pt pill. */
      .bc-account-sheet--plus-dot {
        width: auto;
        height: 16px;
        margin-left: 6px;
        padding: 0 5px;
        border-radius: 8px;
        font-size: 12px;
        line-height: 16px;
      }
    }

    /* The chip keeps its own width above the title; the row's icons are the accent colour (the mock-ups' blue). */
    .bc-account-sheet--ios-row :global(.bc-plus-chip) {
      align-self: flex-start;
    }

    .bc-account-sheet--ios-row > :global(.bc-icon) {
      color: var(--bc-secondary);
      flex: none;
    }

    /* The chevron after the label: the iOS grey of the mock-ups. */
    .bc-account-sheet--ios-row > .bc-account-sheet--row-label ~ :global(.bc-icon) {
      color: var(--bc-ios-chevron);
    }

    .bc-account-sheet--ios-sync :global(.bc-sync-status) {
      flex: 1;
      min-width: 0;
    }

    .bc-account-sheet--ios-sync :global(.bc-sync-status--pending) {
      color: var(--bc-pending);
    }

    /* « Déjà abonné ? Se connecter » as one 15 pt line: the card ends 14 pt under it, as in ios-compte-gratuit.dc.html.
       The link keeps a 44 pt touch target through padding cancelled by a negative margin, not through added height. */
    .bc-account-sheet--ios-offer .bc-account-sheet--already {
      justify-content: center;
      min-height: 0;
      font-size: 15px;
      line-height: 20px;

      .bc-account-sheet--sign-in {
        padding: 12px 4px;
        margin: -12px -4px;
        color: var(--bc-secondary);
        font-weight: 400;
      }
    }

    /* The free card's row: 14 pt above the disc, 10 pt down to « S’abonner » (the mock-up's padding and gap). */
    .bc-account-sheet--ios-free .bc-account-sheet--ios-identity {
      padding-block: 14px 10px;
      min-height: 0;
    }

    /* The free card: the row, then the offer button and « Déjà abonné ? » under it. */
    .bc-account-sheet--ios-offer {
      padding: 0 16px 14px;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      text-align: center;
    }

    /* The free card (ios-compte-gratuit.dc.html): the dark grey disc with a white silhouette, the 44 pt « S’abonner » in
       the accent blue with 12 pt corners. */
    .bc-account-sheet--ios-free {
      .bc-account-sheet--silhouette {
        background: var(--bc-account-free-avatar);
        color: #FFFFFF;
      }

      .bc-account-sheet--subscribe {
        width: 100%;
        height: 44px;
        padding: 0 16px;
        border-radius: 12px;
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);
        font-size: 17px;
        font-weight: 600;
      }
    }

    .bc-account-sheet--ios-link {
      color: var(--bc-secondary);
    }

    /* iPad popover (tablette-compte.dc.html): 380 pt wide, 13 pt corners, on the grouped background, an arrow on its left
       edge at the sidebar's account row (`place`). Not Framework7's glass: the same plain surface as the iPhone sheet. */
    :global(.popover.bc-account-popover) {
      --f7-popover-width: 380px;
      --f7-popover-border-radius: 13px;
      border-radius: 13px;
      background: var(--bc-background);
      box-shadow: 0 10px 40px rgb(0 0 0 / 0.22), 0 0 0 0.5px rgb(0 0 0 / 0.08);

      &::before {
        content: '';
        position: absolute;
        left: -9px;
        top: calc(var(--bc-account-popover-arrow, 50%) - 10px);
        border-block: 10px solid transparent;
        border-right: 10px solid var(--bc-background);
      }

      :global(.popover-inner) {
        max-height: calc(100vh - 16px);
        background: none;
        box-shadow: none;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        transform: none;
      }
    }

    .bc-account-sheet--ios-popover {
      padding: 0 16px 16px;

      .bc-account-sheet--ios-bar {
        height: 52px;
      }

      .bc-account-sheet--ios-bar + .bc-account-sheet--ios-group {
        margin-top: 0;
      }
    }

    .bc-account-sheet--content {
      padding: 8px 8px calc(16px + var(--bc-safe-bottom));
    }

    .bc-account-sheet--head {
      height: 48px;
      display: grid;
      grid-template-columns: 48px minmax(0, 1fr) 48px;
      align-items: center;
    }

    .bc-account-sheet--brand {
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .bc-account-sheet--plus-dot {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      margin-left: 3px;
      border-radius: 9px;
      background: var(--bc-account-chip);
      color: var(--bc-account-chip-ink);
      font-size: 14px;
      line-height: 1;
      font-weight: 700;
      vertical-align: 1px;
    }

    .bc-account-sheet--close {
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-account-sheet--dark,
    :global(html.dark) .bc-account-sheet--light {
      display: none;
    }

    :global(html.dark) .bc-account-sheet--dark {
      display: block;
    }

    .bc-account-sheet--title {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 16px;
      font-weight: 500;
      color: var(--bc-text);
    }

    /* The white cards: 28 dp corners; the identity card (the first) 12 dp narrower on each side (task 2026-11-14-158). */
    .bc-account-sheet--card {
      margin-top: 8px;
      border-radius: 28px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-account-sheet--identity {
      margin-left: 12px;
      margin-right: 12px;
    }

    .bc-account-sheet--account {
      padding: 16px;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-account-sheet--initial {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 600;
    }

    .bc-account-sheet--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-account-sheet--name {
      font-size: 16px;
      font-weight: 500;
      color: var(--bc-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-account-sheet--email {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-account-sheet--line {
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-account-sheet--manage {
      padding: 0 16px 16px 68px;
    }

    .bc-account-sheet--divider {
      height: 1px;
      background: var(--bc-row-divider);

      &.bc-account-sheet--inset {
        margin-left: 56px;
      }
    }

    .bc-account-sheet--sync {
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;

      :global(.bc-sync-status) {
        padding: 0;
        font-size: 14px;
        color: var(--bc-text-2);
      }

      :global(.bc-sync-status--pending) {
        color: var(--bc-pending);
      }

      :global(.bc-sync-status--second) {
        color: var(--bc-text-2);
      }
    }

    .bc-account-sheet--row {
      min-height: 56px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 16px;
      color: var(--bc-text);
      text-decoration: none;
      font-size: 16px;
    }

    .bc-account-sheet--row-label {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    .bc-account-sheet--row-line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* « À approuver sur un autre de vos appareils »: the warning colour (pending). */
    .bc-account-sheet--row-line-locked {
      color: var(--bc-pending);
    }

    /* Free version (task 2026-11-18-281): the grey silhouette, « S'abonner », « Déjà abonné ? Se connecter », the Benthic+ rows. */
    .bc-account-sheet--silhouette {
      background: var(--bc-surface-container-high);
      color: var(--bc-text-2);
    }

    .bc-account-sheet--offer {
      padding: 0 16px 12px 68px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    /* A signed-in account whose subscription ended keeps its way to « Gérer le compte » and the account's deletion (to-do #239). */
    .bc-account-sheet--manage-expired {
      margin-top: 8px;
    }

    .bc-account-sheet--subscribe {
      width: auto;
      height: 40px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-release-row-main);
      color: var(--bc-release-on-panel);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }

    .bc-account-sheet--already {
      min-height: 40px;
      display: inline-flex;
      align-items: center;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-account-sheet--sign-in {
      width: auto;
      padding: 10px 4px;
      margin: 0 -4px;
      border: none;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;
    }

    .bc-account-sheet--plus-row {
      min-height: 64px;
      padding-top: 8px;
      padding-bottom: 8px;
      & .bc-account-sheet--row-label {
        gap: 2px;
        font-size: 16px;

        :global(.bc-plus-chip) {
          align-self: flex-start;
          height: 22px;
          margin-bottom: 2px;
          border-radius: 11px;
          padding: 0 8px 0 6px;
      }
      }
    }

    .bc-account-sheet--divider.bc-account-sheet--margin {
      margin: 0 16px;
    }

    /* « Mon profil de plongeur » of a Benthic+ account: the chip above the title, the overdue pieces in red. */
    .bc-account-sheet--profile {
      padding-block: 10px;
    }

    .bc-account-sheet--profile .bc-account-sheet--row-label {
      font-size: 16px;
      gap: 2px;

      :global(.bc-plus-chip) {
        align-self: flex-start;
        height: 22px;
        margin-bottom: 2px;
        border-radius: 11px;
        padding: 0 8px 0 6px;
      }
    }

    /* Tablet (task 2026-12-07-547, android-tablette-compte-gratuit-paysage, android-tablette-carnet-vide-compte-paysage): a
       380 dp menu with 20 dp corners, the logo (28 dp) and « Benthic » (20 sp, 600) centred over a 40 dp « × », three white
       boxes with 16 dp corners, 12 dp from the sides and 8 dp apart, and a full-width line between the two items of a box. */
    :global(.sheet-modal.bc-account-sheet.bc-account-sheet--floating) {
      min-width: 380px;
      border-radius: 20px;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }

    .bc-account-sheet--content.bc-account-sheet--wide {
      padding: 12px 0;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .bc-account-sheet--head {
        height: auto;
        min-height: 40px;
        grid-template-columns: 56px minmax(0, 1fr) 56px;
      }

      .bc-account-sheet--brand {
        gap: 10px;
      }

      .bc-account-sheet--logo {
        width: 28px;
        height: 28px;
      }

      .bc-account-sheet--title {
        font-size: 20px;
        line-height: 28px;
        font-weight: 600;
      }

      .bc-account-sheet--close {
        justify-self: end;
        width: 40px;
        height: 40px;
        margin-right: 8px;
        border-radius: 20px;

        :global(.bc-icon) {
          width: 22px;
          height: 22px;
        }
      }

      .bc-account-sheet--card {
        margin: 0 12px;
        padding: 4px 0;
        border-radius: 16px;
      }

      .bc-account-sheet--account {
        padding: 12px 16px;
        gap: 14px;
      }

      .bc-account-sheet--initial {
        width: 48px;
        height: 48px;
        border-radius: 24px;

        :global(.bc-icon) {
          width: 26px;
          height: 26px;
        }
      }

      .bc-account-sheet--name {
        font-weight: 600;
      }

      .bc-account-sheet--line {
        font-size: 13px;
      }

      .bc-account-sheet--offer {
        padding-left: 78px;
      }

      .bc-account-sheet--subscribe,
      .bc-account-sheet--sign-in {
        font-weight: 600;
      }

      .bc-account-sheet--manage {
        padding-left: 78px;
      }

      .bc-account-sheet--row {
        min-height: 56px;
        padding: 8px 16px;
        gap: 14px;
        box-sizing: border-box;
        font-size: 15px;

        > :global(.bc-icon:first-child) {
          width: 22px;
          height: 22px;
        }
      }

      .bc-account-sheet--row-label {
        gap: 0;
        font-size: 15px;
      }

      .bc-account-sheet--row-title {
        font-weight: 600;
      }

      .bc-account-sheet--row-line {
        font-size: 13px;
        line-height: normal;
      }

      /* The line between the two items of a box runs across the whole box. */
      .bc-account-sheet--divider.bc-account-sheet--margin,
      .bc-account-sheet--divider.bc-account-sheet--inset {
        margin: 0;
        background: var(--bc-account-menu-divider);
      }
    }
  }
</style>
