<script>
  // @ts-check
  // « Avant de commencer » (docs/mockups/odplus-conditions-android.dc.html; task 2026-11-19-315, point 1): the terms of
  // use of Benthic+ in short, shown once per version of the terms, before the account's sites feed the world map.
  // « Lire les conditions complètes » shows the full text (public/terms/<language>.html, also the public web page) in the
  // same popup. Back or the system gesture closes it without accepting: nothing is sent, and it comes back at the next
  // start. A full-screen popup on a phone; from Framework7's tablet size (630 x 630) a dialog as high as its content, framed
  // like the free version's terms (android-tablette-gratuit-conditions-paysage): one scrolling area, the link and the
  // button at the end of the content, never over the text. No board draws the Benthic+ terms on a tablet.
  import { Popup, Page, Navbar, Link } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import ErrorReportConsent from './ErrorReportConsent.svelte';
  import { currentLanguage, t } from '../lib/i18n.js';
  const language = $derived(currentLanguage());
  import { showSnackbar } from '../lib/snackbar.js';
  import { acceptTerms, sharedSites } from '../lib/shared-sites.svelte.js';

  let full = $state(false);
  let busy = $state(false);
  let text = $state('');

  $effect(() => {
    if (!full || text) return;
    /** @param {string} lang */
    const read = (lang) => fetch(`terms/${lang}.html`).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
    // The terms exist in en, fr, de, es, ja, it, ko and zh (fr-CA reads fr); any other language reads English.
    read(language.slice(0, 2))
      .catch(() => read('en'))
      .then((html) => (text = html))
      .catch((e) => console.error('Terms', e));
  });

  async function accept() {
    if (busy) return;
    busy = true;
    try {
      await acceptTerms();
    } catch (e) {
      const code = /** @type {any} */ (e)?.code;
      showSnackbar(t(code === 'TERMS_VERSION_MISMATCH' ? 'sharedSites.terms.changed' : 'sharedSites.terms.failed'));
    } finally {
      busy = false;
    }
  }

  const POINTS = /** @type {const} */ (['yours', 'encrypted', 'shared']);
</script>

