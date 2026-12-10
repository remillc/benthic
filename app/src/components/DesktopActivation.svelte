<script>
  // @ts-check
  // The first step of the desktop app's window with no logbook, with the activation (task 2026-12-03-483). The installer can be
  // shared freely; what is sold is the activation: without an account that holds a plan, the app opens only the sample logbook.
  // Three views (lib/desktop-plan.js `activationView`), in the right column of components/DesktopFirstLaunch.svelte:
  //   - `activation`, nobody signed in (bureau-premier-lancement-production, bureau-activation-macos): « Se connecter », « Acheter
  //     Benthic Bureau » (the site, in the browser), « Essayer avec un carnet d'exemple », « Découvrir Benthic+ ». Offline
  //     (bureau-activation-hors-ligne*): an amber notice, and the first two dimmed; only the sample works;
  //   - `plan`, an account with a plan and no logbook yet (bureau-apres-connexion*, bureau-premier-lancement-macos*): the plan line
  //     (pill, kind, one line, « Ce qui est inclus »), then « Commencer un carnet sur cet ordinateur » and « Importer un carnet »;
  //   - `noPlan`, an account with no plan (bureau-compte-sans-forfait*): « Aucun forfait actif », the store's renewal, the purchase
  //     on the site, the sample, « Utiliser un autre compte » and when the Benthic+ data goes.
  import ReleaseChoiceRow from './ReleaseChoiceRow.svelte';
  import DesktopPlanPill from './DesktopPlanPill.svelte';
  import DesktopPlanSheet from './DesktopPlanSheet.svelte';
  import Icon from './Icon.svelte';
  import { Network } from '@capacitor/network';
  import { BenthicCore } from 'benthic-core';
  import { access, accountView, desktopPurchaseUrl, noPlanSignedIn, accountChanged } from '../lib/desktop-access.svelte.js';
  import { renewalOf } from '../lib/desktop-plan.js';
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
  import { t } from '../lib/i18n.js';

  const view = $derived(accountView());
  const offline = $derived(!connection.online);
  const day = (/** @type {string} */ iso) => formatDateChoice(new Date(`${iso}T00:00:00Z`), 'medium');
  const plan = $derived(access.plan === 'bureau' ? 'bureau' : 'plus');
  const renewal = $derived(renewalOf({ store: access.store, mac: desktopMac }));
  const email = $derived(access.email || access.noPlanEmail);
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

  /** « Importer un carnet »: the import of the first launch (Benthic Bureau), or a Subsurface file sent to the server (Benthic+). */
  function importLogbook() {
    if (plan === 'bureau') return go('import');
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

  /** « Utiliser un autre compte »: the session (if one is kept) is closed and the sign-in opens. */
  async function otherAccount() {
    try {
      // The window holds no logbook: only the server's session is closed (the logbooks on this computer stay as they are).
      if (access.signedIn) await BenthicCore.serverSessionClear();
    } catch (e) {
      console.error('Signing out', e);
    }
    noPlanSignedIn('');
    await accountChanged();
    flow.direction = 'forward';
    flow.stack = ['start', 'benthicPlusConnect'];
  }
</script>

{#if view === 'plan'}
  <h2 class="bc-first-launch--title">{t('desktopPlan.activation.title')}</h2>
  <div class="bc-desktop-activation--plan">
    <div class="bc-desktop-activation--plan-kind">
      <DesktopPlanPill {plan} />
      <span>{plan === 'bureau' ? t('desktopPlan.plan.oneTime') : access.planEndsOn ? t('desktopPlan.plan.annualUntil', { date: day(access.planEndsOn) }) : t('desktopPlan.plan.annual')}</span>
    </div>
    <span class="bc-desktop-activation--plan-line">{t(plan === 'bureau' ? (desktopMac ? 'desktopPlan.plan.bureauLineMac' : 'desktopPlan.plan.bureauLine') : 'desktopPlan.plan.plusLine')}</span>
    <button type="button" class="bc-desktop-activation--link" onclick={() => (sheet = true)}>{t('desktopPlan.plan.included')}</button>
  </div>
  <p class="bc-desktop-activation--lead">{t('desktopPlan.plan.noLogbook')}</p>
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" aria-label={t('desktopPlan.activation.title')}>
    <ReleaseChoiceRow icon="monitorPlus" title={t(desktopMac ? 'desktopPlan.plan.createMac' : 'desktopPlan.plan.create')} help={t(plan === 'bureau' ? 'desktopPlan.plan.createBureauHelp' : 'desktopPlan.plan.createPlusHelp')} onclick={create} />
    <ReleaseChoiceRow icon="upload" title={t('desktopPlan.plan.import')} help={t('desktopPlan.plan.importHelp')} disabled={reading} onclick={importLogbook} />
  </nav>
  <input type="file" accept={sendAccept()} class="bc-desktop-activation--file" tabindex="-1" aria-hidden="true" bind:this={fileInput} onchange={fileChosen} />
  {#if plan === 'bureau'}
    <div class="bc-first-launch--text-buttons"><button type="button" class="bc-first-launch--text-button" onclick={() => go('discover')}>{t('desktopPlan.activation.discover')}</button></div>
  {/if}
  <p class="bc-first-launch--drop">{t('welcomeSteps.dropLine')}</p>
{:else if view === 'noPlan'}
  <h2 class="bc-first-launch--title">{t('desktopPlan.noPlan.title')}</h2>
  <p class="bc-desktop-activation--who">{access.endedOn ? t('desktopPlan.noPlan.ended', { email, date: day(access.endedOn) }) : email}</p>
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" aria-label={t('desktopPlan.noPlan.title')}>
    <ReleaseChoiceRow main prominent icon="renew" title={t('desktopPlan.noPlan.renew')} help={t(`desktopPlan.noPlan.renew${renewal.line === 'appStore' ? 'AppStore' : renewal.line === 'googlePlay' ? 'GooglePlay' : 'Device'}`)} href={renewal.url} trailing={renewal.url ? 'chevron' : 'none'} />
    <ReleaseChoiceRow icon="cart" title={t('desktopPlan.activation.buy')} help={t('desktopPlan.activation.buyHelp')} href={desktopPurchaseUrl()} />
    <ReleaseChoiceRow icon="sampleBook" title={t('desktopPlan.activation.sample')} help={t('desktopPlan.noPlan.sampleHelp')} onclick={openSample} />
  </nav>
  <div class="bc-first-launch--text-buttons bc-desktop-activation--other"><button type="button" class="bc-first-launch--text-button" onclick={otherAccount}>{t('desktopPlan.noPlan.otherAccount')}</button></div>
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
  <nav class="bc-first-launch--rows bc-desktop-activation--rows" class:bc-first-launch--rows-start={!offline} aria-label={t('desktopPlan.activation.title')}>
    <ReleaseChoiceRow main prominent icon="login" title={t('desktopPlan.activation.signIn')} help={t('desktopPlan.activation.signInHelp')} dimmed={offline} onclick={() => go('signIn')} />
    <ReleaseChoiceRow icon="cart" title={t('desktopPlan.activation.buy')} help={t('desktopPlan.activation.buyHelp')} href={desktopPurchaseUrl()} dimmed={offline} />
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

    /* 8 dp under the title, as the mock-up draws it (its title keeps 20 dp under it, the line comes back 12): the
       title here keeps the steps' 6 dp. */
    .bc-desktop-activation--who {
      margin: 2px 0 20px;
      font-size: 15px;
      line-height: 21px;
      color: var(--bc-text-2);
    }

    /* « Utiliser un autre compte »: no room under it, the note's 14 dp is the whole gap (bureau-compte-sans-forfait*). */
    .bc-first-launch--text-buttons.bc-desktop-activation--other {
      margin-bottom: 0;
    }

    .bc-desktop-activation--note {
      margin: 14px 0 0;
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
