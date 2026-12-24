# Account data sync (to-do #164)

Decided on 23 November 2026 (Christian accepted every recommendation below). The diver's own data — profile, equipment,
kits, maintenance, certifications, documents, dive validations, what each dive used — is saved on the Benthic+ server
and synchronized between devices. Until now it lived only on the device (IndexedDB through `app/src/lib/file-store.js`),
so a new device or a reinstall lost it. This document is the reference for the implementation; `docs/architecture.md`
section 11 (11.3 the `benthic` branch and its merge rules, 11.5 encryption) stays the reference for the format.

## What syncs, and where

| Kind | Local today | On the server |
|---|---|---|
| Diver profile (date of birth, emergency contact, blood group…; the name only without an account, see « The diver's name ») | `profile/diver.json` | `benthic` branch, same path; every sensitive field in the sealed `enc` block (#136) |
| Equipment pieces | `gear/<id>.json` | branch, same path |
| Kits | `kits/<id>.json` | branch |
| Cylinder types the diver added (task 2026-11-23-373) | `cylinder-types/<id>.json` = `{ format: 1, id, name, ml, mbar, createdAt, updatedAt }` | branch, same path; one file per type, so that two devices adding different types merge cleanly. The clean-up pass merges two files with the same normalised name (earliest id stays, the size with the later `updatedAt` wins, the other file is removed). Never written to the Subsurface log (`main` branch): a dive still copies the name, volume and pressure into its own cylinder. In memory, the app gives the list to the core at start and after each sync (`cylinderTypes` action `added`) so that the dive editor, the planner and the tools offer the types. Free and local mode keep the same files in the device store, unsynced; joining an account matches them by normalised name, like kits |
| Maintenance (reminders and history) | `maintenance/<id>.json` | branch; `history` entries are combined by `id` |
| What a dive used (its pieces, its kit, its undergarments `undersuitGearIds` in order with the first again as `undersuitGearId` for older versions, task 2026-12-02-476; never written to the Subsurface log, whose one `suit` text stays the dive's suit) | `dive-equipment/<id>.json` (keyed by `diveKey.benthicId`, the dive's Benthic id; `diveKey.start` until moved, « Dive ids ») | branch, plus a clean-up pass: at most one file per `diveKey` |
| Dive validations | `dive-validations/<id>.json` | branch |
| Trips (task 2026-12-06-523, « Trips » below) | `trips/<id>.json` = `{ format: 1, id, dives: [benthic ids], createdAt, updatedAt, …fields }`; its documents in `documents/<hash>.json` sealed under the trip id; its own photos in `media/trip-<id>.json` (`diveId` = `trip:<id>`) | branch, same paths; never in the Subsurface log (the place and the notes stay the logbook trip's) |
| Species seen (task 2026-12-22-653, « Species » below) | `observations/<id>.json` = one species on one dive; `species/<id>.json` = a species the diver added | branch, same paths; never in the Subsurface log |
| Certifications and documents (data) | `certifications/<id>.json` (sealed) | branch |
| Card photos, scans, PDFs | `documents/<hash>.json` (sealed base64) | branch (v1), encrypted; photos re-encoded at 1024 px, PDFs capped at about 10 MB; object storage with signed URLs later |
| Gear and invoice photos | `media/<id>.json` | renamed **`gear-photos/<id>.json`** before anything reaches the server (`media/` is reserved for dive media, 11.6) |
| Dive photos and videos | on the device (`<media folder>/<sha-256>`) | synced for Benthic+ (decided on 23 November 2026): objects by hash in object storage, references in `media/<benthic id>.json` on the branch (architecture 11.6), merged as a union by hash (`lib/dive-media.js`). `<benthic id>` is the dive's Benthic id (`7k2m9q4x1d`), so the same dive on two devices is one file; before 23 November 2026 it was the start time made safe for a file name (`2026-05-01T10-30-00`), moved once (« Dive ids »). The transfers are `lib/media-sync.js`, not the git sync. |
| Settings (decided on 30 November 2026, replacing the phase 2 plan of three files and the « device settings » row): every row of Settings, the planner's, the notifications', the theme, the language, the text size | `deviceStore` (`bc.appSettings`, `bc.corePrefs`, `bc.textSize`, plus `bc.settingsSetAt`) | `settings/settings.json`, merged key by key, the later change wins (« Settings » below) |
| Per device by nature: remembered dive computers (`bc.diveComputers`), hidden Bluetooth devices, « Photos / Vidéos sur cet appareil », the network rule, the desktop's startup choice, window and table layout, sort orders and other remembered choices, snoozes, push token | `deviceStore` | stay on the device |
| `meta/*` (pending, state, sync head, consent) | IndexedDB | never synced |
| Data key | secure storage | never in clear; only wrapped: `keys/recovery.json`, `keys/pairing/<id>.json` (the answer to `keys/requests/<id>.json`), plus `keys/account.json` `{kid}` |

## Store model

IndexedDB stays the app's store (the screens do not change; edits stay one transaction). A git working copy
`bgit/benthic-<hash of the repository key>` holds the synced copy; the sync engine copies changes between the two.

## The sync engine (`app/src/lib/account-sync.js`, wrapped by `account-sync.svelte.js`)

No screen code; receives `core`, `store` and `box` (tested with fakes, as `server-logbook.js`). One run:

1. Clone the `benthic` branch if needed (`bgitClone`, `"empty"` when the branch does not exist yet).
2. `snapshotPending()`: paths and texts not sent yet.
3. Write them into the working copy (`bgitWrite`), `bgitCommit(paths, "Benthic: <n> changes")`.
4. `bgitPull`. On a conflict, merge each file with `mergeAccountFile` (or `mergeEncryptedAccountFile` for `profile/`,
   `certifications/`, `documents/`), write, `bgitCommit({ mergeParent: theirs })`; then the clean-up pass (may add a commit).
5. `bgitPush`; on `REJECTED` back to 4 (at most 3 times).
6. `bgitDiff(lastAppliedHead, head)` + `bgitRead` give the files that changed.
7. `applySyncedIfUnchanged(expected = snapshot, writes, removes, acknowledged = snapshot)`: an edit made during the sync is
   never overwritten; it goes at the next run.
8. Write `meta/sync.json` `{ accountKey, head }`, then reload inventory and profile and reschedule notifications.

**Clean-up pass** after a merge: drop kit `gearIds` and `dive-equipment` links to missing pieces; merge `dive-equipment`
files that share a `diveKey` (newest `updatedAt` wins, `gearIds` and the undergarments combined); a `dive-equipment` file both devices changed merges key by key, its undergarments as a list (one added on either side stays, one removed on either side goes, in the newer file's order); remove maintenance whose piece is gone. The move of the dive references to the dives' ids (« Dive ids ») runs just before it, at every run. Cylinder types: merge `cylinder-types` files
that share a normalised name (earliest id stays, the size with the later `updatedAt` wins, the other file is removed).

**When it runs:** at start once the logbook is open; about 3 s after a change (`inventory.svelte.js` `change()`,
`profile.svelte.js` `changeProfile()`, same debounce as `persistChanges`); right after each dives sync (`syncEdits`);
on resume; when the network allows sync again (`onSyncAllowedAgain`); when the server's push channel is live again
while the last run found the server out of reach; offline with changes waiting, again after 15 s, 30 s, 1 min, 2 min, then
every 5 min (`OFFLINE_RETRY_MS`, 26 November 2026: the device's network may never drop while the server is out of reach);
always on « Synchroniser maintenant ». Same gating
as the dives (`autoSyncing()`); pull only when the subscription ended (`meta/state.json readOnlyFrom`); never while a
version is browsed. Instant push between devices is #173, separate.

**Merge rules (decided):** different files merge through git; the same file gets a three-way merge per key; arrays are one
value, except `maintenance.history`, combined by entry `id`; a modified file beats a deleted one; a real conflict keeps
the later `updatedAt` silently, the other value stays in the git history (and, for sealed files, in the sealed conflict
record), and a small notice « modifié sur deux appareils » tells the diver; the full choice screen of 11.3 comes later.
A piece deleted on one device while its maintenance changed on another: the orphan reminder is removed.

**Deletions** are file deletions in one commit (a deleted piece takes its kit links, dive links, maintenance and photos).

**Offline:** edits wait in `meta/pending.json`, local commits wait in the working copy (`bgitUnpushed`).

**Platforms:** the same JavaScript everywhere; only `bgit*` is native (JNI, Swift, the desktop host's git lane). On the
desktop only the `main` logbook window syncs account data.

## First sync of a device that already has data (join step, `account-join.js`)

- Remote branch empty: push everything; this device's key becomes the account key (`keys/account.json {kid}`).
- Remote has data: match by natural key, keep the server's id and remap local references (`kits.gearIds`,
  `dive-equipment.*GearId`, `maintenance.gearId`, `photoId`); empty server fields are filled from local, differing values
  follow the newer `updatedAt`. Natural keys: gear `type` + normalised `brand/model/serial` (serial alone when present;
  computers through `dc-model.js` `sameComputer`); kits: normalised name; maintenance: matched piece + `task`;
  certifications: `kind` + `agency/level/number` (or `title`/`insurer`); `dive-equipment`: `diveKey` (id or start); profile: one file,
  merged by field. Exact matches merge automatically. One commit, « Joindre cet appareil ».
- **The join runs by itself (task 2026-12-07-534, decided on 7 December 2026).** When the device holds the account key and both
  sides have data, the engine's first run joins at once (`account-sync.js` `joinThenSync`, which calls `account-join.js` `apply`),
  then goes on with a normal run, in the same run: no question, no « En attente » state. A local edit made while the join is
  planned makes it plan again (3 tries, then the run reports `JOIN_BUSY` and retries). Without the key the run still reports
  `joinNeeded` with `keyMissing`, and joins at the first run after the key arrives (the join seals and merges with it).
- **Ambiguous matches stay two pieces** (`JOIN_DEFAULT_CHOICE = 'separate'`; an answer `same` still merges, for the tests): a wrong
  split only duplicates, and the diver merges from the piece's sheet (« Fusionner avec … »); a wrong merge mixes two histories
  without anyone noticing. The same for certifications.
- **« Équipement réuni »** (`JoinedDialog`; mock-ups `sync-premier-envoi-android`, `android-tablette-sync-premier-envoi-paysage`,
  `bureau-sync-premier-envoi`): the run's result carries `joined` `{ recognised, added, separate }`, this device's pieces of
  equipment (`gear/`) recognised, added, and kept apart because they only looked like one of the account's (one per local piece).
  The runner keeps it in `accountSync.joined` and reads the data again; the host shows one modal dialog, once, when no other
  screen is open: « L’équipement de cet appareil est maintenant dans votre compte et se synchronise avec vos autres appareils :
  {n} pièces reconnues, {m} ajoutées. », then, only with similar pieces, « {k} pièces semblables sont gardées séparément. Si c’est la
  même pièce, fusionnez-les depuis leur fiche dans Équipement. », and « OK ». No undo. Nothing recognised nor added: no dialog
  (`joinedReport` in `account-sync-screens.js`). The other kinds (kits, maintenance, certifications, profile…) are joined by the
  same rules and not counted.
- **What the account deleted stays deleted.** A local synced file whose path existed at some point in the history of the
  account's `benthic` branch (as cloned by `freshRemote`) but is absent from its head was deleted by the account (a merge of
  two pieces in Profil › Équipement, a deleted kit…): the join does not add it back. `bgitDeletedPaths` (`bgit.cpp`: walks
  every commit reachable from the head, against its first parent, keeps the added paths the head lacks; optional prefix list)
  gives those paths; the join drops them locally and does not count them as « nouvelles ». Paths never in the account's history
  are added as before. References are cleaned so none dangles: a reference to a dropped piece is remapped to the account's piece
  when exactly one of them is the same piece (`comparePieces`: the merged survivor), else removed (`kits.gearIds`,
  `dive-equipment` `suitGearId`/`undersuitGearIds`/`gearIds`/`kitId`); a maintenance task of a dropped piece is dropped with it;
  the dropped piece's `gear-photos/` file is dropped. A core without `bgitDeletedPaths` joins as before (nothing counts as deleted).
- **Pieces the app made from the logbook.** A device signed in to a Benthic+ account makes no computer or suit piece from the
  logbook (`syncComputerPieces`, `syncSuitPieces` in `inventory.svelte.js`; `piecesMayBeMade`) before its first sync or join has
  completed (`meta/sync.json` holds `accountKey`): it does not hold the account's pieces, retired ones or deletions yet. They run
  normally after it (the run's `afterRun` reloads the inventory). Local mode and a free account are not asked to wait.
  Pieces made before that (older builds) are still met by the join, so it also applies these rules:
  - An *automatic* piece (`auto-pieces.js` `isAutoPiece`: a computer or suit piece whose id is the one derived from the logbook
    value, `createdAt === updatedAt`, not retired, and no field the plan does not write; any edit moves `updatedAt` or adds a
    field) never overrides the account's piece it is paired with: the account's file stays as it is, only the references are
    remapped to it. The diver's own pieces and edited pieces keep the rule above (newer `updatedAt` wins).
  - A retired piece of the account is never turned back on by the join (`retired: true`, `retiredOn` and `retiredReason` kept,
    whatever the device holds). « Remettre en service » is the only way back.
  - An automatic computer piece whose key (`computerKeyOf`: model and serial) is in the account's `dismissed-computers/`, or an
    automatic suit piece whose texts are all in `dismissed-suits/`, is dropped like a path the account deleted: not added, not
    counted, its references remapped to the account's matching piece when exactly one exists (same computer; a suit piece
    holding the same text), else removed. This works on a core without `bgitDeletedPaths`. A piece the diver made or edited is
    kept even then.
- Before the first push: `media/` → `gear-photos/`; clear `dateOfBirth`/`fullName` move into `enc` (#136); every existing
  file is added to `meta/pending.json`.
- Signing in to a different account on a device that synced (`meta/sync.json accountKey` differs): ask; never upload silently
  (« Another account on a device that already synced » below).

### Another account on a device that already synced (task 2026-12-06-520)

The device synced its account data with account A, and the diver signs in to account B (a lent tablet, a shared device, one
person with two accounts). The dives are not concerned. The run stops before anything is read from or sent to either account
and reports `differentAccount`, with `otherEmail` (A's address, '' when unknown) and `unsentItems` (the account items changed
here and not sent to A). Nothing runs by itself until the diver chooses (`account-sync-runner.js`).

- **A's address.** Each successful run writes the signed-in address in `meta/sync.json` (`email`, beside `accountKey`; never
  synced). A device synced before 6 December 2026 has none: the dialog then says « Les données de cet appareil viennent de
  un autre compte ».
- **The count of unsent changes** (`pendingItemCount`): one per synced file waiting in `meta/pending.json` (a piece, a kit, a
  maintenance task, a certification, the profile, the settings file…), never the commits (`unsent()`). The note shows only when
  it is not zero.
- **« Cet appareil contient déjà des données »** (`AccountOtherDataDialog`, task 2026-12-10-569, which replaced « Données d’un
  autre compte » of task 2026-12-06-520; iPhone: a bottom sheet with « Fermer » at the top left; iPad: a form sheet of 540 pt with
  the same layout; Android phone: a modal bottom sheet with « Fermer » at the bottom right; Android tablet and desktop: a centred
  Material dialog of 560 dp; mock-ups `compte-autre-*`). A card names each account once, cut in the middle when long:
  « Vous êtes connecté à » B, « Les données de cet appareil viennent de » A; then « Vos plongées ne changent pas. », and, only
  with unsent changes, a note « « Garder seulement les données de mon compte » efface {n} modifications pas encore envoyées. ».
  No button carries an address.
  - **« Ajouter les données de cet appareil à mon compte »** (the first choice; the former « Ajouter ces données à B »):
    `forgetLastAccount`, then the next run joins by itself, as above; the unsent changes go to B with the join.
  - **« Garder seulement les données de mon compte »** (destructive: red, a trash icon, its own line; on Android an outlined card
    apart from the tonal first choice; the former « Prendre les données de B »): `takeAccount()` in the engine
    clones B's branch into a fresh working copy first; only then, in one store transaction that checks nothing was edited
    meanwhile, every synced file B does not hold is removed, every file B holds is written, the synced paths leave
    `meta/pending.json` (the changes made for A are lost, as the dialog says) and `meta/sync.json` names B. Nothing is written
    to A or to B; offline nothing changes here. The settings of B's copy then apply as they are (`takenSettings`: B's keys
    with B's times, a key only this device changed goes back to its default and leaves `bc.settingsSetAt`, so it is not sent
    to B). Sealed items under B's key follow the usual unlock flow when this device does not hold it. Then the snackbar
    « Données de B en place ».
  - **Closing** (« Fermer », Back, the scrim) leaves the choice pending: every account sheet's sync line reads « Synchronisation en
    pause » / « Choisissez les données à garder sur cet appareil. » with « Choisir », which reopens the dialog (`choiceWaiting`,
    `chooseAgain`; `compte-autre-choix-attente-*`); the iPad sidebar's account row says « Synchronisation en pause ». There is
    no « Garder séparé » any more.

## The data key on a second device

There is no account password (sign-in by e-mail code), and a key held by the server would break end-to-end encryption.
Decided (23 November 2026, to-do #183): **pairing by approval** carried by the `benthic` branch, plus an optional **recovery
key**; platform keychain sync later. The first version of this section paired by QR code (a one-time key in a QR read by the
camera, or an ECDH public key in a QR shown by a computer); it was replaced because it needed a camera, differed between
phone and desktop, and put a long-lived secret on a screen. Nothing in the code reads a QR any more.

### Pairing by approval

No camera, the same on a phone, a tablet and a computer. The server relays two small files and never sees the account key in
clear.

1. **New device** (no key): makes an ephemeral ECDH P-256 key pair (the private key stays in memory), commits the request
   `keys/requests/<id>.json` and shows « En attente d’autorisation » with a 6-digit **verification code**. Only key files are
   committed (`commitKeyFiles` with `keysOnly`): no sync, hence no join of data, runs before the key is held.
2. **Paired device** (holds the account key): finds the request (see below) and asks « Donner accès à « <name> » ? » with the
   same 6 digits and the buttons « Refuser » / « Autoriser ». Nothing is written before the diver taps.
   - « Autoriser »: makes its own ephemeral ECDH pair, derives the shared secret with the request's public key, wraps the
     account key (HKDF-SHA-256, then AES-256-GCM) and commits `keys/pairing/<id>.json`; the request is deleted in the same commit.
   - « Refuser » and « Les codes sont différents »: delete the request and leave `keys/pairing/<id>.json` = `{ format: 1, mode:
     'declined', id, by, expiresAt }` (`by`: this device's name, no secret), so that the new device can say who refused; the new
     device deletes it. The second also opens « Demande refusée » (the codes did not match, nothing was shared, check who can
     read the e-mail). Back and the scrim leave the request for later (not asked again by itself in this run of the app).
   - Only one paired device needs to answer: the request disappears from the others' next look, and a dialog about it closes.
3. **New device** looks at the server every 3 s: when `keys/pairing/<id>.json` exists, it unwraps with its private key, adopts the
   key, seals its local items with it (`adoptAndReseal`), deletes the answer and shows that the information arrived; the next
   run joins by itself when both sides have data. If its request disappears without an answer it was declined; after 10 minutes it expired. Both give a clear
   message and « Demander de nouveau ».

**How the paired device finds requests.** Without any push channel (instant push between devices is #173), it polls: every 15 s
while the app runs (`REQUEST_POLL_MS` in `account-sync-flows.svelte.js`; the poll is a pull of the branch with `fetchKeys`,
nothing of the data), at once when the app comes back to the front, and after each sync run (reads the working copy, no
network). It polls only when it can approve: signed in, key held, not pull-only. A request opens the approval dialog by itself
when no other screen is open (the same « one screen at a time » rule as the other questions). When the app is not in front
(the web layer still runs in the background of a phone or a tablet, or in a minimised desktop window) a system notification
« Donner accès à « <name> » ? / Code de vérification 482 913. Touchez pour répondre. » is shown, only if the notification
permission is already granted (`lib/access-request-notify.js`). **A closed app is not woken**: that needs a push through the
server (not built; Forgejo has no such hook for it). The request then waits (10 minutes) for the next start of the app or its
next poll. The account sheet has no row for requests any more (task 349); while the data is locked it has « Déverrouiller vos
données » (`accountLock.locked`), which opens the encrypted-data step.

**Files** (`app/src/lib/account-keys.js`, `account-pairing.js`)

- `keys/requests/<id>.json`: `{ format: 1, id, pub, deviceName, platform, createdAt, expiresAt }`. `id`: 16 random bytes in
  base64url (22 characters); `pub`: the new device's ECDH public key, 65 raw bytes in base64url; `expiresAt - createdAt` is
  10 minutes, and a paired device ignores a request whose span is longer.
- `keys/pairing/<id>.json`: `{ format: 1, mode: 'e', id, kid, expiresAt, epk, nonce, ct }`; `epk` is the paired device's
  ephemeral public key. HKDF-SHA-256 (salt = the id, info `benthic-pair-ecdh-v1`), then AES-256-GCM; the authenticated data is
  `pair|e|<id>|<kid>|<expiresAt>`, so the expiry cannot be extended.
- `keys/devices/<id>.json`: `{ format: 1, id, name, platform, lastSeenAt }`, written by a paired device after a sync run, at most
  every 6 hours (`touchDeviceRecord`; its id is kept in `meta/device.json`, never synced). It is what the new device lists as its
  authorised devices (name and last seen, devices unseen for 180 days left out) and names in « À approuver sur … ». No secret.
- The clean-up pass of every run deletes the requests and the answers past their time.

**The verification code.** (Task 349 words it as « derived from the hash of both public keys ». That cannot work as written: the
new device must show the code before the paired device has made its key. The code below binds everything the new device
sent, which is what a swapped request changes; the paired device's own key is bound by the ECDH itself, since only the key in
the request can open the answer.) Six decimal digits: the first 4 bytes of SHA-256 over
`benthic-pair-sas-v1|<id>|<deviceName>|<pub bytes>`, read as an unsigned number, modulo 1 000 000, zero padded. The new device
shows it before the paired device has any key, so it can depend only on what both sides read from the request. Both sides
compute it themselves from the request file's content; it is never sent.

*Why it matters.* The server relays the request. A malicious or compromised server could replace `pub` with its own key,
let the paired device wrap the account key to that key, and read it. The paired device's code is computed from the `pub` it
received, the new device's from the `pub` it made: a swapped key (or name, or id) shows two different codes, and the diver,
who compares them before « Autoriser », refuses. Nothing else authenticates the new device: the server can never get the
key without the diver approving a code that matches.

*What it does not do (decided limit, to be reviewed).* Six digits are 20 bits. A server that replaced `pub` could try about a
million key pairs until the code of its key equals the real one (seconds to minutes on a computer) and the comparison would
then pass: the comparison protects against a passive or opportunistic server and against a mistaken approval, not against a
server that is actively grinding. Two cheap ways to close it if wanted: a longer code (8 digits is 27 bits, 10 digits 33 bits)
or a commit step (the new device first publishes only a hash of its key and reveals the key after the paired device shows its
own random value, as in ZRTP's short authentication string; one more round trip). Not done in this first version, to keep the
flow to one approval. The approval dialog also says to approve only if the diver just asked for it, and an answer expires after
10 minutes.

*Device names (security assessment of 6 December 2026, finding M4).* The name enters the code, so it is kept to one form:
`cleanDeviceName` (NFC, no control, format, line or paragraph separator characters, i.e. Unicode Cc, Cf, Zl, Zp, trimmed, 60
characters at most) is applied by the new device, and a paired device refuses a request whose name is not already in that form
(`PAIRING_REQUEST_INVALID`; a device on an older version that wrote such a name asks again). This removes the invisible variations
of a name as a grinding space; it does not close the grinding over key pairs described above. The same finding notes a second
gap of the one-way code: nothing authenticates the answer to the new device, so whoever writes the repository can wrap a key of
its own to the new device's public key, which would then adopt it. Both are closed only by a code that also covers the paired
device's key and a nonce from each side (the commit step above, the answer's `epk` being the key the code covered); that changes
the screens (the new device's code appears only once a paired device has answered, and the notification cannot carry it), so it
waits for a design decision.

**At sign-in** (tasks 348 and 350). Right after the logbook download, `probeSignInKeys` reads the account's keys (it clones the
working copy of the `benthic` branch; nothing of the data is received or joined). When `keys/account.json` exists and this device
does not hold the key, every device (phone, tablet, computer) shows the **encrypted-data step** (inbox task 2026-12-01-466,
`EncryptedDataStep`): a full-screen layer, not a dialog over the logbook, before « Votre carnet est prêt » (the first-launch step
`benthicPlusPair` only waits under it). Its pages (`accountFlow.page`): `welcome` (« Votre carnet est là. Il reste vos informations
chiffrées. », what is encrypted, the card « Approuver sur un autre appareil » with « Demander l’accord », « ou », the row « Saisir ma clé
de secours », « Je n’ai plus aucun de ces appareils » and « Plus tard », which asks first), `waiting` (the code in tiles, the most
recently seen other device named, the minutes left, « Annuler »), `done` (« Vos informations chiffrées sont arrivées », « Continuer ») and
`lost` (« Chercher encore », « Effacer et repartir » with `StartOverDialog`). « Votre carnet est prêt » follows once it closes. The same step opens
again from the Profil's locked card and from Compte, never by itself. Words: « chiffré », « donner son accord / approuver » (never « jumeler »),
« clé de secours ». « Demande expirée » carries « Je n’ai plus aucun de ces appareils » too (phone: its own line above the other
buttons; tablet and desktop: left of the row). The line « La demande s’affiche sur ces appareils, même si Benthic y est fermé »
of the mock-up reads « … dès que Benthic y est ouvert » here, because a closed app is not woken.

**Device name.** `lib/device-name.js` names a device without a native call: « Téléphone Android » or « Tablette Android »
(screen's short side of 600 px and more), « iPhone », « iPad », « Ordinateur Windows », « Ordinateur Mac », « Ordinateur Linux »
(`window.benthicDesktop.platform`), « Autre appareil »; the keys are `accountSync.device.*`. The Android model is not used:
Chrome's reduced user agent gives « K ». A native model name would need a plugin call and is left out.

### Recovery key

128 random bits shown as about 26 base32 characters; `keys/recovery.json` wraps the account key (HKDF from WebCrypto). Offered
strongly at the first sync, not forced.

- Crockford's base32 (`0-9 A-Z` without I, L, O, U) in groups of four joined by dashes; on input, spaces, dashes and case are
  ignored, O reads as 0, I and L as 1. HKDF-SHA-256 (salt `benthic-recovery-v1`, info `account key wrap`), then AES-256-GCM.
- `keys/recovery.json`: `{ format: 1, kid, nonce, ct }`. `keys/account.json`: `{ format: 1, kid }`, the id of the account key
  (first 8 bytes of its SHA-256, in hex).
- `secret-box.js` gets a keyring: `open` picks the key by `block.kid`, `seal` always uses the account key, and no key is
  ever created when `keys/account.json` exists and the key is missing (`MISSING_DATA_KEY`). A joining device that has its
  own key keeps it in the keyring, opens its items and re-seals them with the account key before upload. Until the key
  arrives, sensitive items are neither uploaded nor overwritten and show as locked;
  the rest syncs. A destructive « Repartir sans les données chiffrées » for the case where every device and the recovery key
  are lost.
- Bug fixed on the way: Android must never replace an unreadable data key silently (exclude `data-key.bin` from backups
  or treat an unreadable key as missing).

#### The keys of several accounts on one device (task 2026-12-06-520, follow-up)

- The secure storage holds a keyring, not one key: the base64 of `{ v: 2, device, keys: { [kid]: base64 }, tied: { [kid]:
  accountId } }` (`accountId`: the repository key of the account). `persistAccountKey` adds the key and makes it the
  device key; the keys of other accounts stay, so taking account B's key never removes account A's, and back on A its key is
  found. A lone key tied to no account is still written as the 32 bytes older versions read. The native `dataKeyWrite`
  accepts up to 16 384 characters for this.
- Older devices: the single key reads as the device key; the first run after the update records it as the key of the account
  in `meta/sync.json` (the account it last synced with) before anything else.
- `readKeyState` records the account key of the signed-in account as tied to it. `createAccountKey` (an account without a
  key) uses the device key only when it is tied to no other account; otherwise a new key is made for this account, so that
  nothing sealed for another account opens with its key. Local items sealed under the other account's key are sealed again
  with the new key (`resealHeld`) only when the diver chose « Ajouter les données de cet appareil à mon compte ».
- `setAccountKid` with another account's key drops the adopted key that sealed for the previous account.

#### A new recovery key (task 2026-12-06-521, to-do #322)

« Gérer le compte » has a « Clé de secours » section between « Vos données » and « Supprimer le compte » (mock-ups
`compte-android-cle`, `compte-ios-cle`, `android-tablette-compte-cle-paysage`, `tablette-compte-cle`, `bureau-compte-cle`).

- The row shows only on a device that holds the account key (`heldAccountKey()`), and not while the encrypted data are
  locked (`accountSync.keyMissing`). It reads « Créer une nouvelle clé de secours » / « Si vous avez perdu l’ancienne » when
  the working copy holds `keys/recovery.json`, else « Créer une clé de secours » / « Pour ouvrir vos informations chiffrées
  sans autre appareil. ».
- With a key on the account, a confirmation first (`RecoveryKeyRenewDialog`; mock-ups `*-cle-confirmer*`): « Créer une
  nouvelle clé de secours ? », « Annuler » / « Créer la clé ». Without one, the key is made at once.
- `renewRecoveryKey` (`app/src/lib/recovery-key-renew.js`): fetch the keys (offline: nothing is made), make the key, commit
  `keys/recovery.json` and push it with `keysOnly` (nothing of the diver's data is read or sent). The key is shown
  (`RecoveryKeyShow`, once) only when the push succeeded. The old key stops working at that moment: the file it unwrapped is
  replaced.
- A push that reports an error: the server is asked first (`keyFileOnServer`: pull, no commit left to push, the file is the
  new one). When it holds the new file, the push did arrive: the key is shown as above. Otherwise the previous file is committed back (or the new one deleted when there was none), so whatever a later
  push sends ends on the file the server had; nothing is shown and a snackbar says the key was not made. The first-time offer
  (`RecoveryKeyOffer`) goes through the same path, so a key nobody saw never reaches the server.
- Limit: git history keeps the old `keys/recovery.json`. Benthic only ever reads the current file, but someone holding the
  old key and a copy of the repository could still unwrap the account key from history. Only a new account key (the
  start-over) removes that.

### Items nobody can open any more (« orphaned »)

Found on 23 November 2026 on a tablet that held the account key: its certifications and the profile's `enc` block were sealed
with the key of an older app install (`org.opendives.app`) that is lost for good (Android Keystore). Pairing cannot help: the
device already holds the account key, and no other device or recovery key has the old one.

- **Detection** (`findOrphans` in the engine, reported as `orphaned` by every `synced` run): a sealed item of `profile/diver.json`
  or `certifications/*` whose `enc.kid` is neither the account's nor any key this device holds, on a device that holds the
  account key. A device that does not hold the account key reports none (pairing can still open them).
- **Dialog** (`OrphanedDataDialog`, once per run of the app, after the join and before the recovery key offer, not when
  pull-only): « Données chiffrées illisibles » — « Des données chiffrées avec une ancienne clé ne peuvent plus être ouvertes. … »
  with « Plus tard » / « Effacer ».
- **« Effacer »** (`eraseOrphans`): the orphaned certifications are removed; the profile loses its unreadable `enc` block and keeps
  every clear field (a clear `dateOfBirth` is then sealed with the account key by `sealClear` before the next send); both go up
  as ordinary pending edits.
- **Documents.** Each run's clean-up removes `documents/*` that no certification references, on the device and, by the next send,
  on the server. It does nothing unless the device holds the account key and every certification opens (an unreadable card could
  reference any document), and it never removes a document still waiting to be sent. It is what deletes the card photos of the
  erased certifications.

## The diver's name (1 December 2026)

There is one name. With an account (signed in to the Benthic server, subscribed or not) it is **the account's name** (`users.name`,
`GET /v1/account` → `name`, `PATCH /v1/account { name }`, task 2026-12-01-465), stored in clear on the server like the e-mail. « Gérer
le compte », Mon profil (hero, Informations), the emergency sheet, the certification cards, the PDF header, the dive confirmations, the
account sheets, the Android avatar, the iPad sidebar's account row and the desktop sheet all read `diverName()` and every place that edits
the name calls `saveDiverName()` (`lib/diver-name.svelte.js`, rules in `lib/diver-name.js`).

- Loaded when the account is known (App.svelte, on sign-in and at start), when « Gérer le compte » opens, and when the push channel
  brings an `account` event (a rename on another device). The last answer is remembered in the device store (`bc.accountName`,
  `{ email, name }`) so that the name shows at start and offline. No name: the e-mail is shown (the sheets show the e-mail as a
  smaller second line only when there is a name).
- **Migration, once:** at the first answer of the server, an account without a name takes the profile's `fullName`; then (and whenever
  the account already has a name) `fullName` is removed from the sealed block of `profile/diver.json`, so the profile no longer keeps a
  name of its own. Nothing while the data key is missing; a failure is tried again at the next answer. Until it ran (offline at the first
  start), the profile's name is shown.
- **Without an account** (free or local mode) the name stays where it was: `fullName` in the sealed block of `profile/diver.json` on
  this device, edited in Mon profil › Informations. The storage format of the profile is unchanged (`profile.js` still reads and
  writes `fullName`); only the app stops writing it with an account.
- The name is not sealed any more with an account: it shows while the data key is missing (Profil, Informations) and the texts
  no longer say it is encrypted.

## Trips (6 December 2026, task 2026-12-06-523)

A Subsurface trip has no stable id (the core numbers trips again at every load) and no field for anything but its place and notes. Benthic keeps the rest of a trip (cover, region, country, type, centre, accommodation, arrival and departure, time zone, wildlife, favourite dive, rating, companions, certifications earned, rented gear, documents, local emergency numbers) in one file per trip, `trips/<id>.json`, on the `benthic` branch. `<id>` is a Benthic short id; `dives` lists the Benthic ids of the trip's dives. The logbook is never changed: **the Subsurface trip of a file is the one that holds its dives** (`assignFiles` in `app/src/lib/trips.js`).

Rules, all in `lib/trips.js` (pure) and applied by `lib/trip-store.js` `reconcile`:

- **Follow.** The file's `dives` becomes the list of its trip, so dives added to or removed from the trip (in Benthic or in Subsurface desktop) are followed at the next pass. A follow keeps `updatedAt`: two devices write the same bytes.
- **Split.** Two trips hold dives of one file: the file follows the part with the most of its listed dives; a tie goes to the older part. The other part has no file (its fields start empty).
- **Merge.** One trip holds the dives of several files: the file whose listed dives start first keeps (then `createdAt`, then id). Wildlife, companions and documents are combined into it; its cover stays (the other's only when it has none); the other files go and their own photos (`media/trip-<id>.json`) are moved into the keeper's. Documents keep their `sealId`, so they still open.
- **Clean-up.** A file whose dives are in no trip any more (the trip was ungrouped, or its dives deleted) is removed with its documents and photo references, as the equipment file of a deleted dive.
- **When.** The pass runs on the device's store only when the logbook on screen is the account's, read in full with every Benthic id (`trips.svelte.js` `canReconcile`), 12 s after the trips change (longer than an Undo offer, so an undone merge finds its files), 3 s after a load or a sync; never while the account data is read only. The screens match a trip to its file at once without writing.
- **Documents** use the store, the 10 MB limit and the sync of « Brevets et documents » (sealed `documents/<hash>.json`); the document clean-up of the sync (`dropUnreferencedDocuments`) counts the trips' documents as referenced. **Photos** are dive media of the id `trip:<id>` (Benthic+ only, like the dive photos).
- **Export.** The `.benthic` export holds `benthic/trips/<id>.json` with each document opened as `benthic/trips/documents/<id>-<n>.<ext>`; the import seals them again. The `.ssrf` export is unchanged.

## Species (22 December 2026, task 2026-12-22-653)

« Faune et flore » is Benthic+ only. The catalogue lives on the Benthic server (`GET /v1/species/search`, `GET /v1/species/offline-list`); the account keeps only what the diver logged, in two folders of the store, written by `app/src/lib/species-store.js` (the rules in `app/src/lib/species.js`):

- **`observations/<id>.json`**: `{ format: 1, id, diveId, speciesId, name, nameSource?, scientificName?, family?, habitats?, drawing?, photo?, ownPhoto?, notes?, createdAt, updatedAt }`. `nameSource` (task 2026-12-24-668) is `genus` or `family` when `name` is the common name of the species' genus or family (the species had none in the language it was added in; the screens tag it), absent for the species' own name. `diveId` is the dive's Benthic id (`diveKeyOf`, as the dive's media). `speciesId` is the catalogue id (`worms:<AphiaID>` or `gbif:<key>`), so names can be refreshed and translated, or `own:<id>` for a species the diver added. `photo` is the catalogue photo with its credit (author, licence, source), copied when the species is added; `ownPhoto` = `{ hash, diveId }`, one of the dive's media, for this observation only. It is set when the diver changes the observation's photo, or on the species' page before adding (task 2026-12-24-673: the observation is written once, with its notes and photo). The observation has no « Enregistrer »: each change of its notes or photo is a write of its file.
- **`species/<id>.json`**: a species the diver added (« Nouvelle espèce »): `{ format: 1, id, name, scientificName?, notes?, photo?, catalogueId?, drawing?, createdAt, updatedAt }`. `catalogueId` links it to the catalogue later. `drawing` is the key of the generic drawing shown when the species has no photo (`app/src/lib/species-drawings.js`): the one the diver chose in « Choisir un dessin » (task 2026-12-24-673), else the linked catalogue species' (task 665); its observations copy it. The field is optional and the format stays 1: an older file without it shows the leaf, as before, and an older app reads a newer file and ignores a key it does not know (`drawingKey`).
- **Counts** are dives, not observations; an observation whose dive left the logbook is ignored (not deleted).
- **Photos** of the catalogue are kept on the device (Cache Storage `bc-species`) when the species is added; they are not synced.
- **Read only and end of subscription**: as every Benthic+ file (writes refused while `meta/state.json` has `readOnlyFrom`).
- **Export**: the `.benthic` export copies both folders as they are (`benthic/observations/`, `benthic/species/`); « Remplacer » empties `observations/` (`LOGBOOK_DATA_FOLDERS`), and keeps the diver's own species.
- **Trips**: the free-text `wildlife` field gave way to the species of the trip's dives; « Modifier le voyage » moves its words into the trip's notes (« Faune observée : a, b, c », `wildlifeIntoNotes`) and the file drops the field when it is saved.

## Dive ids (23 November 2026)

Every dive carries a stable **Benthic id** in the logbook itself (extra data `Benthic id` of its first dive computer; architecture 11, « What goes in the dive's extra data »). The three kinds of file that named a dive by its **start time** now name it by this id:

| File | Before | Now |
| --- | --- | --- |
| `dive-equipment/<id>.json` | `diveKey: { start }` | `diveKey: { benthicId }` |
| `dive-validations/<id>.json` | `dives: [{ start, hash }]` | `dives: [{ benthicId, hash }]` |
| `media/<name>.json` | named by the start made safe, `diveId` = the start | `media/<benthic id>.json`, `diveId` = the id |

**One-time, deterministic move** (`app/src/lib/dive-id-migration.js`, the idea of `short-id-migration.js`). The mapping *start time -> Benthic id* comes from the logbook, which every device shares, so every device derives the same result without talking to the others; two dives that start in the same second go to the smaller id. The planner `planDiveIds` has no state and no clock, and a rewritten file keeps its `updatedAt` (it is the same record, not an edit), so two devices that both run it write the same bytes and git merges them without a conflict. Two callers:

- **the device's store**, once the logbook has every id (`onIdsComplete` in `lib/dive-id.js`, `inventory.migrateDiveIds`): rewritten files and the removed media names are tracked changes, sent at the next run like an edit (an inventory that is read only after a subscription ended is left alone);
- **the working copy of the `benthic` branch**, in every run (`diveIdPass` in `lib/account-sync.js`, commit `Benthic: dive ids`), before the clean-up pass: it also moves what an older device sends. The clean-up then merges what names the same dive (`dive-equipment` of a start and of an id for the same dive are one file after the move; media files already at the id are merged by hash).

A start time that matches **no dive with an id** (the dive is not loaded yet, has no id yet, or was deleted) is **kept as it is** and tried again at the next run; a screen reads a key either way (`recordKey`: `benthicId`, else `start`). Editing a dive's start time no longer re-keys anything once it has an id.

## Settings (30 November 2026)

Decided by Christian on 30 November 2026: **the settings belong to the account, not to the device.** This replaces the rule of
6 November 2026 (docs/ui-specification.md, « Settings, modelled on Subsurface »: « these settings belong to the device ») and the
three files planned for phase 2.

**What follows the account.** Every row of Settings on every device (units, date, time and coordinate formats, language, theme,
text size, paper size, logbook, equipment defaults, partial pressures, rebreather, decompression, profile display, tools'
conditions, flight wait, notifications), the planner's settings (rates, reserve, SAC, ppO₂, stops, gas switches, stress factor
and divers), the bailout defaults and the slate's last choices. The core's preferences are sent to the core when they arrive.

**What stays on each device**, by nature (lib/settings-sync.js `DEVICE_APP_KEYS`, `DEVICE_CORE_KEYS`, and the device-store keys
that are not settings): the remembered dive computers (`bc.diveComputers`, the core's `diveComputerList`), the hidden Bluetooth
devices, « Photos sur cet appareil » and « Vidéos sur cet appareil » (`mediaPhotos`, `mediaVideos`: this device's storage), the
network rule « Only on Wi-Fi or cable » (`bc.syncUnmeteredOnly`), the desktop's « Ouvrir au démarrage » and logbook files (kept
by the main process), window, column and pane sizes, sort orders and the other remembered choices (export format, blender mode,
statistics selection, profile layers), snoozes, the push token and the device's keys. Values the app derives or forces at each
start are not settings either: the core's `sacFactor` (stress factor × divers, both synced), `displayDefaultTankInfos`. The high
contrast follows the system and is not a setting.

**Storage.** One file of the account data, `settings/settings.json` (`SETTINGS_FOLDER` is in `SYNCED_PREFIXES`; nothing in it is
sensitive, so it is not sealed):

```json
{ "format": 1,
  "values": { "app.theme": "dark", "core.gfLow": 30, "core.unitSystem": "imperial" },
  "setAt":  { "app.theme": "2026-11-30T09:12:03.418Z", "core.gfLow": "2000-01-01T00:00:00.000Z",
              "core.unitSystem": "2026-11-30T09:15:40.002Z", "core.length": "2026-11-30T09:15:40.002Z" },
  "updatedAt": "2026-11-30T09:15:40.002Z" }
```

`app.<name>` is a key of `AppSettings` (`bc.appSettings`), `app.textSize` or `app.logbookName`; `core.<name>` a key of the core's preferences
(`bc.corePrefs`, `setPrefs`). A key is in `setAt` only once the diver changed it on some device: defaults are never written. A key
in `setAt` without a value was set back to its default (a core preference « forgotten », as `resetCorePrefs` and choosing Métrique
do for the five units): the other devices forget it too. `updatedAt` is the latest `setAt`, so the same content is the same bytes
on every device. Keys a newer version adds are kept by the merge and ignored by an older app.

**The logbook's name** (`app.logbookName`, device copy `bc.logbookName`) follows the account like the text size: a rename on one device shows on the others at their next sync, without a restart (`lib/settings.svelte.js`: the reactive `logbookName`, `getLogbookName`, `setLogbookName`; every reader goes through them, none reads `bc.logbookName` directly). A device that already held a name before this is migrated once with `MIGRATED_AT`, so the second device never overwrites the first. A local logbook without an account keeps its name on the device (the copy is never sent). The desktop's several logbooks keep their own file names in the main process (`lib/desktop-logbooks.svelte.js`); this key is the account logbook's label only.

The device keeps its copy where it was (`lib/device-store.js`), read at once at start and used offline, plus `bc.settingsSetAt`
(the time of each change, ISO with milliseconds). `lib/settings.svelte.js` dates each change in its setters (`setAppSetting`,
`setCorePrefs`, `setPpUnit`, `resetCorePrefs`, `resetAllSettings`; the text size in `text-size.svelte.js`): the keys whose value
changed get the time (`noteChanged`), and 0.5 s later `lib/settings-account.js` `pushSettings` writes the account copy as a tracked
change and tells the sync.

**Merge.** `reconcileSettings` (device ↔ the store's copy) and `mergeSettingsFile` (two copies, in `resolveFile` and in the join) use
one rule: key by key, the later `setAt` wins; a tie keeps the account's side (in a git merge, the server's: the copy that reached
the account first). The engine also merges a settings file it sends with what the working copy holds (a first sync starts from a
clone of the server), so a device never writes its copy over another's. A real edit on two devices (both sides changed the
same key since the merge base, to different values) is reported as a conflict and shows the notice « « Un réglage » a été modifié
sur deux appareils »; a first sync (no base), different keys or the same value never do.

**Applying.** `lib/account-sync.svelte.js` runs `syncSettingsCopy` before each run (the copy sent is current) and after a run
that received something, after the join, and after a key-file commit that received something. What the account holds that is
newer is applied by `applyIncomingSettings`: the app's settings, the text size, the core's preferences (`setPrefs`; a key set
back to its default gets the core's default, sent before the values that came in, and a unit forgotten by Métrique or
Impérial follows that system, which is sent last; `sacFactor` is derived again from the stress factor and divers), with the other
device's times, so nothing is counted as a change here and nothing is written back (no loop). The theme is applied at once
(`f7.setDarkMode`), the notifications are planned again (no permission is asked: on a device that has not granted it, the
reminders stay silent and Settings shows the refused banner), the screens read the core's preferences again. A language that
changed elsewhere takes effect at the next start (the texts are chosen at start; reloading under the diver's hands would be worse).

**Without Benthic+.** Free accounts, local mode and accounts without a subscription never run the account sync
(`allowed()`): the copy is written in the device's store and never sent, so the settings stay on the device. A subscription that
ended pulls only. A later subscription sends the copy with the first sync.

**First sync after this change (migration).** The first start of this version dates what the device already holds
(`migratedSetAt`): only what the diver changed counts: an app setting that differs from its default, a core preference the
device kept (it kept only what the diver changed; the values Benthic forces at start — `salinityEdit` and `includeUnusedTanks` on —
are left out when they equal Benthic's default), the text size when it is not Normale. They get `2000-01-01T00:00:00.000Z`
(`MIGRATED_AT`), earlier than any real change. So: the first device to sync uploads its values; a second device keeps the
account's value for every key both had (a tie goes to the account: it never overwrites the first), adds the keys only it had, and
adopts the rest; a new device, which changed nothing, uploads nothing. Any change made afterwards wins over the migrated values.
Settings are not data to recognise: a device with settings and no other data never gets the join screen (the engine leaves
`settings/` out of the « join needed » test), and the join merges the two copies with the same rule, uncounted on the summary.

**Limits.** A value equal to its default on an old device cannot be told from one the diver chose: it is not uploaded. Two edits
of one key on two devices are decided by the devices' clocks.

## Short ids (to-do #149)

Decided on 23 November 2026. Benthic's own ids (pieces, kits, reminders and their history entries, photos, what a dive used and its
pieces outside the inventory, certifications, validations, the device) are **10 characters of lowercase Crockford base32**
(`0123456789abcdefghjkmnpqrstvwxyz`, 50 random bits from `crypto.getRandomValues`, no prefix, e.g. `7k2m9q4x1d`):
`newId()` in `app/src/lib/short-id.js`, re-exported by `inventory.js`. Never touched: the logbook's git format (branch `main`); a dive's own id is the `Benthic id` of its extra data (« Dive ids »), made with the same generator.

**Kept as they are.** The data key's `kid` (derived from key material); the pairing request and answer ids (`keys/requests`, `keys/pairing`:
22 characters of base64url, ten minutes long, bound into the HKDF salt, the authenticated data and the 6-digit code, whose formula does not
change; an updated device must still be able to approve a request from a device that has not been updated, and the reverse); nonces and keys;
`documents/<hash>.json` (named by a hash); a validation's `token`; the Subsurface site uuids.

**Mapping of the old ids** (`shortFromUuid`): the first 50 bits of SHA-256(`benthic-id-v1|` + the UUID in lowercase), five bits per character
of the same alphabet. No state and no key: every device rewrites on its own and gets the same result, an offline device with edits on old ids
included. Test vectors: `123e4567-e89b-42d3-a456-426614174000` gives `zqzxj1nyds`; `00000000-0000-4000-8000-000000000000` gives `vxed0vf3ve`
(checked with Python's hashlib too). The device ids of the first sync build (22 characters of base64url) go through the same function
(`deriveId`). `resolveId(id)` accepts an old UUID anywhere an id is read and gives the new one: the router guard rewrites every address
(`/profile/gear/<uuid>/maintenance/note?item=<uuid>`), notification extras (maintenance and documents), the snooze tables of the device store, and
the profile's card lookups. No other id format exists in the data (every id came from `newId()`, a UUID v4).

**Collisions.** Two old ids with one new id are detected by the planner; the smaller old id keeps the first answer and the other takes the next
attempt of the same mapping (`benthic-id-v1|<uuid>|1`, `|2`…), so the devices still agree; the answer is recorded in `meta/id-map.json`
(`{ map: { <uuid>: <short> } }`) and the resolver reads it. (Decision: a counter instead of a fresh random id, because a random id would make two
devices diverge. A real collision on 50 bits is not expected; the mechanism is tested by forcing one.) A short id that already exists is not counted as
a collision: if it is what an old id maps to, it is that file's twin (the other device got there first) and the two files are merged.

**Sealed cards.** A sealed block is authenticated with its item's id, and `certifications/<id>.json` plus its photos (`documents/<hash>.json`) use the card's
id. Rewriting the id must not need the key, and two devices must write the same bytes, so the card is not opened: it gets `sealId` = its old id
(in clear, next to `id`), and every open or seal of the card and of its photos uses `sealId ?? id` (`sealIdOf`). The ciphertext is untouched; `sealId` stays for
the card's life. Trade-off: a server could move a card's block and its `sealId` to another card file; it could already copy any file, and all cards
share one key.

**Local store** (`short-id-migration.js`, `ensureShortIds`): run by `loadInventory` and at the start of each sync run. Once `meta/ids-v1.json`
exists, a look at the file names is enough (an old id can only come back as a name, e.g. a restored backup). One transaction
(`batchIfUnchanged`: it retries if a file changed meanwhile) renames the files, rewrites `id` and every reference (`gearIds`, `*GearId`, `kitId`,
`gearId`, `photoId`, `invoicePhotoId`, history and ad hoc piece ids), adds `sealId` to cards, writes the marker (with the full old-to-new map), the
backup, and puts every rewritten path, and the old names (as removals), in `meta/pending.json`, next to the pending edits already there. Dates are not
touched, so the files are the same bytes as another device's. No key is needed. **Rollback:** `meta/backup-short-ids.json` holds the text of every
file as it was (except `gear-photos/`, which only changes `id`); to go back, write those files, delete the short-named ones, delete `meta/ids-v1.json`
and the backup (or use the map in the marker, which is a bijection), and publish the old build. On the server the git history of the `benthic` branch
holds the old tree (`git revert` of the « Short ids » commit).

**The branch** (`shortIdPass` in `account-sync.js`): a commit « Short ids » renames the files of the working copy that carry a UUID and rewrites the references,
at each run before the local edits are written and after each pull (looking inside the short-named files too after a pull that changed something). Two
devices doing it at the same time produce the same tree, so git merges the two commits without a conflict. A file that an updated device finds with an old
name later (a device that has not updated the app pushed it, or an edit made offline on an old id) is mapped by the next run; when its new name is taken, the two
are merged (a reminder with `mergeMaintenance`, so its history entries are joined by their mapped ids; the other files by the later `updatedAt`). The old build
keeps working: it does not read short ids as UUIDs anywhere and shows the migrated files as extra files until it is updated. Not done during a pull-only run
(subscription ended) nor on a first sync (the join comes first).

**Known limit.** A piece deleted offline by a device that still runs the old build, while another device migrates before it syncs, comes back (git sees the
other device's rename as a new file that the deletion never met). Nothing is lost; deleting it again, now on short ids, is final.

**The device id** (`deviceId`, `ownDeviceId`, `ownLegacyDeviceId` in `account-pairing.js`): one source of truth, `meta/device.json` `id`. An existing id is replaced by
`deriveId(old id)` and the old one stays in `legacyId` until the next `touchDeviceRecord`, which writes `keys/devices/<new>.json` and deletes
`keys/devices/<old>.json` in the same commit. Whatever registered the old id elsewhere (the server's `push_tokens.device_id`) registers the new one and removes
the old (`ownLegacyDeviceId`).

## Server and native changes

- Server: nothing required for v1 (pushing a `benthic` branch already works; Forgejo refuses non-fast-forward pushes).
  Recommended: a smoke-test check of that refusal; repository and push size limits that fit encrypted photos and PDFs;
  later signed upload/download URLs for object storage.
- Core/plugin (libgit2, allowed by AGENTS.md): `bgitWrite(dir, files[{path, text|null}])`; `bgitRead`, `bgitDiff`,
  `bgitFiles` exposing `bgit_history_read/diff/files` for a bgit folder; wired in JNI + Kotlin, Swift, `host.cpp` +
  `bridge.cjs` allow-list, `desktop.js`, `core-api.js`. Everything else is JavaScript.

## Implementation order

1. Bring in the #136 code left unmerged on the Copilot branch `account-data-sync` (commit `aa49d062`; written before the
   rename: `odgit`, `opendives.json`, `odDesktop`, `od:fs` must become `bgit`, `benthic.json`, `benthicDesktop`, `bc:`):
   `account-data-merge.js`, tracked file-store (`applyTracked`, `snapshotPending`, `acknowledgePending`,
   `applySyncedIfUnchanged`…), `MISSING_DATA_KEY`, `dateOfBirth`/`fullName` sealed; drop its desktop `fs.accountGit*`
   IPC. Fix the Android data-key backup. Rename `media/` → `gear-photos/`.
2. The four native bgit calls, on every platform, with `tests/run-bgit-test.sh` cases on the `benthic` branch.
3. The engine and the clean-up pass (`account-sync.js`), tested with two fake devices over real git.
4. The join step and matching (`account-join.js`).
5. Keyring, pairing by approval and recovery key (`account-keys.js`, `account-pairing.js`, `secret-box.js`).
6. Triggers, status and screens (pairing, recovery key, join summary, locked items, the conflict notice) — the screens
   from Claude Conception's mock-ups (to-do in `docs/TODOS.md`).
7. Two-device integration test against the dev server; then a check on the real tablet and phone.
8. Phase 2: diver settings (done on 30 November 2026, « Settings »); later object storage for documents.

## Screens (step 6, inbox task 2026-11-23-338)

Built on 23 November 2026 as components driven only by props and callbacks. They import neither the engine nor the key
modules, and nothing in the app reaches them yet: the wiring step opens them. Every screen is Benthic+ only. All are basic
dialogs (`Md3Dialog.svelte`: Material 3 on Android, the system's corners on iOS) with no ✕, except the two camera screens.
Texts are under `accountSync.*` in `fr.json` and `en.json`. The pure rules (recovery key groups, countdown, the lines of « Équipement réuni »)
are in `app/src/lib/account-sync-screens.js`, tested by `tests/app/account-sync-screens.test.mjs`.

| Component (`app/src/components/`) | Item | Props | Callbacks |
|---|---|---|---|
| `EncryptedDataStep` | 1, 2 (task 466) | `page`, `own` (this device: phone, tablet, iphone, ipad, computer), `others` (the other devices' kinds, most recent first), `code`, `expiresAt`, `busy`, `wide` | `onask`, `onrecoverykey`, `onnodevice`, `onlater` (after its confirmation), `oncancel`, `oncontinue`, `onsearch`, `onerase` |
| `PairRequestDialog` | 7 (#183) | `kind` (`'declined'` (`by`), `'expired'`, `'failed'`: what happened), `by` | `oncancel` (« Fermer », Back, scrim), `onagain` (« Nouvelle demande »), `onlost` (« Je n’ai plus aucun de ces appareils », the expired kind) |
| `PairConfirmDialog` | 8 (#183, reworded by task 467) | `deviceName` (read back as a kind: « Votre iPad demande vos informations chiffrées »; an unknown name in quotes), `code` (in tiles), `busy` | `onconfirm` (« Autoriser »: only now is anything committed), `onrefuse` (« Refuser »), `onmismatch` (« Les codes sont différents », in red), `onlater` (Back, scrim). iOS: an alert with stacked buttons; elsewhere an M3 dialog |
| `PairMismatchDialog` | 349.8 | `deviceName` | `onclose` (« OK ») |
| `OrphanedDataDialog` | — | `busy` | `onerase` (« Effacer »), `onlater` (« Plus tard », Back, scrim) |
| `PairedDialog` | 4 | none | `onclose` |
| `RecoveryKeyOffer` | 9 | `busy` | `oncreate`, `onlater` |
| `RecoveryKeyShow` | 10 | `recoveryKey` (the 26 characters, any grouping) | `oncopy(text)` (the key in groups of four), `ondone`; Back and the scrim do nothing: the key is never shown again |
| `EncryptedDataStep`, page `key` | 3 (task 467; was the `RecoveryKeyEnter` dialog) | `keyError` (`''` or `'wrong'`, after a refusal), `busy` | `onkey(key)` (26 upper-case characters, separators removed), `onkeyback` (« Retour », the step's first page) |
| `JoinedDialog` | 11 (task 534; the summary `JoinSummaryDialog` is gone) | `lines` (`joinedReport`) | `onclose` (« OK ») |
| `LockedDataCard` | 5 (task 467) | none | `onpair` (« Les ouvrir sur cet iPhone »; default: the action in `locked-data.svelte.js`) |
| `StartOverDialog` | 6 | `busy` | `onstartover`, `oncancel` |

Not components:

- The two camera screens of the QR pairing (`lib/pair-scan.js`) are gone. The native scanner keeps its `mode: 'text'` (Kotlin `QrScanActivity`, Swift `QrScanController`), unused and harmless.
- `lib/two-device-notice.js`: `showTwoDeviceNotice(name)` (item 12), the app's snackbar with « OK ». It uses two new options of
  `showSnackbar`: `placement: 'center'` (560 dp, centred at the bottom on a tablet and the desktop) and `long` (three lines).
  Above the FAB on the phone as for every snackbar.
- `lib/locked-data.svelte.js`: `accountLock` `{ locked, onpair }`, off by default.
  `locked` turns on the item 5 look (reworded by task 467): the subtitles of « Fiche d’urgence », « Brevets et documents » and
  « Informations » read a lock and « Chiffré » (`LockedLine`; phone page and the wide left pane), the amber `LockedDataCard` comes
  first on the phone page and replaces the Informations pane and the Brevets pane on a wide screen, and the Brevets « + » and the Informations
  pencil are hidden. `locked` also shows the account sheet's row « Ouvrir vos informations chiffrées » (lock icon, « À approuver sur un autre de vos appareils » in the pending colour, task 534; Android, iPhone and desktop sheets), which calls `onpair` (the encrypted-data step).

### Wiring (done on 23 November 2026)

`components/AccountSyncHost.svelte`, mounted once in `App.svelte` (`isRelease` only), picks the screen due from the sync state, one at a
time and in this order: another account (`AccountOtherDataDialog`, tasks 2026-12-06-520 and 2026-12-10-569: « Garder seulement les données de mon compte » =
`takeAccountData`, « Ajouter les données de cet appareil à mon compte » = `forgetLastAccount`, « Fermer » leaves « Synchronisation en pause » on the account sheets),
the missing key (nothing: the encrypted-data step opens only at the first launch and from the locked card or Compte),
« Équipement réuni » after the sync joined by itself (`JoinedDialog`, from `accountSync.joined`, before any other question; task
2026-12-07-534 removed the summary, `bc.joinAsked`, `joinWaiting`, `openJoin` and the « En attente » line of the account sheets
and the iPad sidebar), the recovery key offer (`RecoveryKeyOffer`, at the first successful sync, asked again after a week
when postponed). It also sets the flags of `locked-data.svelte.js` (`locked` from `accountSync.keyMissing`), looks for access requests (`watchRequests`, only when the device holds the key, is
signed in and is not pull-only) and writes the device's record (`touchDevice`) and shows the « modifié sur deux appareils » notice from `accountSync.conflicts`.
`lib/account-sync-flows.svelte.js` is what each button does: the pairing codes and files, adopting the key (`adoptAccountKey`, then
`resealFiles` into the store as pending writes, then `persistAccountKey`, in that order, so that nothing is lost if the app stops between),
the recovery key, the start-over, « Équipement réuni ». Dialogs own no route: nothing here touches the router.

The engine (`lib/account-sync.js`) handles the keys of the working copy: at the first push to a branch without `keys/account.json` it writes
the kid of the device's own key (a new key only when the device never had one; a key the device had and lost is never replaced); on each
run and each pull it reads `keys/account.json` into the box (`setAccountKid`) and reports `keyMissing`; a sealed file under another key than
the account's is withheld (`locked`); the pairing files past their time are deleted by the clean-up. `keys/` is not in `SYNCED_PREFIXES`:
those files never enter the local store, and the engine's `readKeys`, `commitKeyFiles` and `paths` are the only doors to them.
On a conflict, a key file takes the server's side (two devices that both made a first key: the first push wins, the other device is
then missing the key and pairs).

The scanner has a text mode (`mode: 'text'`, Kotlin `QrScanActivity`, Swift `QrScanController`): the first code ends the scan, whatever it holds.

### Not covered by the mock-ups (the task asks to list it)

The mock-ups of the block « Synchronisation du compte (Benthic+) » are not in `docs/mockups/` of the repository, so the screens
were built from the task's text and the app's existing dialogs, and have not been compared with the drawings. To check
against them: the texts the task does not give (the help lines under the QR codes, the dialog bodies, the field's hints and
errors, the scanner hints, the account sheet row's second line), the buttons of the pairing dialogs, and the segmented
button's default. Questions the mock-ups do not answer:

- Join summary: should « Même pièce » or « Deux pièces » be preselected for an ambiguous match? Answered on 7 December 2026
  (task 534): there is no summary any more, and an ambiguous match stays two pieces (a wrong split only duplicates).
- A pairing code that expired: built as « Le code a expiré » with « Nouveau code »; the key rotation (new K, new file) is the engine's.
- Wrong recovery key, and a code the new device cannot read or that expired: built as a line under the field for the key;
  for pairing, no screen yet (a snackbar would do).
- The « Fiche d’urgence » page itself (`/profile/emergency`) when locked: only its entry row is changed; the page should
  not open, or should show `LockedDataCard`.
- Device name on `PairConfirmDialog`: where it comes from (the new device announces it in the request) is not specified.
- Item 12: several items changed by one sync show one notice at a time (the snackbar replaces the previous one).
- The iPhone and iPad portrait boards are not drawn: the same dialogs are used (checked on the iPhone look).
- Not in the plan: what the paired device does with a pairing request it did not start, an expired request, or two requests (built: a request is
  only read from a scan; an expired file is deleted by the next sync).
- Not in the plan: the recovery key's visibility to screen capture (Android `FLAG_SECURE`) while `RecoveryKeyShow` is open.
