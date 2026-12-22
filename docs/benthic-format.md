# The `.benthic` file format

Format version **1**. For developers who want to read, check or write a Benthic archive. English only.

A `.benthic` file is Benthic's full copy of a diver's data: the dive log in Subsurface's own file format, plus the things only Benthic keeps (equipment, kits, maintenance, what each dive used, the diver profile, certifications, settings), as plain JSON. Every other file format in Benthic is a one-way export; this is the one the app can read back (« Importer un carnet »).

This document was written from the code, not from memory. Where it says what Benthic does, the source is named so that you can check it:

| Part | Source |
|---|---|
| The archive's contents and the manifest | `app/src/lib/full-export.js` |
| The ZIP bytes | `app/src/lib/zip-stream.js` (writer), `app/src/lib/zip-read.js` (reader) |
| What the import reads and checks | `app/src/lib/benthic-import.js` |
| The file name | `app/src/lib/logbook-name.js` |
| The files of the equipment | `app/src/lib/inventory.js`, `app/src/lib/gear-fields.js`, `app/src/lib/maintenance.js` |
| The profile and the certifications | `app/src/lib/profile.js` |

The JSON Schemas of the files are in [`benthic-format.schema.json`](benthic-format.schema.json) (JSON Schema draft-07, one definition per file; every definition is open to extra properties).

## 1. What the file is

A `.benthic` file is a **ZIP archive** with its own extension. Nothing is added to the ZIP format: any ZIP tool opens it after the extension is changed (or without changing it, with tools that do not check it).

- **Extension:** `.benthic`. The import accepts it in any letter case. A file handed over under another name (renamed, or copied by another app) is also recognised by its contents: it is a ZIP that starts with a local file header (`PK\x03\x04`) and holds `manifest.json` at its root.
- **MIME type:** `application/vnd.benthic+zip` (`BENTHIC_MIME`). The share sheet is given `application/zip`.
- **Name:** `<logbook name>.benthic`, where the logbook name is reduced to a slug: a trailing `.ssrf` is dropped, accents are removed, letters are lowercased, every run of characters other than `a-z` and `0-9` becomes one `-`, and `-` at either end is removed. « Carnet de Roger » gives `carnet-de-roger.benthic`. A name with nothing left gives `benthic.benthic`. The date is not in the name. A reader must not depend on the name.

## 2. Layout of the archive

```
manifest.json                         always
README.txt                            always
logbook/logbook.ssrf                  when the logbook shown has at least one dive
benthic/gear/<id>.json                one per piece of equipment
benthic/kits/<id>.json
benthic/maintenance/<id>.json
benthic/dive-equipment/<id>.json
benthic/gear-photos/<id>.<ext>        photos of pieces and of invoices
benthic/profile/diver.json            when the device has a profile
benthic/certifications/<id>.json      certification cards and other documents
benthic/certifications/photos/<file>  their photos, scans and PDFs
benthic/settings.json                 always
benthic/<folder>/<file>.json          any other folder of the Benthic data (see 2.2)
benthic/sealed/<path>.json            items the device could not open, in a logbook document only (see 2.2)
dive-media/<name>                     originals of the dives' photos and videos (see 2.3)
```

Paths use `/`, are UTF-8, and have no leading slash. The archive has no entries for folders.

### 2.1 What each part is

| Path | Content | Optional? |
|---|---|---|
| `manifest.json` | The list of every other file with size and SHA-256, and facts about the export (section 4). | No. It is written **last**: read the central directory, not the first entry. |
| `README.txt` | A short text for a person who opens the archive with a ZIP tool: what the folders are, that the archive is not encrypted, and where this specification is. Free text; not meant to be parsed. | Always written; a reader may ignore it. It is listed in the manifest. |
| `logbook/logbook.ssrf` | The dive log in Subsurface's XML format (`<divelog program="subsurface" ...>`), written by the core's own export (the dives of the logbook shown, not anonymised). It is exactly what Subsurface opens. Dives carry Benthic's identifier in the extra data `Benthic id` (see 5.4). | Absent when the logbook has no dive. The manifest then does not list it. |
| `benthic/...` | What the Subsurface format cannot hold. One JSON file per item (section 5). | Each folder is present only when it has files. `benthic/settings.json` is always there. |
| `benthic/gear-photos/` | The photos of pieces and invoices as real image files. | Present only when a photo exists. |
| `dive-media/` | The original photos and videos of the dives, byte for byte. | Only when the diver asked to include them, and only for files the app could read (2.3). |

