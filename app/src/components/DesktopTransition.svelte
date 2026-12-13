<script>
  // @ts-check
  // « Benthic garde maintenant votre carnet » (task 2026-12-12-589; docs/mockups/bureau-transition-carnet-unique.dc.html):
  // the first start after the move to one logbook, when the logbook shown before was a .ssrf file or a file in a personal
  // cloud. Shown once, on the right of the first launch's panel (components/DesktopFirstLaunch.svelte): « Importer
  // {fichier} » (a copy of it, the file itself is never written to nor deleted), « Importer un autre fichier »,
  // « Commencer avec un carnet vide », and « Découvrir Benthic+ ».
  import ReleaseChoiceRow from './ReleaseChoiceRow.svelte';
  import WelcomeHelpLink from './WelcomeHelpLink.svelte';
  import { t } from '../lib/i18n.js';
  import { logbooks, transitionDone, importLogbook } from '../lib/desktop-logbooks.svelte.js';
  import { transitionLine } from '../lib/desktop-recents.js';
  import { creationErrorKey } from '../lib/desktop-logbooks.js';
  import { BenthicCore } from 'benthic-core';
  import { logbook, importData, startWithoutAccount, removeSample } from '../lib/logbook.svelte.js';
  import { createDeviceLogbook } from '../lib/release-welcome.js';
  import { addNewLogbookTypes } from '../lib/cylinder-type-library.svelte.js';
  import { enterFromMenu } from '../lib/first-launch.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { importErrorKey } from '../lib/deep-link.js';

  const former = $derived(logbooks.transition);
  const service = $derived(former?.provider ? t(`welcomeSteps.${former.provider}`) : '');
  let busy = $state(false);

  /**
   * No logbook is on this computer yet: it is made here, empty, or with what the importer adds. A logbook already there
   * (signed in meanwhile, a first import that failed) is kept and takes the importer's dives.
   * @param {(() => Promise<number>)|null} [importer]
   */
  function makeLogbook(importer = null) {
    return createDeviceLogbook(
      {
        deviceLogExists: async () => !!logbook.email || (await BenthicCore.listDives()).exists,
        start: async () => void (logbook.welcome && (await startWithoutAccount())),
        sampleIds: () => logbook.dives.map((d) => d.id),
        remove: removeSample,
        created: addNewLogbookTypes,
      },
      importer,
    );
  }

  /** The other answers: the empty logbook, then what the diver chose. @param {() => void} [then] */
  async function startEmpty(then) {
    if (busy) return;
    busy = true;
    try {
      await makeLogbook();
      await transitionDone();
      then?.();
    } catch (e) {
      console.error('Making the logbook', /** @type {any} */ (e)?.message);
      showSnackbar(t(creationErrorKey(/** @type {any} */ (e))));
    } finally {
      busy = false;
    }
  }

  async function importFormer() {
    if (busy || !former) return;
    busy = true;
    try {
      const staged = await /** @type {any} */ (globalThis).benthicDesktop.logbooks.transitionStage();
      const n = await makeLogbook(() => importData(staged.name, { path: staged.path }));
      // Only now: after a failed import the screen stays, and comes back at the next start.
      await transitionDone();
      showSnackbar(t(n ? 'benthicImport.done' : 'benthicImport.doneNoDives', { name: staged.name, n }));
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Importing the former logbook', code);
      showSnackbar(t(importErrorKey(code)));
    } finally {
      busy = false;
    }
  }

  const importOther = () => startEmpty(() => void importLogbook());

  const discover = () =>
    startEmpty(() => {
      enterFromMenu('offer');
      logbook.welcome = true;
    });
</script>

{#if former}
  <section class="bc-transition" aria-labelledby="bc-transition-title">
    <div class="bc-transition--content">
      <h2 id="bc-transition-title" class="bc-transition--title">{t('desktopLogbooks.transition.title')}</h2>
      <p class="bc-transition--text">
        {former.kind === 'cloud'
          ? t('desktopLogbooks.transition.textCloud', { file: former.fileName, service })
          : t('desktopLogbooks.transition.text', { file: former.fileName, folder: former.folder })}
      </p>
      <nav class="bc-transition--rows" aria-label={t('desktopLogbooks.transition.title')}>
        <ReleaseChoiceRow main prominent icon="download" title={t('desktopLogbooks.transition.importFile', { file: former.fileName })} help={transitionLine(former, service, t)} disabled={busy} trailing="none" onclick={importFormer} />
        <ReleaseChoiceRow icon="file" title={t('desktopLogbooks.transition.importOther')} help={t('desktopLogbooks.transition.importOtherHelp')} disabled={busy} onclick={importOther} />
        <ReleaseChoiceRow icon="plus" title={t('desktopLogbooks.transition.empty')} help={t('desktopLogbooks.transition.emptyHelp')} disabled={busy} onclick={() => startEmpty()} />
      </nav>
      <button type="button" class="bc-transition--link" disabled={busy} onclick={discover}>{t('welcomeSteps.discoverPlus')}</button>
    </div>
    <WelcomeHelpLink />
  </section>
{/if}

<style>
  @layer bc.components {
    .bc-transition {
      position: relative;
      box-sizing: border-box;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      /* Room for the help link at the foot. */
      padding: 24px clamp(24px, 4.4vw, 64px) 56px;
    }

    .bc-transition--content {
      width: min(610px, 100%);
    }

    .bc-transition--title {
      margin: 0 0 12px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
      letter-spacing: -0.2px;
    }

    .bc-transition--text {
      margin: 0 0 24px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-transition--rows {
      display: flex;
      flex-direction: column;
      gap: 12px;

      /* The two white rows: 22 px titles (the blue one keeps 24). */
      :global(.bc-release-row:not(.bc-release-row--main) .bc-release-row--title) {
        font-size: 22px;
        line-height: 28px;
      }
    }

    .bc-transition--link {
      display: block;
      margin: 16px auto 0;
      height: 40px;
      padding: 0 12px;
      border: none;
      background: none;
      color: var(--bc-dialog-link);
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
    }
  }
</style>
