<script>
  // @ts-check
  // « Benthic garde maintenant votre carnet » (task 2026-12-12-589; docs/mockups/bureau-transition-carnet-unique.dc.html):
  // the first start after the move to one logbook, when the logbook shown before was a .ssrf file or a file in a personal
  // cloud. Shown once, on the right of the first launch's panel (components/DesktopFirstLaunch.svelte): « Importer
  // {fichier} » (a copy of it, the file itself is never written to nor deleted), « Importer un autre fichier »,
  // « Commencer avec un carnet vide », and « Découvrir Benthic+ ».
  import ReleaseChoiceRow from './ReleaseChoiceRow.svelte';
  import { t } from '../lib/i18n.js';
  import { logbooks, transitionDone } from '../lib/desktop-logbooks.svelte.js';
  import { transitionLine } from '../lib/desktop-recents.js';
  import { logbook, importData } from '../lib/logbook.svelte.js';
  import { enterFromMenu } from '../lib/first-launch.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { importErrorKey } from '../lib/deep-link.js';

  const former = $derived(logbooks.transition);
  const service = $derived(former?.provider ? t(`welcomeSteps.${former.provider}`) : '');
  let busy = $state(false);

  async function importFormer() {
    if (busy || !former) return;
    busy = true;
    try {
      const staged = await /** @type {any} */ (globalThis).benthicDesktop.logbooks.transitionStage();
      await transitionDone();
      const n = await importData(staged.name, { path: staged.path });
      showSnackbar(t(n ? 'benthicImport.done' : 'benthicImport.doneNoDives', { name: staged.name, n }));
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Importing the former logbook', code);
      showSnackbar(t(importErrorKey(code)));
    } finally {
      busy = false;
    }
  }

  async function importOther() {
    await transitionDone();
    enterFromMenu('import', { replace: true });
    logbook.welcome = true;
  }

  async function discover() {
    await transitionDone();
    enterFromMenu('offer');
    logbook.welcome = true;
  }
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
        <ReleaseChoiceRow main icon="download" title={t('desktopLogbooks.transition.importFile', { file: former.fileName })} help={transitionLine(former, service, t)} disabled={busy} trailing="none" onclick={importFormer} />
        <ReleaseChoiceRow icon="file" title={t('desktopLogbooks.transition.importOther')} help={t('desktopLogbooks.transition.importOtherHelp')} disabled={busy} onclick={importOther} />
        <ReleaseChoiceRow icon="plus" title={t('desktopLogbooks.transition.empty')} help={t('desktopLogbooks.transition.emptyHelp')} disabled={busy} onclick={() => void transitionDone()} />
      </nav>
      <button type="button" class="bc-transition--link" disabled={busy} onclick={discover}>{t('welcomeSteps.discoverPlus')}</button>
    </div>
  </section>
{/if}

<style>
  @layer bc.components {
    .bc-transition {
      box-sizing: border-box;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px clamp(24px, 4.4vw, 64px);
    }

    .bc-transition--content {
      width: min(610px, 100%);
    }

    .bc-transition--title {
      margin: 0 0 12px;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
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
    }

    .bc-transition--link {
      display: block;
      margin: 24px auto 0;
      padding: 8px 12px;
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
