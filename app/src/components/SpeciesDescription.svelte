<script>
  // @ts-check
  // A species' description (tasks 2026-12-23-661 and 2026-12-24-662; *-profil-especes-onglets-*, *-faune-observation*): the lead of
  // its Wikipedia article as is, then « Extrait de l'article Wikipédia · CC BY-SA 4.0 », the link opening the article in the
  // browser. `lines` clamps the text (the observation: 5 lines on phones, 4 in the dialogs) with « Lire la suite », which opens it
  // in place; without it every paragraph shows. The parent draws the card. `ios`: the iOS boards' sizes (ios-faune-*,
  // tablette-faune-*: the text 17 px, « Lire la suite » in the body's weight, the source line 13 px).
  import Icon from './Icon.svelte';
  import { t, currentLanguage } from '../lib/i18n.js';
  import { descriptionOtherLang, descriptionParagraphs, languageName, splitAround } from '../lib/species.js';

  /** @type {{ description: import('../lib/species.js').SpeciesDescription, lines?: number, ios?: boolean }} */
  let { description, lines = 0, ios = false } = $props();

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
  <div class="bc-species-description--source">
    <Icon name="globeThin" size={14} weight={1.8} />
    <span>{before}<a class="bc-species-description--link external" href={description.url} target="_blank" rel="noopener">{t('species.sourceLink')}<span class="bc-species-description--external"><Icon name="externalLine" size={13} weight={2} /></span><span class="bc-sr-only">, {t('common.opensAnotherApp')}</span></a>{after}{#if inLanguage}{' '}{inLanguage}{/if} · {description.license}</span>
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
