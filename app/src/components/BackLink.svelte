<script>
  // @ts-check
  // The Back button of a pushed page. iPhone: the chevron and the title of the page it returns to (« ‹ Compte »), as iOS
  // does (task 2026-11-19-289); elsewhere the arrow alone, named for screen readers.
  // When the bar is too narrow for the label and the whole title, the chevron alone (lib/back-label-fit.js).
  // `onback` (task 2026-12-02-479): an edit page's Back goes through its leave guard instead of the router's own back.
  import { Link } from 'framework7-svelte';
  import { ios } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { fitBackLabel } from '../lib/back-label-fit.js';

  /** `label`: the previous page's title, shown on iPhone. `name`: the arrow's accessible name. `onback`: replaces the router's back. */
  let { label = '', name = '', onback = undefined } = $props();
</script>

{#if onback}
  <Link class="bc-back-link bc-back-link--guarded" onClick={onback}><i class="icon icon-back"></i>{#if ios && label}<span class="bc-back-link--label" use:fitBackLabel>{label}</span>{:else}<span class="bc-sr-only">{name || label || t('detail.back')}</span>{/if}</Link>
{:else if ios && label}
  <Link back class="bc-back-link"><i class="icon icon-back"></i><span class="bc-back-link--label" use:fitBackLabel>{label}</span></Link>
{:else}
  <Link back iconOnly>
    <i class="icon icon-back"></i>
    <span class="bc-sr-only">{name || label || t('detail.back')}</span>
  </Link>
{/if}
