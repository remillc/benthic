<script>
  // @ts-check
  // « Gérer le compte » of a Benthic+ account (task 2026-11-18-281; mock-ups docs/mockups-release/
  // compte-android-connecte, android-tablette-compte-gerer-paysage, bureau-compte-gerer): the account and its sign-in
  // method, the subscription (managed in the store, never here), the photo and video space, the diver's data, and the
  // deletion of the account. One body for the phone's page and for the dialog of a tablet and of the desktop (`columns`).
  // `grouped`: iOS grouped lists, on the iPad's sheet (task 2026-11-30-463, tablette-compte-gerer.dc.html) and on the
  // iPhone's page (compte-ios-connecte.dc.html, Christian's decision of 1 December 2026): headings in capitals, the notes
  // under their card, 44 pt rows with a plain icon; on the iPhone the deletion row has no icon.
  // What the server cannot tell yet (lib/benthic-plus-account.js) shows a placeholder, never a made-up number.
  // The account's name (task 2026-12-01-465), which is the diver's one name (lib/diver-name.svelte.js, 1 December 2026): above
  // the e-mail, with a pencil that opens « Modifier le nom » (components/AccountNameDialog.svelte; on iPhone and iPad the alert
  // of lib/account-name.js). No name yet: the e-mail alone, the pencil still there and the field empty.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import googleLogo from '../assets/brands/google-g.svg?raw';
  import appleLogoBlack from '../assets/brands/apple-logo-black.svg';
  import appleLogoWhite from '../assets/brands/apple-logo-white.svg';
  import { logbook, signOut } from '../lib/logbook.svelte.js';
  import { showSection } from '../lib/navigation.svelte.js';
  import AccountNameDialog from './AccountNameDialog.svelte';
  import { deleteServerAccount, downloadMyData } from '../lib/benthic-plus-account.js';
  import { accountOverview, diverName, refreshAccountName, saveDiverName } from '../lib/diver-name.svelte.js';
  import { askAccountNameIos } from '../lib/account-name.js';
  import { accountEmail, spaceUse, storeSubscriptionsUrl, subscriptionDisplay, subscriptionStore } from '../lib/account-sheet.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { formatDate } from '../lib/format.js';
  import { formatStorageSize } from '../lib/storage-format.js';
  import { desktopApp, ios } from '../lib/layout.svelte.js';
  import { t, tValue } from '../lib/i18n.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { accountSync, readAccountKeys } from '../lib/account-sync.svelte.js';
  import { askNewRecoveryKey, holdsAccountKey } from '../lib/account-sync-flows.svelte.js';
  import { recoveryRow } from '../lib/recovery-key-renew.js';
  import { openIncluded, openPlans } from '../lib/open-offer.svelte.js';
  import DesktopPlanSheet from './DesktopPlanSheet.svelte';

  /**
   * `columns`: the dialog's two columns. `grouped`: iOS grouped lists (iPhone and iPad). `onclose`: leaves the page or the dialog
   * (after signing out or deleting).
   * @type {{ columns?: boolean, grouped?: boolean, onclose: () => void }}
   */
  let { columns = false, grouped = false, onclose } = $props();

  const APP_ID = 'app.benthicdivelog';

  // The server's answer, shared with every place that shows the name (lib/diver-name.svelte.js): read again when the page
  // opens; renamed on another device, the push channel has it read again there.
  const overview = $derived(accountOverview());
  onMount(() => void refreshAccountName());

  // The overview's e-mail, else the signed-in Benthic+ account's (a server logbook's git username is not an e-mail).
  const email = $derived(overview?.email || accountEmail(benthicPlusAccount, logbook));
  const method = $derived(overview?.signInMethod ?? '');
  // A store subscription, or a Benthic+ given by hand in the console (lib/account-sheet.js): a grant has no price and no store.
  const plan = $derived(subscriptionDisplay(overview, ios));
  const granted = $derived(plan.kind === 'grant');
  const store = $derived(plan.kind === 'store' || plan.kind === 'lifetime' ? plan.store : subscriptionStore(undefined, ios));
  // Benthic+ for life (task 2026-12-22-648): « Forfait » instead of « Abonnement », nothing to manage, and while a yearly subscription
  // still renews, the reminder to cancel it in its own store.
  const lifetime = $derived(plan.kind === 'lifetime' ? plan : null);
  const yearlyStore = $derived(lifetime?.yearly?.store ?? store);
  // « Voir les offres » (a yearly subscriber, on a phone or a tablet: the desktop app sells nothing): the offer in subscriber mode.
  const seeOffers = $derived(plan.kind === 'store' && !desktopApp);
  const storeName = $derived(t(store === 'apple' ? 'account.manage.appStore' : 'account.manage.googlePlay'));
  // Who manages the subscription, said first (task 2026-11-29-432): Google Play (on the desktop: on the phone that bought it) or the
  // App Store; a grant says it costs nothing.
  const storeNoteKey = $derived(granted ? 'account.manage.grantNote' : store === 'apple' ? 'account.manage.storeNoteApple' : desktopApp ? 'account.manage.storeNoteDesktop' : 'account.manage.storeNote');
  const price = $derived((plan.kind === 'store' && plan.price) || t('benthicPlus.offer.price'));
  const renews = $derived(plan.kind === 'store' ? plan.renewsOn : '');
  const space = $derived(spaceUse(overview?.storage?.usedBytes, overview?.storage?.limitBytes));
  const limit = $derived(formatStorageSize(space.limit));
  // The diver's name: first, with the e-mail under it in smaller grey text.
  const fullName = $derived(diverName());
  const initial = $derived((fullName || email).trim().charAt(0).toLocaleUpperCase());

  let editingName = $state(false);
  /** The desktop app's « Ce qui est inclus »: « Votre forfait » (bureau-compte-a-vie); a phone or a tablet opens the Benthic+ list. */
  let planSheet = $state(false);
  const showIncluded = () => (desktopApp ? (planSheet = true) : openIncluded());

  // « Clé de secours » (task 2026-12-06-521): only on a device that holds the account key, not while the data are locked.
  let keyHeld = $state(false);
  let recoveryFile = $state(false);
  onMount(() => {
    void holdsAccountKey().then((held) => (keyHeld = held), () => {});
    void readAccountKeys().then((keys) => (recoveryFile = !!keys.recovery), () => {});
  });
  const recovery = $derived(recoveryRow({ signedIn: !!benthicPlusAccount.signedIn, keyHeld, keyMissing: accountSync.keyMissing, hasRecovery: recoveryFile || accountSync.hasRecovery }));
  /** Material Symbols « key » (filled), as the mock-ups draw it. */
  const KEY_ICON = 'M280-400q-33 0-56.5-23.5T200-480q0-33 23.5-56.5T280-560q33 0 56.5 23.5T360-480q0 33-23.5 56.5T280-400Zm0 160q-100 0-170-70T40-480q0-100 70-170t170-70q67 0 121.5 33t86.5 87h352l120 120-180 180-80-60-80 60-85-60h-47q-32 54-86.5 87T280-240Zm0-80q56 0 98.5-34t56.5-86h125l58 41 82-61 71 55 75-75-40-40H435q-14-52-56.5-86T280-640q-66 0-113 47t-47 113q0 66 47 113t113 47Z';

  // The line icons of these screens, copied from their mock-ups (Christian's decision of 1 December 2026): Android, tablet
  // and desktop (compte-android-connecte, android-tablette-compte-gerer-paysage, bureau-compte-gerer), iPhone
  // (compte-ios-connecte) and iPad (tablette-compte-gerer). Not the app's icon set.
  const look = $derived(grouped ? (columns ? 'ipad' : 'iphone') : 'md');
  const ICONS = {
    md: {
      download: 'M12 4v11 M7 10l5 5 5-5 M5 20h14',
      signOut: 'M10 17l5-5-5-5 M15 12H3 M14 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4',
      delete: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
    },
    iphone: { download: 'M12 4v11 M7 10l5 5 5-5 M5 20h14', signOut: 'M14 4h5v16h-5 M10 8l-4 4 4 4 M6 12h10', delete: '' },
    ipad: {
      download: 'M12 4v11 M7 10l5 5 5-5 M5 20h14',
      signOut: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4 M14 8l4 4-4 4 M18 12H9',
      delete: 'M5 7h14 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3',
    },
  };
  const OPEN_IN_NEW = 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5';
  const CHEVRON = 'M9 5l7 7-7 7';
  const icons = $derived(ICONS[look]);
  // The row icons: 1.8 on Android, tablet and desktop, 2 on iPhone and iPad.
  const rowStroke = $derived(look === 'md' ? 1.8 : 2);
  // « 2,3 Go sur 10 Go »: the used space in 600 on Android, tablet and desktop (compte-android-connecte); the text around it.
  const spaceParts = $derived(t('account.manage.spaceOf', { used: '{used}', limit }).split('{used}'));

  /** Saves the name; every place shows the server's answer at once. Rejects (after its snackbar) when it could not be saved. @param {string} name */
  async function saveName(name) {
    try {
      await saveDiverName(name);
    } catch (e) {
      console.error('Saving the account name', e);
      showSnackbar(t('account.manage.nameFailed'));
      throw e;
    }
  }

  function editName() {
    if (ios) askAccountNameIos({ name: fullName, onsave: saveName });
    else editingName = true;
  }

  async function exportData() {
    const answer = await downloadMyData();
    if (answer.status === 'unavailable') showSnackbar(t('account.manage.exportUnavailable'));
  }

  function askSignOut() {
    const pending = logbook.pending;
    confirmAction({
      title: t('signOut.titleServer'),
      // Phones and tablets keep a copy of the account's logbook, open without account (lib/sign-out-keep.js); the desktop does not.
      text: pending ? t(desktopApp ? 'signOut.textPendingServer' : 'signOut.textPendingServerKept', { n: pending }) : t(desktopApp ? 'signOut.textNoneServer' : 'signOut.textNoneServerKept'),
      action: t('signOut.confirm'),
      onConfirm: async () => {
        try {
          await signOut({ deleteCopy: false });
          onclose();
          showSection('logbook');
        } catch (e) {
          console.error('Signing out', e);
          showSnackbar(t('signOut.failed'));
        }
      },
    });
  }

  function askDelete() {
    confirmAction({
      title: t('account.manage.deleteTitle'),
      text: granted ? t('account.manage.deleteTextGranted') : t('account.manage.deleteText', { store: storeName }),
      action: t('account.manage.deleteConfirm'),
      danger: true,
      onConfirm: async () => {
        try {
          await deleteServerAccount();
        } catch (e) {
          console.error('Deleting the account', e);
          showSnackbar(t('account.manage.deleteFailed'));
          return;
        }
        try {
          await signOut({ deleteCopy: false });
          onclose();
          showSection('logbook');
          showSnackbar(t('account.manage.deleted'));
        } catch (e) {
          console.error('Signing out after deleting the account', e);
          showSnackbar(t('signOut.failed'));
        }
      },
    });
  }