### 2.2 Other folders of the Benthic data

Every file of the app's store is exported as `benthic/<path>`, with the exception of the folders `meta/` (the device's own state, keys and bookkeeping: never exported), `documents/`, `profile/`, `certifications/`, `gear-photos/` (each written in its own form above) and `media/` (the references of dive media: exported as `benthic/media/<dive id>.json` when the photos and videos are included, see 2.3). The rest is copied **as stored, unknown fields included**. At the time of writing that means these folders, whenever the diver has files in them:

| Folder | File |
|---|---|
| `benthic/cylinder-types/<id>.json` | `{ format, id, name, ml, mbar, createdAt, updatedAt }`: a cylinder type the diver added; `ml` is the water volume in millilitres, `mbar` the working pressure in millibars (0 when unknown). |
| `benthic/weight-types/<id>.json` | `{ id, name, grams, createdAt, updatedAt }`: a weight type; `grams` is an integer. |
| `benthic/dive-validations/<id>.json` | The signatures and QR confirmations of dives: `{ format, id, method: 'signature'\|'qr', status: 'confirmed'\|'pending', signer: { name, role, instructorNumber }, signature (a PNG data URL, '' for QR), at, dives: [{ benthicId \| start, hash }], createdAt, updatedAt, ... }`. |
| `benthic/dismissed-suits/`, `benthic/dismissed-computers/` | Bookkeeping files that remember what the diver deleted so that it is not offered again. |
| `benthic/settings/settings.json` | The settings that follow a Benthic+ account (not the same file as `benthic/settings.json`). |

A logbook saved by Benthic Desktop (docs/architecture.md, section 10) has no `benthic/settings.json`, and may hold `benthic/sealed/profile/`, `benthic/sealed/certifications/` and `benthic/sealed/documents/`: the files this device could not open (sealed with the key of another one), as stored, so that nothing is lost. Only the device that has the key can read them; an import leaves them out.

A reader must treat any `benthic/**/*.json` it does not know as opaque. The app may add folders without raising the format version (see 4).

### 2.3 Photos and videos (`dive-media/`)

