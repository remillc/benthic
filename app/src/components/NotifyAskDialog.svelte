<script>
  // @ts-check
  // « Être prévenu des demandes d’accès » (inbox task 2026-11-23-356, part 4; Benthic+ only): Benthic's explanation before the
  // system's own request, drawn like every permission's explanation (components/PermissionAsk.svelte, task 2026-12-26-679;
  // mock-ups sync-notif-explication-android, ios-sync-notif-explication, android-tablette-sync-notif-explication-paysage).
  // « Continuer » (`oncontinue`) opens the system request; « Plus tard » (`onlater`, Back, the scrim) closes it, and it is not
  // asked again by itself.
  import PermissionAsk from './PermissionAsk.svelte';
  import { theme } from 'framework7-svelte';
  import { t } from '../lib/i18n.js';
  import { layout } from '../lib/layout.svelte.js';

  /** @type {{ oncontinue: () => void, onlater: () => void }} */
  let { oncontinue, onlater } = $props();

  // iOS names the device (ios-sync-notif-explication): « cet iPhone », « cet iPad ».
  const textKey = $derived(!theme.ios ? 'accountSync.push.askText' : layout.phone ? 'accountSync.push.askTextIphone' : 'accountSync.push.askTextIpad');
</script>

<PermissionAsk
  icon="permissionBell"
  title={t('accountSync.push.askTitle')}
  text={t(textKey)}
  note={t('accountSync.push.askNote')}
  action={t('accountSync.push.askAction')}
  continueLabel={t('accountSync.push.continue')}
  laterLabel={t('accountSync.push.later')}
  {oncontinue}
  {onlater}
/>
