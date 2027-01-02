<script>
  // @ts-check
  // The App Store's required links on a Benthic+ purchase screen (guideline 3.1.2; review of 1.0.1, 2 January 2027): « Conditions
  // d’utilisation » (the site's Benthic+ terms) and « Confidentialité » (the site's privacy policy), in the app's language, after
  // « Restaurer les achats » at the end of the renewal terms. They open the browser, with the « open in new » mark (task 471).
  import ExternalMark from './ExternalMark.svelte';
  import { siteUrl } from '../lib/site-address.js';
  import { currentLanguage, t } from '../lib/i18n.js';
</script>

<span class="bc-plus-legal">{' · '}<a class="bc-plus-legal--link external" href={siteUrl(currentLanguage(), 'terms')} target="_blank" rel="noopener noreferrer">{t('benthicPlus.offer.termsOfUse')}<ExternalMark size={13} /></a>{' · '}<a class="bc-plus-legal--link external" href={siteUrl(currentLanguage(), 'privacy')} target="_blank" rel="noopener noreferrer">{t('benthicPlus.offer.privacy')}<ExternalMark size={13} /></a>
</span>

<style>
  @layer bc.components {
    .bc-plus-legal--link {
      color: var(--bc-release-link);
      text-decoration: underline;
      white-space: nowrap;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        border-radius: 4px;
      }
    }
  }
</style>
