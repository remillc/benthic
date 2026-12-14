<script>
  // @ts-check
  // The encrypted-data step of a new device (inbox task 2026-12-01-466; Benthic+ only; mock-ups ios-chiffre-*, android-chiffre-*,
  // android-tablette-chiffre-*-paysage, tablette-protege-* and bureau-chiffre-*). A full-screen layer, the same on every device:
  // right after sign-in on a device without the account's data key, and again from the Profil's locked card and from Compte.
  //   welcome  the shield, what is encrypted, « Approuver sur un autre appareil » (the large card) or « Saisir ma clé de secours »,
  //            « Je n’ai plus aucun de ces appareils » and « Plus tard » (asks first: an iOS alert, a Material dialog elsewhere);
  //   waiting  « Ouvrez Benthic sur votre … », the 6-digit code in tiles, the time left, « Annuler »;
  //   done     « Vos informations chiffrées sont arrivées », « Continuer »;
  //   lost     no device and no recovery key: what it means, « Chercher encore » or « Effacer et repartir » (its confirmation follows);
  //   key      « Saisir votre clé de secours » (task 2026-12-01-467): the 26 characters, grouped by four as typed, counted live;
  //            « Ouvrir mes informations » once all 26 are valid (a good key ends on « done »), « Retour » to the first page.
  // It owns no route: moved under <body> like a dialog, below the dialogs that open over it (the recovery key, the start over, why a
  // request ended). Back answers like the page's own way out (lib/back-button.js sends « bc-cancel » to the topmost modal).
  // Driven by props and callbacks only (components/AccountSyncHost.svelte wires them to lib/account-sync-flows.svelte.js).
  import { onMount } from 'svelte';
  import { f7 } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { codeTiles, minutesLeft, namesText, remainingMs, normalizeRecoveryKey, recoveryKeyProblem, recoveryKeyText, RECOVERY_KEY_LENGTH } from '../lib/account-sync-screens.js';

  /**
   * own: what this device is called (« cet iPhone »); others: the kinds of the account's other devices, the most recently seen first.
   * wide: the tablet and desktop layout (the card's button beside its text, the bottom buttons on one line).
   * @type {{
   *   page: 'welcome'|'waiting'|'done'|'lost'|'key',
   *   keyError?: ''|'wrong',
   *   onkey?: (key: string) => void,
   *   onkeyback?: () => void,
   *   own: 'phone'|'tablet'|'iphone'|'ipad'|'computer',
   *   others?: import('../lib/account-sync-screens.js').NamedKind[],
   *   code?: string,
   *   expiresAt?: number,
   *   busy?: boolean,
   *   wide?: boolean,
   *   onask: () => void,
   *   onrecoverykey: () => void,
   *   onnodevice: () => void,
   *   onlater: () => void,
   *   oncancel: () => void,
   *   oncontinue: () => void,
   *   onsearch: () => void,
   *   onerase: () => void,
   *   now?: () => number,
   * }}
   */
  let { page, own, others = [], code = '', expiresAt = 0, busy = false, wide = false, keyError = '', onkey = () => {}, onkeyback = () => {}, onask, onrecoverykey, onnodevice, onlater, oncancel, oncontinue, onsearch, onerase, now = Date.now } = $props();

  // The recovery key page: what was typed, shown in groups of four; a refusal shows until the next keystroke.
  let keyValue = $state('');
  let keyTyped = $state(false);
  const keyCount = $derived(normalizeRecoveryKey(keyValue).length);
  const keyProblem = $derived(recoveryKeyProblem(keyValue));
  const keyMessage = $derived(keyProblem === 'characters' ? t('accountSync.key.errorCharacters') : keyError === 'wrong' && !keyTyped ? t('accountSync.key.errorWrong') : '');

  /** Regroups the key by four as it is typed, the caret kept after the same character. @param {Event} e */
  function typeKey(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const caret = input.selectionStart ?? input.value.length;
    const before = Math.min(RECOVERY_KEY_LENGTH, normalizeRecoveryKey(input.value.slice(0, caret)).length);
    const text = recoveryKeyText(normalizeRecoveryKey(input.value).slice(0, RECOVERY_KEY_LENGTH));
    keyValue = text;
    keyTyped = true;
    input.value = text;
    // After the `before`-th character: each full group of four before it adds a space.
    const at = Math.min(text.length, before + Math.floor(Math.max(0, before - 1) / 4));
    input.setSelectionRange(at, at);
  }

  function openKey() {
    if (keyProblem || busy) return;
    keyTyped = false;
    onkey(normalizeRecoveryKey(keyValue));
  }

  const language = $derived(currentLanguage());
  const k = 'accountSync.encrypted';
  /** The device the waiting page names: the most recently seen one (any of them can approve). */
  const first = $derived(others[0] ?? 'unknown');
  const devicesText = $derived(namesText((others.length ? others : ['unknown']).map((kind) => t(`${k}.your.${kind}`)), language));
  const tiles = $derived(codeTiles(code));

  // svelte-ignore state_referenced_locally
  let clock = $state(now());
  onMount(() => {
    const timer = setInterval(() => (clock = now()), 1000);
    return () => {
      clearInterval(timer);
      later?.destroy();
    };
  });
  const minutes = $derived(Math.max(1, minutesLeft(remainingMs(expiresAt, clock))));

  /** « Plus tard » asks first (an iOS alert on iPhone and iPad, a Material dialog elsewhere). @type {any} */
  let later = null;
  function askLater() {
    if (later?.opened) return;
    later?.destroy();
    later = f7.dialog.create({
      title: t(`${k}.laterTitle`),
      text: t(`${k}.laterText`),
      cssClass: 'bc-encrypted-step--later',
      buttons: [{ text: t(`${k}.laterBack`) }, { text: t(`${k}.laterConfirm`), onClick: () => onlater() }],
    });
    later.open();
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    // Framework7's mark of an open modal: lib/back-button.js sends Back to the topmost one.
    node.classList.add('modal-in');
    document.body.appendChild(node);
    // Back and Escape: the confirmation closes first, else the page's own way out.
    const cancel = (/** @type {Event} */ e) => {
      e.stopPropagation();
      if (later?.opened) return later.close();
      if (page === 'welcome') askLater();
      else if (page === 'waiting') oncancel();
      else if (page === 'done') oncontinue();
      else if (page === 'key') onkeyback();
      else onsearch();
    };
    node.addEventListener('bc-cancel', cancel);
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
      },
    };
  }
