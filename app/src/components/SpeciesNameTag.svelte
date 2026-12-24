<script>
  // @ts-check
  // The small grey tag after a species' name when that name is its genus's or its family's (task 2026-12-24-668, the *-genre boards):
  // « Sébaste `genre` », the species' scientific name under it as for any species. Nothing for the species' own name. `large`: the
  // title of the species' page on an Android phone (profil-espece-genre-android).
  import { t } from '../lib/i18n.js';
  import { nameSourceOf } from '../lib/species.js';

  /** @type {{ source?: string|null, large?: boolean }} */
  let { source = null, large = false } = $props();

  const rank = $derived(nameSourceOf(source));
</script>

{#if rank}<span class="bc-species-name-tag" class:bc-species-name-tag--large={large}>{t(`species.nameTag.${rank}`)}</span>{/if}

<style>
  @layer bc.components {
    .bc-species-name-tag {
      display: inline-block;
      margin-left: 6px;
      height: 18px;
      padding: 0 6px;
      border-radius: 4px;
      background: var(--bc-species-name-tag);
      color: var(--bc-on-species-name-tag);
      font-family: inherit;
      font-size: 11px;
      line-height: 18px;
      font-weight: 600;
      font-style: normal;
      letter-spacing: 0.02em;
      vertical-align: middle;
      white-space: nowrap;
    }

    .bc-species-name-tag--large {
      margin-left: 8px;
      height: 20px;
      padding: 0 7px;
      font-size: 12px;
      line-height: 20px;
      vertical-align: 4px;
    }
  }
</style>
