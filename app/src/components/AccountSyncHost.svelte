<script>
  // @ts-check
  // The account data sync's screens, mounted once in App.svelte (like ConflictHost) so that they show over any page
  // (inbox task 2026-11-23-338; Benthic+ only). It chooses which screen is due from the sync's state (`accountSync`), keeps the
  // flags of the locked look (`accountLock`) and hands each screen's buttons to lib/account-sync-flows.svelte.js. The screens are
  // dialogs: they own no route, so nothing here touches the router.
  import { onMount, untrack } from 'svelte';
  import EncryptedDataStep from './EncryptedDataStep.svelte';
  import AccountOtherDataDialog from './AccountOtherDataDialog.svelte';
  import RecoveryKeyRenewDialog from './RecoveryKeyRenewDialog.svelte';
  import PairRequestDialog from './PairRequestDialog.svelte';
  import OrphanedDataDialog from './OrphanedDataDialog.svelte';
  import PairMismatchDialog from './PairMismatchDialog.svelte';
  import PairConfirmDialog from './PairConfirmDialog.svelte';
  import PairedDialog from './PairedDialog.svelte';
  import RecoveryKeyOffer from './RecoveryKeyOffer.svelte';
  import RecoveryKeyShow from './RecoveryKeyShow.svelte';
  import JoinSummaryDialog from './JoinSummaryDialog.svelte';
  import StartOverDialog from './StartOverDialog.svelte';
  import NotifyAskDialog from './NotifyAskDialog.svelte';
  import { answerPushExplanation, pushExplanationDue, pushState, showPushExplanation, startPush } from '../lib/push-notifications.svelte.js';
  import { accountSync } from '../lib/account-sync.svelte.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { dueScreen, otherDeviceKinds, ownDeviceClass } from '../lib/account-sync-screens.js';
  import { catalogs } from '../lib/language.js';
  import { t } from '../lib/i18n.js';
  import { desktopApp, ios, layout } from '../lib/layout.svelte.js';
  import * as flows from '../lib/account-sync-flows.svelte.js';

  const flow = flows.accountFlow;

  // The encrypted-data step names this device and the account's other ones (their names read back as kinds, in any loaded language).
  const own = $derived(ownDeviceClass({ phone: layout.phone, ios, desktop: desktopApp }));
  const others = $derived(otherDeviceKinds(flow.devices, Object.values(catalogs).map((c) => c?.accountSync?.device ?? {})));

  onMount(() => {
    flows.wireLockActions();
    void startPush();
    return () => clearTimeout(waiting);
  });

  /** Counts up while a question waits for another modal to close, so that the effect below looks again. */
  let recheck = $state(0);
  let waiting = 0;

  // The locked look of the profile and the account sheet's « Ouvrir vos informations chiffrées » row.
  $effect(() => {
    const on = benthicPlusAccount.signedIn;
    flows.setLockFlags({ locked: on && accountSync.keyMissing });
  });

  // A device that holds the key looks for the requests of new devices while the app is open and in front: every 15 s (and at
  // once when it comes back to the front), plus a look in the working copy after each sync run. It stops when the device cannot
  // approve (signed out, key missing, pull only).
  const canApprove = $derived(benthicPlusAccount.signedIn && !accountSync.keyMissing && !accountSync.pullOnly && (accountSync.status === 'synced' || accountSync.status === 'syncing'));
  $effect(() => {
    if (!canApprove) return;
    return untrack(() => flows.watchRequests());
  });
  $effect(() => {
    void accountSync.lastSyncedAt;
    if (!canApprove) return;
    untrack(() => {
      void flows.refreshRequests({ network: false });
      void flows.touchDevice();
    });
  });
  // A device that does not hold the key writes no record of itself: one an earlier run wrote is removed.
  $effect(() => {
    void accountSync.lastSyncedAt;
    if (!benthicPlusAccount.signedIn || !accountSync.keyMissing) return;
    untrack(() => void flows.dropDeviceRecord());
  });
  // A request is put in front of the diver by itself when nothing else is open; the account sheet's row asks again after a « Plus tard ».
  $effect(() => {
    void recheck;
    if (!canApprove || flow.screen || flow.page || flow.busy || !flow.requests.length) return;
    untrack(() => {
      const next = flows.requestDue();
      if (!next) return;
      if (flows.modalInTheWay()) {
        clearTimeout(waiting);
        waiting = /** @type {any} */ (setTimeout(() => recheck++, 1000));
        return;
      }
      flows.askApproval(next);
    });
  });

  // The permission to notify (inbox task 2026-11-23-356, part 4): asked once, with Benthic's explanation first, on a device that
  // holds the key and is settled (nothing else open). « Plus tard » and a refusal never ask again on their own.
  $effect(() => {
    void recheck;
    if (!canApprove || accountSync.status !== 'synced' || flow.screen || flow.page || flow.busy || pushState.asking) return;
    untrack(() => {
      void pushExplanationDue().then((due) => {
        if (!due || flow.screen || flow.page || flow.busy || pushState.asking) return;
        if (flows.modalInTheWay()) {
          clearTimeout(waiting);
          waiting = /** @type {any} */ (setTimeout(() => recheck++, 1000));
          return;
        }
        showPushExplanation();
      });
    });
  });

  // Which screen is due, one at a time and in this order: another account, the join, the recovery key. The missing key never opens
  // the encrypted-data step by itself (task 466, decision of 1 December 2026): only the first launch, the Profil's locked card and
  // Compte open it; while the key is missing nothing else is asked either (dueScreen gives ''). A
  // manual sync runs again after a screen was closed, so a question left open comes back then, except the join: it opens by
  // itself once per device and account (flows.joinDue), then the account sheets' sync line opens it (1 December 2026).
  $effect(() => {
    // `flow.busy`: a request in progress; `flow.page`: the encrypted-data step is open: nothing is asked meanwhile.
    if (!benthicPlusAccount.signedIn || flow.screen || flow.page || flow.busy) return;
    void recheck;
    if (accountSync.status === 'syncing') return flows.resetQuestions();
    const { status, differentAccount, keyMissing, joinNeeded, pullOnly, orphaned } = accountSync;
    untrack(() => {
      const due = dueScreen({ status, differentAccount, keyMissing, joinNeeded, pullOnly, orphaned }, { different: flows.differentDue(), unlock: false, join: flows.joinDue(), orphans: flows.orphansDue(), recovery: flows.recoveryOfferDue() });
      if (due && flows.modalInTheWay()) {
        clearTimeout(waiting);
        waiting = /** @type {any} */ (setTimeout(() => recheck++, 1000));
        return;
      }
      if (due === 'different') flows.askDifferentAccount();
      else if (due === 'join') void flows.openJoin();
      else if (due === 'orphans') flows.askOrphans();
      else if (due === 'recovery') flows.offerRecoveryKey();
    });
  });

  // « Modifié sur deux appareils »: the notice, then the list is cleared.
  $effect(() => {
    if (accountSync.conflicts.length) untrack(() => void flows.announceConflicts());
  });
