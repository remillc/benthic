<script>
  // @ts-check
  // The logbook document of a Benthic Desktop buyer who subscribed to Benthic+ (task 2026-12-14-598; docs/mockups/
  // bureau-transfert-offre.dc.html, -progres, -termine): « Conserver « Mon carnet » ? », the transfer, « Votre carnet est dans Benthic+ »,
  // and what no mock-up draws: the sign-in to do again, an account that already holds a logbook, and a transfer that failed. None has
  // « Annuler », a close button or an answer to Escape or to a click beside. The flow is lib/document-ui.svelte.js `offerTransfer`.
  import DocumentDialog from './DocumentDialog.svelte';
  import Icon from './Icon.svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import ProgressLine from './ProgressLine.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ kind: string, props: any, done: (answer: any) => void }} */
  let { kind, props, done } = $props();

  const connecting = $derived(props.stage === 'connect');
  const current = $derived(t(props.keep ? 'document.transfer.sending' : 'document.transfer.opening', { name: props.name }));
</script>

{#if kind === 'transferOffer'}
  <DocumentDialog chip width={620} role="alertdialog" title={t('document.transfer.title', { name: props.name })} text={t('document.transfer.text', { name: props.name })}>
    <p class="bc-document-transfer--text">{t(`document.transfer.${props.kind}`, props)}</p>
    {#if props.modified}<p class="bc-document-transfer--text">{t('document.transfer.modified')}</p>{/if}
    {#snippet actions()}
      <button type="button" onclick={() => done('drop')}>{t('document.transfer.dont')}</button>
      <button type="button" class="bc-document-dialog--main" onclick={() => done('keep')}>{t('document.transfer.keep')}</button>
    {/snippet}
  </DocumentDialog>
{:else if kind === 'transferReplace'}
  <DocumentDialog chip width={620} role="alertdialog" title={t('document.transfer.replaceTitle')} text={t('document.transfer.replaceText', { name: props.name, n: props.dives })}>
    {#snippet actions()}
      <button type="button" onclick={() => done('drop')}>{t('document.transfer.dont')}</button>
      <button type="button" class="bc-document-dialog--main" onclick={() => done('replace')}>{t('document.transfer.replace')}</button>
    {/snippet}
  </DocumentDialog>
{:else if kind === 'transferSignIn'}
  <DocumentDialog chip width={620} role="alertdialog" title={t('document.transfer.signInTitle')} text={t('document.transfer.signInText')}>
    {#snippet actions()}
      <button type="button" onclick={() => done('later')}>{t('document.transfer.later')}</button>
      <button type="button" class="bc-document-dialog--main" onclick={() => done('signIn')}>{t('document.transfer.signIn')}</button>
    {/snippet}
  </DocumentDialog>
{:else if kind === 'transferFailed'}
  <DocumentDialog chip width={620} role="alertdialog" title={t('document.transfer.failedTitle')} text="{t(`document.transfer.${props.code}`)} {props.name ? t('document.transfer.failedText', { name: props.name }) : t('document.transfer.failedPlain')}">
    {#snippet actions()}
      <button type="button" onclick={() => done('later')}>{t('document.transfer.later')}</button>
      {#if props.code === 'REFUSED'}
        <button type="button" class="bc-document-dialog--main" onclick={() => done('signIn')}>{t('document.transfer.signIn')}</button>
      {:else}
        <button type="button" class="bc-document-dialog--main" onclick={() => done('retry')}>{t('document.transfer.retry')}</button>
      {/if}
    {/snippet}
  </DocumentDialog>
{:else if kind === 'transferDone'}
  <DocumentDialog chip width={620} title={t('document.transfer.doneTitle')} text={props.dives ? t('document.transfer.doneText', { n: props.dives }) : t('document.transfer.doneTextNone')}>
    {#if props.kind !== 'none'}<p class="bc-document-transfer--text">{t(props.kind === 'git' ? 'document.transfer.doneGit' : 'document.transfer.doneFile', props)}</p>{/if}
    {#snippet actions()}
      <button type="button" class="bc-document-dialog--main" onclick={() => done(true)}>{t('dialog.ok')}</button>
    {/snippet}
  </DocumentDialog>
{:else}
  <DocumentDialog chip width={620} title={t(props.keep ? 'document.transfer.progressTitle' : 'document.transfer.openingTitle')}>
    <div class="bc-document-transfer--card">
      <div class="bc-document-transfer--step">
        {#if connecting}
          <span class="bc-document-transfer--mark bc-document-transfer--current"><span class="bc-document-transfer--dot"></span></span>
        {:else}
          <span class="bc-document-transfer--mark bc-document-transfer--done"><Icon name="check" size={16} weight={2.6} /></span>
        {/if}
        <span class="bc-document-transfer--lines">
          <span class="bc-document-transfer--name" class:bc-document-transfer--name-current={connecting}>{t('serverSteps.progressConnect')}</span>
          <span class="bc-document-transfer--detail">{props.email}</span>
        </span>
      </div>
      <div class="bc-document-transfer--step">
        <span class="bc-document-transfer--mark" class:bc-document-transfer--current={!connecting}>{#if !connecting}<span class="bc-document-transfer--dot"></span>{/if}</span>
        <span class="bc-document-transfer--lines">
          <span class="bc-document-transfer--name" class:bc-document-transfer--name-current={!connecting} class:bc-document-transfer--waiting={connecting}>{current}</span>
          {#if props.keep && !connecting && props.dives}
            <span class="bc-document-transfer--detail"><ProgressLine done={props.sent} total={props.dives} count={t('document.transfer.count', { done: props.sent, n: props.dives })} /></span>
          {/if}
        </span>
      </div>
      {#if !connecting}
        <div class="bc-document-transfer--bar">
          <LinearWavyProgress value={props.dives ? props.sent / props.dives : 0} indeterminate={!props.keep || !props.sent} label={current} />
        </div>
      {/if}
    </div>
    <p class="bc-document-transfer--open">{t('document.transfer.keepOpen')}</p>
  </DocumentDialog>
{/if}

<style>
  @layer bc.components {
    .bc-document-transfer--text {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      overflow-wrap: anywhere;

      & + & {
        margin-top: 12px;
      }
    }

    /* The card of the first launch's download (components/FirstLaunchServer.svelte). */
    .bc-document-transfer--card {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 20px 20px 22px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 20px;
      background: var(--bc-surface);
    }

    .bc-document-transfer--step {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }

    .bc-document-transfer--mark {
      flex: none;
      box-sizing: border-box;
      width: 28px;
      height: 28px;
      margin-top: 1px;
      border: 2px solid var(--bc-release-pending);
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-release-on-panel);
    }

    .bc-document-transfer--done {
      border: none;
      background: var(--bc-release-ok);
    }

    .bc-document-transfer--current {
      border: 3px solid var(--bc-release-row-main);
    }

    .bc-document-transfer--dot {
      width: 10px;
      height: 10px;
      border-radius: 5px;
      background: var(--bc-release-row-main);
    }

    .bc-document-transfer--lines {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      padding-top: 4px;
    }

    .bc-document-transfer--name {
      font-size: 16px;
      line-height: 21px;
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .bc-document-transfer--name-current {
      font-weight: 600;
    }

    .bc-document-transfer--waiting,
    .bc-document-transfer--detail {
      color: var(--bc-text-2);
    }

    .bc-document-transfer--detail {
      font-size: 14px;
      line-height: 19px;
      overflow-wrap: anywhere;
    }

    .bc-document-transfer--bar {
      min-width: 0;
      max-width: calc(100% - 42px);
      overflow: hidden;
      margin: -4px 0 2px 42px;
      --bc-linear-wavy-progress-active: var(--bc-release-row-main);
      --bc-linear-wavy-progress-track: var(--bc-release-track);
    }

    .bc-document-transfer--open {
      margin: 14px 0 0;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }
  }
</style>
