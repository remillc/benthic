<script>
  // @ts-check
  // The « Signaler » tab (inbox task 2026-12-11-579, to-do #353) and its dialog. The tab is stuck to the right edge,
  // vertically centred, on every page, in every version of the app, free included, signed in or not (Christian, 11 December
  // 2026). It is hidden while a keyboard, a sheet, a dialog or a menu is open (theme rule below), and while the screen is
  // captured for the dialog. The feedbacks written offline are sent when the network comes back. State:
  // lib/feedback.svelte.js.
  import { untrack } from 'svelte';
  import { t } from '../lib/i18n.js';
  import { connection } from '../lib/online.svelte.js';
  import { feedback, openFeedback, sendQueuedFeedbacks } from '../lib/feedback.svelte.js';
  import FeedbackDialog from './FeedbackDialog.svelte';

  // The feedbacks kept offline go when the network is back (and at start), once each.
  $effect(() => {
    if (!connection.online) return;
    untrack(() => void sendQueuedFeedbacks());
  });

  // Tapped (Christian, 12 December 2026): the tab shows its press, slides out to the right, then the screen is captured
  // (the tab already gone) and the dialog opens; it slides back in when the dialog closes. Same slide when another layer
  // hides it (rules below).
  let leaving = $state(false);
  /** Press shown (120 ms) + slide out (200 ms), as the CSS below; nothing to wait for when motion is reduced. */
  const LEAVE_MS = 320;

  async function tap() {
    if (leaving || feedback.open || feedback.capturing) return;
    leaving = true;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) await new Promise((resolve) => setTimeout(resolve, LEAVE_MS));
    try {
      await openFeedback();
    } finally {
      leaving = false;
    }
  }
</script>

<button
  type="button"
  class="bc-feedback-tab"
  class:bc-feedback-tab--pressed={leaving}
  class:bc-feedback-tab--away={leaving || feedback.open}
  class:bc-feedback-tab--capturing={feedback.capturing}
  aria-label={t('feedback.tab')}
  title={t('feedback.tab')}
  onclick={tap}
>
  <span class="bc-feedback-tab--label">{t('feedback.tab')}</span>
</button>
{#if feedback.open}<FeedbackDialog />{/if}

<style>
  @layer bc.components {
    /* The word « Feedback » written vertically, read from bottom to top (task 2026-12-12-581; android-feedback-languette and
       the other « languette » boards): 34 px wide, its height follows the text, rounded on the left only, the tertiary
       fill. Not a FAB: no shadow beyond the mock-ups' small one; it moves only to slide out and back in. */
    .bc-feedback-tab {
      position: fixed;
      /* Above a popup (11000), so it shows over the first-launch screen; under a dialog (13500). Any other open layer hides it. */
      z-index: 12000;
      right: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 34px;
      padding: 14px 0 14px 2px;
      border: none;
      border-radius: 14px 0 0 14px;
      background: var(--bc-tertiary);
      box-shadow: -1px 1px 4px rgb(0 0 0 / 0.18);
      display: flex;
      flex-direction: column;
      align-items: center;
      color: var(--bc-on-tertiary);
      font-family: inherit;
      cursor: pointer;
      /* Coming back in: Material 3's emphasized decelerate, 300 ms. */
      transition:
        transform 300ms cubic-bezier(0.05, 0.7, 0.1, 1),
        visibility 0s;

      /* The press: Material 3's pressed layer, 10 % of the content colour. */
      &::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: currentColor;
        opacity: 0;
        pointer-events: none;
        transition: opacity 100ms linear;
      }

      &:active::after,
      &.bc-feedback-tab--pressed::after {
        opacity: 0.1;
      }
    }

    /* Going out: the press shows for 120 ms, then the tab slides out to the right (emphasized accelerate, 200 ms) and is
       hidden from touch and from screen readers once gone. Also while another layer is open (rules below). */
    .bc-feedback-tab--away {
      transform: translate(calc(100% + 8px), -50%);
      visibility: hidden;
      pointer-events: none;
      transition:
        transform 200ms cubic-bezier(0.3, 0, 0.8, 0.15) 120ms,
        visibility 0s linear 320ms;
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-feedback-tab,
      .bc-feedback-tab--away,
      .bc-feedback-tab::after {
        transition: none;
      }
    }

    .bc-feedback-tab--label {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-size: 14px;
      line-height: 1;
      font-weight: 600;
      letter-spacing: 0.4px;
    }

    .bc-feedback-tab--capturing {
      visibility: hidden;
      transition: none;
    }

    /* « Envoi impossible » (android-feedback-echec, tablette-feedback-echec): its two buttons in the blue of the links. */
    :global(.dialog.bc-feedback-failure .dialog-button) {
      color: var(--bc-secondary);
    }

    /* Hidden while a dialog, a sheet, a popup (except the first-launch screen, .bc-welcome: Christian, 11 December 2026), an action sheet, a popover, the side menu or the « + » menu is open (a snackbar
       is no layer: the tab stays beside it): it slides out to the right, and back in when the layer closes. */
    :global(html:has(.modal-in:not(.toast, .bc-welcome), .panel-in, .bc-fab-menu--open, .fab-opened)) .bc-feedback-tab {
      transform: translate(calc(100% + 8px), -50%);
      visibility: hidden;
      pointer-events: none;
      transition:
        transform 200ms cubic-bezier(0.3, 0, 0.8, 0.15),
        visibility 0s linear 200ms;
    }

    /* … and while the keyboard is up: a text field has the focus on a touch screen. */
    :global(html:not(.bc-desktop-app):has(:is(input:not([type]), input[type='text'], input[type='search'], input[type='email'], input[type='number'], input[type='password'], input[type='tel'], input[type='url'], textarea, [contenteditable='true']):focus)) .bc-feedback-tab {
      transform: translate(calc(100% + 8px), -50%);
      visibility: hidden;
      pointer-events: none;
      transition:
        transform 200ms cubic-bezier(0.3, 0, 0.8, 0.15),
        visibility 0s linear 200ms;
    }
  }
</style>
