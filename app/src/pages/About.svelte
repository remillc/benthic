<script>
  // @ts-check
  // About (docs/ui-specification.md, section 1, "About";
  // docs/mockups/apropos-android.dc.html): the logo, the name, the version and
  // build of the installed app, one sentence; then the project, the licences
  // and the privacy policy; the credit to Subsurface at the bottom, which its
  // licence requires. Links that leave the app say so and show the
  // external-link icon.
  import BackLink from '../components/BackLink.svelte';
  import { Page, Navbar, Link, Popup, View } from 'framework7-svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import { layout, bottomNav, ios, ipad } from '../lib/layout.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { App } from '@capacitor/app';
  import { Capacitor } from '@capacitor/core';
  import { logbook } from '../lib/logbook.svelte.js';
  import Icon from '../components/Icon.svelte';
  import ExternalMark from '../components/ExternalMark.svelte';
  import githubMark from '../assets/brands/github-invertocat.svg?raw';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { siteUrl } from '../lib/site-address.js';
  import { BenthicCore } from 'benthic-core';
  import { traceLines } from '../lib/nav-trace.js';
  import DesktopUpdateLine from '../components/DesktopUpdateLine.svelte';

  /**
   * Desktop app (task 2026-11-15-202): « À propos d'Benthic » opens as a dialog over the section
   * (a popup, App.svelte), from the ⋮ menus; its subpages open inside the dialog.
   */
  const dialog = layout.desktop;

  /**
   * The card layout of the mock-up « À propos, Benthic est à jour · bureau » (bureau-maj-apropos-a-jour.dc.html): the app's
   * disc beside its name, one paragraph, the two buttons, the rows in two white cards side by side, the credit. The desktop
   * dialog uses it, and so does the Android tablet in landscape (8 December 2026), in its page and without the update card;
   * the phones, iOS and the tablet in portrait keep the list layout.
   */
  const card = $derived(dialog || (!ios && !layout.phone && layout.rail && !layout.portrait));

  /** The author's name: a proper name, not translated. */
  const AUTHOR = 'Christian Rémillard';

  /**
   * The support address of "Question / signaler un problème", a build-time setting
   * (VITE_SUPPORT_EMAIL in app/.env): the row is hidden while it is empty.
   */
  const SUPPORT_EMAIL = String(/** @type {any} */ (import.meta).env?.VITE_SUPPORT_EMAIL ?? '').trim();

  const LINKS = {
    source: 'https://github.com/remillc/benthic',
    osm: 'https://www.openstreetmap.org/copyright',
    geonames: 'https://www.geonames.org/about.html',
    diveSites: 'https://github.com/opendiving/opendiving-commons#sources',
  };

  /**
   * "Version 0.1.0 (2026-11-24)": the installed package's version (its build number stays
   * internal); in a browser, the one of the web build (package.json). The date is the
   * release's, from its heading in CHANGELOG.md (the day of its tag, ISO form; task
   * 2026-11-28-426), shown when the installed version is the one this build was made for.
   */
  let appVersion = $state(__APP_VERSION__);
  const version = $derived(
    __APP_RELEASE_DATE__ && appVersion === __APP_VERSION__
      ? t('about.versionDated', { version: appVersion, date: __APP_RELEASE_DATE__ })
      : t('about.version', { version: appVersion }),
  );
  App.getInfo()
    .then((info) => (appVersion = info.version))
    .catch(() => {});

  /**
   * Installed from Google Play or the App Store (native installer check); false in a
   * browser and in a build from GitHub or F-Droid, where the row asks for feedback instead.
   */
  let storeBuild = $state(false);
  const platform = Capacitor.getPlatform();
  BenthicCore.installSource()
    .then((r) => (storeBuild = r?.store === true))
    .catch(() => {});

  /**
   * "Question / signaler un problème": the phone's mail app, with an empty line for the
   * description, then the technical block (spec, "Reporting a problem").
   * Nothing else: no credentials, no email address, no dive data, no place.
   */
  function reportProblem() {
    const ua = navigator.userAgent;
    const os = /Android [\d.]+/.exec(ua)?.[0] ?? /(?:iPhone|CPU) OS [\d_]+/.exec(ua)?.[0]?.replace(/_/g, '.') ?? '';
    const model = /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(ua)?.[1] ?? (/iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : '');
    const p = logbook.prefs;
    const units = p ? [p.length, p.pressure, p.volume, p.temperature, p.weight].filter(Boolean).join(', ') : '';
    const lines = [
      [t('about.report.version'), appVersion],
      [t('about.report.platform'), [Capacitor.getPlatform(), os].filter(Boolean).join(', ')],
      [t('about.report.device'), model],
      [t('about.report.language'), document.documentElement.lang],
      [t('about.report.units'), units],
      [t('about.report.mode'), t(logbook.email ? (logbook.mode === 'git' ? (logbook.benthicPlus ? 'about.report.server' : 'about.report.git') : 'about.report.cloud') : 'about.report.noAccount')],
      [t('about.report.dives'), String(logbook.dives.length)],
      [t('about.report.lastSync'), [logbook.lastSync ?? '—', logbook.sync].join(', ')],
      [t('about.report.lastError'), logbook.error ?? '—'],
    ];
    // How the diver got here (lib/nav-trace.js: paths and events only), so that a screen left in a wrong state can be explained.
    const navigation = traceLines(200).slice(-12);
    const body = ['', '', t('about.report.technical'), ...lines.map(([k, v]) => `${k} : ${v || '—'}`), ...(navigation.length ? ['', t('about.report.navigation'), ...navigation] : [])].join('\n');
    const subject = t('about.report.subject', { version: appVersion });
    location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  /**
   * @type {{ title: string, rows: { key: string, text: string, sub: string, href: string, external?: boolean, mail?: boolean, onclick?: () => void }[] }[]}
   */
  const groups = $derived([
    {
      title: t('about.project'),
      rows: [
        { key: 'notes', text: t('about.notes'), sub: t('about.notesText'), href: '/about/notes' },
        storeBuild
          ? {
              key: 'rate',
              text: t('about.rate'),
              sub: t(platform === 'ios' ? 'about.rateTextIos' : 'about.rateTextAndroid'),
              href: '#rate',
              external: true,
              onclick: () => BenthicCore.openStorePage().catch((e) => console.error('Store page', e)),
            }
          : { key: 'rate', text: t('about.feedback'), sub: t('about.feedbackText'), href: LINKS.source, external: true },
        { key: 'source', text: t('about.source'), sub: LINKS.source.replace('https://', ''), href: LINKS.source, external: true },
        ...(SUPPORT_EMAIL
          ? [{ key: 'issues', text: t('about.issues'), sub: t('about.issuesText'), href: '#report', mail: true, onclick: reportProblem }]
          : []),
      ],
    },
    {
      title: t('about.licences'),
      rows: [
        { key: 'licence', text: t('about.licence'), sub: t('about.licenceText'), href: '/about/licence' },
        { key: 'libraries', text: t('about.libraries'), sub: t('about.librariesText'), href: '/about/libraries' },
        { key: 'maps', text: t('about.maps'), sub: t('about.mapsText'), href: LINKS.osm, external: true },
        { key: 'diveSites', text: t('about.diveSites'), sub: t('about.diveSitesText'), href: LINKS.diveSites, external: true },
        { key: 'regions', text: t('about.regions'), sub: t('about.regionsText'), href: LINKS.geonames, external: true },
      ],
    },
    {
      title: t('about.privacy'),
      rows: [{ key: 'privacy', text: t('about.privacyPolicy'), sub: t('about.privacyText'), href: '/about/privacy' }],
    },
  ]);

  /**
   * The card layout's two cards, side by side and without titles (bureau-maj-apropos-a-jour): the project on the left; the
   * licences and the privacy policy on the right, its row named « Confidentialité » over « Politique de confidentialité ».
   */
  const cardGroups = $derived([
    groups[0],
    {
      title: groups[1].title,
      rows: [...groups[1].rows, { key: 'privacy', text: t('about.privacy'), sub: t('about.privacyPolicy'), href: '/about/privacy' }],
    },
  ]);
</script>

<!-- « Voir sur GitHub » and « Site Web »: both layouts. -->
{#snippet freeActions()}
  <div class="bc-about--free-actions">
    <a href={LINKS.source} class="external bc-tonal-button" target="_blank" rel="noopener"><span class="bc-about--free-icon bc-about--free-github" aria-hidden="true">{@html githubMark}</span>{t('about.free.github')}<ExternalMark size={ios ? 17 : 16} /></a>
    <a href={siteUrl(currentLanguage())} class="external bc-outlined-button" target="_blank" rel="noopener" aria-label={`${t('about.free.websiteLabel')}, ${t('common.opensAnotherApp')}`}><span class="bc-about--free-icon" aria-hidden="true"><Icon name="globe" size={20} weight={2} /></span>{t('about.free.website')}<ExternalMark size={ios ? 17 : 16} /></a>
  </div>
{/snippet}

<!-- The card layout (bureau-apropos, bureau-maj-apropos-*): the desktop dialog and the Android tablet in landscape. -->
{#snippet cards()}
  <div class="bc-about-card">
    {#if dialog}
      <!-- The title, and an « x » at its right (Christian, 8 December 2026), besides « Fermer » at the bottom. -->
      <div class="bc-about-card--title-row">
        <h2 class="bc-about-card--title">{t('desktopSettings.about')}</h2>
        <button type="button" class="popup-close bc-about-card--x" aria-label={t('nav.close')}><Icon name="close" /></button>
      </div>
    {/if}
    <div class="bc-about-card--id">
      <!-- Task 2026-12-08-562: the official logo with its relief, the same drawing in dark mode. -->
      <img class="bc-about-card--logo" src="logo-light.svg" alt="" width="56" height="56" />
      <span class="bc-about-card--name">
        <b>Benthic</b>
        <span class="bc-about-card--version bc-value">{version}</span>
      </span>
    </div>

    <!-- The desktop's version line (task 2026-12-08-558, bureau-maj-apropos-*): up to date, checking, downloading, ready or failed;
         nothing in a store package nor in a development build, nor on a tablet. -->
    {#if dialog}<DesktopUpdateLine />{/if}

    <!-- Task 2026-11-19-296: one paragraph and no title; the desktop app is paid, so its text never says « gratuit »; the
         tablet's says what the phone's block « Libre, et votre carnet aussi » says. -->
    <section class="bc-about--free-desktop" aria-label={t('about.free.title')}>
      <p>{dialog ? t('about.desktopText') : `${t('about.tagline')} ${t('about.free.code')} ${t('about.free.logbook')}`}</p>
      {@render freeActions()}
    </section>

    <div class="bc-about-card--groups">
      {#each cardGroups as group (group.title)}
        <nav class="bc-about-card--group" aria-label={group.title}>
          {#each group.rows as row (row.key)}
            <a
              href={row.href}
              class="bc-press bc-about-card--row {row.external || row.mail ? 'external' : ''}"
              target={row.external ? '_blank' : undefined}
              rel={row.external ? 'noopener' : undefined}
              onclick={row.onclick
                ? (e) => {
                    e.preventDefault();
                    row.onclick?.();
                  }
                : undefined}
            >
              <span class="bc-about-card--row-text">
                <span class="bc-about-card--row-title">{row.text}</span>
                {#if row.sub}<span class="bc-about-card--row-sub" title={row.sub}>{row.sub}</span>{/if}
              </span>
              <span class="bc-about-card--row-after">
                {#if row.external}
                  <ExternalMark size={18} row />
                {:else}
                  <Icon name="chevronLine" size={20} weight={2} />
                  {#if row.mail}<span class="bc-sr-only">{t('about.opensMail')}</span>{/if}
                {/if}
              </span>
            </a>
          {/each}
        </nav>
      {/each}
    </div>

    <p class="bc-about-card--credit">{t('about.copyright', { year: '2026', name: AUTHOR })} {t('about.credit')}</p>

    {#if dialog}
      <div class="bc-about-card--actions">
        <button type="button" class="popup-close bc-about-card--close">{t('nav.close')}</button>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet aboutPage()}
<Page data-bc-scroll class="bc-about {card ? 'bc-about--cards' : ''}" onPageBeforeIn={() => (navigation.page = 'about')} onPageBeforeOut={() => (navigation.page = '')}>
  <!-- The desktop dialog has its own title and its « Fermer » at the bottom (bureau-maj-apropos-a-jour), no bar. -->
  {#if !dialog}
    <Navbar title={t('about.title')}>
      {#snippet left()}
        {#if (!layout.rail && !bottomNav()) || ipad()}
          <!-- iPad (task 2026-12-01-470): a section like Réglages, the button of the folded sidebar and no back arrow. -->
          <MenuButton />
        {:else}
          <!-- iPhone (ios-apropos, task 479): « ‹ Réglages ». -->
          <BackLink label={t('settings.title')} name={t('detail.back')} />
        {/if}
      {/snippet}
    </Navbar>
  {/if}

  {#if card}
    {@render cards()}
  {:else}
    <header class="bc-about--head">
      <!-- The simple logo with relief, the same drawing in light and dark mode. -->
      <img class="bc-about--logo bc-about--light" src="logo-light.svg" alt="" width="112" height="112" />
      <img class="bc-about--logo dark" src="logo-dark.svg" alt="" width="112" height="112" />
      <h1>Benthic</h1>
      {#if version}<p class="bc-about--version bc-value">{version}</p>{/if}
      <p class="bc-about--tagline">{t('about.tagline')}</p>
      <p class="bc-about--author">{t('about.author', { name: AUTHOR })}</p>
    </header>

    <!-- « Libre, et votre carnet aussi » (task 2026-11-14-142, to-do #57): the app's code is open and
         the logbook stays the diver's. The licence itself is named below, in « Licences ». -->
    <section class="bc-about--free" aria-labelledby="bc-about-free-title">
      <h2 id="bc-about-free-title" class="bc-about--free-title">{t('about.free.title')}</h2>
      <p>{t('about.free.code')}</p>
      <p>{t('about.free.logbook')}</p>
      {@render freeActions()}
    </section>

    {#each groups as group (group.title)}
      <h2 class="block-title bc-section-title">{group.title}</h2>
      <nav class="list list-strong inset list-dividers" aria-label={group.title}>
        <ul>
          {#each group.rows as row (row.key)}
            <li>
              <a
                href={row.href}
                class="item-link item-content {row.external || row.mail ? 'external no-chevron' : ''}"
                target={row.external ? '_blank' : undefined}
                rel={row.external ? 'noopener' : undefined}
                onclick={row.onclick
                  ? (e) => {
                      e.preventDefault();
                      row.onclick?.();
                    }
                  : undefined}
              >
                <div class="item-inner">
                  <div class="item-title">
                    {row.text}
                    {#if row.sub}<div class="item-footer">{row.sub}</div>{/if}
                  </div>
                  {#if row.external}
                    <div class="item-after"><ExternalMark size={ios ? 16 : 24} row /></div>
                  {:else if row.mail}
                    <div class="item-after"><Icon name="mail" size={24} /><span class="bc-sr-only">{t('about.opensMail')}</span></div>
                  {/if}
                </div>
              </a>
            </li>
          {/each}
        </ul>
      </nav>
    {/each}

    <p class="bc-about--credit">{t('about.copyright', { year: '2026', name: AUTHOR })} {t('about.credit')}</p>
  {/if}
</Page>
{/snippet}

{#if dialog}
  <Popup class="bc-about-dialog" push={false}>
    <View>{@render aboutPage()}</View>
  </Popup>
{:else}
  {@render aboutPage()}
{/if}

<style>
  @layer bc.components {
    .bc-about--head {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 24px 24px 8px;
      text-align: center;

      h1 {
        margin: 8px 0 0;
        font-size: 24px;
        line-height: 32px;
      }
    }

    .bc-about--logo.dark,
    :global(html.dark) .bc-about--logo.bc-about--light {
      display: none;
    }

    :global(html.dark) .bc-about--logo.dark {
      display: block;
    }

    .bc-about--free {
      margin: 16px 16px 0;
      padding: 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      color: var(--bc-text);

      :global(.ios) & {
        border-radius: 10px;
      }

      p {
        margin: 8px 0 0;
        font-size: 15px;
        line-height: 21px;
        color: var(--bc-text-2);
      }
    }

    .bc-about--free-title {
      margin: 0;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
    }

    /* The two buttons (tasks 2026-11-19-296 and 2026-11-23-370): 48 dp high, a 20 dp icon 8 dp from the text, each as wide
       as its label, on one row centred horizontally, 12 dp apart, wrapping only when the screen is too narrow; desktop: 40 dp high. */
    .bc-about--free-actions {
      margin-top: 16px;
      display: flex;
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;

      a {
        height: 48px;
        padding: 0 16px;
        border-radius: 24px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-size: 15px;
        font-weight: 600;
        text-decoration: none;

        /* The flex gap already sets the mark apart: 8 px - 2 px = the 6 px of the external-link mark. */
        :global(.bc-external-mark) {
          margin-inline-start: -2px;
        }

        :global(.ios) & {
          height: 50px;
          border-radius: 14px;
          font-size: 17px;
        }
      }
    }

    /* The card layout's paragraph and buttons, on the dialog's background (bureau-maj-apropos-a-jour): 14/20 grey, then the
       two buttons 40 dp high, 20 dp of padding, 14 px semibold. */
    .bc-about--free-desktop {
      p {
        margin: 12px 0 0;
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }
    }

    .bc-about--free-desktop .bc-about--free-actions {
      a {
        height: 40px;
        padding: 0 20px;
        border-radius: 20px;
        font-size: 14px;
      }
    }

    /* The desktop dialog (bureau-maj-apropos-a-jour): 760 dp wide, as tall as its content and centred, 28 dp corners,
       24 dp of padding, the app's background. Its subpages (Nouveautés, Licence…) open inside it at the same size. */
    :global(.popup.bc-about-dialog) {
      --f7-popup-tablet-width: 760px;
      width: 760px;
      height: auto;
      max-height: calc(100% - 48px);
      margin-left: -380px;
      margin-top: 0;
      translate: 0 -50%;
      border-radius: 28px;
      background: var(--bc-background);
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
      display: flex;
      flex-direction: column;
    }

    :global(.popup.bc-about-dialog.modal-in) {
      display: flex;
    }

    :global(.popup.bc-about-dialog > .view) {
      position: relative;
      height: auto;
      min-height: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    /* The About page itself sets the dialog's height; the subpages lie over it. */
    :global(.popup.bc-about-dialog .page.bc-about) {
      position: relative;
      height: auto;
      min-height: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      background: var(--bc-background);
    }

    :global(.popup.bc-about-dialog .page.bc-about > .page-content) {
      position: relative;
      height: auto;
      max-height: calc(100vh - 48px);
      padding: 24px;
      box-sizing: border-box;
    }

    /* The Android tablet in landscape: the same column, 760 dp wide, centred in the page, also in the first launch's popup
       (« Une question ? À propos et contact »); only the desktop dialog, already 760 dp wide, is left out. */
    :global(.page.bc-about--cards:not(.bc-about-dialog .page)) .bc-about-card {
      max-width: 760px;
      margin: 0 auto;
      padding: 24px;
      box-sizing: border-box;
    }

    .bc-about-card--title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin: 0 0 16px;
    }

    .bc-about-card--x {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      margin: -4px -8px -4px 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text-2);
      cursor: pointer;
    }

    .bc-about-card--x:hover {
      background: color-mix(in srgb, currentColor 8%, transparent);
    }

    .bc-about-card--x:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }

    .bc-about-card--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
      color: var(--bc-text);
    }

    /* Task 2026-12-08-562: the logo, the name and the version centred as one group; 40 dp above (56 dp from the title)
       and 36 dp below (52 dp to the update card). */
    .bc-about-card--id {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin: 40px 0 36px;
    }

    .bc-about-card--logo {
      display: block;
      flex: none;
      width: 56px;
      height: 56px;
    }

    .bc-about-card--name {
      display: flex;
      flex-direction: column;
      color: var(--bc-text);

      b {
        font-size: 20px;
        font-weight: 600;
      }
    }

    .bc-about-card--version {
      font-size: 14px;
      color: var(--bc-text-2);
    }

    /* The update card of task 558 (DesktopUpdateLine) lines up with the dialog's content. */
    .bc-about-card :global(.bc-update-line) {
      margin: 16px 0 0;
    }

    /* Task 2026-12-08-562: 40 dp above and below « Voir sur GitHub » / « Site Web ». */
    .bc-about-card .bc-about--free-actions {
      margin: 40px 0;
    }

    /* The Android tablet (Christian, 12 December 2026): the two buttons sit on either side of the 12 dp gap between the
       two groups below, the same two columns, « Voir sur GitHub » against its right edge and « Site Web » against its left. */
    :global(.page.bc-about--cards:not(.bc-about-dialog .page)) .bc-about-card .bc-about--free-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      /* The page fits a 900 dp landscape tablet without scrolling, even at a 110 % font size (Christian, 12 December
         2026): 28 dp above and below the buttons instead of the dialog's 40. */
      margin: 28px 0;

      a:first-child {
        justify-self: end;
      }

      a:last-child {
        justify-self: start;
      }
    }

    /* No title above the logo on the tablet: 16 dp below the card's padding instead of the dialog's 40 under its title. */
    :global(.page.bc-about--cards:not(.bc-about-dialog .page)) .bc-about-card--id {
      margin-top: 16px;
    }

    .bc-about-card--groups {
      margin-top: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      align-items: start;
    }

    .bc-about-card--group {
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-about-card--row {
      position: relative;
      min-height: 56px;
      padding: 8px 16px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 14px;
      color: var(--bc-text);
      text-decoration: none;

      & + &::before {
        content: '';
        position: absolute;
        top: 0;
        left: 16px;
        right: 0;
        height: 1px;
        background: var(--bc-about-row-divider);
      }

      &:hover {
        background: color-mix(in srgb, currentColor 6%, transparent);
      }
    }

    .bc-about-card--row-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-about-card--row-title {
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text);
    }

    /* One line each, as the mock-up's « Subsurface, libdivecomputer… »: the full text is the row's tooltip. */
    .bc-about-card--row-title,
    .bc-about-card--row-sub {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .bc-about-card--row-sub {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-about-card--row-after {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-about-card--credit {
      margin: 14px 0 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-about-card--actions {
      margin-top: 24px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    .bc-about-card--close {
      width: auto;
      height: 40px;
      margin: 0;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-dialog-link);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      &:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
    }

    .bc-about--free-icon {
      flex: none;
      width: 20px;
      height: 20px;
      display: flex;

      :global(svg) {
        width: 20px;
        height: 20px;
      }
    }

    /* The GitHub mark in the page's ink (#1F2124 in light mode). */
    .bc-about--free-github :global(path) {
      fill: currentColor;
    }

    .bc-about--author {
      margin: 4px 0 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-about--version {
      margin: 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-about--tagline {
      margin: 8px 0 0;
      max-width: 320px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    /* The section titles hold the space between the groups. */
    .list {
      margin-top: 0;
      margin-bottom: 0;
    }

    /* Rows: headline 16/24, supporting text 14/20 (task 2026-11-07-23). */
    .item-title {
      font-size: 16px;
      line-height: 24px;
    }

    .item-footer {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      white-space: normal;
    }

    .item-after {
      color: var(--bc-text-2);
    }

    .bc-about--credit {
      margin: 24px 24px 40px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
      text-align: center;
    }
  }
</style>
