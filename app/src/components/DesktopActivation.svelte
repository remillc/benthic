<script>
  // @ts-check
  // The first step of the desktop app's window with no logbook, with the activation (task 2026-12-03-483). The installer can be
  // shared freely; what is sold is the activation: without an account that holds a plan, the app opens only the sample logbook.
  // Three views (lib/desktop-plan.js `activationView`), in the right column of components/DesktopFirstLaunch.svelte:
  //   - `activation`, nobody signed in (bureau-premier-lancement-production, bureau-activation-macos): « Se connecter », « Acheter
  //     Benthic Bureau » (the site, in the browser), « Essayer avec un carnet d'exemple », « Découvrir Benthic+ ». Offline
  //     (bureau-activation-hors-ligne*): an amber notice, and the first two dimmed; only the sample works;
  //   - `plan`, an account with a plan and no logbook yet (bureau-apres-connexion*, bureau-premier-lancement-macos*): the plan line
  //     (pill, kind, one line, « Ce qui est inclus »), then « Nouveau carnet » and « Ouvrir un carnet » (Benthic+: « Commencer
  //     un carnet sur cet ordinateur » and « Importer un carnet »);
  //   - `noPlan`, an account with no plan (bureau-compte-sans-forfait*): « Aucun forfait actif », the store's renewal, the purchase
  //     on the site, the sample and when the Benthic+ data goes. The account and the way out of it are in the account button's menu
  //     (components/DesktopNoPlanAccount.svelte, task 2026-12-12-587).
  // The Mac App Store build (lib/desktop-store.svelte.js, tasks 2026-12-12-586 and 587, bureau-mas-*): « Acheter Benthic Bureau » is
  // the App Store's purchase (the price from StoreKit, a chevron), « L’achat n’a pas abouti… » above the choices when it was
  // cancelled or failed, and « Benthic Bureau est à vous » once it went through, in place of the plan line.
  import ReleaseChoiceRow from './ReleaseChoiceRow.svelte';
  import DesktopPlanPill from './DesktopPlanPill.svelte';
  import DesktopPlanSheet from './DesktopPlanSheet.svelte';
  import Icon from './Icon.svelte';
  import { Network } from '@capacitor/network';
  import { BenthicCore } from 'benthic-core';
  import { access, accountView, desktopPurchaseUrl } from '../lib/desktop-access.svelte.js';
  import { buyDesktopInStore, desktopMas, masStore } from '../lib/desktop-store.svelte.js';
  import { oneTimeKey, renewalOf } from '../lib/desktop-plan.js';
  import { openSample } from '../lib/desktop-sample.js';
  import { flow, go } from '../lib/first-launch.svelte.js';
  import { connection } from '../lib/online.svelte.js';
  import { desktopMac } from '../lib/layout.svelte.js';
  import { formatDateChoice } from '../lib/format.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { readImportFile } from '../lib/release-welcome.js';
  import { sendAccept } from '../lib/import-formats.js';
  import { stageFile } from '../lib/staged-file.js';
  import { nameFromFile } from '../lib/logbook-name.js';
  import { importErrorKey } from '../lib/deep-link.js';
  import { doc } from '../lib/document-state.svelte.js';
  import { openDocument } from '../lib/document-ui.svelte.js';
  import { t } from '../lib/i18n.js';

  const view = $derived(accountView());
  /** The help line of « Acheter Benthic Bureau » in the Mac App Store build: the App Store's price once StoreKit gave it. */
  const masBuyHelp = $derived(masStore.price ? t('desktopPlan.mas.buyHelp', { price: masStore.price }) : t('desktopPlan.mas.buyHelpNoPrice'));
  const offline = $derived(!connection.online);
  const day = (/** @type {string} */ iso) => formatDateChoice(new Date(`${iso}T00:00:00Z`), 'medium');
  const plan = $derived(access.plan === 'bureau' ? 'bureau' : 'plus');
  const renewal = $derived(renewalOf({ store: access.store, mac: desktopMac }));
  // « Retour » of « Découvrir Benthic+ », opened from this sheet, shows the sheet again.
  let sheet = $state(flow.reopenPlanSheet);
  flow.reopenPlanSheet = false;
  flow.fromPlanSheet = false;
  let retrying = $state(false);

  /** « Réessayer » of the offline notice: the system is asked again (the notice also goes by itself when the network returns). */
  async function retry() {
    if (retrying) return;
    retrying = true;
    try {
      const status = await Network.getStatus().catch(() => ({ connected: navigator.onLine }));
      connection.online = status.connected;
      if (!status.connected) showSnackbar(t('desktopAccess.warning.stillOffline'));
    } finally {
      retrying = false;
    }
  }

  /** « Commencer un carnet sur cet ordinateur »: Benthic Bureau keeps it on this computer, Benthic+ creates it on the server. */
  function create() {
    if (plan === 'bureau') return go('create');
    Object.assign(flow.create, { source: '', file: null, name: t('welcomeSteps.defaultName'), total: 0, done: 0 });
    flow.direction = 'forward';
    flow.stack = ['start', 'createName'];
  }

  /** @type {HTMLInputElement|undefined} */
  let fileInput = $state();
  let reading = $state(false);

  /** « Ouvrir un carnet »: a file, a git repository or a WebDAV server (Benthic Bureau, whose logbook is a document); « Importer un carnet »: a Subsurface file sent to the server (Benthic+). */
  function importLogbook() {
    if (plan === 'bureau') return void (doc.on ? openDocument() : go('import'));
    fileInput?.click();
  }

  /** Benthic+: the file picked is read first without touching anything (the same check as « Importer un carnet »), then sent. */
  async function fileChosen() {
    const file = fileInput?.files?.[0];
    if (fileInput) fileInput.value = '';
    if (!file || reading) return;
    reading = true;
    try {
      const dives = await readImportFile(file, {
        stage: (f) => stageFile(BenthicCore, f),
        count: (o) => BenthicCore.importCount(o),
        discard: (o) => BenthicCore.discardImport(o),
      });
      Object.assign(flow.create, { source: 'file', file, name: nameFromFile(file.name, t('welcomeSteps.defaultName')), total: dives, done: 0, deviceReady: false });
      flow.direction = 'forward';
      flow.stack = ['start', 'createSend'];
    } catch (e) {
      showSnackbar(t(importErrorKey(String(/** @type {any} */ (e)?.message ?? ''))));
    } finally {
      reading = false;
    }
  }