When the diver chooses to include them, each original is stored under `dive-media/<name>`. The name is the original's name with `\ / : * ? " < > |` and control characters replaced by `_`, and a leading `.` replaced by `_`. Photos and videos are stored uncompressed. With them, the list of each dive's photos and videos is exported as stored (`benthic/media/<dive id>.json`, the app's references by SHA-256), so that an import attaches them to their dives again. An archive written before 11 December 2026 has no such list.

A file the app cannot read on the device (or that is only on the server and was not downloaded) is not written; it is recorded in the manifest's `skipped` list (section 4).

## 3. The ZIP itself

What `zip-stream.js` writes, so that you can read it with any tool and know what a strict reader will see:

- Entries are written in this order: `logbook/logbook.ssrf`, `README.txt`, the `benthic/` files sorted by path, `dive-media/` files, then `manifest.json` last.
- **Compression:** method 8 (raw DEFLATE) for the logbook, `README.txt`, every `.json` file and the manifest; method 0 (stored) for photos, PDFs and `dive-media/`. If the platform has no compression, those entries are stored too. A reader must accept both methods for every entry. The logbook may be compressed by the core before it reaches the writer; it is then copied as is, and the CRC-32 and SHA-256 in the archive are those of the uncompressed bytes.
- **Streaming layout:** every entry uses a data descriptor (general-purpose flag bit 3, with the descriptor's signature `PK\x07\x08`) and UTF-8 names (flag bit 11); the flags are `0x0808`. The CRC-32 and sizes in the **local** header are **zero**; the true values are in the data descriptor after the data and in the central directory. A reader that streams the local headers alone cannot size the entries: read the central directory at the end of the file, as every ordinary unzip tool does.
- **ZIP64** is used for an entry of 4 GiB or more, an offset past 4 GiB, or 65,535 entries and over, as the specification says. Below that it is plain ZIP.
- **Time stamps** (MS-DOS fields) are the time of the export, in the **device's local time**, the same for every entry; they carry no time zone. Use `exportedAt` in the manifest for the real instant.
- No encryption, no archive comment, no extra fields other than ZIP64.

## 4. `manifest.json`

The manifest is JSON (section 6 for the encoding). It lists every file of the archive **except itself**.

```json
{
  "app": "Benthic",
  "appVersion": "0.3.0",
  "containsSensitive": true,
  "counts": { "sites": 5 },
  "dives": 12,
  "exportedAt": "2026-12-06T15:00:00.000Z",
  "files": [
    { "path": "README.txt", "sha256": "…64 hex digits…", "size": 768 }
  ],
  "format": 1,
  "sensitiveInClear": true,
  "skipped": [],
  "withMedia": true
}
```

| Field | Type | Meaning |
|---|---|---|
| `format` | integer | The archive format version (`EXPORT_FORMAT`). **1** today. See below. |
| `app` | string | Always `"Benthic"`. The import refuses a manifest where it is anything else. |
| `appVersion` | string | The Benthic version that wrote the file (`MAJOR.MINOR.PATCH`, possibly with a pre-release). Informational. |
| `exportedAt` | string | The instant of the export, ISO 8601 in UTC with milliseconds (`2026-12-06T15:00:00.000Z`). |
| `scope` | string, optional | `"dive"`: one dive shared from its page (« Partager › Fichier »). The logbook holds that dive and its site; `benthic/` holds only what the dive used (its equipment record, those pieces, its kit and the kit's pieces, their photos) and the list of its photos and videos (`benthic/media/<dive>.json`), whose files are in `dive-media/` (originals and thumbnails, named by their SHA-256); no profile, certification, trip or settings. Benthic ADDS such a file to the open logbook (the dive through its usual dive import, the records only where none of that path exists); it never replaces the logbook with it. Absent in a full export. |
| `withMedia` | boolean | The diver asked for the photos and videos. It does not say that any is in the file: look at `dive-media/` and `skipped`. |
| `containsSensitive` | boolean | `true` when the archive holds the profile or any certification or document (even if their fields are empty). Those are written in clear (section 8). |
| `sensitiveInClear` | boolean | Always the same value as `containsSensitive`. The import treats the file as sensitive when either is `true`. |
| `dives` | integer | The number of dives of the logbook shown when it was exported. Not checked against the `.ssrf`. |
| `counts` | object, optional | `counts.sites` (integer): the number of dive sites of the logbook. Written only when the file has a logbook. |
| `files` | array | One object per file: `path` (string, as in the archive), `size` (integer, **uncompressed** bytes), `sha256` (64 lowercase hexadecimal digits of the **uncompressed** bytes). Sorted by path (the app's own locale comparison: do not rely on the order). |
| `skipped` | array | Photos and videos that were asked for and not written: `{ "path": "dive-media/<name>", "reason": "unreadable" \| "not-downloaded" }`. Empty when none. |

### 4.1 How a reader should check a file

1. Open the ZIP through its central directory. If it cannot be read, or it ends early, the file is cut or is not a ZIP.
2. Read `manifest.json`. It must be JSON, with `app` equal to `"Benthic"` and `files` an array in which every entry has a string `path`, a string `sha256` and a finite number `size`. Anything else is not a Benthic archive.
3. Check `format` (below).
4. For **every** entry of `files`: the entry must exist; decompress it; its length must equal `size`; its SHA-256 must equal `sha256`. Benthic checks all of them (so that it can say how many differ) and refuses the file as a whole, with nothing imported, if any is missing, cut or different.
5. Files in the archive that the manifest does not list are not covered by it. Benthic's import does not read them, with one exception: a certification's photo is read from the archive at the path its JSON gives, which the manifest lists in a normal export.
6. A path containing `..` must be ignored.

### 4.2 `format` (the archive version)

`EXPORT_FORMAT` in `full-export.js` is **1**. Its comment in the code is: « raised when its layout changes in a way a reader must know ». The code defines no other rule, and the version has never been raised. Do not confuse it with the `format` field inside most JSON files (also 1): that is each file's own version, and the import ignores it.

What Benthic's import does with the value:

| `manifest.format` | Import |
|---|---|
| a number greater than 1 | Refused as « written by a newer version » (`TOO_NEW`) before anything else is read. |
| 1 | Read. |
| a number below 1, absent, or not a number | **Read as if it were 1**: the import's test is only « greater than the version it supports ». |

The import does not look at `appVersion`.

> Not decided yet (to be confirmed by the project owner): the rule for what raises `format`. The reading above (anything a version-1 reader cannot be expected to ignore raises it; new optional fields and new `benthic/` folders do not, because readers ignore what they do not know) matches how the code behaves today, but no document or comment states it.

## 5. The JSON files of `benthic/`

All of them are open objects: write any field you need, read only what you know, **keep unknown fields when you rewrite a file** (Benthic does). The schemas are in `benthic-format.schema.json`.

### 5.1 Common rules

- **Identifiers:** a short id is 10 characters of lowercase Crockford base32 (`0123456789abcdefghjkmnpqrstvwxyz`: no `i`, `l`, `o`, `u`), for example `7k2m9q4x1d`. Files made before 23 November 2026 may still hold UUIDs. The file name is the item's `id` (`benthic/gear/7s3ht0bbbr.json` holds `"id": "7s3ht0bbbr"`). Links between files are by id, as listed per file below.
- **Instants** (`createdAt`, `updatedAt`): ISO 8601 in UTC, whole seconds, `Z` suffix (`2026-12-06T15:00:00Z`). **Days** (`purchasedOn`, `doneOn`, `issuedOn`, …): `YYYY-MM-DD`, with no time zone. An absent day is an absent field, or an empty string in the profile and the certifications.
- **Units:** the Benthic data files store **no unit conversion**: texts are what the diver typed. The numbers that have a unit say it in section 5; the dive log (`.ssrf`) follows Subsurface's own units.

### 5.2 `benthic/gear/<id>.json` — a piece of equipment

| Field | Type | Meaning |
|---|---|---|
| `format` | integer | 1 |
| `id` | string | The piece's id. |
| `type` | string | One of: `computer`, `regulator`, `suit`, `undersuit`, `heatedUndersuit`, `hood`, `cylinder`, `rebreather`, `o2Cells`, `bcd`, `light`, `weights`, `ankleWeights`, `mask`, `fins`, `wetGloves`, `dryGloves`, `heatedGloves`, `heatedSocks`, `scooter`, `camera`, `dsmb`, `floatBuoy`, `knife`, `diveKnife`, `compass`, `boots`, `slate`, `snorkel`, `speargun`, `transmitter`, `other`. (`bcd` is the buoyancy compensator; `knife` was the line cutter; `diveKnife` is the knife.) |
| `name` | string | The name shown. |
| `brand`, `model`, `serial`, `note` | string, optional | Absent when empty. |
| `purchasedOn` | day, optional | |
| `createdAt`, `updatedAt` | instant | |
| `retired` | boolean | `true` when the piece was retired; `retiredOn` (day) and `retiredReason` (`sold`, `lost`, `worn`, `other`) then say when and why. |
| `details` | object of strings, optional | The fields of the type that have no field of their own. Every value is text: a choice (`din`, `piston`, …), `yes` for a switch, a day for a date, digits for a number, or free text. The keys by type are in `app/src/lib/gear-fields.js` (for example `regulator`: `serialSecond`, `regulatorType` `diaphragm`\|`piston`, `connection` `din`\|`yoke`, `secondStages`, `nitrox`, `coldWater`; `cylinder`: `cylinderType`, `material`, `valve`, `o2Clean`, `lastInspection`, `lastHydro`). A free-text field such as `thickness` carries the diver's own unit. |
| `photoId` | string, optional | The id of a file of `benthic/gear-photos/` (the file is `<photoId>.<ext>`). |
| `tags` | array of strings, optional | |
| `computerModel`, `computerSerial` | string, optional | A dive computer's name and serial in the logbook, which ties the piece to its dives. `firmware` and `firmwareReadAt` (instant) record what its last download read. |
| `suitNames` | array of strings, optional | The suit texts of the dives that stand for this piece. |

### 5.3 `benthic/kits/<id>.json`, `benthic/maintenance/<id>.json`

**Kit:** `{ format, id, name, gearIds: [gear id…], createdAt, updatedAt }`. A retired piece can stay in `gearIds`.

**Maintenance** (a reminder and its history, for one piece): `gearId` (the gear's id), `task` (`service`, `inspection`, `hydrostatic`, `o2Cells`, `seals`, `custom`; `battery` and `travelCheck` still occur in older files), `label` (the name of a `custom` task), `intervalMonths` and `intervalDives` (integers, or `null` for no such criterion), `startOn` (day the rule was set), `lastDoneOn` (day of the latest entry in `history`), `notifyDays` (14, 30, 60, or `null` to follow the app's default), `dueOn` and `dueFrom` (days; a due date taken from the piece's own dates), `warnInDive` (boolean), and `history`: an array of `{ id, kind: 'service'|'inspection'|'adjustment'|'other', doneOn (day), doneBy?, cost? (a number: the amount as typed, no currency recorded), notes?, invoicePhotoId? (a gear-photos id) }`, newest first.

### 5.4 `benthic/dive-equipment/<id>.json` — what one dive used

`{ format, id, diveKey, suitGearId, undersuitGearIds, undersuitGearId, gearIds, adhoc, kitId, createdAt, updatedAt }`.

- `diveKey` says which dive. `{ "benthicId": "<id>" }` is the dive's Benthic id, the extra data `Benthic id` of the dive in `logbook/logbook.ssrf`. A record that has not yet been moved to ids has `{ "start": "<start time>" }` instead (the dive's start time to the second, as text). A reader must accept both.
- `suitGearId`: a gear id, or `""`. `undersuitGearIds`: the undergarments in order; `undersuitGearId` repeats the first (older versions of Benthic read only that one). When both are there and disagree, the single field is the newer edit.
- `gearIds`: the pieces of « other equipment »; `adhoc`: `[{ id, name }]` pieces named for this dive only; `kitId`: the kit last applied, or `""`.

### 5.5 `benthic/gear-photos/<id>.<ext>`

The image itself (not JSON). The extension is chosen from the stored type: `jpg`, `png`, `webp`, or `bin` when the type was not recognised. The `<id>` is the `photoId` or `invoicePhotoId` that points here.

### 5.6 `benthic/profile/diver.json` — the diver (sensitive, in clear)

```json
{
  "format": 1,
  "updatedAt": "2026-12-06T15:00:00Z",
  "fullName": "Roger Test",
  "dateOfBirth": "1980-05-17",
  "emergencyContact": { "name": "Alex Martin", "relation": "Sister", "phone": { "country": "CA", "number": "5145551234" } },
  "bloodGroup": "O+",
  "healthConsent": { "consent": true, "at": "2026-11-01T00:00:00Z" }
}
```

`fullName`, `dateOfBirth` (day) and `bloodGroup` are written only when set. `emergencyContact` is always there, with empty strings when unset; `phone.country` is a two-letter country code and `phone.number` the national digits only. `bloodGroup` is `O−`, `O+`, `A−`, `A+`, `B−`, `B+`, `AB−`, `AB+` (the minus sign is U+2212, not a hyphen) or `unknown`. `healthConsent` is the consent to health information the diver recorded in the app: `consent` is a boolean, `at` an instant or `""`. The file exists only when the device has a profile.

### 5.7 `benthic/certifications/<id>.json` and its photos (sensitive, in clear)

One file per card or document. `kind` is `certification` (a card), `insurance`, `medical` or `other`; a file with no `kind` is a card. The fields (all strings unless noted; `""` when unset) are `agency` (an agency id such as `padi`, `ssi`, or `other`), `agencyName` (when the agency is `other`), `level`, `number`, `issuedOn` (day), `instructor`, `instructorNumber`, `instructorCert` (boolean: the card is an instructor's), `title` (other documents), `expiresOn` (day), `notifyDays` (14, 30 or 60: how long before the expiry the app notifies), `insurer`, `plan`, `policyNumber`, `emergencyPhone`, `startsOn` (day), `doctor`, `notes`, `updatedAt`.

`documents` lists the images or PDFs: `{ side: 'front'|'back'|'page', page?: integer, mime, size, file }`, where `file` is a path **relative to `benthic/`**, for example `certifications/photos/rmqy21px4v-front.jpg`, and `size` the file's bytes. The photo files are named `<id>-<side>.<ext>`, or `<id>-<side>-<page>.<ext>` for the pages of a document (`-page-2.jpg`); `<ext>` is `pdf` for `application/pdf` and `jpg` otherwise.

### 5.8 `benthic/settings.json`

`{ format: 1, app: {…}, logbook: {…} | null }`. `app` is the device's settings as a flat object of text values; its keys are the app's own preference keys (`bc.<name>`), which are internal and change with the app (credentials and the logbook's cache are never included). `logbook` is the core's preferences: units, decompression settings, planner values, with integer units where the name says (`…Mbar`, `…MmMin`, `…MlMin`; the type is `Prefs` in `plugins/benthic-core/core-api.js`), or `null`. **Treat the content as a snapshot, not as a stable interface.** Benthic's own import does not apply it (section 7).

## 6. Encoding

- Every JSON file is UTF-8, without a byte-order mark. Benthic writes it with keys sorted at every level, a two-space indent, `\n` line ends and a final newline, and omits fields whose value is `undefined`. Readers must not depend on that layout, only on JSON.
- Text is Unicode as typed; names and notes are not normalised.
- Dates and units: section 5.1. The `.ssrf` is Subsurface's XML in UTF-8.

**Missing or extra fields:** a file may lack any field not marked as always written, and may carry fields not described here. Benthic's import reads what it knows and gives a missing field its empty value (`""`, no phone, country `CA`); it copies other equipment files as they are, extra fields included, and ignores extra fields elsewhere. A well-formed archive of another writer should follow the same two rules.

## 7. What Benthic's own import does

For people who write archives: this is the import of `benthic-import.js`.

1. **Verify** every file of the manifest (4.1). Any failure: nothing is imported.
2. **Stage** the logbook: `logbook/logbook.ssrf` is given to the app's cache in pieces and counted by the core. A logbook that holds no dive is refused.
3. **Read the Benthic data**: for each file listed in the manifest under `benthic/` that is a `.json` file, except `profile/`, `certifications/`, `documents/`, `meta/`, `gear-photos/` and `settings.json`, the file is copied as it is to the store at the path without `benthic/` (`media/` only on a device that keeps dive media). The gear photos are rebuilt as store files. The diver and the certifications are re-sealed with the **importing device's** key.
4. **Replace by group:** when the archive has any file of the equipment group (`gear/`, `kits/`, `maintenance/`, `dive-equipment/`, `dive-validations/`, `gear-photos/`), **all** existing files of those folders are replaced; likewise the profile group (`profile/`, `certifications/`, `documents/`) when the archive has a profile or certifications. A group the archive does not bring is left as it is. This is the import into a new logbook and « Importer un carnet ».
   - **Opening a file on a logbook (« Remplacer », task 2026-12-11-572):** every group of the logbook's data is replaced, `trips/` and `media/` included, and a group the archive does not bring is **emptied**: the logbook becomes the archive's.
   - **Opening a file on a logbook (« Ajouter »):** only the files the store does not have (same path) are written; nothing is removed or overwritten, `profile/` is never written, and the equipment record of a dive already in the logbook is kept. The dives go through the core's merge (a dive already there is not added twice, an identical site is reused).
   - **Without Benthic+** (both choices): only the logbook is taken; `benthic/` and `dive-media/` are verified and left out.
5. **Write** only when everything above succeeded; if the logbook cannot then be applied, the store is put back as it was. The files are recorded as ordinary local edits (an account syncs them).
6. `dive-media/` is stored when the device keeps dive media; on a device that does not, the files are verified and counted but not kept.

`benthic/settings.json`, `README.txt`, `skipped`, `withMedia`, `healthConsent` and a file's own `format` are not used.

## 8. Privacy

**The archive is not encrypted.** It holds, in clear text and readable by anyone who has the file: the date of birth, the emergency contact (name, relation and phone number), the blood group, the full name, every certification, insurance, medical certificate and other document, **and the photos and scans of the cards and documents**. Benthic keeps these encrypted on the device and on its server; the export opens them. The app warns the diver before exporting (`containsSensitive`); `README.txt` says it again. Anything that stores or sends an archive must treat it as personal data. It also holds the dive log, and the originals of photos and videos if they were included.

The finished file is handed to the system's share sheet (phones) or save dialog (desktop); the app's own temporary copy is deleted afterwards, whatever the diver chose.

## 9. Things the code does that this document cannot explain, or that you might not expect

These are written as the code behaves today; they are recorded so that nobody reads them as design.

- **`dive-media/` is empty in the app today.** The export engine can write the originals, but the app gives it no list of them yet (`defaultDeps` has no media provider; the code says the core does not expose the picture paths), so an archive made by the app has no `dive-media/` even when `withMedia` is `true`.
- **No link from a file of `dive-media/` to its dive in an archive written before 11 December 2026.** Those archives do not carry `benthic/media/`; their originals are kept without being attached to a dive.
- **`sensitiveInClear` duplicates `containsSensitive`.**
- **`manifest.format` of a number below 1, absent or not numeric is read as 1** (4.2).
- **`benthic/settings.json` is written but never read back.** `healthConsent` is written but the import does not restore it.
- **The manifest's order of `files`** follows the exporting device's locale comparison, so two devices may order the same files differently.
- **Local headers carry zero sizes and CRC** (section 3); strict streaming readers need the central directory.