</script>

{#if benthicPlusAccount.signedIn}
  {#if flow.page}
    <EncryptedDataStep
      page={flow.page}
      {own}
      {others}
      code={flow.code}
      expiresAt={flow.expiresAt}
      busy={flow.busy}
      wide={!layout.phone || desktopApp}
      onask={() => void flows.askForAccess()}
      onrecoverykey={flows.openRecoveryKeyEntry}
      keyError={/** @type {'' | 'wrong'} */ (flow.error)}
      onkey={(key) => void flows.enterRecoveryKey(key)}
      onkeyback={flows.searchAgain}
      onnodevice={flows.showNoDevice}
      onlater={flows.closeEncryptedStep}
      oncancel={flows.cancelAccessRequest}
      oncontinue={flows.closeEncryptedStep}
      onsearch={flows.searchAgain}
      onerase={flows.openStartOver}
    />
  {/if}
  {#if pushState.asking && !flow.screen && !flow.page}
    <NotifyAskDialog oncontinue={() => void answerPushExplanation(true)} onlater={() => void answerPushExplanation(false)} />
  {/if}
  {#if flow.screen === 'requestEnded'}
    <PairRequestDialog kind={/** @type {'declined'|'expired'|'failed'} */ (flow.endReason || 'failed')} by={flow.endBy} oncancel={flows.closeScreen} onagain={() => void flows.askForAccess()} onlost={flows.showNoDevice} />
  {:else if flow.screen === 'approve'}
    <PairConfirmDialog deviceName={flow.deviceName} code={flow.code} busy={flow.busy} onconfirm={() => void flows.approveNow()} onrefuse={() => void flows.declineNow()} onmismatch={() => void flows.declineMismatch()} onlater={flows.putAsideRequest} />
  {:else if flow.screen === 'mismatch'}
    <PairMismatchDialog deviceName={flow.deviceName} onclose={flows.closeScreen} />
  {:else if flow.screen === 'paired'}
    <PairedDialog onclose={flows.closeScreen} />
  {:else if flow.screen === 'joined'}
    <PairedDialog onclose={flows.closeScreen} lines={flow.joinedLines} title={t('accountSync.join.doneTitle')} />
  {:else if flow.screen === 'offer'}
    <RecoveryKeyOffer busy={flow.busy} oncreate={() => void flows.makeRecoveryKey()} onlater={flows.postponeRecoveryKey} />
  {:else if flow.screen === 'renew'}
    <RecoveryKeyRenewDialog busy={flow.busy} oncreate={() => void flows.makeNewRecoveryKey(true)} oncancel={flows.closeScreen} />
  {:else if flow.screen === 'show'}
    <RecoveryKeyShow recoveryKey={flow.recoveryKey} oncopy={(text) => void flows.copyRecoveryKey(text)} ondone={flows.doneWithRecoveryKey} />
  {:else if flow.screen === 'startOver'}
    <StartOverDialog busy={flow.busy} onstartover={() => void flows.startOverNow()} oncancel={flows.closeScreen} />
  {:else if flow.screen === 'join'}
    <JoinSummaryDialog recognised={flow.join.recognised} added={flow.join.added} matches={flow.join.matches} busy={flow.busy} onjoin={(answers) => void flows.confirmJoin(answers)} oncancel={flows.closeScreen} />
  {:else if flow.screen === 'orphans'}
    <OrphanedDataDialog busy={flow.busy} onerase={() => void flows.eraseOrphansNow()} onlater={flows.closeScreen} />
  {:else if flow.screen === 'different'}
    <AccountOtherDataDialog
      account={benthicPlusAccount.email ?? ''}
      other={accountSync.otherEmail}
      unsent={accountSync.unsentItems}
      busy={flow.busy}
      ontake={() => void flows.takeThisAccount()}
      onadd={() => void flows.useThisAccount()}
      onclose={flows.putAsideChoice}
    />
  {/if}
{/if}
