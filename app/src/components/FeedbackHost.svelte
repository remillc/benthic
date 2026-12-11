<script>
  // @ts-check
  // The « Signaler » tab of the beta testers (inbox task 2026-12-11-579, to-do #353) and its dialog. The tab is stuck to the
  // right edge, vertically centred, on every page, only for an account the server says is a beta tester (Benthic+ and the tag
  // « Bêta-testeur »); it comes and goes with the account, without a restart. It is hidden while a keyboard, a sheet, a
  // dialog or a menu is open (theme rule below), and while the screen is captured for the dialog. The feedbacks written
  // offline are sent when the network comes back. State: lib/feedback.svelte.js.
  import { onMount, untrack } from 'svelte';
  import { t } from '../lib/i18n.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { accountOverview } from '../lib/diver-name.svelte.js';
  import { connection } from '../lib/online.svelte.js';
  import { feedback, feedbackTabShown, followBetaTester, openFeedback, refreshWhenShown, sendQueuedFeedbacks } from '../lib/feedback.svelte.js';
  import FeedbackDialog from './FeedbackDialog.svelte';

  // The server's flag, read with each refresh of the account (GET /v1/account), or the one remembered for the account.
  $effect(() => {
    void benthicPlusAccount.signedIn;
    void benthicPlusAccount.email;
    void benthicPlusAccount.subscribed;
    void accountOverview();
    untrack(followBetaTester);
  });

  // The feedbacks kept offline go when the network is back (and at start), once each.
  $effect(() => {
    if (!connection.online || !benthicPlusAccount.signedIn) return;
    untrack(() => void sendQueuedFeedbacks());
  });

  onMount(() => {
    // Back in front: the account is read again (a tag added or removed in the console shows without a restart).
    const visible = () => {
      if (document.visibilityState === 'visible') refreshWhenShown();
    };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  });
</script>

{#if feedbackTabShown()}
  <button
    type="button"
    class="bc-feedback-tab"
    class:bc-feedback-tab--capturing={feedback.capturing}
    aria-label={t('feedback.tab')}
    title={t('feedback.tab')}
    onclick={openFeedback}
  >
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
  </button>
{/if}
{#if feedback.open}<FeedbackDialog />{/if}

<style>
  @layer bc.components {
    /* 22 × 56, rounded on the left only, the tertiary fill and a white flag (android-feedback-languette and the other
       « languette » boards). Not a FAB: no shadow beyond the mock-ups' small one, and it never moves. */
    .bc-feedback-tab {
      position: fixed;
      z-index: 10000;
      right: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 22px;
      height: 56px;
      padding: 0 0 0 3px;
      border: none;
      border-radius: 12px 0 0 12px;
      background: var(--bc-tertiary);
      box-shadow: -1px 1px 4px rgb(0 0 0 / 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      svg {
        flex: none;
        fill: none;
        stroke: var(--bc-on-tertiary);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-feedback-tab--capturing {
      visibility: hidden;
    }

    /* « Envoi impossible » (android-feedback-echec, tablette-feedback-echec): its two buttons in the blue of the links. */
    :global(.dialog.bc-feedback-failure .dialog-button) {
      color: var(--bc-secondary);
    }

    /* Hidden while a dialog, a sheet, a popup, an action sheet, a popover, the side menu or the « + » menu is open (a snackbar
       is no layer: the tab stays beside it). */
    :global(html:has(.modal-in:not(.toast), .panel-in, .bc-fab-menu--open, .fab-opened)) .bc-feedback-tab {
      display: none;
    }

    /* … and while the keyboard is up: a text field has the focus on a touch screen. */
    :global(html:not(.bc-desktop-app):has(:is(input:not([type]), input[type='text'], input[type='search'], input[type='email'], input[type='number'], input[type='password'], input[type='tel'], input[type='url'], textarea, [contenteditable='true']):focus)) .bc-feedback-tab {
      display: none;
    }
  }
</style>
