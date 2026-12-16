<script>
  // @ts-check
  // « Avant de commencer » of the free version (tasks 2026-12-09-565 and 566; docs/mockups/android-gratuit-conditions,
  // ios-gratuit-conditions, android-tablette-gratuit-conditions-paysage and their « -completes » and « -sombre » boards):
  // the terms in short, the error reports' box, « Lire les conditions complètes » (public/terms/free/<language>.html, also
  // the public web page) in the same dialog, « J’accepte les conditions » and « Refuser ». Full screen on a phone, a
  // dialog over the first screen from the tablet's width. Moved under <body> like Md3Dialog; Android's Back and Escape go
  // through lib/back-button.js: on the full terms they return to the short ones, else they refuse. The state and its
  // rules: lib/free-terms.svelte.js, lib/free-terms.js.
  import ErrorReportConsent from './ErrorReportConsent.svelte';
  import { currentLanguage, t } from '../lib/i18n.js';
  import { layout, ios } from '../lib/layout.svelte.js';
  import { freeTerms, acceptTerms, refuseTerms } from '../lib/free-terms.svelte.js';
  import { freeTermsFile } from '../lib/free-terms.js';

  const language = $derived(currentLanguage());
  const phone = $derived(layout.narrow);
  let full = $state(false);
  let text = $state('');
  const id = `bc-free-terms-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    if (!full || text) return;
    const read = (/** @type {string} */ file) => fetch(file).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
    read(freeTermsFile(language))
      .catch(() => read(freeTermsFile('en')))
      .then((html) => (text = html))
      .catch((e) => console.error('Free terms', e));
  });

  /** Back and Escape (lib/back-button.js sends `bc-cancel`): the full terms return to the short ones; the short ones refuse. */
  function cancel() {
    if (full) full = false;
    else refuseTerms();
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const onCancel = (e) => {
      e.stopPropagation();
      cancel();
    };
    node.addEventListener('bc-cancel', onCancel);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    return {
      destroy() {
        node.removeEventListener('bc-cancel', onCancel);
        node.remove();
        previous?.focus?.();
      },
    };
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  }

  const POINTS = /** @type {const} */ (['free', 'yours', 'warranty']);
</script>

{#snippet buttons()}
  <div class="bc-free-terms--buttons">
    <button type="button" class="bc-free-terms--refuse" onclick={refuseTerms}>{t('freeTerms.refuse')}</button>
    <button type="button" class="bc-free-terms--accept" onclick={acceptTerms}>{t('freeTerms.accept')}</button>
  </div>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-free-terms modal-in" class:bc-free-terms--phone={phone} class:bc-free-terms--full-open={full} use:portal onkeydown={keydown}>
  <div class="bc-free-terms--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" data-bc-scroll>
    {#if full}
      <div class="bc-free-terms--bar">
        <button type="button" class="bc-free-terms--back" aria-label={t('detail.back')} onclick={() => (full = false)}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={ios ? 'M15 5l-7 7 7 7' : 'M20 12H5 M11 6l-6 6 6 6'}></path></svg>
        </button>
        <h1 {id} class="bc-free-terms--bar-title">{t('freeTerms.fullTitle')}</h1>
      </div>
      <!-- The app's own file (public/terms/free), not text from elsewhere. -->
      <div class="bc-free-terms--full">{@html text}</div>
      {#if !phone}{@render buttons()}{/if}
    {:else}
      <h1 {id} class="bc-free-terms--title">{t('freeTerms.title')}</h1>
      <p class="bc-free-terms--lead">{t('freeTerms.lead')}</p>
      <ul class="bc-free-terms--points">
        {#each POINTS as point (point)}
          <li class="bc-free-terms--point">
            <span class="bc-free-terms--dot" aria-hidden="true"></span>
            <span class="bc-free-terms--point-text">
              <strong>{t(`freeTerms.${point}Title`)}</strong>
              <span>{t(`freeTerms.${point}Text`)}</span>
            </span>
          </li>
        {/each}
      </ul>
      <!-- Unchecked at each opening; kept as the switch of Réglages › Avancé only on « J’accepte » (task 566). -->
      <div class="bc-free-terms--consent">
        <ErrorReportConsent card={phone} plain={!phone} bind:checked={freeTerms.reports} />
      </div>
      <div class="bc-free-terms--foot">
        <button type="button" class="bc-free-terms--read" onclick={() => (full = true)}>{t('freeTerms.readAll')}</button>
        {#if !phone}{@render buttons()}{/if}
      </div>
      {#if phone}{@render buttons()}{/if}
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    /* Tablet and iPad: a dialog over the first screen, 560 px wide (640 for the full terms), as high as its content. */
    .bc-free-terms {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-free-terms-scrim);
      color: var(--bc-text);
    }

    .bc-free-terms--surface {
      box-sizing: border-box;
      width: min(560px, calc(100% - 48px));
      max-height: calc(100% - 48px);
      overflow-y: auto;
      padding: 24px;
      border-radius: 28px;
      background: var(--bc-free-terms-dialog);
      box-shadow: var(--bc-free-terms-shadow);
      outline: none;
    }

    .bc-free-terms--full-open .bc-free-terms--surface {
      width: min(640px, calc(100% - 48px));
    }

    /* Tablet, the full terms: the bar and the buttons stay, the text scrolls between them when the window is short
       (room left by the dialog's margins and padding, the bar and the buttons). */
    .bc-free-terms--full-open:not(.bc-free-terms--phone) .bc-free-terms--full {
      max-height: calc(100dvh - 216px);
      overflow-y: auto;
    }

    .bc-free-terms--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 500;
    }

    .bc-free-terms--lead {
      margin: 8px 0 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
    }

    .bc-free-terms--points {
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
    }

    .bc-free-terms--point {
      display: flex;
      gap: 12px;
      padding: 12px 0;

      & + & {
        border-top: 1px solid var(--bc-free-terms-divider);
      }
    }

    .bc-free-terms--dot {
      flex: none;
      width: 8px;
      height: 8px;
      margin-top: 8px;
      border-radius: 4px;
      background: var(--bc-free-terms-accent);
    }

    .bc-free-terms--point-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);

      & strong {
        font-size: 16px;
        line-height: normal;
        font-weight: 600;
        color: var(--bc-text);
      }
    }

    .bc-free-terms--consent {
      margin: 8px 0 0 -12px;
      border-top: 1px solid var(--bc-free-terms-divider);
    }

    .bc-free-terms--foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin: 20px 0 0;
    }

    .bc-free-terms--read {
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-align: start;
      color: var(--bc-free-terms-accent);
      text-decoration: underline;
      cursor: pointer;
    }

    .bc-free-terms--buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    .bc-free-terms--accept,
    .bc-free-terms--refuse {
      flex: none;
      width: auto;
      height: 40px;
      padding: 0 16px;
      border: none;
      border-radius: 20px;
      background: transparent;
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
      color: var(--bc-free-terms-accent);
      cursor: pointer;
    }

    .bc-free-terms--accept {
      padding: 0 24px;
      background: var(--bc-free-terms-accent);
      color: var(--bc-on-free-terms-accent);
    }

    /* The full terms on a tablet: the back arrow and the title on one line, the text, the two buttons at the end. */
    .bc-free-terms--bar {
      display: flex;
      align-items: center;
      margin: -8px 0 0 -12px;
    }

    .bc-free-terms--back {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      cursor: pointer;

      & svg {
        fill: none;
        stroke: var(--bc-text);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-free-terms--bar-title {
      flex: 1;
      margin: 0 0 0 4px;
      font-size: 22px;
      font-weight: 500;
    }

    .bc-free-terms--full {
      & :global(p) {
        margin: 0;
        font-size: 15px;
        line-height: 22px;
      }

      & :global(.bc-about-text--updated) {
        font-size: 14px;
        line-height: normal;
        color: var(--bc-text-2);
      }

      & :global(h2) {
        margin: 18px 0 4px;
        font-size: 18px;
        line-height: 26px;
        font-weight: 500;
      }

      & :global(a) {
        color: var(--bc-free-terms-accent);
      }
    }

    .bc-free-terms--full + .bc-free-terms--buttons {
      margin-top: 20px;
    }

    /* Phone: the whole screen, the two buttons stacked at the bottom (android-gratuit-conditions, ios-gratuit-conditions)
       when the content leaves room for them, else after the content: in the flow, never pinned over the text. */
    .bc-free-terms--phone {
      display: block;
      background: var(--bc-background);

      & .bc-free-terms--surface {
        width: 100%;
        height: 100%;
        max-height: none;
        display: flex;
        flex-direction: column;
        padding: calc(16px + var(--f7-safe-area-top, 0px)) 0 calc(32px + var(--f7-safe-area-bottom, 0px));
        border-radius: 0;
        background: var(--bc-background);
        box-shadow: none;
      }

      & .bc-free-terms--title {
        margin: 0 24px;
        font-size: 28px;
        line-height: 36px;
      }

      & .bc-free-terms--lead {
        margin: 8px 24px 0;
      }

      & .bc-free-terms--points {
        margin: 16px 16px 0;
        padding: 4px 16px;
        border-radius: 20px;
        background: var(--bc-surface);
      }

      /* The card of ErrorReportConsent keeps its own margins and background. */
      & .bc-free-terms--consent {
        margin: 0;
        border: none;
      }

      /* 12 px under the card above, a 48 px target. */
      & .bc-free-terms--foot {
        display: block;
        margin: 0 24px;
      }

      & .bc-free-terms--read {
        display: block;
        padding: 12px 0;
      }

      & .bc-free-terms--surface > * {
        flex: none;
      }

      & .bc-free-terms--buttons {
        margin: auto 16px 0;
        padding-top: 16px;
        flex-direction: column;
        gap: 8px;
      }

      & .bc-free-terms--accept {
        order: -1;
        height: 56px;
        border-radius: 28px;
        font-size: 16px;
      }

      & .bc-free-terms--refuse {
        height: 48px;
        border-radius: 24px;
        font-size: 16px;
      }
    }

    /* Phone, the full terms: the top bar under the status bar, the text, no button. */
    .bc-free-terms--phone.bc-free-terms--full-open .bc-free-terms--surface {
      display: block;
      padding: var(--f7-safe-area-top, 0px) 0 32px;
    }

    .bc-free-terms--phone .bc-free-terms--bar {
      height: 64px;
      margin: 0;
      padding: 0 4px;
    }

    .bc-free-terms--phone .bc-free-terms--full {
      padding: 0 24px;

      & :global(p) {
        font-size: 16px;
        line-height: 24px;
      }

      & :global(.bc-about-text--updated) {
        margin-top: 4px;
        font-size: 14px;
        line-height: normal;
      }

      & :global(h2) {
        margin: 20px 0 6px;
        font-size: 20px;
        line-height: 28px;
      }
    }
  }
</style>
