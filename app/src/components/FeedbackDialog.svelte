<script>
  // @ts-check
  // « Signaler » (inbox task 2026-12-11-579, to-do #353): a feedback (any user, signed in or not). Four containers, as the mock-ups draw them:
  // Android phone, a full-screen dialog (✕, the title, a filled « Envoyer »; android-feedback-dialogue*); Android tablet and
  // desktop, a Material 3 dialog of 560 dp with « Annuler » and « Envoyer » at the bottom (android-tablette-feedback-dialogue*,
  // bureau-feedback-dialogue*); iPad, a form sheet of 540 pt with « Annuler » and « Envoyer » in its bar
  // (tablette-feedback-dialogue*); iPhone (no mock-up: the task's words), the iPad's sheet at full height with a grab bar.
  // Content: the type (filter chips, or iOS's segmented control), the description (required: optional from 12 to 22 December 2026), « Joindre une capture de
  // l’écran » (unchecked) with the thumbnail and the screen's name, then what goes with it and « Aucune donnée du carnet. ».
  // The state is lib/feedback.svelte.js; « Envoyer » stays off until the description has text, and while a feedback is on its way.
  // The app's log and navigation trace go with every feedback (lib/feedback.js), as an error report's; no box for it.
  import { t } from '../lib/i18n.js';
  import { FEEDBACK_TYPES, appLine, canSendFeedback, deviceLine, thumbnailSize } from '../lib/feedback.js';
  import { closeFeedback, feedback, feedbackLook, languageName, submitFeedback } from '../lib/feedback.svelte.js';

  const look = $derived(feedbackLook());
  const ios = $derived(look === 'form' || look === 'sheet');
  const canSend = $derived(canSendFeedback(feedback.draft.text) && !feedback.sending);
  const id = `bc-feedback-${Math.random().toString(36).slice(2, 9)}`;
  const thumb = $derived(feedback.capture ? thumbnailSize(feedback.capture.width, feedback.capture.height) : { width: 0, height: 0 });
  const rows = $derived([
    { key: 'app', label: t('feedback.app'), value: appLine(feedback.context) },
    { key: 'device', label: feedback.context.platform === 'desktop' ? t('feedback.system') : t('feedback.device'), value: deviceLine(feedback.context) },
    { key: 'language', label: t('feedback.language'), value: languageName() },
    { key: 'screen', label: t('feedback.screen'), value: feedback.screen },
  ]);
  let focused = $state(false);

  /** @param {HTMLElement} node */
  function portal(node) {
    const previous = /** @type {HTMLElement|null} */ (document.activeElement);
    document.body.appendChild(node);
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      closeFeedback();
    };
    node.addEventListener('bc-cancel', cancel);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
        previous?.focus?.();
      },
    };
  }

  /** @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeFeedback();
    }
  }

  /** The description grows with its text. @param {HTMLTextAreaElement} node */
  function autosize(node) {
    const fit = () => {
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight}px`;
    };
    queueMicrotask(fit);
    node.addEventListener('input', fit);
    return { destroy: () => node.removeEventListener('input', fit) };
  }

  /** @param {import('../lib/feedback.js').FeedbackType} type */
  const choose = (type) => (feedback.draft.type = type);
</script>

{#snippet sendButton()}
  <button type="button" class="bc-feedback-dialog--send" data-action="send" disabled={!canSend} onclick={submitFeedback}>{t('feedback.send')}</button>
{/snippet}

{#snippet cancelButton()}
  <button type="button" class="bc-feedback-dialog--cancel" data-action="cancel" onclick={closeFeedback}>{t('feedback.close')}</button>
{/snippet}

<!-- `bc-md3-dialog`: Back and Escape reach it as any of Benthic's own dialogs (lib/back-button.js sends « bc-cancel »);
     `modal-in` hides the « Signaler » tab and tells the back dispatcher a layer is open. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-md3-dialog bc-feedback-dialog bc-feedback-dialog--{look} modal-in" class:bc-feedback-dialog--ios={ios} use:portal onkeydown={keydown}>
  {#if look !== 'full'}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="bc-feedback-dialog--scrim" onclick={closeFeedback}></div>
  {/if}
  <div class="bc-feedback-dialog--surface" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1">
    {#if look === 'sheet'}<div class="bc-feedback-dialog--grabber" aria-hidden="true"></div>{/if}
    {#if look === 'full'}
      <div class="bc-feedback-dialog--top">
        <button type="button" class="bc-feedback-dialog--close" data-action="cancel" aria-label={t('feedback.close')} onclick={closeFeedback}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <h2 {id} class="bc-feedback-dialog--title">{t('feedback.title')}</h2>
        {@render sendButton()}
      </div>
    {:else if ios}
      <div class="bc-feedback-dialog--bar">
        {@render cancelButton()}
        <h2 {id} class="bc-feedback-dialog--title">{t('feedback.title')}</h2>
        {@render sendButton()}
      </div>
    {:else}
      <h2 {id} class="bc-feedback-dialog--title">{t('feedback.title')}</h2>
    {/if}

    <div class="bc-feedback-dialog--content" data-bc-scroll>
      <div class="bc-feedback-dialog--label" id="{id}-type">{t('feedback.type')}</div>
      <div class="bc-feedback-dialog--types" role="radiogroup" aria-labelledby="{id}-type">
        {#each FEEDBACK_TYPES as type (type)}
          {@const on = feedback.draft.type === type}
          <button type="button" class="bc-feedback-dialog--type" class:bc-feedback-dialog--type-on={on} role="radio" aria-checked={on} data-type={type} onclick={() => choose(type)}>
            {#if on && !ios}<svg class="bc-feedback-dialog--check" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{/if}
            {t(`feedback.types.${type}`)}
          </button>
        {/each}
      </div>

      {#if ios}<div class="bc-feedback-dialog--label" id="{id}-description">{t('feedback.description')}</div>{/if}
      <div class="bc-feedback-dialog--field" class:bc-feedback-dialog--field-active={focused} class:bc-feedback-dialog--field-filled={feedback.draft.text !== ''}>
        {#if !ios}<label class="bc-feedback-dialog--field-label" for="{id}-text">{t('feedback.descriptionRequired')}</label>{/if}
        <textarea
          id="{id}-text"
          class="bc-feedback-dialog--text"
          rows="3"
          maxlength="5000"
          required
          aria-required="true"
          aria-labelledby={ios ? `${id}-description` : undefined}
          aria-describedby={!ios ? `${id}-hint` : undefined}
          placeholder={ios ? t('feedback.hint') : ''}
          bind:value={feedback.draft.text}
          onfocus={() => (focused = true)}
          onblur={() => (focused = false)}
          use:autosize
        ></textarea>
      </div>
      {#if !ios && feedback.draft.text === ''}<div class="bc-feedback-dialog--hint" id="{id}-hint">{t('feedback.hint')}</div>{/if}

      {#if feedback.capture}
        <div class="bc-feedback-dialog--capture">
          <label class="bc-feedback-dialog--attach">
            {#if ios}
              <span class="bc-feedback-dialog--attach-text">{t('feedback.attach')}</span>
              <input type="checkbox" class="bc-feedback-dialog--switch" role="switch" bind:checked={feedback.draft.attach} />
            {:else}
              <input type="checkbox" class="bc-feedback-dialog--checkbox" bind:checked={feedback.draft.attach} />
              <span class="bc-feedback-dialog--attach-text">{t('feedback.attach')}</span>
            {/if}
          </label>
          {#if feedback.draft.attach}
            <div class="bc-feedback-dialog--shot">
              <img class="bc-feedback-dialog--thumb" src={feedback.capture.url} width={thumb.width} height={thumb.height} alt={t('feedback.captureAlt', { screen: feedback.screen })} />
              <span class="bc-feedback-dialog--shot-note">{t('feedback.captureNote', { screen: feedback.screen })}</span>
            </div>
          {/if}
        </div>
      {/if}

      <div class="bc-feedback-dialog--label">{t('feedback.sentWith')}</div>
      <dl class="bc-feedback-dialog--context">
        {#each rows as row (row.key)}
          <div class="bc-feedback-dialog--row" data-row={row.key}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        {/each}
      </dl>
      <p class="bc-feedback-dialog--note">{t('feedback.noLogbook')}</p>
    </div>

    {#if look === 'md'}
      <div class="bc-feedback-dialog--actions">
        {@render cancelButton()}
        {@render sendButton()}
      </div>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-feedback-dialog {
      position: fixed;
      inset: 0;
      z-index: 13500;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: inherit;
      color: var(--bc-text);
    }

    .bc-feedback-dialog--sheet {
      align-items: flex-end;
    }

    .bc-feedback-dialog--scrim {
      position: absolute;
      inset: 0;
      background: var(--bc-scrim);
    }

    .bc-feedback-dialog--ios .bc-feedback-dialog--scrim {
      background: var(--bc-ios-alert-scrim);
    }

    .bc-feedback-dialog--surface {
      position: relative;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      outline: none;
      text-align: start;
      background: var(--bc-background);
    }

    .bc-feedback-dialog--content {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /* Framework7 gives every button the whole width: these keep their own size. */
    button {
      width: auto;
      margin: 0;
      font: inherit;
      cursor: pointer;
      text-transform: none;
    }

    h2 {
      margin: 0;
      font-weight: 400;
    }

    /* --- Android phone: full screen (android-feedback-dialogue*). */
    .bc-feedback-dialog--full .bc-feedback-dialog--surface {
      position: absolute;
      inset: 0;
      padding-top: var(--f7-safe-area-top, 0px);
      padding-bottom: var(--bc-safe-bottom, 0px);
    }

    .bc-feedback-dialog--top {
      flex: none;
      height: 64px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px 0 4px;
    }

    .bc-feedback-dialog--close {
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 50%;
      background: none;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-text);

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
      }
    }

    .bc-feedback-dialog--full .bc-feedback-dialog--title {
      font-family: Roboto, 'Google Sans', system-ui, sans-serif;
      font-size: 22px;
      line-height: 28px;
    }

    .bc-feedback-dialog--full .bc-feedback-dialog--send {
      margin-left: auto;
    }

    .bc-feedback-dialog--full .bc-feedback-dialog--content {
      padding: 0 16px 24px;
    }

    /* --- Android tablet and desktop: Material 3 dialog of 560 dp (android-tablette-feedback-dialogue*, bureau-feedback-dialogue*). */
    .bc-feedback-dialog--md .bc-feedback-dialog--surface {
      width: min(560px, calc(100% - 48px));
      max-height: calc(100% - 48px);
      padding: 24px;
      border-radius: 28px;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }

    .bc-feedback-dialog--md .bc-feedback-dialog--title {
      flex: none;
      font-family: Roboto, 'Google Sans', system-ui, sans-serif;
      font-size: 24px;
      line-height: 32px;
    }

    .bc-feedback-dialog--md .bc-feedback-dialog--content > .bc-feedback-dialog--label:first-child {
      margin-top: 16px;
    }

    .bc-feedback-dialog--actions {
      flex: none;
      margin-top: 24px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    /* The Material buttons: « Envoyer » filled (off until there is text), « Annuler » as text. */
    .bc-feedback-dialog:not(.bc-feedback-dialog--ios) {
      .bc-feedback-dialog--send,
      .bc-feedback-dialog--cancel {
        height: 40px;
        padding: 0 16px;
        border: none;
        border-radius: 20px;
        font-size: 14px;
        font-weight: 600;
        line-height: 20px;
      }

      .bc-feedback-dialog--send {
        background: var(--bc-primary);
        color: var(--bc-on-primary);
      }

      .bc-feedback-dialog--send:disabled {
        background: color-mix(in srgb, var(--bc-text) 12%, transparent);
        color: color-mix(in srgb, var(--bc-text) 38%, transparent);
        cursor: default;
      }

      .bc-feedback-dialog--cancel {
        background: none;
        color: var(--bc-secondary);
      }
    }

    /* The type, Material: filter chips, one choice, the chosen one with a check. */
    .bc-feedback-dialog--label {
      margin: 20px 0 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-feedback-dialog--types {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .bc-feedback-dialog--type {
      height: 32px;
      padding: 0 13px;
      box-sizing: border-box;
      border: 1px solid var(--bc-outlined-field-border);
      border-radius: 8px;
      background: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-feedback-dialog--type-on {
      padding: 0 11px 0 8px;
      border-color: transparent;
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
    }

    .bc-feedback-dialog--check {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The description, Material: an outlined field, its label on the border once it has the focus or text. */
    .bc-feedback-dialog--field {
      position: relative;
      margin-top: 24px;
    }

    .bc-feedback-dialog--text {
      display: block;
      width: 100%;
      min-height: 112px;
      box-sizing: border-box;
      padding: 15px 15px;
      border: 1px solid var(--bc-outlined-field-border);
      border-radius: 4px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      line-height: 24px;
      resize: none;
      overflow: hidden;
      outline: none;
    }

    .bc-feedback-dialog--field-active .bc-feedback-dialog--text {
      padding: 14px;
      border: 2px solid var(--bc-secondary);
    }

    .bc-feedback-dialog--field-label {
      position: absolute;
      top: 16px;
      left: 17px;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
      pointer-events: none;
      transition: top 150ms, font-size 150ms, line-height 150ms;
    }

    .bc-feedback-dialog--field-active .bc-feedback-dialog--field-label,
    .bc-feedback-dialog--field-filled .bc-feedback-dialog--field-label {
      top: -8px;
      left: 12px;
      padding: 0 4px;
      font-size: 12px;
      line-height: 16px;
      background: var(--bc-feedback-field-label-bg, var(--bc-background));
    }

    .bc-feedback-dialog--field-active .bc-feedback-dialog--field-label {
      color: var(--bc-secondary);
    }

    .bc-feedback-dialog--hint {
      margin: 4px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    /* « Joindre une capture de l’écran », Material: a checkbox, then the thumbnail and the screen's name. */
    .bc-feedback-dialog--attach {
      margin-top: 16px;
      min-height: 48px;
      padding: 0 4px;
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 16px;
      cursor: pointer;
    }

    .bc-feedback-dialog--checkbox {
      flex: none;
      appearance: none;
      width: 18px;
      height: 18px;
      margin: 0;
      box-sizing: border-box;
      border: 2px solid var(--bc-text-2);
      border-radius: 2px;
      display: grid;
      place-content: center;
      cursor: pointer;
    }

    .bc-feedback-dialog--checkbox:checked {
      border: none;
      background: var(--bc-secondary)
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")
        center / 14px no-repeat;
    }

    .bc-feedback-dialog--shot {
      margin: 4px 0 0 38px;
      display: flex;
      align-items: flex-end;
      gap: 12px;
    }

    .bc-feedback-dialog--thumb {
      flex: none;
      object-fit: cover;
      border-radius: 12px;
      border: 0.5px solid var(--bc-ios-alert-line);
      background: var(--bc-surface);
    }

    .bc-feedback-dialog--shot-note {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* « Envoyé avec », Material: a filled card of four lines. */
    .bc-feedback-dialog--context {
      margin: 0;
      padding: 4px 16px;
      border-radius: 16px;
      background: var(--bc-surface-container);
    }

    .bc-feedback-dialog--row {
      min-height: 36px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;

      dt {
        flex: 1;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        text-align: end;
      }
    }

    .bc-feedback-dialog--note {
      margin: 6px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    /* --- iPad form sheet of 540 pt (tablette-feedback-dialogue*) and iPhone sheet at full height. */
    .bc-feedback-dialog--ios {
      font-family: -apple-system, 'SF Pro Text', system-ui, sans-serif;

      .bc-feedback-dialog--surface {
        background: var(--bc-feedback-ios-sheet);
      }

      .bc-feedback-dialog--bar {
        flex: none;
        position: relative;
        height: 52px;
        display: flex;
        align-items: center;
        padding: 0 16px;
      }

      .bc-feedback-dialog--title {
        position: absolute;
        left: 90px;
        right: 90px;
        text-align: center;
        font-size: 17px;
        font-weight: 600;
        pointer-events: none;
      }

      .bc-feedback-dialog--cancel,
      .bc-feedback-dialog--send {
        padding: 0;
        border: none;
        background: none;
        font-size: 17px;
        line-height: 22px;
        color: var(--bc-secondary);
      }

      .bc-feedback-dialog--send {
        margin-left: auto;
        font-weight: 600;
      }

      .bc-feedback-dialog--send:disabled {
        color: var(--bc-ios-chevron);
        cursor: default;
      }

      .bc-feedback-dialog--content {
        padding: 0 16px 20px;
      }

      .bc-feedback-dialog--label {
        margin: 20px 16px 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        color: var(--bc-ios-secondary-label);
        text-transform: uppercase;
        letter-spacing: 0.2px;
      }

      /* The type: a segmented control. */
      .bc-feedback-dialog--types {
        flex-wrap: nowrap;
        gap: 2px;
        padding: 2px;
        border-radius: 9px;
        background: var(--bc-feedback-ios-track);
      }

      .bc-feedback-dialog--type {
        flex: 1;
        min-width: 0;
        height: 28px;
        padding: 0 4px;
        border: none;
        border-radius: 7px;
        justify-content: center;
        font-size: 13px;
        font-weight: 400;
        color: var(--bc-text);
      }

      .bc-feedback-dialog--type-on {
        background: var(--bc-feedback-ios-thumb);
        box-shadow: 0 1px 3px rgb(0 0 0 / 0.14);
        font-weight: 600;
      }

      .bc-feedback-dialog--field {
        margin-top: 0;
      }

      .bc-feedback-dialog--text,
      .bc-feedback-dialog--field-active .bc-feedback-dialog--text {
        min-height: 112px;
        padding: 11px 16px;
        border: none;
        border-radius: 10px;
        background: var(--bc-feedback-ios-cell);
        font-size: 17px;
        line-height: 22px;
      }

      .bc-feedback-dialog--text::placeholder {
        color: var(--bc-ios-chevron);
      }

      /* « Joindre une capture de l’écran »: a switch in a cell, the thumbnail under a line. */
      .bc-feedback-dialog--capture {
        margin-top: 20px;
        border-radius: 10px;
        background: var(--bc-feedback-ios-cell);
        overflow: hidden;
      }

      .bc-feedback-dialog--attach {
        margin: 0;
        min-height: 44px;
        padding: 6px 16px;
        box-sizing: border-box;
        gap: 12px;
        font-size: 17px;
      }

      .bc-feedback-dialog--attach-text {
        flex: 1;
      }

      .bc-feedback-dialog--switch {
        flex: none;
        appearance: none;
        position: relative;
        width: 51px;
        height: 31px;
        margin: 0;
        border-radius: 16px;
        background: var(--bc-feedback-ios-track);
        transition: background 200ms;
        cursor: pointer;
      }

      .bc-feedback-dialog--switch::after {
        content: '';
        position: absolute;
        left: 2px;
        top: 2px;
        width: 27px;
        height: 27px;
        border-radius: 14px;
        background: var(--bc-ios-switch-knob);
        box-shadow: 0 2px 4px rgb(0 0 0 / 0.2);
        transition: transform 200ms;
      }

      .bc-feedback-dialog--switch:checked {
        background: var(--bc-ios-switch-on);
      }

      .bc-feedback-dialog--switch:checked::after {
        transform: translateX(20px);
      }

      .bc-feedback-dialog--shot {
        margin: 0;
        padding: 8px 16px 12px;
        border-top: 0.5px solid var(--bc-feedback-ios-line);
      }

      .bc-feedback-dialog--thumb {
        border-radius: 8px;
        border-color: var(--bc-ios-alert-line);
      }

      .bc-feedback-dialog--shot-note {
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-ios-secondary-label);
      }

      /* « Envoyé avec »: a grouped list. */
      .bc-feedback-dialog--context {
        padding: 0;
        border-radius: 10px;
        background: var(--bc-feedback-ios-cell);
        overflow: hidden;
      }

      .bc-feedback-dialog--row {
        min-height: 40px;
        padding: 0 16px;
        font-size: 15px;

        dt {
          color: var(--bc-text);
        }

        dd {
          color: var(--bc-ios-secondary-label);
        }
      }

      .bc-feedback-dialog--row + .bc-feedback-dialog--row {
        border-top: 0.5px solid var(--bc-feedback-ios-line);
      }

      .bc-feedback-dialog--note {
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-ios-secondary-label);
      }
    }

    .bc-feedback-dialog--form .bc-feedback-dialog--surface {
      width: 540px;
      max-width: calc(100% - 32px);
      max-height: calc(100% - 48px);
      border-radius: 13px;
      box-shadow: 0 10px 40px rgb(0 0 0 / 0.2);
    }

    .bc-feedback-dialog--sheet .bc-feedback-dialog--surface {
      width: 100%;
      height: calc(100% - var(--f7-safe-area-top, 0px) - 10px);
      border-radius: 13px 13px 0 0;
      padding-bottom: var(--bc-safe-bottom, 0px);
      animation: bc-feedback-rise 300ms cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    .bc-feedback-dialog--grabber {
      flex: none;
      width: 36px;
      height: 5px;
      margin: 5px auto 0;
      border-radius: 3px;
      background: var(--bc-other-data-ios-grabber);
    }

    @keyframes bc-feedback-rise {
      from {
        transform: translateY(100%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-feedback-dialog--sheet .bc-feedback-dialog--surface {
        animation: none;
      }
    }
  }
</style>