</script>

{#if planSheet}<DesktopPlanSheet onclose={() => (planSheet = false)} />{/if}

{#if editingName}
  <AccountNameDialog name={fullName} oncancel={() => (editingName = false)} onsave={async (name) => { await saveName(name); editingName = false; }} />
{/if}

<div class="bc-account-manage" class:bc-account-manage--columns={columns} class:bc-account-manage--grouped={grouped}>
  <div class="bc-account-manage--column">
    <div class="bc-account-manage--card bc-account-manage--identity">
      <span class="bc-account-manage--initial" aria-hidden="true">{initial}</span>
      <span class="bc-account-manage--texts">
        {#if fullName}<span class="bc-account-manage--name">{fullName}</span>{/if}
        <span class="bc-account-manage--email" class:bc-account-manage--email-under={!!fullName}>{email}</span>
        {#if method}
          <span class="bc-account-manage--method" data-method={method}>
            {#if method === 'google'}
              <span class="bc-account-manage--logo" aria-hidden="true">{@html googleLogo}</span>
            {:else if method === 'apple'}
              <img class="bc-account-manage--logo bc-account-manage--apple bc-account-manage--apple-light" src={appleLogoBlack} alt="" aria-hidden="true" /><img class="bc-account-manage--logo bc-account-manage--apple bc-account-manage--apple-dark" src={appleLogoWhite} alt="" aria-hidden="true" />
            {:else}
              <Icon name="mail" size={18} />
            {/if}
            {tValue('account.manage.signedIn', method)}
          </span>
        {/if}
      </span>
      <button type="button" class="bc-account-manage--edit-name" aria-label={t('account.manage.nameEdit')} onclick={editName}>
        <svg width={grouped || ios ? 20 : 22} height={grouped || ios ? 20 : 22} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z M14 6l4 4" /></svg>
      </button>
    </div>

    {#if lifetime}
    <!-- Benthic+ for life (compte-android-a-vie, compte-ios-a-vie, tablette-compte-a-vie, android-tablette-compte-a-vie-paysage): bought
         once, for as long as the service runs; no « Gérer » button. Grouped lists (iPhone, iPad): « Ce qui est inclus » is a row, the
         sentence is under the card. -->
    <h2 class="bc-account-manage--heading">{t('account.manage.plan')}</h2>
    <div class="bc-account-manage--card bc-account-manage--subscription bc-account-manage--lifetime">
      <span class="bc-account-manage--plan">
        <span class="bc-account-manage--chip"><BenthicPlusChip onSheet label={t('account.manage.lifetimeChip')} /></span>
        <span class="bc-account-manage--price">{t('account.manage.lifetimeTitle')}</span>
        {#if lifetime.purchasedOn}<span class="bc-account-manage--line">{t(lifetime.store === 'apple' ? 'account.manage.lifetimeBoughtApple' : 'account.manage.lifetimeBoughtGoogle', { date: formatDate(lifetime.purchasedOn) })}</span>{/if}
      </span>
      {#if !grouped}<span class="bc-account-manage--note bc-account-manage--lifetime-text">{t('account.manage.lifetimeText')}</span>{/if}
      <button type="button" class="bc-account-manage--text-link bc-account-manage--included" onclick={showIncluded}>{t('account.manage.included')}</button>
      {#if lifetime.yearly}
        <!-- compte-*-a-vie-rappel: the yearly subscription still renews; only its store can stop it. -->
        <div class="bc-account-manage--still" role="note">
          <span class="bc-account-manage--still-title">{t('account.manage.yearlyStillTitle')}</span>
          <span class="bc-account-manage--still-text">{lifetime.yearly.endsOn ? t('account.manage.yearlyStillText', { date: formatDate(lifetime.yearly.endsOn) }) : t('account.manage.yearlyStillTextNoDate')}</span>
          {#if !grouped}<a class="bc-account-manage--text-link external" href={storeSubscriptionsUrl(yearlyStore, APP_ID)} target="_blank" rel="noopener noreferrer">{t(yearlyStore === 'apple' ? 'account.manage.manageAppStore' : 'account.manage.manageGooglePlay')}<span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></a>{/if}
        </div>
        {#if grouped}<a class="bc-account-manage--text-link bc-account-manage--row-link external" href={storeSubscriptionsUrl(yearlyStore, APP_ID)} target="_blank" rel="noopener noreferrer">{t(yearlyStore === 'apple' ? 'account.manage.manageAppStore' : 'account.manage.manageGooglePlay')}<span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></a>{/if}
      {/if}
    </div>
    {#if grouped}<p class="bc-account-manage--note bc-account-manage--note-under">{t('account.manage.lifetimeText')}</p>{/if}
    {:else}
    <h2 class="bc-account-manage--heading">{t('account.manage.subscription')}</h2>
    <div class="bc-account-manage--card bc-account-manage--subscription">
      <span class="bc-account-manage--plan">
        <span class="bc-account-manage--chip"><BenthicPlusChip onSheet /></span>
        {#if plan.kind === 'grant'}
          <!-- A grant of the console (approved by Christian on 9 December 2026): its title by reason, its end date; nothing to pay,
               nothing to manage in a store. -->
          <span class="bc-account-manage--price bc-account-manage--grant">{t(`account.manage.grant.${plan.reason}`)}</span>
          {#if plan.endsOn}<span class="bc-account-manage--line bc-account-manage--grant-until">{t('account.manage.grantUntil', { date: formatDate(plan.endsOn) })}</span>{/if}
        {:else}
          <span class="bc-account-manage--price">{t('account.manage.perYear', { price })}</span>
          <!-- One line on every device (Christian's decision of 1 December 2026): « Renouvelé le … · acheté sur … », the date
               in the format of Réglages. -->
          <span class="bc-account-manage--line bc-account-manage--bought">{renews ? t('account.manage.renewsBought', { date: formatDate(renews), store: storeName }) : t('account.manage.boughtOn', { store: storeName })}</span>
        {/if}
      </span>
      <!-- The store's own page: payment method, receipts and renewal are managed there, not here. A link, opened by the
           system (the browser or the store's app): no billing tool in Benthic. -->
      {#if !granted}
        <a class="bc-account-manage--store external" href={storeSubscriptionsUrl(store, APP_ID)} target="_blank" rel="noopener noreferrer">
          {t(store === 'apple' ? 'account.manage.manageAppStore' : 'account.manage.manageGooglePlay')}<svg class="bc-account-manage--line-icon" width={look === 'ipad' ? 16 : 18} height={look === 'ipad' ? 16 : 18} viewBox="0 0 24 24" stroke-width="2" aria-hidden="true"><path d={OPEN_IN_NEW} /></svg><span class="bc-sr-only">, {t('common.opensAnotherApp')}</span>
        </a>
      {/if}
      {#if grouped && seeOffers}<button type="button" class="bc-account-manage--text-link bc-account-manage--row-link bc-account-manage--see-offers" onclick={openPlans}>{t('account.manage.seeOffers')}</button>{/if}
      {#if !grouped}<span class="bc-account-manage--note">{t(storeNoteKey)}</span>{/if}
      <!-- « Voir les offres » (compte-android-connecte, task 2026-12-22-648): discreet, under the store's note. -->
      {#if !grouped && seeOffers}<button type="button" class="bc-account-manage--text-link bc-account-manage--see-offers" onclick={openPlans}>{t('account.manage.seeOffers')}</button>{/if}
    </div>
    {#if grouped}<p class="bc-account-manage--note bc-account-manage--note-under">{t(storeNoteKey)}</p>{/if}
    {/if}
  </div>

  <div class="bc-account-manage--column">
    <h2 class="bc-account-manage--heading" class:bc-account-manage--first={columns}>{t('account.manage.space')}</h2>
    <div class="bc-account-manage--card bc-account-manage--space">
      <span class="bc-account-manage--space-head">
        <span>{t('account.manage.photosVideos')}</span>
        {#if space.known}
          {#if look === 'md' && spaceParts.length === 2}
            <span class="bc-account-manage--figures">{spaceParts[0]}<b class="bc-account-manage--used">{formatStorageSize(space.used)}</b>{spaceParts[1]}</span>
          {:else}
            <span class="bc-account-manage--figures">{t('account.manage.spaceOf', { used: formatStorageSize(space.used), limit })}</span>
          {/if}
        {:else}
          <span class="bc-account-manage--figures bc-account-manage--unknown">{t('account.manage.spaceUnknown', { limit })}</span>
        {/if}
      </span>
      {#if space.known}
        <span class="bc-account-manage--bar" role="progressbar" aria-valuenow={space.percent} aria-valuemin="0" aria-valuemax="100" aria-label={t('account.manage.spaceUsed', { n: space.percent })}>
          <span class="bc-account-manage--bar-fill" style:width="{space.percent}%"></span>
        </span>
      {/if}
      {#if !grouped}<span class="bc-account-manage--note">{t('account.manage.spaceNote')}</span>{/if}
    </div>
    {#if grouped}<p class="bc-account-manage--note bc-account-manage--note-under">{t('account.manage.spaceNote')}</p>{/if}

    <h2 class="bc-account-manage--heading">{t('account.manage.data')}</h2>
    <div class="bc-account-manage--card bc-account-manage--rows">
      <button type="button" class="bc-account-manage--row bc-account-manage--export" onclick={exportData}>
        <span class="bc-account-manage--tile"><svg class="bc-account-manage--line-icon" width="22" height="22" viewBox="0 0 24 24" stroke-width={rowStroke} aria-hidden="true"><path d={icons.download} /></svg></span>
        <span class="bc-account-manage--texts">
          <span class="bc-account-manage--label">{t('account.manage.export')}</span>
          <span class="bc-account-manage--supporting">{t('account.manage.exportText')}</span>
        </span>
        <span class="bc-account-manage--chevron"><svg class="bc-account-manage--line-icon" width={grouped ? 12 : 20} height={grouped ? 12 : 20} viewBox="0 0 24 24" stroke-width={grouped ? 2.5 : 2} aria-hidden="true"><path d={CHEVRON} /></svg></span>
      </button>
      <div class="bc-account-manage--divider"></div>
      <button type="button" class="bc-account-manage--row bc-account-manage--sign-out" onclick={askSignOut}>
        <span class="bc-account-manage--tile"><svg class="bc-account-manage--line-icon" width="22" height="22" viewBox="0 0 24 24" stroke-width={rowStroke} aria-hidden="true"><path d={icons.signOut} /></svg></span>
        <span class="bc-account-manage--texts">
          <span class="bc-account-manage--label">{t('account.manage.signOut')}</span>
          <span class="bc-account-manage--supporting">{t(grouped && !columns ? 'account.manage.signOutTextIphone' : 'account.manage.signOutText')}</span>
        </span>
      </button>
    </div>

    {#if recovery}
      <h2 class="bc-account-manage--heading">{t('account.manage.recovery')}</h2>
      <div class="bc-account-manage--card bc-account-manage--rows bc-account-manage--recovery">
        <button type="button" class="bc-account-manage--row bc-account-manage--recovery-key" onclick={() => askNewRecoveryKey(recovery === 'new')}>
          <span class="bc-account-manage--tile"><svg class="bc-account-manage--fill-icon" width="22" height="22" viewBox="0 -960 960 960" aria-hidden="true"><path d={KEY_ICON} /></svg></span>
          <span class="bc-account-manage--texts">
            <span class="bc-account-manage--label">{t(recovery === 'new' ? 'account.manage.recoveryNew' : 'account.manage.recoveryFirst')}</span>
            <span class="bc-account-manage--supporting">{t(recovery === 'new' ? 'account.manage.recoveryNewText' : 'account.manage.recoveryFirstText')}</span>
          </span>
          <span class="bc-account-manage--chevron"><svg class="bc-account-manage--line-icon" width={grouped ? 12 : 20} height={grouped ? 12 : 20} viewBox="0 0 24 24" stroke-width={grouped ? 2.5 : 2} aria-hidden="true"><path d={CHEVRON} /></svg></span>
        </button>
      </div>
    {/if}

    <div class="bc-account-manage--card bc-account-manage--danger">
      <button type="button" class="bc-account-manage--row bc-account-manage--delete" onclick={askDelete}>
        {#if icons.delete}<span class="bc-account-manage--tile bc-account-manage--tile-late"><svg class="bc-account-manage--line-icon" width="22" height="22" viewBox="0 0 24 24" stroke-width={rowStroke} aria-hidden="true"><path d={icons.delete} /></svg></span>{/if}
        <span class="bc-account-manage--texts">
          <span class="bc-account-manage--label">{t('account.manage.delete')}</span>
          <span class="bc-account-manage--supporting">{t('account.manage.deleteSupporting')}</span>
        </span>
      </button>
    </div>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-account-manage {
      padding: 8px 0 calc(24px + var(--bc-safe-bottom));
      color: var(--bc-text);
      font-size: 16px;
    }

    .bc-account-manage--columns {
      display: grid;
      /* Two equal columns, as android-tablette-compte-gerer-paysage draws them: a long e-mail is cut with an ellipsis inside
         its column rather than widening it. */
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      /* 24 px under the last card, as the dialog's mock-ups draw it. */
      padding-bottom: 24px;
    }

    .bc-account-manage--column {
      min-width: 0;
    }

    .bc-account-manage--card {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-account-manage--identity {
      margin-top: 8px;
      padding: 16px;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .bc-account-manage--initial {
      flex: none;
      width: 56px;
      height: 56px;
      border-radius: 28px;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      font-weight: 600;
    }

    .bc-account-manage--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-account-manage--name,
    .bc-account-manage--email {
      font-size: 18px;
      line-height: 24px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Under the name: the e-mail in smaller grey text. */
    .bc-account-manage--email-under {
      font-size: 14px;
      line-height: 20px;
      font-weight: 400;
      color: var(--bc-text-2);
    }

    /* The pencil: a 48 dp touch target on the phone (its icon on the card's padding), 40 on the tablet and the desktop. */
    .bc-account-manage--edit-name {
      flex: none;
      width: 48px;
      height: 48px;
      margin-right: -8px;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: -2px;
      }
    }

    /* iPhone and iPad: « Enregistrer » of the alert (lib/account-name.js) is off while the name is empty. */
    :global(.dialog.bc-account-name-alert .dialog-button.bc-account-name-alert--off) {
      opacity: 0.38;
      pointer-events: none;
    }

    .bc-account-manage--columns .bc-account-manage--edit-name {
      width: 40px;
      height: 40px;
      margin-right: 0;
      border-radius: 20px;
    }

    .bc-account-manage--method {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--logo {
      flex: none;
      width: 18px;
      height: 18px;

      :global(svg) {
        width: 18px;
        height: 18px;
        display: block;
      }
    }

    .bc-account-manage--apple {
      width: auto;
    }

    .bc-account-manage--apple-dark {
      display: none;
    }

    :global(html.dark) {
      .bc-account-manage--apple-light {
        display: none;
      }

      .bc-account-manage--apple-dark {
        display: block;
      }
    }

    .bc-account-manage--heading {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-account-manage--first {
      margin-top: 0;
    }

    .bc-account-manage--subscription,
    .bc-account-manage--space {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bc-account-manage--space {
      gap: 8px;
    }

    .bc-account-manage--chip {
      align-self: flex-start;
    }

    .bc-account-manage--price {
      margin-top: 6px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 500;
    }

    .bc-account-manage--line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--store {
      align-self: flex-start;
      margin-top: 12px;
      min-height: 40px;
      padding: 0 16px 0 20px;
      border: 1px solid var(--bc-outline);
      border-radius: 20px;
      color: var(--bc-text);
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-account-manage--note {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--subscription .bc-account-manage--note {
      margin-top: 8px;
    }

    /* « Voir les offres », « Ce qui est inclus », the store link of the reminder: underlined text links, 40 dp high. */
    .bc-account-manage--text-link {
      align-self: flex-start;
      width: auto;
      margin-top: 4px;
      min-height: 40px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      border: none;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-account-manage--still {
      margin-top: 12px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      border-radius: 12px;
      background: var(--bc-yearly-still-bg);

      & .bc-account-manage--text-link {
        margin-top: 0;
      }
    }

    .bc-account-manage--still-title {
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-yearly-still-title);
    }

    .bc-account-manage--still-text {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--space-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }

    .bc-account-manage--line-icon {
      flex: none;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* Android, tablet and desktop: the chevron and the store link's icon in the secondary text colour (compte-android-connecte). */
    .bc-account-manage--chevron {
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-account-manage--store .bc-account-manage--line-icon {
      color: var(--bc-text-2);
    }

    /* The key of « Clé de secours » is a filled symbol (compte-android-cle), not a line icon. */
    .bc-account-manage--fill-icon {
      flex: none;
      display: block;
      fill: currentColor;
    }

    .bc-account-manage--used {
      font-weight: 600;
    }

    .bc-account-manage--figures {
      font-variant-numeric: tabular-nums;
    }

    .bc-account-manage--unknown {
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--bar {
      height: 8px;
      border-radius: 4px;
      background: var(--bc-surface-container-high);
      display: block;
      overflow: hidden;
    }

    .bc-account-manage--bar-fill {
      height: 8px;
      border-radius: 4px;
      background: var(--bc-release-row-main);
      display: block;
    }

    .bc-account-manage--danger {
      margin-top: 16px;
    }

    .bc-account-manage--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 72px;
      padding: 10px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: -2px;
      }
    }

    .bc-account-manage--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 14px;
      background: var(--bc-release-tile);
      color: var(--bc-release-tile-icon);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-account-manage--tile-late {
      background: var(--bc-late-tint);
      color: var(--bc-late-text);
    }

    .bc-account-manage--label {
      font-size: 16px;
      line-height: 21px;
    }

    .bc-account-manage--supporting {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-account-manage--delete .bc-account-manage--label {
      color: var(--bc-late-text);
    }

    .bc-account-manage--divider {
      height: 1px;
      margin-left: 72px;
      background: var(--bc-row-divider);
    }

    /* The chip, the price and the purchase lines: one block on the iPad, part of the card's column elsewhere. */
    .bc-account-manage--plan {
      display: contents;
    }

    /* iPad (tablette-compte-gerer.dc.html): iOS grouped lists on the sheet's grouped background. */
    .bc-account-manage--grouped {
      padding: 16px 8px 24px;
      font-size: 17px;

      &.bc-account-manage--columns .bc-account-manage--column + .bc-account-manage--column {
        margin-top: -20px;
      }

      /* The iPhone's page (compte-ios-connecte): cards 16 pt from the edges, headings and notes 32 pt. */
      &:not(.bc-account-manage--columns) {
        padding: 16px 0 calc(24px + var(--bc-safe-bottom));

        .bc-account-manage--heading {
          margin: 22px 32px 6px;
        }

        .bc-account-manage--note-under {
          margin: 6px 32px 0;
        }

        .bc-account-manage--danger {
          margin-top: 24px;
        }

        .bc-account-manage--price {
          font-size: 17px;
          line-height: 22px;
          font-weight: 600;
        }

        .bc-account-manage--figures {
          font-weight: 400;
          color: var(--bc-text-2);
        }

        /* « Gérer dans l’App Store »: its icon at the end of the row. */
        .bc-account-manage--store {
          justify-content: space-between;
        }

        /* The hairline above « Gérer dans l’App Store » starts 16 pt in, as compte-ios-connecte draws it. */
        .bc-account-manage--store {
          position: relative;
          border-top: none;

          &::before {
            content: '';
            position: absolute;
            top: 0;
            left: 16px;
            right: 0;
            height: 0.5px;
            background: var(--bc-separator);
          }
        }
      }

      .bc-account-manage--card {
        border-radius: 10px;
      }

      .bc-account-manage--identity {
        margin-top: 0;
        padding: 12px 16px;
        gap: 12px;
      }

      .bc-account-manage--initial {
        width: 48px;
        height: 48px;
        border-radius: 24px;
        font-size: 21px;
      }

      .bc-account-manage--name,
      .bc-account-manage--email {
        font-size: 17px;
        line-height: 22px;
        font-weight: 600;
      }

      .bc-account-manage--email-under {
        font-size: 15px;
        line-height: 20px;
        font-weight: 400;
      }

      /* The pencil: 36 pt, its 20 pt icon in the accent colour (tablette-compte-gerer). */
      .bc-account-manage--edit-name {
        width: 36px;
        height: 36px;
        margin-right: 0;
        border-radius: 18px;
        color: var(--bc-secondary);
      }

      .bc-account-manage--method {
        font-size: 13px;
      }

      .bc-account-manage--logo,
      .bc-account-manage--logo :global(svg) {
        width: 14px;
        height: 14px;
      }

      .bc-account-manage--apple {
        width: auto;
      }

      .bc-account-manage--heading {
        margin: 20px 16px 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        text-transform: uppercase;
      }

      .bc-account-manage--subscription {
        padding: 0;
        gap: 0;
      }

      .bc-account-manage--plan {
        padding: 12px 16px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .bc-account-manage--chip :global(.bc-plus-chip) {
        height: 20px;
        padding: 0 8px;
        border-radius: 10px;
        font-weight: 700;
      }

      .bc-account-manage--price {
        margin-top: 0;
        font-size: 20px;
        line-height: 25px;
        font-weight: 700;
      }

      .bc-account-manage--line {
        font-size: 13px;
        line-height: 18px;
      }

      /* « Gérer dans l’App Store »: a row of the card, in the accent colour, after a separator. */
      .bc-account-manage--store {
        align-self: stretch;
        margin: 0;
        min-height: 44px;
        padding: 0 16px;
        border: none;
        border-top: 0.5px solid var(--bc-separator);
        border-radius: 0;
        color: var(--bc-secondary);
        font-size: 17px;
        font-weight: 400;
        display: flex;
      }

      .bc-account-manage--note-under {
        margin: 6px 16px 0;
      }

      /* « Ce qui est inclus », « Voir les offres » and the reminder's store link: rows of the card, after a hairline
         (compte-ios-a-vie, compte-ios-connecte). */
      .bc-account-manage--text-link {
        position: relative;
        align-self: stretch;
        margin: 0;
        min-height: 44px;
        padding: 0 16px;
        color: var(--bc-secondary);
        font-size: 17px;
        font-weight: 400;
        text-decoration: none;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-separator);
        }
      }

      .bc-account-manage--still {
        position: relative;
        margin: 0;
        padding: 10px 16px;
        gap: 2px;
        border-radius: 0;
        background: none;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-separator);
        }
      }

      .bc-account-manage--still-title {
        font-size: 15px;
        color: var(--bc-yearly-still-title-ios);
      }

      .bc-account-manage--chevron {
        color: var(--bc-ios-chevron);
      }

      .bc-account-manage--store .bc-account-manage--line-icon {
        color: currentColor;
      }

      .bc-account-manage--space {
        padding: 12px 16px;
      }

      .bc-account-manage--space-head {
        font-size: 17px;
      }

      .bc-account-manage--figures {
        font-weight: 600;
      }

      .bc-account-manage--bar,
      .bc-account-manage--bar-fill {
        height: 6px;
        border-radius: 3px;
      }

      .bc-account-manage--bar-fill {
        background: var(--bc-secondary);
      }

      .bc-account-manage--danger {
        margin-top: 20px;
      }

      .bc-account-manage--row {
        min-height: 44px;
        padding: 0 16px;
        gap: 12px;

        .bc-account-manage--texts {
          gap: 1px;
          padding: 8px 0;
        }
      }

      /* A plain 22 pt icon in the accent colour, no tile (the alarm colour for the deletion). */
      .bc-account-manage--tile {
        width: 22px;
        height: 22px;
        border-radius: 0;
        background: none;
        color: var(--bc-secondary);
      }

      .bc-account-manage--tile-late {
        color: var(--bc-late-text);
      }

      .bc-account-manage--label {
        font-size: 17px;
        line-height: 22px;
      }

      .bc-account-manage--divider {
        height: 0.5px;
        margin-left: 50px;
        background: var(--bc-separator);
      }
    }
  }
</style>