</script>

{#snippet buyRow(/** @type {boolean} */ dimmed)}
  {#if desktopMas}
    <ReleaseChoiceRow icon="cart" title={t('desktopPlan.activation.buy')} help={masBuyHelp} {dimmed} disabled={masStore.busy} onclick={buyDesktopInStore} />
  {:else}
    <ReleaseChoiceRow icon="cart" title={t('desktopPlan.activation.buy')} help={t('desktopPlan.activation.buyHelp')} href={desktopPurchaseUrl()} {dimmed} />
  {/if}
{/snippet}

{#snippet purchaseFailed()}
  {#if desktopMas && masStore.failed}
    <div class="bc-desktop-activation--failed" role="status"><Icon name="error" size={20} /><span>{t('desktopPlan.mas.failed')}</span></div>
  {/if}
{/snippet}

{#if view === 'plan' && desktopMas && masStore.bought}
  <div class="bc-desktop-activation--bought">
    <span class="bc-desktop-activation--bought-mark" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
    <h2 class="bc-first-launch--title bc-desktop-activation--bought-title">{t('desktopPlan.mas.boughtTitle')}</h2>
    <p class="bc-desktop-activation--bought-text">{t('desktopPlan.mas.boughtText', { email: access.email })}</p>
    <div class="bc-desktop-activation--bought-actions">
      <button type="button" class="bc-desktop-activation--bought-button" disabled={reading} onclick={importLogbook}>{t('desktopPlan.plan.open')}</button>
      <button type="button" class="bc-desktop-activation--bought-button bc-desktop-activation--bought-button-filled" onclick={create}>{t('desktopPlan.plan.createBureau')}</button>
    </div>
  </div>
{:else if view === 'plan'}
  <h2 class="bc-first-launch--title">{t('desktopPlan.activation.title')}</h2>
  <div class="bc-desktop-activation--plan">
    <div class="bc-desktop-activation--plan-kind">
      <DesktopPlanPill {plan} />
      <span>{plan === 'bureau' ? t(oneTimeKey(access.bureauStore)) : access.planEndsOn ? t('desktopPlan.plan.annualUntil', { date: day(access.planEndsOn) }) : t('desktopPlan.plan.annual')}</span>
    </div>
    <span class="bc-desktop-activation--plan-line">{t(plan === 'bureau' ? 'desktopPlan.plan.bureauLine' : 'desktopPlan.plan.plusLine')}</span>
    <button type="button" class="bc-desktop-activation--link" onclick={() => (sheet = true)}>{t('desktopPlan.plan.included')}</button>
  </div>
  {#if plan === 'bureau' || !flow.lookupFailed}<p class="bc-desktop-activation--lead">{t('desktopPlan.plan.noLogbook')}</p>{/if}
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" aria-label={t('desktopPlan.activation.title')}>
    <ReleaseChoiceRow icon="monitorPlus" title={t(plan === 'bureau' ? 'desktopPlan.plan.createBureau' : desktopMac ? 'desktopPlan.plan.createMac' : 'desktopPlan.plan.create')} help={t(plan === 'bureau' ? 'desktopPlan.plan.createBureauHelp' : 'desktopPlan.plan.createPlusHelp')} onclick={create} />
    <ReleaseChoiceRow icon="upload" title={t(plan === 'bureau' ? 'desktopPlan.plan.open' : 'desktopPlan.plan.import')} help={t(plan === 'bureau' ? 'desktopPlan.plan.openHelp' : 'desktopPlan.plan.importHelp')} disabled={reading} onclick={importLogbook} />
  </nav>
  <input type="file" accept={sendAccept()} class="bc-desktop-activation--file" tabindex="-1" aria-hidden="true" bind:this={fileInput} onchange={fileChosen} />
  {#if plan === 'bureau'}
    <div class="bc-first-launch--text-buttons"><button type="button" class="bc-first-launch--text-button" onclick={() => go('discover')}>{t('desktopPlan.activation.discover')}</button></div>
  {/if}
{:else if view === 'noPlan'}
  <h2 class="bc-first-launch--title bc-desktop-activation--no-plan-title">{t('desktopPlan.noPlan.title')}</h2>
  {@render purchaseFailed()}
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" aria-label={t('desktopPlan.noPlan.title')}>
    <ReleaseChoiceRow main prominent icon="renew" title={t('desktopPlan.noPlan.renew')} help={t(`desktopPlan.noPlan.renew${renewal.line === 'appStore' ? 'AppStore' : renewal.line === 'googlePlay' ? 'GooglePlay' : 'Device'}`)} href={renewal.url} trailing={renewal.url ? 'chevron' : 'none'} />
    {@render buyRow(false)}
    <ReleaseChoiceRow icon="sampleBook" title={t('desktopPlan.activation.sample')} help={t('desktopPlan.noPlan.sampleHelp')} onclick={openSample} />
  </nav>
  {#if access.endedOn && access.dataDeletedOn}<p class="bc-desktop-activation--note">{t('desktopPlan.noPlan.dataKept', { date: day(access.dataDeletedOn) })}</p>{/if}
{:else}
  <h2 class="bc-first-launch--title">{t('desktopPlan.activation.title')}</h2>
  {#if offline}
    <div class="bc-desktop-activation--offline" role="status">
      <span class="bc-desktop-activation--offline-icon"><Icon name="wifiOff" size={22} /></span>
      <span class="bc-desktop-activation--offline-texts">
        <span class="bc-desktop-activation--offline-title">{t('desktopPlan.activation.offlineTitle')}</span>
        <span>{t('desktopPlan.activation.offlineText')}</span>
        <button type="button" class="bc-desktop-activation--link bc-desktop-activation--retry" disabled={retrying} onclick={retry}>{t('desktopPlan.activation.retry')}</button>
      </span>
    </div>
  {/if}
  {@render purchaseFailed()}
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" class:bc-first-launch--rows-start={!offline} aria-label={t('desktopPlan.activation.title')}>
    <ReleaseChoiceRow main prominent icon="login" title={t('desktopPlan.activation.signIn')} help={t('desktopPlan.activation.signInHelp')} dimmed={offline} onclick={() => go('signIn')} />
    {@render buyRow(offline)}
    <ReleaseChoiceRow icon="sampleBook" title={t('desktopPlan.activation.sample')} help={t('desktopPlan.activation.sampleHelp')} onclick={openSample} />
  </nav>
  <div class="bc-first-launch--text-buttons"><button type="button" class="bc-first-launch--text-button" onclick={() => go('discover')}>{t('desktopPlan.activation.discover')}</button></div>
{/if}

{#if sheet}
  <DesktopPlanSheet onclose={() => (sheet = false)} ondiscover={() => ((sheet = false), go('discover'), (flow.fromPlanSheet = true))} />
{/if}

<style>
  @layer bc.components {
    .bc-desktop-activation--file {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      pointer-events: none;
    }

    /* The plan line under the title (bureau-apres-connexion): no card, a thin divider below. */
    .bc-desktop-activation--plan {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 4px 0 20px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--bc-table-divider);
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-desktop-activation--plan-kind {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .bc-desktop-activation--link {
      align-self: flex-start;
      width: auto;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: 14px;
      line-height: 19px;
      font-weight: 500;
      color: var(--bc-access-action);
      cursor: pointer;
    }

    .bc-desktop-activation--lead {
      margin: 0 0 12px;
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* 20 dp between the title and the choices, 30 dp between them and the note (bureau-compte-sans-forfait*). */
    .bc-first-launch--title.bc-desktop-activation--no-plan-title {
      margin-bottom: 20px;
    }

    /* « L’achat n’a pas abouti. Rien n’a été facturé. » above the choices (bureau-mas-achat-annule). */
    .bc-desktop-activation--failed {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 16px;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-no-plan-notice);
      color: var(--bc-on-no-plan-notice);
      font-size: 15px;
      line-height: 21px;

      & :global(svg) {
        flex: none;
      }
    }

    /* « Benthic Bureau est à vous » (bureau-mas-achat-reussi). */
    .bc-desktop-activation--bought {
      display: flex;
      flex-direction: column;
    }

    .bc-desktop-activation--bought-mark {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      margin-bottom: 20px;
      border-radius: 28px;
      background: var(--bc-mas-bought-mark);

      & svg {
        fill: none;
        stroke: var(--bc-on-mas-bought-mark);
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-first-launch--title.bc-desktop-activation--bought-title {
      margin: 0 0 8px;
    }

    .bc-desktop-activation--bought-text {
      margin: 0 0 24px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    .bc-desktop-activation--bought-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }

    .bc-desktop-activation--bought-button {
      display: flex;
      align-items: center;
      width: auto;
      height: 48px;
      margin: 0;
      padding: 0 24px;
      border: 1px solid var(--bc-mas-bought-outline);
      border-radius: 24px;
      background: none;
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      color: var(--bc-mas-bought-action);
      cursor: pointer;
    }

    .bc-desktop-activation--bought-button-filled {
      padding: 0 28px;
      border-color: transparent;
      background: var(--bc-mas-bought-action);
      color: var(--bc-on-mas-bought-action);
    }

    .bc-desktop-activation--note {
      margin: 30px 0 0;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    /* Offline (bureau-activation-hors-ligne): an amber notice under the title. */
    .bc-desktop-activation--offline {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin: 10px 0 20px;
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--bc-activation-offline);
      border: 1px solid var(--bc-activation-offline-line);
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-desktop-activation--offline-icon {
      flex: none;
      display: flex;
      margin-top: 1px;
      color: var(--bc-activation-offline-icon);
    }

    .bc-desktop-activation--offline-texts {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desktop-activation--offline-title {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-desktop-activation--retry {
      margin-top: 4px;
      font-weight: 600;
    }
  }
</style>
