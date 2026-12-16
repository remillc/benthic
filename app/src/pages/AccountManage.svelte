<script>
  // @ts-check
  // « Gérer le compte » on the phone (task 2026-11-18-281, docs/mockups-release/compte-android-connecte.dc.html): a screen
  // with a back arrow, opened from the account sheet. The tablet and the desktop open the same body as a dialog
  // (components/AccountManageDialog.svelte). iPhone: iOS grouped lists (compte-ios-connecte.dc.html).
  import BackLink from '../components/BackLink.svelte';
  import { Page, Navbar } from 'framework7-svelte';
  import AccountManage from '../components/AccountManage.svelte';
  import { t } from '../lib/i18n.js';
  import { ios } from '../lib/layout.svelte.js';
  import { isBusy } from '../lib/router-guard.js';

  /** @type {{ f7router: any }} */
  let { f7router } = $props();

  /**
   * Back to the page this one was opened over, after signing out or deleting the account. Through this page's own router,
   * not `f7.views.current`: signing out removes the Profil section and opens the device's logbook, so the current view may
   * no longer be the one holding this page. A Back asked while that router is still changing pages is ignored by the guard
   * (lib/router-guard.js): it waits for the router to be free, at most two seconds.
   */
  async function leave() {
    const router = f7router;
    if (!router) return;
    const start = Date.now();
    while (isBusy(router) && Date.now() - start < 2000) await new Promise((resolve) => setTimeout(resolve, 30));
    if (router.currentRoute?.path === '/account/manage' && router.history.length > 1) router.back();
  }
</script>

<Page class="bc-account-manage-page">
  <Navbar title={t('account.manage.title')}>
    {#snippet left()}
      <BackLink label={t('account.title')} name={t('detail.back')} />
    {/snippet}
  </Navbar>
  <AccountManage grouped={ios} onclose={leave} />
</Page>
