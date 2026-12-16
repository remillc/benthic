<script>
  // @ts-check
  // « Envoyer les rapports d’erreurs » as a checkbox (task 2026-12-06-528), in two places only since task 2026-12-09-565:
  // the Benthic+ conditions (btplus-conditions-android: a card, the long helper) and the free version's terms
  // (*-gratuit-conditions*); no longer on the first screen. Unchecked until the diver checks it (Quebec's
  // Law 25, art. 9.1); the choice is saved at once, whatever the diver does next. Réglages › Avancé has the same choice as
  // a switch. The free version's terms (task 2026-12-09-566, FreeTermsDialog) bind `checked` instead: the box is only kept
  // when the diver accepts, so « Refuser » keeps nothing. `plain`: the card's texts without the card (the tablet's dialog).
  import { ios } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { reportConsent, setReportConsent } from '../lib/error-reports.svelte.js';

  /** @type {{ card?: boolean, plain?: boolean, checked?: boolean }} */
  let { card = false, plain = false, checked = $bindable() } = $props();
  /** Bound by the parent: the box is the parent's value, saved by the parent. */
  const held = checked !== undefined;
  const id = `bc-error-report-consent-${Math.random().toString(36).slice(2, 8)}`;
  const help = $derived(card || plain ? `${t('errorReports.help')} ${t('errorReports.changeLater')}` : t('errorReports.firstLaunchHelp'));
</script>

<label class="bc-error-report-consent" class:bc-error-report-consent--card={card} class:bc-error-report-consent--plain={plain} class:bc-error-report-consent--ios={ios}>
  <span class="bc-error-report-consent--box">
    <input type="checkbox" checked={held ? checked : reportConsent.on} aria-describedby={id} onchange={(e) => (held ? (checked = e.currentTarget.checked) : setReportConsent(e.currentTarget.checked))} />
  </span>
  <span class="bc-error-report-consent--texts">
    <span class="bc-error-report-consent--label">{t('errorReports.label')}</span>
    <span class="bc-error-report-consent--help" {id}>{help}</span>
  </span>
</label>

<style>
  @layer bc.components {
    .bc-error-report-consent {
      display: flex;
      gap: 4px;
      align-items: center;
      margin: 8px 16px 0;
      padding: 4px 16px 4px 4px;
      text-align: start;
      cursor: pointer;
    }

    .bc-error-report-consent--card {
      align-items: flex-start;
      margin: 16px 16px 0;
      padding: 12px 16px 12px 4px;
      border-radius: 20px;
      background: var(--bc-surface);
    }

    .bc-error-report-consent--plain {
      align-items: flex-start;
      margin: 0;
      padding: 4px 0;
    }

    .bc-error-report-consent--box {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;

      & input {
        appearance: none;
        -webkit-appearance: none;
        display: grid;
        place-content: center;
        box-sizing: border-box;
        width: 18px;
        height: 18px;
        margin: 0;
        border: 2px solid var(--bc-text-2);
        border-radius: 2px;
        background: transparent;
        cursor: pointer;

        &::before {
          content: '';
          width: 10px;
          height: 6px;
          margin-top: -3px;
          border: solid var(--bc-on-secondary);
          border-width: 0 0 2px 2px;
          transform: rotate(-45deg);
          visibility: hidden;
        }

        &:checked {
          border-color: var(--bc-secondary);
          background: var(--bc-secondary);

          &::before {
            visibility: visible;
          }
        }

        &:focus-visible {
          outline: 2px solid var(--bc-secondary);
          outline-offset: 2px;
        }
      }
    }

    .bc-error-report-consent--ios .bc-error-report-consent--box input {
      border-radius: 5px;
    }

    .bc-error-report-consent--texts {
      display: flex;
      flex-direction: column;
    }

    .bc-error-report-consent--card .bc-error-report-consent--texts,
    .bc-error-report-consent--plain .bc-error-report-consent--texts {
      gap: 2px;
      padding-top: 12px;
    }

    .bc-error-report-consent--label {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-error-report-consent--help {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-error-report-consent--card .bc-error-report-consent--label,
    .bc-error-report-consent--plain .bc-error-report-consent--label {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-error-report-consent--card .bc-error-report-consent--help,
    .bc-error-report-consent--plain .bc-error-report-consent--help {
      font-size: 14px;
      line-height: 20px;
    }
  }
</style>