</script>

<div class="bc-encrypted-step" class:bc-encrypted-step--wide={wide} data-page={page} use:portal>
  <div class="bc-encrypted-step--column">
    {#if page === 'welcome'}
      <span class="bc-encrypted-step--badge" aria-hidden="true"><Icon name="shieldCheck" size={wide ? 36 : 28} /></span>
      <h1 class="bc-encrypted-step--title">{t(`${k}.welcomeTitle`)}</h1>
      <p class="bc-encrypted-step--text">{t(`${k}.welcomeText`, { device: t(`${k}.this.${own}`) })}</p>
      <div class="bc-encrypted-step--card">
        <span class="bc-encrypted-step--card-icon" aria-hidden="true"><Icon name="handset" size={wide ? 30 : 26} weight={2} /></span>
        <span class="bc-encrypted-step--card-texts">
          <span class="bc-encrypted-step--card-title">{t(`${k}.approveTitle`)}</span>
          <span class="bc-encrypted-step--card-line">{t(`${k}.approveLine`, { devices: devicesText })}</span>
        </span>
        <button type="button" class="bc-encrypted-step--filled bc-encrypted-step--ask" data-action="ask" disabled={busy} onclick={onask}>{t(`${k}.ask`)}</button>
      </div>
      <div class="bc-encrypted-step--or" aria-hidden="true"><span></span>{t(`${k}.or`)}<span></span></div>
      <button type="button" class="bc-encrypted-step--key" data-action="recovery-key" onclick={onrecoverykey}>
        <span class="bc-encrypted-step--key-icon"><Icon name="keyLine" size={22} weight={2} /></span>
        <span class="bc-encrypted-step--key-texts">
          <span class="bc-encrypted-step--key-title">{t(`${k}.keyTitle`)}</span>
          <span class="bc-encrypted-step--key-line">{t(`${k}.keyLine`)}</span>
        </span>
        <span class="bc-encrypted-step--key-chevron"><Icon name="chevronLine" size={14} weight={2.5} /></span>
      </button>
      <div class="bc-encrypted-step--bottom">
        <button type="button" class="bc-encrypted-step--text-button" data-action="no-device" onclick={onnodevice}>{t(`${k}.noDevice`)}</button>
        <button type="button" class="bc-encrypted-step--text-button" data-action="later" onclick={askLater}>{t(`${k}.later`)}</button>
      </div>
    {:else if page === 'waiting'}
      <span class="bc-encrypted-step--badge" aria-hidden="true"><Icon name="handset" size={wide ? 36 : 28} /></span>
      <h1 class="bc-encrypted-step--title">{t(`${k}.waitTitle`, { device: t(`${k}.your.${first}`) })}</h1>
      <p class="bc-encrypted-step--text">{t(`${k}.waitText`, { theDevice: t(`${k}.the.${first}`) })}</p>
      <div class="bc-encrypted-step--code" role="img" data-code={code} aria-label={code ? t(`${k}.codeLabel`, { code: code.split('').join(' ') }) : ''}>
        {#each tiles as group, g (g)}
          {#if g}<span class="bc-encrypted-step--code-gap"></span>{/if}
          {#each [0, 1, 2] as i (i)}<span class="bc-encrypted-step--tile">{group[i] ?? ''}</span>{/each}
        {/each}
      </div>
      <p class="bc-encrypted-step--status" role="status">
        <span class="bc-encrypted-step--spinner" aria-hidden="true"></span>
        <span>{t(`${k}.waitStatus`, { device: t(`${k}.your.${first}`), n: minutes })}</span>
      </p>
      <p class="bc-encrypted-step--note">{t(`${k}.waitNote`, { theDevice: t(`${k}.the.${first}`) })}</p>
      <div class="bc-encrypted-step--single">
        <button type="button" class="bc-encrypted-step--text-button" data-action="cancel" onclick={oncancel}>{t(`${k}.cancel`)}</button>
      </div>
    {:else if page === 'done'}
      <span class="bc-encrypted-step--badge bc-encrypted-step--badge-done" aria-hidden="true"><Icon name="tick" size={wide ? 36 : 28} /></span>
      <h1 class="bc-encrypted-step--title">{t(`${k}.doneTitle`)}</h1>
      <p class="bc-encrypted-step--text">{t(`${k}.doneText`, { device: t(`${k}.this.${own}`), Device: t(`${k}.thisStart.${own}`) })}</p>
      <div class="bc-encrypted-step--single bc-encrypted-step--single-done">
        <button type="button" class="bc-encrypted-step--filled" data-action="continue" onclick={oncontinue}>{t(`${k}.continue`)}</button>
      </div>
    {:else if page === 'key'}
      <span class="bc-encrypted-step--badge" aria-hidden="true"><Icon name="keyLine" size={wide ? 36 : 28} /></span>
      <h1 class="bc-encrypted-step--title">{t(`${k}.keyScreenTitle`)}</h1>
      <p class="bc-encrypted-step--text">{t(`${k}.keyScreenText`)}</p>
      <form class="bc-encrypted-step--key-form" onsubmit={(e) => (e.preventDefault(), openKey())}>
        <label class="bc-encrypted-step--key-label" for="bc-encrypted-step-key">{t(`${k}.keyField`)}</label>
        <input
          id="bc-encrypted-step-key"
          class="bc-encrypted-step--key-input"
          class:bc-encrypted-step--key-invalid={!!keyMessage}
          value={keyValue}
          oninput={typeKey}
          autocomplete="off"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          aria-invalid={keyMessage ? 'true' : undefined}
          aria-describedby="bc-encrypted-step-key-help"
        />
        <p id="bc-encrypted-step-key-help" class="bc-encrypted-step--key-help" class:bc-encrypted-step--key-error={!!keyMessage} aria-live="polite">
          {keyMessage || t(`${k}.keyHelp`, { n: keyCount })}
        </p>
        <div class="bc-encrypted-step--key-buttons">
          <button type="button" class="bc-encrypted-step--text-button" data-action="key-back" onclick={onkeyback}>{t(`${k}.keyBack`)}</button>
          <button type="submit" class="bc-encrypted-step--filled" data-action="key-open" disabled={!!keyProblem || busy}>{t(`${k}.keyOpen`)}</button>
        </div>
      </form>
    {:else}
      <span class="bc-encrypted-step--badge bc-encrypted-step--badge-lost" aria-hidden="true"><Icon name="padlock" size={wide ? 36 : 28} /></span>
      <h1 class="bc-encrypted-step--title">{t(`${k}.lostTitle`)}</h1>
      <p class="bc-encrypted-step--text">{t(`${k}.lostText`)}</p>
      <p class="bc-encrypted-step--box"><strong>{t(`${k}.lostLead`)}</strong> {t(`${k}.lostBox`)}</p>
      <div class="bc-encrypted-step--lost-buttons">
        <button type="button" class="bc-encrypted-step--text-button bc-encrypted-step--erase" data-action="erase" onclick={onerase}>{t(`${k}.erase`)}</button>
        <button type="button" class="bc-encrypted-step--filled" data-action="search" onclick={onsearch}>{t(`${k}.searchAgain`)}</button>
      </div>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    /* Above the pages, the first launch and the sheets; below the dialogs (Framework7's backdrop is at 13000). */
    .bc-encrypted-step {
      position: fixed;
      inset: var(--bc-menu-bar-h) 0 0;
      z-index: 12900;
      overflow-y: auto;
      background: var(--bc-background);
      color: var(--bc-text);
      font-family: var(--f7-font-family);
      padding: calc(var(--f7-safe-area-top, 0px) + 24px) 20px calc(var(--f7-safe-area-bottom, 0px) + 24px);
      box-sizing: border-box;
    }

    .bc-encrypted-step--column {
      max-width: 350px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .bc-encrypted-step--badge {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--bc-encrypted-badge);
      color: var(--bc-encrypted-ink);
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }

    .bc-encrypted-step--badge-done {
      background: var(--bc-encrypted-done-badge);
      color: var(--bc-encrypted-done-icon);
    }

    .bc-encrypted-step--badge-lost {
      background: var(--bc-encrypted-lost-badge);
      color: var(--bc-encrypted-lost-icon);
    }

    .bc-encrypted-step--title {
      margin: 16px 0 0;
      font-family: var(--bc-title-font);
      font-size: 24px;
      line-height: 30px;
      font-weight: 700;
    }

    .bc-encrypted-step--text {
      margin: 12px 0 0;
      font-size: 16px;
      line-height: 22px;
      color: var(--bc-encrypted-text-2);
    }

    /* « Approuver sur un autre appareil »: the main way, a white card with the blue outline. */
    .bc-encrypted-step--card {
      align-self: stretch;
      margin-top: 20px;
      padding: 18px;
      box-sizing: border-box;
      border: 2px solid var(--bc-encrypted-ink);
      border-radius: 20px;
      background: var(--bc-surface);
      display: grid;
      grid-template-columns: 48px 1fr;
      column-gap: 14px;
      row-gap: 12px;
      align-items: center;
      text-align: start;
    }

    .bc-encrypted-step--card-icon {
      width: 48px;
      height: 48px;
      border-radius: 24px;
      background: var(--bc-encrypted-badge);
      color: var(--bc-encrypted-ink);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-encrypted-step--card-texts {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-encrypted-step--card-title {
      font-size: 18px;
      line-height: 23px;
      font-weight: 700;
    }

    .bc-encrypted-step--card-line {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-encrypted-text-2);
    }

    .bc-encrypted-step--filled,
    .bc-encrypted-step--text-button {
      width: auto;
      height: 48px;
      padding: 0 20px;
      border: none;
      border-radius: 24px;
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-encrypted-step--filled {
      background: var(--bc-encrypted-ink);
      color: var(--bc-on-encrypted-ink);
    }

    .bc-encrypted-step--text-button {
      background: none;
      color: var(--bc-encrypted-ink);
    }

    .bc-encrypted-step--ask {
      grid-column: 1 / -1;
    }

    .bc-encrypted-step--or {
      align-self: stretch;
      margin: 12px 0;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
      color: var(--bc-encrypted-muted);

      & span {
        flex: 1;
        height: 1px;
        background: var(--bc-separator);
      }
    }

    /* « Saisir ma clé de secours »: the other way, a compact white row. */
    .bc-encrypted-step--key {
      align-self: stretch;
      min-height: 52px;
      padding: 8px 16px;
      box-sizing: border-box;
      border: none;
      border-radius: 14px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font: inherit;
      display: flex;
      align-items: center;
      gap: 12px;
      text-align: start;
      cursor: pointer;
    }

    .bc-encrypted-step--key-icon {
      color: var(--bc-encrypted-key-icon);
      display: flex;
    }

    .bc-encrypted-step--key-texts {
      flex: 1;
      line-height: normal;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-encrypted-step--key-title {
      font-size: 16px;
      font-weight: 600;
      color: var(--bc-encrypted-ink);
    }

    .bc-encrypted-step--key-line {
      font-size: 13px;
      color: var(--bc-encrypted-muted);
    }

    .bc-encrypted-step--key-chevron {
      color: var(--bc-ios-chevron);
      display: flex;
    }

    .bc-encrypted-step--bottom {
      align-self: stretch;
      margin-top: 20px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    /* The waiting page: the code in two groups of three tiles. */
    .bc-encrypted-step--code {
      margin-top: 24px;
      display: flex;
      gap: 8px;
    }

    .bc-encrypted-step--code-gap {
      width: 6px;
    }

    .bc-encrypted-step--tile {
      width: 44px;
      height: 56px;
      border-radius: 12px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .bc-encrypted-step--status {
      margin: 24px 0 0;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      line-height: 18px;
      color: var(--bc-encrypted-muted);
      text-align: start;
    }

    .bc-encrypted-step--spinner {
      flex: none;
      width: 18px;
      height: 18px;
      box-sizing: border-box;
      border: 2.5px solid var(--bc-encrypted-badge);
      border-top-color: var(--bc-encrypted-ink);
      border-radius: 9px;
      animation: bc-encrypted-spin 1s linear infinite;
    }

    @keyframes bc-encrypted-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-encrypted-step--spinner {
        animation-duration: 3s;
      }
    }

    .bc-encrypted-step--note {
      margin: 14px 8px 0;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-encrypted-muted);
    }

    .bc-encrypted-step--single {
      margin-top: 24px;
    }

    .bc-encrypted-step--single-done {
      margin-top: 32px;
    }

    /* The lost page: what starting over erases, then the two buttons. */
    .bc-encrypted-step--box {
      align-self: stretch;
      margin: 20px 0 0;
      padding: 14px 16px;
      border-radius: 12px;
      background: var(--bc-surface);
      font-size: 15px;
      line-height: 21px;
      text-align: start;
    }

    .bc-encrypted-step--lost-buttons {
      align-self: stretch;
      margin-top: 24px;
      display: flex;
      flex-direction: column-reverse;
      gap: 6px;
    }

    .bc-encrypted-step--erase {
      color: var(--bc-encrypted-erase);
    }

    /* The recovery key page (ios-chiffre-cle, android-chiffre-cle, tablette-protege-cle, bureau-chiffre-cle): a labelled field in
       a monospaced font, the help with the live count, then « Ouvrir mes informations » over « Retour » (side by side when wide). */
    .bc-encrypted-step--key-form {
      align-self: stretch;
      margin: 25px 0 0;
      display: flex;
      flex-direction: column;
      text-align: start;
    }

    /* The phone's key page starts under a status bar of at least 44 px, as ios-chiffre-cle and android-chiffre-cle draw it. */
    .bc-encrypted-step[data-page='key']:not(.bc-encrypted-step--wide) {
      padding-top: calc(max(var(--f7-safe-area-top, 0px), 44px) + 24px);
    }

    .bc-encrypted-step--key-label {
      margin-bottom: 7px;
      font-size: 14px;
      line-height: 18px;
      font-weight: 600;
    }

    .bc-encrypted-step--key-input {
      box-sizing: border-box;
      width: 100%;
      /* 56 px inside its 2 px border, as the mock-ups draw it. */
      height: 60px;
      padding: 0 14px;
      border: 2px solid var(--bc-encrypted-ink);
      border-radius: 12px;
      background: var(--bc-surface);
      color: var(--bc-text);
      font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Roboto Mono', monospace;
      font-size: 18px;
      letter-spacing: 1px;
      text-transform: uppercase;
      outline: none;
    }

    .bc-encrypted-step--key-invalid {
      border-color: var(--bc-encrypted-erase);
    }

    .bc-encrypted-step--key-help {
      margin: 5px 0 0;
      font-size: 13px;
      line-height: normal;
      color: var(--bc-encrypted-muted);
    }

    .bc-encrypted-step--key-error {
      color: var(--bc-encrypted-erase);
    }

    .bc-encrypted-step--key-buttons {
      margin-top: 24px;
      display: flex;
      flex-direction: column-reverse;
      gap: 6px;

      & .bc-encrypted-step--filled:disabled {
        opacity: 0.38;
        cursor: default;
      }
    }

    /* Tablet and desktop: a 600 px column, larger type, the card's button beside its text, the bottom buttons on one line. */
    .bc-encrypted-step--wide {
      padding-top: calc(var(--f7-safe-area-top, 0px) + 56px);

      & .bc-encrypted-step--column {
        max-width: 600px;
      }

      & .bc-encrypted-step--badge {
        width: 72px;
        height: 72px;
      }

      & .bc-encrypted-step--title {
        font-size: 28px;
        line-height: 34px;
      }

      & .bc-encrypted-step--text {
        font-size: 17px;
        line-height: 24px;
      }

      & .bc-encrypted-step--card {
        margin-top: 28px;
        padding: 24px;
        display: flex;
        gap: 20px;
      }

      & .bc-encrypted-step--card-icon {
        flex: none;
        width: 56px;
        height: 56px;
        border-radius: 28px;
      }

      & .bc-encrypted-step--card-texts {
        flex: 1;
        gap: 4px;
      }

      & .bc-encrypted-step--card-title {
        font-size: 20px;
        line-height: 26px;
      }

      & .bc-encrypted-step--card-line {
        font-size: 15px;
        line-height: 20px;
      }

      & .bc-encrypted-step--filled,
      & .bc-encrypted-step--text-button {
        height: 50px;
        padding: 0 28px;
        border-radius: 25px;
        font-size: 17px;
      }

      & .bc-encrypted-step--ask {
        flex: none;
        padding: 0 24px;
      }

      & .bc-encrypted-step--or {
        margin: 16px 0;
      }

      & .bc-encrypted-step--bottom,
      & .bc-encrypted-step--key-buttons,
      & .bc-encrypted-step--lost-buttons {
        margin-top: 28px;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
      }

      & .bc-encrypted-step--lost-buttons,
      & .bc-encrypted-step--key-buttons {
        margin-top: 24px;
      }

      & .bc-encrypted-step--key-input {
        font-size: 22px;
      }

      & .bc-encrypted-step--tile {
        width: 52px;
        height: 64px;
        font-size: 32px;
      }
    }

    /* « Plus tard »'s confirmation (a Framework7 dialog): its buttons in the step's blue, as the mock-ups draw them. */
    :global(.bc-encrypted-step--later .dialog-button) {
      color: var(--bc-encrypted-ink);
    }

    :global(.ios) .bc-encrypted-step--wide .bc-encrypted-step--title {
      margin-top: 20px;
    }

    /* iPad (tablette-protege-*): the pages after the first one in a 540 px column, 72 pt from the top; the key page keeps the
       600 px column 56 pt from the top (tablette-protege-cle). */
    :global(.ios) .bc-encrypted-step--wide:not([data-page='welcome']):not([data-page='key']) {
      padding-top: calc(var(--f7-safe-area-top, 0px) + 72px);

      & .bc-encrypted-step--column {
        max-width: 540px;
      }

      & .bc-encrypted-step--code {
        gap: 10px;
      }

      & .bc-encrypted-step--code-gap {
        width: 8px;
      }

      & .bc-encrypted-step--box {
        margin-top: 24px;
      }

      & .bc-encrypted-step--lost-buttons {
        margin-top: 28px;
      }
    }
  }
</style>
