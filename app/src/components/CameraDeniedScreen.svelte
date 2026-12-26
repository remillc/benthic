<script>
  // @ts-check
  // « Autorisation refusée » of the gauge camera on Android (task 2026-12-26-679; mock-ups
  // autorisation-appareil-photo-refusee-android and android-tablette-autorisation-appareil-photo-refusee-paysage): the camera
  // was refused, the feature cannot work. The whole screen on a phone, the detail pane on a tablet. « Ouvrir les réglages »
  // opens the app's page of Android's settings; back in the app with the camera allowed, the camera opens. « Entrer la
  // pression à la main » goes back to the pressure field; the cross, Back and Escape close it.
  import { onMount } from 'svelte';
  import { App as CapacitorApp } from '@capacitor/app';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import ExternalMark from './ExternalMark.svelte';
  import { layout } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { permissionStatus } from '../lib/permissions.svelte.js';

  /** @type {{ onanswer: (how: 'manual'|'cancelled'|'granted') => void }} */
  let { onanswer } = $props();

  /** @param {HTMLElement} node */
  function portal(node) {
    document.body.appendChild(node);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (node.querySelector('[role="dialog"]'))?.focus({ preventScroll: true }));
    /** @param {Event} e */
    const cancel = (e) => {
      e.stopPropagation();
      onanswer('cancelled');
    };
    node.addEventListener('bc-cancel', cancel);
    return {
      destroy() {
        node.removeEventListener('bc-cancel', cancel);
        node.remove();
      },
    };
  }

  // The pane starts where the list on screen ends (its width depends on the window, App.svelte).
  const paneLeft = (() => {
    if (typeof document === 'undefined') return null;
    const list = [...document.querySelectorAll('.page-master')].map((page) => page.getBoundingClientRect()).find((r) => r.width > 0 && r.left < innerWidth / 2);
    return list ? `${Math.round(list.right)}px` : null;
  })();

  // Back from the settings: the camera opens when it is allowed now.
  onMount(() => {
    const listener = CapacitorApp.addListener('resume', async () => {
      if ((await permissionStatus('camera')) === 'granted') onanswer('granted');
    }).catch(() => null);
    return () => void listener.then((l) => l?.remove());
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bc-camera-denied modal-in" class:bc-camera-denied--pane={!layout.phone} style:left={layout.phone ? null : paneLeft} use:portal onkeydown={(e) => e.key === 'Escape' && onanswer('cancelled')}>
  <div class="bc-camera-denied--surface" role="dialog" aria-modal="true" aria-labelledby="bc-camera-denied-title" tabindex="-1">
    <div class="bc-camera-denied--bar">
      <button type="button" class="bc-camera-denied--close" aria-label={t('dialog.close')} onclick={() => onanswer('cancelled')}><Icon name="close" size={24} weight={2} /></button>
      <span class="bc-camera-denied--bar-title">{t('permission.camera.screenTitle')}</span>
    </div>
    <div class="bc-camera-denied--body">
      <span class="bc-camera-denied--disc" aria-hidden="true"><Icon name="permissionCamera" size={48} weight={2} /></span>
      <h1 id="bc-camera-denied-title" class="bc-camera-denied--title">{t('permission.camera.deniedTitle')}</h1>
      <p class="bc-camera-denied--text">{t('permission.camera.deniedText')}</p>
    </div>
    <div class="bc-camera-denied--actions">
      <button type="button" class="bc-camera-denied--settings" onclick={() => void BenthicCore.openAppSettings().catch(() => {})}>{t('permission.camera.openSettings')}<ExternalMark size={15} /></button>
      <button type="button" class="bc-camera-denied--manual" onclick={() => onanswer('manual')}>{t('permission.camera.manual')}</button>
    </div>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-camera-denied {
      position: fixed;
      inset: 0;
      z-index: 13600;
      background: var(--bc-background);
      color: var(--bc-text);
    }

    /* A tablet: the detail pane, to the right of the rail and the list. */
    .bc-camera-denied--pane {
      left: calc(var(--bc-rail-room, 96px) + var(--f7-page-master-width, 340px));
      border-left: 1px solid var(--bc-release-divider);
    }

    .bc-camera-denied--surface {
      position: relative;
      height: 100%;
      display: flex;
      flex-direction: column;
      outline: none;
    }

    .bc-camera-denied--bar {
      flex: none;
      box-sizing: border-box;
      height: calc(72px + var(--f7-safe-area-top, 0px));
      padding: calc(var(--f7-safe-area-top, 0px) + 8px) 4px 0;
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .bc-camera-denied--close {
      width: 48px;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
    }

    .bc-camera-denied--bar-title {
      flex: 1;
      font-size: 22px;
      line-height: 28px;
    }

    .bc-camera-denied--body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 48px 24px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .bc-camera-denied--pane .bc-camera-denied--body {
      padding-top: 40px;
      max-width: 600px;
      margin: 0 auto;
    }

    .bc-camera-denied--disc {
      flex: none;
      width: 96px;
      height: 96px;
      border-radius: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-bluetooth-disc);
      color: var(--bc-on-bluetooth-disc);
    }

    .bc-camera-denied--title {
      margin: 20px 0 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-camera-denied--text {
      margin: 8px 0 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
    }

    .bc-camera-denied--actions {
      flex: none;
      padding: 16px 16px calc(24px + var(--f7-safe-area-bottom, 0px));
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .bc-camera-denied--settings {
      box-sizing: border-box;
      width: 100%;
      height: 56px;
      padding: 0 24px;
      border: none;
      border-radius: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: var(--bc-bluetooth-action);
      color: var(--bc-on-bluetooth-action);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
    }

    .bc-camera-denied--pane .bc-camera-denied--settings {
      width: min(420px, 100%);
    }

    .bc-camera-denied--manual {
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
  }
</style>
