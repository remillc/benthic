<script>
  // @ts-check
  // The screens of the permissions asked at first use (task 2026-12-26-679): a permission's explanation and Android's
  // « Autorisation refusée » of the gauge camera. Their state and their answers are lib/permissions.svelte.js.
  import PermissionAsk from './PermissionAsk.svelte';
  import CameraDeniedScreen from './CameraDeniedScreen.svelte';
  import { t } from '../lib/i18n.js';
  import { EXPLANATIONS } from '../lib/permission-flow.js';
  import { permissionUi, answerExplanation, answerCameraDenied } from '../lib/permissions.svelte.js';

  const ask = $derived(permissionUi.ask ? EXPLANATIONS[permissionUi.ask] : null);
</script>

{#if ask}
  <PermissionAsk
    icon={ask.icon}
    title={t(ask.title)}
    text={t(ask.text)}
    note={t(ask.note)}
    action={t(ask.action)}
    oncontinue={() => answerExplanation(true)}
    onlater={() => answerExplanation(false)}
  />
{/if}
{#if permissionUi.cameraDenied}
  <CameraDeniedScreen onanswer={answerCameraDenied} />
{/if}
