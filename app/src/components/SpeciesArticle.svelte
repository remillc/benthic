<script>
  // @ts-check
  // The rest of a species' Wikipedia article, under its summary in the « Description » tab (task 2026-12-30-692; *-article,
  // *-article-langue boards): each section's heading (18 px, semibold), its paragraphs as the summary's, its pictures full width
  // with their caption and credit line under them, links kept (they open in the browser). An article in another language than the
  // app's follows a divider and « Article en anglais », marked with its language. The paragraphs' HTML was sanitised by
  // lib/species-article.js (a, i, b, em, strong, sub, sup, br only). The pictures come from the Benthic server.
  import { t, currentLanguage } from '../lib/i18n.js';
  import { articleOtherLang } from '../lib/species-article.js';
  import { languageName } from '../lib/species.js';

  /** @type {{ article: import('../lib/species-article.js').SpeciesArticle }} */
  let { article } = $props();

  const otherLang = $derived(articleOtherLang(article, currentLanguage()));
  /** Pictures that did not load: their figure goes. @type {Set<string>} */
  let broken = $state(new Set());
</script>

{#if otherLang}
  <p class="bc-species-article--lang">{t('species.articleInLanguage', { language: languageName(otherLang, currentLanguage()) })}</p>
{/if}
<div class="bc-species-article" lang={otherLang ? article.lang : undefined}>
  {#each article.sections as s, i (i)}
    {#if s.heading}
      {#if s.level === 3}<h4 class="bc-species-article--subheading">{s.heading}</h4>{:else}<h3 class="bc-species-article--heading">{s.heading}</h3>{/if}
    {/if}
    {#each s.blocks as b, j (j)}
      {#if b.type === 'p'}
        <!-- Sanitised: lib/species-article.js sanitizeArticleHtml keeps a[href https], i, b, em, strong, sub, sup, br only. -->
        <p class="bc-species-article--text">{@html b.html}</p>
      {:else if !broken.has(b.src)}
        <figure class="bc-species-article--figure">
          <img
            class="bc-species-article--image"
            src={b.src}
            width={b.width}
            height={b.height}
            alt={b.caption}
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            style:aspect-ratio="{b.width} / {b.height}"
            onerror={() => (broken = new Set([...broken, b.src]))}
          />
          {#if b.caption || b.credit}
            <figcaption class="bc-species-article--caption">{b.caption}{#if b.credit}<span class="bc-species-article--credit" lang={otherLang ? currentLanguage() : undefined}>{t('species.creditPhoto', { v: b.credit })}</span>{/if}</figcaption>
          {/if}
        </figure>
      {/if}
    {/each}
  {/each}
</div>

<style>
  @layer bc.components {
    .bc-species-article--lang {
      margin: 22px 0 0;
      padding-top: 14px;
      border-top: 1px solid var(--bc-species-divider);
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-species-article--heading {
      margin: 22px 0 0;
      font-size: 18px;
      line-height: 24px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-species-article--subheading {
      margin: 18px 0 0;
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-species-article--text {
      margin: 10px 0 0;
      font-size: 15px;
      line-height: 22px;
      color: var(--bc-text);
      overflow-wrap: break-word;

      & :global(a) {
        color: inherit;
        text-decoration: underline;
      }
    }

    .bc-species-article--figure {
      margin: 14px 0 0;
    }

    .bc-species-article--image {
      display: block;
      width: 100%;
      height: auto;
      border-radius: 12px;
      background: var(--bc-species-card);
      object-fit: cover;
    }

    .bc-species-article--caption {
      margin-top: 6px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text);
    }

    .bc-species-article--credit {
      display: block;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }
  }
</style>
