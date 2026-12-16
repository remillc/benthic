<script>
  // @ts-check
  // « Gérer le compte » on a tablet and on the desktop (task 2026-11-18-281; android-tablette-compte-gerer-paysage and
  // bureau-compte-gerer): a two-column dialog with its ✕ on the right, over the section, as high as its content. A Framework7 popup, so that the
  // Android Back key and Escape close it like the other dialogs. iPad (task 2026-11-30-463, tablette-compte-gerer.dc.html):
  // a centred sheet 760 pt wide and as high as its content, its title centred and « OK » on the right, the columns in
  // grouped lists.
  import { Popup } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import AccountManage from './AccountManage.svelte';
  import { navigation } from '../lib/navigation.svelte.js';
  import { desktopApp, ios } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  const close = () => (navigation.manageOpen = false);

  // The body is built when the dialog opens (it reads the account then) and dropped once it has closed.
  let shown = $state(false);
  $effect(() => {
    if (navigation.manageOpen) shown = true;
  });

  const ipad = !desktopApp && ios;
  // As high as the content (the bar and the columns), at most the window less 32 px, then the body scrolls (iPad: task 463;
  // tablet and desktop: Christian's decision of 1 December 2026, no empty space under the columns).
  let contentHeight = $state(0);
  const style = $derived(contentHeight ? `--f7-popup-tablet-height: min(${(ipad ? 56 : 64) + contentHeight}px, calc(100vh - 32px));` : '');
</script>

<Popup class="bc-account-manage-dialog{ipad ? ' bc-account-manage-dialog--ios' : ''}" {style} opened={navigation.manageOpen} onPopupClosed={() => ((shown = false), close())} closeByBackdropClick aria-label={t('account.manage.title')}>
  <div class="bc-account-manage-dialog--head">
    <h2 class="bc-account-manage-dialog--title">{t('account.manage.title')}</h2>
    {#if ipad}
      <button type="button" class="bc-account-manage-dialog--ok" onclick={close}>{t('dialog.ok')}</button>
    {:else}
      <button type="button" class="bc-account-manage-dialog--close" onclick={close}>
        <Icon name="close" /><span class="bc-sr-only">{t('nav.close')}</span>
      </button>
    {/if}
  </div>
  <div class="bc-account-manage-dialog--body">
    <div bind:offsetHeight={contentHeight}>
      {#if shown}<AccountManage columns grouped={ipad} onclose={close} />{/if}
    </div>
  </div>
</Popup>

<style>
  @layer bc.components {
    :global(.popup.bc-account-manage-dialog) {
      --f7-popup-tablet-width: min(920px, calc(100vw - 48px));
      --f7-popup-tablet-height: 640px;
      background: var(--bc-background);
      max-height: calc(100vh - 32px);
      overflow: hidden;
      border-radius: 28px;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }

    .bc-account-manage-dialog--head {
      /* The safe area: only when the window is too low for a dialog and the popup covers it. */
      height: calc(64px + var(--f7-safe-area-top, 0px));
      padding: calc(8px + var(--f7-safe-area-top, 0px)) 8px 0 24px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
    }

    .bc-account-manage-dialog--title {
      flex: 1;
      margin: 0;
      font-size: 24px;
      font-weight: 500;
      color: var(--bc-text);
    }

    .bc-account-manage-dialog--close {
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-account-manage-dialog--body {
      height: calc(100% - 64px - var(--f7-safe-area-top, 0px));
      overflow: auto;
    }

    /* iPad: 13 pt corners on the grouped background, a 56 pt bar with the title centred and « OK » on the right. */
    :global(.popup.bc-account-manage-dialog.bc-account-manage-dialog--ios) {
      --f7-popup-tablet-width: min(880px, calc(100vw - 48px));
      --f7-popup-tablet-border-radius: 13px;
      border-radius: 13px;
      box-shadow: 0 10px 40px rgb(0 0 0 / 0.2);

      .bc-account-manage-dialog--head {
        position: relative;
        height: 56px;
        padding: 0 20px;
        justify-content: center;
        border-bottom: 0.5px solid var(--bc-separator);
        background: var(--bc-ios-bar);
      }

      .bc-account-manage-dialog--title {
        flex: none;
        font-size: 17px;
        font-weight: 600;
      }

      .bc-account-manage-dialog--body {
        height: calc(100% - 56px);
      }
    }

    .bc-account-manage-dialog--ok {
      position: absolute;
      right: 20px;
      min-width: 44px;
      height: 44px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 17px;
      font-weight: 600;
      text-align: end;
      cursor: pointer;
    }
  }
</style>