<Popup class="bc-shared-terms" opened={sharedSites.termsOpen} onPopupClosed={() => ((sharedSites.termsOpen = false), (full = false))} aria-label={t('sharedSites.terms.title')}>
  <Page data-bc-scroll>
    {#if full}
      <Navbar title={t('sharedSites.terms.fullTitle')}>
        {#snippet left()}
          <Link iconOnly onClick={() => (full = false)}>
            <i class="icon icon-back"></i>
            <span class="bc-sr-only">{t('detail.back')}</span>
          </Link>
        {/snippet}
      </Navbar>
      <!-- The app's own file (public/terms), not text from elsewhere. -->
      <div class="bc-shared-terms--full">{@html text}</div>
    {:else}
      <div class="bc-shared-terms--body">
        <h1 class="bc-shared-terms--title">{t('sharedSites.terms.title')}</h1>
        <p class="bc-shared-terms--lead">{t('sharedSites.terms.lead')}</p>
        <ul class="bc-shared-terms--points">
          {#each POINTS as point (point)}
            <li class="bc-shared-terms--point">
              <span class="bc-shared-terms--dot" aria-hidden="true"></span>
              <span class="bc-shared-terms--point-text">
                <strong>{t(`sharedSites.terms.${point}Title`)}</strong>
                <span>{t(`sharedSites.terms.${point}Text`)}</span>
              </span>
            </li>
          {/each}
        </ul>
        <!-- Task 2026-12-06-528 (btplus-conditions-android): the error reports' consent as it stands; « J’accepte » works either way. -->
        <ErrorReportConsent card />
        <!-- Phone: the link under the card, the button at the bottom of the screen when the content leaves room for it, else
             after the content (never over the text). Tablet: both on one row at the end of the content
             (android-tablette-gratuit-conditions-paysage). -->
        <div class="bc-shared-terms--foot">
          <button type="button" class="bc-shared-terms--read" onclick={() => (full = true)}>{t('sharedSites.terms.readAll')}</button>
          <div class="bc-shared-terms--actions">
            <button type="button" class="button button-fill button-large bc-shared-terms--accept" disabled={busy} onclick={accept}>
              {#if busy}<Icon name="sync" size={20} />{/if}{t('sharedSites.terms.accept')}
            </button>
          </div>
        </div>
      </div>
    {/if}
  </Page>
</Popup>

<style>
  @layer bc.components {
    :global(.bc-shared-terms) {
      --f7-page-bg-color: var(--bc-background);
    }
    /* Phone: a column at least as high as the screen, so that the button goes to the bottom (32 px above it, as
       btplus-conditions-android draws it) when the content is short and follows the content when it is long: in the flow,
       never pinned over the text (iPhone, 10 December 2026). */
    .bc-shared-terms--body {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      min-height: 100%;
      padding: calc(48px + var(--f7-safe-area-top, 0px)) 0 calc(32px + var(--f7-safe-area-bottom, 0px));
    }
    .bc-shared-terms--title {
      margin: 0 24px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
    }
    .bc-shared-terms--lead {
      margin: 8px 24px 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
    }
    .bc-shared-terms--points {
      margin: 20px 16px 0;
      padding: 4px 16px;
      list-style: none;
      border-radius: 20px;
      background: var(--bc-surface);
    }
    .bc-shared-terms--point {
      display: flex;
      gap: 12px;
      padding: 12px 0;
      & + & {
        border-top: 1px solid var(--bc-separator);
      }
    }
    .bc-shared-terms--dot {
      flex: none;
      width: 8px;
      height: 8px;
      margin-top: 8px;
      border-radius: 4px;
      background: var(--bc-secondary);
    }
    .bc-shared-terms--point-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      & strong {
        font-size: 16px;
        line-height: 24px;
        font-weight: 600;
        color: var(--bc-text);
      }
    }
    .bc-shared-terms--foot {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
      margin: 0 24px;
    }
    /* 12 px under the card above, on the left (btplus-conditions-android). The margin is the foot's: Framework7 gives every
       button width: 100%, which with its own side margins made the page 24 px wider than the screen. */
    .bc-shared-terms--read {
      display: block;
      align-self: flex-start;
      width: auto;
      margin: 0;
      padding: 12px 0;
      text-align: start;
      border: none;
      background: none;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      color: var(--bc-secondary);
      text-decoration: underline;
      cursor: pointer;
    }
    /* 16 px from the screen's sides (the foot's 24 px less 8). */
    .bc-shared-terms--actions {
      margin: auto -8px 0;
      padding-top: 16px;
    }
    /* A 56 px pill (btplus-conditions-android). */
    .bc-shared-terms--accept {
      width: 100%;
      height: 56px;
      border-radius: 28px;
      gap: 8px;
      --f7-button-fill-bg-color: var(--bc-secondary);
      --f7-button-fill-text-color: var(--bc-on-secondary);
    }
    .bc-shared-terms--full {
      padding: 8px 24px 32px;
      line-height: 1.5;
    }

    /* Tablet and iPad (Framework7's popup becomes a dialog at this size): 560 px wide (640 for the full terms), as high
       as its content up to the window less 24 px on each side (a column: the page and its content shrink to fit). Only the
       page's content scrolls: the popup is clipped,
       so focusing a control can never scroll the dialog itself under its rounded frame. */
    @media (min-width: 630px) and (min-height: 630px) {
      :global(.popup.bc-shared-terms:not(.popup-tablet-fullscreen)) {
        top: 50%;
        left: 50%;
        width: min(560px, calc(100% - 48px));
        height: auto;
        max-height: calc(100% - 48px);
        margin: 0;
        translate: -50% -50%;
        overflow: clip;
        flex-direction: column;
      }
      /* Framework7 writes display: block on the element when it opens: only !important wins over it. */
      :global(.popup.bc-shared-terms:not(.popup-tablet-fullscreen):is(.modal-in, .modal-out)) {
        display: flex !important;
      }
      :global(.popup.bc-shared-terms:not(.popup-tablet-fullscreen):has(.bc-shared-terms--full)) {
        width: min(640px, calc(100% - 48px));
      }
      :global(.popup.bc-shared-terms > .page) {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 0;
        height: auto;
      }
      :global(.popup.bc-shared-terms > .page > .page-content) {
        min-height: 0;
        height: auto;
      }
      :global(.popup.bc-shared-terms .bc-shared-terms--full) {
        min-height: 240px;
      }
      .bc-shared-terms--body {
        display: block;
        min-height: 0;
        padding: 24px 0;
      }
      .bc-shared-terms--title {
        font-size: 24px;
        line-height: 32px;
      }
      .bc-shared-terms--foot {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin: 8px 24px 0;
      }
      .bc-shared-terms--read {
        margin: 0;
      }
      .bc-shared-terms--actions {
        margin: 0;
        padding: 0;
      }
      .bc-shared-terms--accept {
        width: auto;
        height: 40px;
        padding: 0 24px;
        border-radius: 20px;
        font-size: 15px;
        white-space: nowrap;
      }
    }
  }
</style>
