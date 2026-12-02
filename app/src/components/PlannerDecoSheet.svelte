<script>
  // @ts-check
  // The planner's decompression on iPhone and iPad (Christian's answer of 2 December 2026 to task 2026-12-01-474): one row
  // « Bühlmann ZH-L16, GF 30/75 » opens this sheet: the model as an iOS segmented control, then the two gradient factors typed
  // in place (Bühlmann) or the conservatism (VPM-B). « OK » applies them to the plan, which is computed again.
  import Md3Dialog from './Md3Dialog.svelte';
  import DesktopSegments from './DesktopSegments.svelte';
  import { planner } from '../lib/planner.svelte.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ onclose: () => void }} */
  let { onclose } = $props();

  let model = $state(planner.deco.decoModel === 'vpmb' ? 'vpmb' : 'buehlmann');
  let gfLow = $state(String(planner.deco.gfLow));
  let gfHigh = $state(String(planner.deco.gfHigh));
  let conservatism = $state(String(planner.deco.vpmbConservatism ?? 0));

  /** A whole number within its range, else NaN. @param {string} text @param {number} min @param {number} max */
  const whole = (text, min, max) => {
    const v = Number(text.trim());
    return text.trim() !== '' && Number.isInteger(v) && v >= min && v <= max ? v : NaN;
  };
  // The same ranges as the phones' fields (pages/Planner.svelte).
  const lowBad = $derived(Number.isNaN(whole(gfLow, 10, 150)));
  const highBad = $derived(Number.isNaN(whole(gfHigh, 40, 150)));
  const bad = $derived(model === 'buehlmann' && (lowBad || highBad));

  function apply() {
    if (bad) return;
    planner.deco.decoModel = /** @type {'buehlmann'|'vpmb'} */ (model);
    if (model === 'buehlmann') {
      planner.deco.gfLow = whole(gfLow, 10, 150);
      planner.deco.gfHigh = whole(gfHigh, 40, 150);
    } else planner.deco.vpmbConservatism = Number(conservatism);
    planner.version++;
    onclose();
  }

  const models = $derived([
    { value: 'buehlmann', label: t('settings.deco.buehlmann') },
    { value: 'vpmb', label: t('settings.deco.vpmb') },
  ]);
  const levels = [0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `+${n}` }));
</script>

<Md3Dialog class="bc-planner-deco-sheet" title={t('plan.deco')} oncancel={onclose}>
  <div class="bc-planner-deco-sheet--body">
  <div class="bc-planner-deco-sheet--model">
    <DesktopSegments segmented block options={models} value={model} onchange={(v) => (model = v)} ariaLabel={t('plan.decoModel')} />
  </div>
  {#if model === 'buehlmann'}
    <div class="bc-planner-deco-sheet--group" role="list">
      <label class="bc-planner-deco-sheet--row" role="listitem">
        <span class="bc-planner-deco-sheet--label">{t('settings.deco.gfLow')}</span>
        <input class="bc-planner-deco-sheet--input bc-value" class:bc-planner-deco-sheet--invalid={lowBad} inputmode="numeric" autocomplete="off" aria-invalid={lowBad} bind:value={gfLow} />
      </label>
      <label class="bc-planner-deco-sheet--row" role="listitem">
        <span class="bc-planner-deco-sheet--label">{t('settings.deco.gfHigh')}</span>
        <input class="bc-planner-deco-sheet--input bc-value" class:bc-planner-deco-sheet--invalid={highBad} inputmode="numeric" autocomplete="off" aria-invalid={highBad} bind:value={gfHigh} />
      </label>
    </div>
    {#if bad}<p class="bc-planner-deco-sheet--error" role="alert">{t('desktopTools.gradientInvalid')}</p>{/if}
  {:else}
    <p class="bc-planner-deco-sheet--caption">{t('settings.deco.vpmbConservatism')}</p>
    <DesktopSegments segmented block options={levels} value={conservatism} onchange={(v) => (conservatism = v)} ariaLabel={t('settings.deco.vpmbConservatism')} />
  {/if}
  </div>
  {#snippet actions()}
    <button type="button" onclick={onclose}>{t('dialog.cancel')}</button>
    <button type="button" disabled={bad} onclick={apply}>{t('dialog.ok')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* Inset from the dialog's edges, as its title. */
    .bc-planner-deco-sheet--body {
      padding: 0 16px;
    }
    .bc-planner-deco-sheet--model {
      margin: 0 0 16px;
    }
    .bc-planner-deco-sheet--group {
      border-radius: 12px;
      background: var(--bc-surface);
      overflow: hidden;

      & > * + * {
        border-top: 0.5px solid var(--bc-separator);
      }
    }
    .bc-planner-deco-sheet--row {
      min-height: 48px;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 6px 16px;
      box-sizing: border-box;
    }
    .bc-planner-deco-sheet--label {
      flex: 1;
      font-size: 17px;
      color: var(--bc-text);
    }
    .bc-planner-deco-sheet--input {
      width: 5ch;
      padding: 2px 0;
      border: 0;
      border-bottom: 1px solid transparent;
      background: none;
      font: inherit;
      font-size: 17px;
      text-align: right;
      color: var(--bc-secondary);
      outline: none;

      &:focus {
        border-bottom-color: var(--bc-secondary);
      }
      &.bc-planner-deco-sheet--invalid {
        color: var(--bc-alarm);
        border-bottom-color: var(--bc-alarm);
      }
    }
    .bc-planner-deco-sheet--caption {
      margin: 0 0 8px;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-planner-deco-sheet--error {
      margin: 8px 16px 0;
      font-size: 13px;
      color: var(--bc-alarm);
    }
  }
</style>
