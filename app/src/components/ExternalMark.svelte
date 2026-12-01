<script>
  // @ts-check
  // The « open in new » mark of a link or a button that leaves Benthic (task 2026-12-01-471): a box with an arrow going out of
  // its top right corner, after the text (6 px apart, in the text's colour, about the text's size) or in place of a row's
  // chevron. Its hidden text, « Ouvre une autre app », follows the link's own name, so a screen reader says both. A link
  // that sets its own `aria-label` adds `t('common.opensAnotherApp')` to it instead, since the label hides this text.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ size?: number, row?: boolean }} */
  let { size = 16, row = false } = $props();
</script>

<span class="bc-external-mark" class:bc-external-mark--row={row}><Icon name="openInNew" {size} /><span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></span>

<style>
  @layer bc.components {
    .bc-external-mark {
      display: inline-flex;
      flex: none;
      align-items: center;
      margin-inline-start: 6px;
      color: inherit;
      vertical-align: -0.125em;
    }

    .bc-external-mark--row {
      margin-inline-start: 0;
      vertical-align: middle;
    }
  }
</style>
