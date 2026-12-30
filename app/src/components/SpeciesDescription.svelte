<script>
  // @ts-check
  // A species' description (tasks 2026-12-23-661 and 2026-12-24-662; *-profil-especes-onglets-*, *-faune-observation*): the lead of
  // its Wikipedia article as is, then « Extrait de l'article Wikipédia · CC BY-SA 4.0 », the link opening the article in the
  // browser. `lines` clamps the text (the observation: 5 lines on phones, 4 in the dialogs) with « Lire la suite », which opens it
  // in place; without it every paragraph shows. The parent draws the card. `ios`: the iOS boards' sizes (ios-faune-*,
  // tablette-faune-*: the text 17 px, « Lire la suite » in the body's weight, the source line 13 px).
  // The species' page (task 2026-12-30-692) gives `view`, what follows the summary: « Article entier accessible en ligne » offline,
  // a progress line while the rest of the article loads, « Article entier indisponible » and « Réessayer » when it failed, or the
  // article itself (SpeciesArticle.svelte), whose attribution then reads « Article « ‹titre› » de Wikipédia ». A machine-translated
  // summary carries « Traduit automatiquement de l’anglais » there. Without `view` (the observation) none of these show.
  import Icon from './Icon.svelte';
  import SpeciesArticle from './SpeciesArticle.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { descriptionOtherLang, descriptionParagraphs, languageName, splitAround } from '../lib/species.js';
  import { articleOtherLang } from '../lib/species-article.js';

  /**
   * @type {{ description: import('../lib/species.js').SpeciesDescription, lines?: number, ios?: boolean,
   *   view?: 'offline'|'loading'|'failed'|'article'|'none', article?: import('../lib/species-article.js').SpeciesArticle|null, onretry?: () => void }}
   */
  let { description, lines = 0, ios = false, view = undefined, article = null, onretry = () => {} } = $props();

  let open = $state(false);
  let overflows = $state(false);
  /** @type {HTMLElement|undefined} */
  let clamped = $state();

  const paragraphs = $derived(descriptionParagraphs(description.text));
  const shut = $derived(lines > 0 && !open);
  const [before, after] = $derived(splitAround(t('species.sourceLine')));
  // An extract in another language than the app's (task 2026-12-24-668): « (en anglais) » after the link.
  const otherLang = $derived(descriptionOtherLang(description, currentLanguage()));
  const inLanguage = $derived(otherLang ? t('species.sourceInLanguage', { language: languageName(otherLang, currentLanguage()) }) : '');
  // « Traduit automatiquement de l’anglais » under a machine-translated summary (the species' page only).
  const translated = $derived(view && description.translatedFrom
    ? (description.translatedFrom === 'en' ? t('species.translatedFromEnglish') : t('species.translatedFrom', { language: languageName(description.translatedFrom, currentLanguage()) }))
    : '');
  const shown = $derived(view === 'article' && article ? article : null);
  // The whole article's attribution: « Article « Truite brune » de Wikipédia », « … de Wikipédia en anglais ».
  const [articleBefore, articleAfter] = $derived(splitAround(t('species.articleSourceLine')));
  const articleLink = $derived.by(() => {
    if (!shown) return '';
    const lang = articleOtherLang(shown, currentLanguage());
    const title = shown.title || description.title;
    return lang ? t('species.articleSourceLinkInLanguage', { title, language: languageName(lang, currentLanguage()) }) : t('species.articleSourceLink', { title });
  });

  // « Lire la suite » only when the text is longer than its lines.
  $effect(() => {
    if (!shut || !clamped) return;
    const el = clamped;
    const measure = () => (overflows = el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });
</script>

<div class="bc-species-description" class:bc-species-description--ios={ios}>
  {#if shut}
    <p class="bc-species-description--text bc-species-description--clamped" lang={description.lang || undefined} style:-webkit-line-clamp={lines} bind:this={clamped}>{paragraphs.join(' ')}</p>
    {#if overflows}
      <button type="button" class="bc-species-description--more" onclick={() => (open = true)}>{t('species.readMore')}</button>
    {/if}
  {:else}
    {#each paragraphs as p, i (i)}<p class="bc-species-description--text" lang={description.lang || undefined}>{p}</p>{/each}
  {/if}
  {#if translated}<p class="bc-species-description--translated">{translated}</p>{/if}
  {#if view === 'offline'}
    <p class="bc-species-description--article-offline">{t('species.articleOffline')}</p>
  {:else if view === 'loading'}
    <div class="bc-species-description--article-loading" role="status">
      <div class="bc-species-description--progress" aria-hidden="true"><div class="bc-species-description--progress-bar"></div></div>
      <p class="bc-species-description--article-note">{t('species.articleLoading')}</p>
    </div>
  {:else if view === 'failed'}
    <div class="bc-species-description--article-failed">
      <span class="bc-species-description--article-failed-text">{t('species.articleFailed')}</span>
      <button type="button" class="bc-species-description--retry" onclick={onretry}>{t('species.articleRetry')}</button>
    </div>
  {:else if shown}
    <SpeciesArticle article={shown} />
  {/if}
  <div class="bc-species-description--source" class:bc-species-description--source-article={shown}>
    <Icon name="globeThin" size={14} weight={1.8} />
    {#if shown}
      <span>{articleBefore}<a class="bc-species-description--link external" href={shown.url} target="_blank" rel="noopener">{articleLink}<span class="bc-species-description--external"><Icon name="externalLine" size={13} weight={2} /></span><span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></a>{articleAfter} · {shown.license}</span>
    {:else}
      <span>{before}<a class="bc-species-description--link external" href={description.url} target="_blank" rel="noopener">{t('species.sourceLink')}<span class="bc-species-description--external"><Icon name="externalLine" size={13} weight={2} /></span><span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></a>{after}{#if inLanguage}{' '}{inLanguage}{/if} · {description.license}</span>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-species-description--text {
      margin: 0;
      font-size: 15px;
      line-height: 22px;
      color: var(--bc-text);

      & + .bc-species-description--text {
        margin-top: 10px;
      }
    }

    .bc-species-description--clamped {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .bc-species-description--more {
      display: inline-block;
      width: auto;
      margin-top: 4px;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-species-description--source {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--bc-species-divider);
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);

      & > :global(.bc-icon) {
        flex: none;
      }
    }

    .bc-species-description--source-article {
      margin-top: 16px;
    }

    .bc-species-description--translated {
      margin: 6px 0 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-species-description--article-offline {
      margin: 14px 0 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-species-description--article-loading {
      margin-top: 16px;
    }

    /* Material 3's linear progress indicator, indeterminate: a bar that runs along its track. */
    .bc-species-description--progress {
      height: 4px;
      border-radius: 2px;
      background: var(--bc-species-progress-track);
      overflow: hidden;
    }

    .bc-species-description--progress-bar {
      width: 38%;
      height: 100%;
      margin-left: 22%;
      border-radius: 2px;
      background: var(--bc-species-accent);
      animation: bc-species-description-progress 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    @keyframes bc-species-description-progress {
      from {
        margin-left: -38%;
      }

      to {
        margin-left: 100%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-species-description--progress-bar {
        animation: none;
      }
    }

    .bc-species-description--article-note {
      margin: 8px 0 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-species-description--article-failed {
      margin-top: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-species-description--article-failed-text {
      flex: 1;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-species-description--retry {
      flex: none;
      width: auto;
      height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-species-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-species-description--link {
      color: var(--bc-species-accent);
      text-decoration: underline;
    }

    .bc-species-description--external {
      display: inline-block;
      margin: 0 1px 0 3px;
      vertical-align: -2px;

      & :global(.bc-icon) {
        display: inline-block;
      }
    }

    .bc-species-description--ios {
      & .bc-species-description--text {
        font-size: 17px;
        line-height: 22px;
      }

      & .bc-species-description--more {
        margin-top: 2px;
        font-size: 17px;
        font-weight: 400;
      }

      & .bc-species-description--source {
        font-size: 13px;
        color: var(--bc-species-ios-secondary);
      }
    }
  }
</style>
