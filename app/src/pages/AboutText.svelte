<script>
  // @ts-check
  // The sub-screens of About that show a text: the release notes of this
  // version (app/src/release-notes.js, the lines of this platform, the same as on the site), the full text of the GNU GPL
  // version 2 (public/licenses/gpl-2.0.txt, the one in Subsurface's LICENSE)
  // and the privacy policy (public/privacy/<language>.html, also the source
  // of the public web page built by site/build.mjs).
  import { Page, Navbar, Link } from 'framework7-svelte';
  import { currentLanguage, t } from '../lib/i18n.js';
  import { desktopApp } from '../lib/layout.svelte.js';
  import { releaseNotes } from '../lib/release-notes.js';
  const language = $derived(currentLanguage());

  /** @type {{ which: 'notes'|'licence'|'privacy' }} */
  let { which } = $props();

  let licence = $state('');
  $effect(() => {
    if (which !== 'licence') return;
    fetch('licenses/gpl-2.0.txt')
      .then((r) => r.text())
      .then((text) => (licence = text))
      .catch((e) => console.error('Licence text', e));
  });

  // The policy in the app's language, English otherwise: a file of the app,
  // read without the network.
  let policy = $state('');
  $effect(() => {
    if (which !== 'privacy') return;
    /** @param {string} lang */
    const read = (lang) => fetch(`privacy/${lang}.html`).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
    // The policy exists in en, fr, de, es, ja, it, ko and zh (fr-CA reads fr), like the terms; any other language reads English.
    read(language.slice(0, 2))
      .catch(() => read('en'))
      .then((html) => (policy = html))
      .catch((e) => console.error('Privacy policy', e));
  });

  /** The release notes of this version: the desktop app shows what the site's Benthic Desktop page shows, a phone or a tablet what its Benthic page shows. */
  const notes = $derived(releaseNotes(__APP_VERSION__, desktopApp ? 'desktop' : 'mobile', language));
</script>

<Page data-bc-scroll class="bc-about-text">
  <Navbar title={which === 'notes' ? t('about.notes') : which === 'privacy' ? t('about.privacyPolicy') : t('about.licence')}>
    {#snippet left()}
      <Link back iconOnly>
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('detail.back')}</span>
      </Link>
    {/snippet}
  </Navbar>

  {#if which === 'notes'}
    <div class="bc-about-text--text bc-release-notes">
      <!-- The version of app/package.json, the one source of the version; its date from CHANGELOG.md. -->
      <h2>
        {__APP_RELEASE_DATE__
          ? t('about.versionDated', { version: __APP_VERSION__, date: __APP_RELEASE_DATE__ })
          : t('about.version', { version: __APP_VERSION__ })}
      </h2>
      {#each notes as group (group.title)}
        <section class="bc-release-notes--group">
          <h3>{group.title}</h3>
          <ul>
            {#each group.lines as line (line.text)}
              <li><span class="bc-release-notes--label" data-label={line.label}>{t(`about.releaseLabels.${line.label}`)}</span> {line.text}</li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {:else if which === 'privacy'}
    <!-- The app's own file (public/privacy), not text from elsewhere. -->
    <div class="bc-about-text--text bc-about-text--policy">{@html policy}</div>
  {:else}
    <pre class="bc-about-text--licence">{licence}</pre>
  {/if}
</Page>

<style>
  @layer bc.components {
    .bc-about-text--text {
      padding: 8px 24px 32px;
      font-size: 16px;
      line-height: 24px;

      h2 {
        font-size: 18px;
        line-height: 24px;
      }

      li {
        margin-bottom: 8px;
      }
    }

    /* The groups of docs/mockups/site-nouveautes.dc.html, without its card: the page of the app is already a surface. */
    .bc-release-notes {
      h2 {
        margin: 16px 0 4px;
      }

      h3 {
        margin: 0 0 8px;
        font-size: 18px;
        line-height: 24px;
        font-weight: 700;
      }

      ul {
        margin: 0;
        padding-left: 22px;
      }

      li {
        margin: 8px 0;
      }
    }

    .bc-release-notes--group {
      padding: 16px 0;

      & + & {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-release-notes--label {
      display: inline-block;
      min-width: 64px;
      margin-right: 4px;
      padding: 1px 8px;
      box-sizing: border-box;
      border-radius: 10px;
      font-size: 12px;
      line-height: 18px;
      font-weight: 700;
      text-align: center;
      vertical-align: 1px;

      &[data-label='new'] {
        background: var(--bc-note-new);
        color: var(--bc-on-note-new);
      }

      &[data-label='improved'] {
        background: var(--bc-note-improved);
        color: var(--bc-on-note-improved);
      }

      &[data-label='fixed'] {
        background: var(--bc-note-fixed);
        color: var(--bc-on-note-fixed);
      }
    }

    .bc-about-text--policy {
      :global(a[href]) {
        text-decoration: underline;
      }

      :global(h2) {
        margin: 24px 0 8px;
        font-size: 18px;
        line-height: 24px;
        font-weight: 700;
      }

      :global(li) {
        margin-bottom: 6px;
      }

      :global(p) {
        margin: 0 0 12px;
      }

      :global(ul) {
        margin: 0 0 12px;
        padding-left: 20px;
      }

      :global(.bc-about-text--updated) {
        font-size: 14px;
        color: var(--bc-text-2);
      }
    }

    .bc-about-text--licence {
      margin: 0;
      padding: 16px 16px 40px;
      font-family: ui-monospace, monospace;
      font-size: 12px;
      line-height: 17px;
      white-space: pre-wrap;
      color: var(--bc-text);
    }
  }
</style>
