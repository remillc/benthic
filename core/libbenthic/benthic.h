// SPDX-License-Identifier: GPL-2.0
// Benthic façade over the Subsurface core. The rest of the application
// never sees Subsurface's internal structures.
// These functions are not reentrant: the core must run on a single thread.
#ifndef BENTHIC_H
#define BENTHIC_H

#include <string>
#include <cstdint>
#include <vector>

namespace benthic {

// Call once before any other function. Returns 0 on success.
int init();

// True if `repo` (in "path[branch]" format) names an already saved repository.
bool log_exists(const std::string &repo);
// Number of dives in a log ("path[branch]" or a file), read-only and apart
// from the log loaded in memory; -1 with `error` (IMPORT_FAILED) when it
// cannot be read.
int count_dives(const std::string &log, std::string &error);

// Detail of one dive of the loaded log (identifier `id` from list_dives):
// facts, cylinders and gases, gas changes, buddies, tags, notes,
// and the profile computed by the core (depth, active cylinder, ppO2, ceiling
// if present). Integer SI units. Returns 0, or -1 with `error`.
// Identifiers are only valid until the next load.
int get_dive(int id, std::string &json, std::string &error);

// --- Settings (settings.cpp; spec, section 4, "Settings, modelled on Subsurface")
//
// The core's preferences (core/pref.h) shown in Settings, in integer units:
// {"length":"m"|"ft", "temperature":"C"|"F", "pressure":"bar"|"psi",
//  "volume":"l"|"cuft", "weight":"kg"|"lbs", "unitSystem", "verticalSpeed",
//  "duration", the other keys accepted by set_prefs, "autogroup" (the log's),
//  "diveComputers":[{"slot", "vendor", "product", "device", "name"}],
//  "planner":{planner-only values}, "defaults":{Subsurface's default of each
//  key accepted by set_prefs}}.
int get_prefs(std::string &json);

// Sets preferences from a flat object whose keys are those of get_prefs
// (strings, integers, booleans); unknown keys are BAD_REQUEST and nothing
// changes. Changing one unit sets the unit system to "personalize", as in
// Subsurface; "unitSystem" "metric" or "imperial" sets the five units.
// "decoModel" sets display_deco_mode and planner_deco_mode together.
// "forgetDiveComputer": slot 1 to 4, or 0 for all of them (Subsurface-mobile's
// "Forget remembered dive computers"). These are settings of the device: the
// app keeps them and sets them again at each start. The units, the tank bar,
// the dive computer's ceiling and the rebreather displays are also written in
// the log by save-git, and the log's values are applied after each load
// (apply_log_prefs), as Subsurface-mobile does.
int set_prefs(const std::string &changes_json, std::string &error);

// Cylinder types (Settings, "Types de bouteilles"), as Subsurface's "Manage
// cylinder types" (qt-models/tankinfomodel.cpp): the runtime table (the
// device's library, if "displayDefaultTankInfos", plus the types the log
// uses), each {"name", "ml", "mbar", "standard" (in the core's default list),
// "library" (in the device's library: can be removed)}, and the device's
// library itself as it is stored, one string per type, "name\tml\tbar\tcuft\tpsi":
// {"types":[…], "library":[…]}.
int cylinder_types(std::string &json);
// The device's library, {"library":[…]} as cylinder_types() writes it, set
// again at start (Subsurface keeps it in its settings); rebuilds the table.
int set_cylinder_library(const std::string &library_json, std::string &error);
// The diver's own types, {"added":["name\tml\tmbar", ...]}, from the `cylinder-types/` files of the device: they replace
// the library and are in the table whatever the preference display_default_tank_infos says. Nothing is written to the log.
int set_added_cylinder_types(const std::string &added_json, std::string &error);
// Subsurface's default table, as suggestions only (never part of the library):
// {"types":[],"library":[],"defaults":[{"name","ml","mbar","imperial"}, ...]}.
int default_cylinder_types(std::string &json);
// Rebuilds the table (Reset all settings); the diver's own types stay.
void reset_cylinder_library();
// action: "add" (a new type `name` of `ml` and `mbar`; NAME_IN_USE), "size"
// (`ml` and `mbar` of the type `name`, in the table and, if it is there, in the
// library), "remove" (from the library and the table, and as the default
// cylinder; only a library type). Writes cylinder_types(). Renaming changes
// the log: see cylinder_type_rename().
int cylinder_type_action(const std::string &action, const std::string &name, int ml, int mbar, std::string &json,
			 std::string &error);

// After a load: copies the settings read from the log (units, etc.) into the
// preferences, like Subsurface-mobile (QMLManager::consumeFinishedLoad).
// Required before saving: save-git rewrites these settings from prefs.
void apply_log_prefs();

// Before every save to git: the dives that share their start time with another
// dive are written afresh, not from their cache, so that their folder names
// ("…=00" and "…=00~<hash>") stay the same from one save to the next.
void uncache_shared_start_times();

// Reads `source` (.xml, .ssrf…) and saves it into the local git repository `repo`,
// created if needed. Returns the number of dives, or -1 with `error` set.
int import_file(const std::string &source, const std::string &repo, std::string &error);

// Loads `log` ("path[branch]" or a file) and writes a JSON array of dives
// into `json`. Returns 0, or -1 with `error` set.
int list_dives(const std::string &log, std::string &json, std::string &error);

// The desktop logbook's table columns beyond those of list_dives, for every dive
// list_dives lists, in the same order: a JSON array of
// {id, waterTempMk, airTempMk, meanDepthMm, sacMlMin, rating, buddies: [], guides: [],
//  computer, suit, gases: [] (the used cylinders' mixes, without repeats), tags: [],
//  divemode, country}. Read only.
int dive_columns(std::string &json);

// Sets the Subsurface cloud account and writes the log address into `url`,
// in Subsurface's format: "https://<server>/git/<email>[<email>]".
// Needs no network.
int cloud_configure(const std::string &email, const std::string &password, std::string &url);

// PEM file of trusted certificate authorities, for libgit2 and server
// verification. Required on Android: the system does not provide one.
int set_ca_file(const std::string &path);

// Read-only: checks that the log branch exists on the server, then loads
// the log through the core (clone, or update of the local cache under
// $HOME/.subsurface). Writes an object into `json`:
//   {"server":…, "head":…, "synced":true|false, "offlineReason":…,
//    "unchanged":true|false, "dives":[…]}
// When the server's head is the commit already loaded from this log (by an
// earlier call or by cloud_list_cached_dives), nothing is loaded again:
// "unchanged" is true and "dives" is absent; the loaded log and its dive
// identifiers stay valid. Like Subsurface's remote_repo_uptodate().
// Server unreachable: reads the local copy without syncing (synced=false,
// offlineReason set), or fails if there is none.
// Refuses to load if the branch is missing: the core would create it by pushing.
int cloud_list_dives(const std::string &email, const std::string &password, std::string &json, std::string &error);

// Read-only, no network: loads the local cache of the cloud log of the
// account set by cloud_configure(), as left by the last sync, so that the
// logbook can be shown at once. Same object as cloud_list_dives, with
// "synced":false and "head" the commit read.
// Returns 1, with `json` empty, when there is no local cache yet.
int cloud_list_cached_dives(std::string &json, std::string &error);

// The previous version's cloud cache: $HOME/.subsurface/cloudstorage/<folder>, a git repository that the alpha
// synced with the Subsurface cloud. Read-only, no network, no credentials, nothing written.
// alpha_cache_list: an array of {"id":folder,"branch":…,"bytes":…,"modified":epoch s,"dives":n}, one per folder
// that holds a branch (the branch is the one HEAD names); "[]" when there is none.
int alpha_cache_list(std::string &json);
// Loads that folder's branch into the core as a log without address (it can be exported, not edited or saved) and
// writes the dives like cloud_list_cached_dives ("[…]", the dives array). Fails for an id that is not a folder name.
int alpha_cache_open(const std::string &id, std::string &json, std::string &error);

// Signs out of the cloud account (spec, section 4, "Sign out"): closes the log
// in memory and forgets the account. The local copy of the account's log is
// kept, and reused if the diver signs in again, unless `delete_copy`: then it
// is deleted, but never while it holds changes not sent (PENDING_CHANGES).
// The app forgets the stored credentials itself.
int cloud_sign_out(bool delete_copy, std::string &error);

// Signing out of Benthic+ without erasing the copy (15 December 2026): the log in memory (the account's) is saved as a
// new log without account at `log` ("path[branch]"), as cloud_delete_account keeps the dives: every dive, trip, site
// and setting, written by Subsurface's own save, local only (no remote). Refused when a log is already there
// (KEEP_TARGET_EXISTS); the log in memory is not changed. The account's own local copy is not touched.
int keep_open_log(const std::string &log, std::string &error);

// Deletes the cloud account (spec, section 4, "Delete the account"). NEVER
// called by automated tests. `password` is the password typed again; it must
// be the account's (WRONG_PASSWORD, no request). Refused while changes are not
// sent (PENDING_CHANGES): the app syncs them first. With `keep_dives_in` (a new
// "path[branch]"), the dives in memory are saved there first, as a log without
// account. Then posts the request, as Subsurface does, and writes
// {"deleted":…, "status":<HTTP status>, "reply":<server reply>}. Only when the
// reply confirms the deletion is the local copy deleted and the account
// forgotten; otherwise nothing changes. -1 only when nothing was sent
// (or NETWORK when the request failed).
int cloud_delete_account(const std::string &password, const std::string &keep_dives_in, std::string &json,
			 std::string &error);

// --- New account and divelogs.de (account.cpp; spec, section 4, "First launch")
//
// Subsurface's checks of cloud credentials (core/cloudstorage.cpp,
// isValidEmail and isValidPassword).
bool cloud_valid_email(const std::string &email);
bool cloud_valid_password(const std::string &password);

// Creating an account WRITES to the Subsurface cloud: both functions are
// under the cloud write lock (WRITE_LOCKED for any email but the test
// account's, unless writes are enabled), and check the credentials first
// (INVALID_CREDENTIALS, INVALID_PIN); no request is sent then. Port of
// CloudStorageAuthenticate::backend(): POST "email password" to
// cloud_base_url + "/storage" (an unknown email creates the account and the
// server mails a PIN; a known one checks the password), or "email password
// pin" to "/verify". The email is sent in lower case, as Subsurface-mobile
// does. Writes {"status":"verified"|"need_pin"|"incorrect", "http":…,
// "reply":<server reply>}, read as uploadFinished() reads it ("[VERIFIED]"
// or "[OK]": verified; "[VERIFY]" or "Invalid PIN": need_pin; anything else:
// incorrect). NETWORK when no reply came. Nothing is kept: the app
// configures the account (cloud_configure) once it is verified.
int cloud_create_account(const std::string &email, const std::string &password, std::string &json,
			 std::string &error);
int cloud_verify_pin(const std::string &email, const std::string &password, const std::string &pin,
		     std::string &json, std::string &error);

// First logbook of the account set by cloud_configure(), whose log branch
// does not exist on the server yet (a new account). WRITES to the cloud: under
// the write lock. Refused when the server cannot be reached (NETWORK), when the
// branch exists (LOG_EXISTS) or when this device already has a copy of the
// account's log (LOCAL_COPY_EXISTS). With `import_path` (a file the core reads,
// e.g. the .dld downloaded from divelogs.de), the file is read first
// (IMPORT_FAILED: nothing written). Then, as Subsurface does for a new
// account (git-access.cpp, create_and_push_remote), the log is created with
// an empty commit pushed to the server; the imported dives are added as
// Subsurface-mobile imports a file (add_imported_dives, merge_all_trips),
// saved and synced. Writes the object of cloud_list_dives plus
// "imported":<dives read from the file>.
int cloud_create_log(const std::string &import_path, std::string &json, std::string &error);

// Read-only: reads the file `path` (as cloud_create_log will) into a
// separate log and writes {"dives":n}; IMPORT_FAILED if it cannot be read.
// The "read the dives" step of the import, before anything is written.
int import_count(const std::string &path, std::string &json, std::string &error);

// divelogs.de, as Subsurface's desktop "Download from divelogs.de": the form
// body of the requests (user, pass and, for the archive, the dive ids), and
// the reading of the list of dives (parseDiveLogsDeDiveList): `ids` comma-
// separated, or `error` LOGIN_FAILED or INVALID_RESPONSE (with `details`).
struct divelogs_list {
	std::string error, details, ids;
	int count = 0;
};
std::string divelogs_request_body(const std::string &user, const std::string &password, const std::string &ids);
divelogs_list divelogs_parse_list(const std::string &xml);

// Checks the divelogs.de credentials with the first request of the download
// (the list of dives), before anything else: writes {"dives":n, "ids":[…]}. Same errors
// as divelogs_download, LOGIN_FAILED when divelogs.de refuses them.
int divelogs_check(const std::string &user, const std::string &password, std::string &json, std::string &error);

// Downloads the divelogs.de logbook of `user` into `out_path` (a .dld zip
// archive the core reads). The credentials are only sent to divelogs.de, over
// HTTPS, never kept or logged. Writes {"dives":n, "bytes":…}; with no dive,
// {"dives":0} and no file. Errors: INVALID_CREDENTIALS, NETWORK,
// LOGIN_FAILED, INVALID_RESPONSE, INVALID_ARCHIVE, WRITE_FAILED.
int divelogs_download(const std::string &user, const std::string &password, const std::string &out_path,
		      std::string &json, std::string &error);
// The same download for some of the dives only: `ids`, comma-separated, as divelogs_check lists them (one batch of the
// app's resumable download, which reports its progress batch by batch). The list is not asked for again; an empty
// `ids` downloads every dive. Writes {"dives": number of ids, "bytes":…}.
int divelogs_download(const std::string &user, const std::string &password, const std::string &ids,
		      const std::string &out_path, std::string &json, std::string &error);

// Read-only, network only: asks the server for the head of the log branch of
// the account set by cloud_configure(). Writes {"exists":…, "head":…}.
// The one façade function that may run on another thread than the core's,
// at the same time as a load: it only reads the configured account, and
// libgit2 is thread-safe. Not while cloud_configure() runs.
int cloud_probe(std::string &json, std::string &error);

// Read-only: asks the server for its list of branches, with libgit2's normal
// TLS validation, and tells whether the log branch exists.
// Clones nothing, writes nothing, pushes nothing.
int cloud_branch_status(const std::string &url, bool &exists, std::string &head, std::string &error);

// --- Own git repository instead of the cloud (spec, "Own git repository
// instead of the cloud"; to-do #11) -------------------------------------
//
// The log lives in a repository of the user's (GitHub, GitLab, Codeberg…)
// opened as Subsurface desktop opens a git address: "https://host/path[branch]".
// The user name and the access token reach libgit2 only through the core's
// credential callbacks, in the preferences Subsurface already uses for the
// cloud (cloud_storage_email_encoded, cloud_storage_password): never in an
// address, a commit, a message or a file. HTTPS only.
//
// Read-only, network only: asks the server for the references of the
// repository `url` ("https://host/path", no branch, no credentials) with
// libgit2's normal TLS validation, and writes {"status":…, "branches":[…],
// "empty":true|false}. Without a token (`token` empty), the question is the
// anonymous `git ls-remote`:
//   "public"  the server answered: the repository is readable by anyone;
//   "auth"    the server asked for credentials (private, or missing: GitHub
//             answers the same);
//   "none"    no git answer (HTML page, unknown host, bad certificate…).
// With a token, the same question is asked as for a push (the receive-pack
// advertisement: nothing is sent), which checks the token and its right to
// write:
//   "ok"      accepted;
//   "denied"  refused (wrong token, no right on this repository, or missing);
//   "none"    as above.
// "server" (either way): the server answered with an HTTP status or a reply
// that is not git's; it was reached (git_create_log: SERVER_ERROR).
// "branches" are the names under refs/heads/; "empty" is true when the
// repository holds no reference at all. Errors (-1): BAD_ADDRESS (not HTTPS,
// or holding credentials, '[', ']', spaces), BAD_CREDENTIALS.
// May run on another thread than the core's, like cloud_probe(). Nothing
// persists: no preference is set.
int git_check(const std::string &url, const std::string &username, const std::string &token, std::string &json,
	      std::string &error);

// Sets the log to the repository `url` ("https://host/path"), branch `branch`,
// opened with `username` and `token`; writes the log address
// ("https://host/path[branch]", no credentials) into `address`. Needs no
// network. The cloud account is forgotten. Then cloud_list_cached_dives(),
// cloud_probe(), cloud_list_dives() (its arguments are ignored), sync() and
// the pending changes work on this log as on the cloud's. Errors: BAD_ADDRESS,
// BAD_CREDENTIALS, BAD_BRANCH.
int git_configure(const std::string &url, const std::string &username, const std::string &token,
		  const std::string &branch, std::string &address, std::string &error);

// The first log of a repository that holds no reference yet, or only
// Benthic's own branch `benthic`: the core creates the branch with an empty
// commit and pushes it (the one write that git_configure() allows without a
// log on the server). Refused (LOG_EXISTS, NOT_EMPTY) when the repository
// holds anything else, SERVER_ERROR when the server answered with an error,
// NETWORK only when it could not be reached.
// Writes the same object as cloud_list_dives.
int git_create_log(std::string &json, std::string &error);

// True after git_configure() until the next cloud_configure() or sign out.
bool git_mode();

// Tests only, never reachable from the app: accepts any scheme (a local
// `git daemon`, git://) in git_check() and git_configure().
void set_git_any_scheme_for_tests(bool allowed);

// --- Editing and saving (edit.cpp; docs/editing-and-sync-plan.md) ---------
//
// Errors are returned as -1 with `error` set to a code, optionally followed
// by ": " and details: NO_LOG, NOT_GIT, NOT_FOUND, BAD_REQUEST, FORMAT_NEWER,
// NOTHING_TO_UNDO, NOTHING_TO_REDO, WRITE_LOCKED, SAVE_REPLACEMENT,
// SAVE_ERROR, STOPPED.

// Applies a set of field changes to one dive of the log in memory as a single
// undoable step. `changes_json` is an object with any of: "notes", "suit"
// (strings), "rating", "visibility", "wavesize", "current", "surge", "chill"
// (0 to 5 stars), "buddies", "diveguide", "tags"
// (lists of strings). Only those fields change; everything else in the dive
// is kept as loaded. Like Subsurface, lists keep their order: removed entries
// go, new ones are added at the end. Writes the updated dive, as get_dive()
// does. Nothing changes and no step is added when the values are the same.
// "cylinders": the cylinders of the dive, one JSON entry each; the order of the
// entries that carry an index is the new order of those cylinders, and gas
// changes and tank-sensor mappings follow them (see set_cylinders in edit.cpp).
// FORMAT_NEWER when the log was written by a newer format than this core's.
int edit_dive(int id, const std::string &changes_json, std::string &result_json, std::string &error);

// Trips (spec, section 4, "Trip"), each change one undoable step, as
// Subsurface's EditTripLocation/EditTripNotes, RemoveDivesFromTrip,
// CreateTrip, MergeTrips and AddDivesToTrip do it. Trip identifiers are those
// of the load (list_dives): valid until the next load, never stored. Each
// writes the trip as trip_json() does; {"tripId":0} when it no longer exists:
// {"tripId", "location", "notes", "autogen", "dives":[{"id", "number",
// "date", "durationSeconds", "site"}]}.
int trip_json(int trip_id, std::string &json, std::string &error);
int edit_trip(int trip_id, const std::string &field, const std::string &value, std::string &json, std::string &error);
int trip_remove_dive(int dive_id, std::string &json, std::string &error);
// The same for several dives (those in no trip are left out), one step.
int trip_remove_dives(const std::vector<int> &dive_ids, std::string &json, std::string &error);
int trip_split_at(int dive_id, std::string &json, std::string &error); // this dive and the later ones form a new trip
int trips_merge(int trip_id, int other_id, std::string &json, std::string &error);
int trip_add_dives(int trip_id, const std::vector<int> &dive_ids, std::string &json, std::string &error);
int trip_ungroup(int trip_id, std::string &json, std::string &error);
// CreateTrip: a new trip holding these dives, taken out of their trips.
int trip_create(const std::vector<int> &dive_ids, std::string &json, std::string &error);
// There is no "group dives into trips" call: Benthic never groups dives by
// itself (task 2026-11-23-369; see internal.h, file_autogroup).

// The computers the logbook's dives come from: the core's device list plus
// the models and serial numbers found in the dives. A JSON array of {model,
// serial, firmware, nickname, dives, listed, shared}; shared: for each other
// computer found in the same dives, how many (dives) and in how many the two
// are the same recording (same).
void dive_computers(std::string &json);
// One undoable step on a computer of that list. "rename": the nickname (value),
// as Subsurface's EditDeviceNickname; needs a serial number. "remove": its
// device entry only. "merge": every dive of it goes to the computer into_model
// and into_serial; a dive holding both as the same recording keeps one entry.
int dive_computer_action(const std::string &action, const std::string &model, const std::string &serial,
			 const std::string &value, const std::string &into_model, const std::string &into_serial,
			 std::string &json, std::string &error);

// Renames a cylinder type, as Subsurface's RenameCylinderType: the cylinders
// of that type in the log, the runtime table and the device's library; one
// undoable step. NAME_IN_USE when the new name is already a type. Writes
// cylinder_types().
int cylinder_type_rename(const std::string &old_name, const std::string &new_name, std::string &json,
			 std::string &error);

// Deletes one of the diver's cylinder types (one of the library or of the dives, not a standard one;
// NOT_FOUND otherwise): the cylinders of that type leave the dives that use
// them (one undoable step), except where taking one out would damage the dive
// (the cylinder the dive starts on, so a dive's only cylinder; a gas change or
// a tank sensor refers to it): there it stays, with its type description
// replaced by "unknown" (Subsurface's own name for it). With dry_run nothing changes. Writes cylinder_types() with
// "deletion": {"removed": dives that lose the cylinder, "kept": dives that keep
// at least one, type cleared}.
int cylinder_type_delete(const std::string &name, bool dry_run, std::string &json, std::string &error);

// Dive sites (spec, section 4, "Sites"), by uuid; each change one undoable
// step as Subsurface's site commands. Coordinates in micro-degrees.
// site_json: summary + description, notes, countryTaxonomy/region/city
// ({value, manual}) and diveList; {"uuid":0} when the site no longer exists.
int sites_json(std::string &json);
int site_json(uint32_t uuid, std::string &json, std::string &error);
int site_nearby(int lat_udeg, int lon_udeg, int distance_m, std::string &json); // get_by_gps_proximity; "null" if none
int site_create(const std::string &name, int lat_udeg, int lon_udeg, std::string &json, std::string &error);
// field: name, description, notes, location (lat, lon; 0, 0 removes it),
// country, region, city (corrected values, never replaced by a lookup).
int site_edit(uint32_t uuid, const std::string &field, const std::string &value, int lat_udeg, int lon_udeg,
	      std::string &json, std::string &error);
// Writes the place found by the JavaScript (app/src/lib/place-lookup.js:
// Nominatim, else the offline Natural Earth file) in the site's taxonomy, as
// Subsurface's reverseGeoLookup does; an empty value is left out, a corrected
// value is kept. Error NO_RESULT when all four are empty.
int site_geocode(uint32_t uuid, const std::string &country, const std::string &region, const std::string &county,
		 const std::string &city, std::string &json, std::string &error);

// Where Subsurface's XSLT stylesheets are on this device (the app copies its
// xslt/ assets there); the build's Subsurface tree when never set.
void set_xslt_dir(const std::string &dir);

// Logbook selection, "Exporter au format…" (spec, section 4, "Logbook
// selection and export"), as Subsurface's export dialog does for the selected
// dives: "ssrf" (save_dives_logic), "uddf" (uddf-export.xslt), "csv"
// (xml2summarycsv.xslt), "csvProfiles" (xml2detailscsv.xslt); the CSV and
// UDDF in the units of the settings (metric, or imperial when depths are in
// feet), with Subsurface's anonymize option. Writes `path`; the logbook is
// not changed. Errors: NOT_FOUND, BAD_REQUEST, EXPORT_FAILED: <message>.
int export_dives(const std::vector<int> &ids, const std::string &format, bool anonymize, const std::string &path,
		 std::string &error);
// Replaces the file `path` (a staged export) by its raw DEFLATE stream (zlib, windowBits -15: what ZIP method 8 holds),
// streamed in pieces, and gives {"size":<uncompressed>,"compressedSize":<bytes now in the file>,"crc32":<of the
// uncompressed bytes>,"sha256":"<hex, of the uncompressed bytes>"}. Errors: NOT_FOUND, FAILED: <what>; the file is kept
// as it was on failure.
int deflate_file(const std::string &path, std::string &json, std::string &error);
// The whole loaded log written to `path` as a plain .ssrf file, with the function
// File > Save As uses in Subsurface (save_dives): every dive, the dive sites, the
// trips, the log's settings (computer nicknames, autogroup) and the filter
// presets. Nothing of the log is changed. Errors: BAD_REQUEST, SAVE_FAILED.
int save_logbook_file(const std::string &path, std::string &error);
// Possible duplicates: same name ignoring case within same_name_m, or
// different names within same_place_m: [{"a":…, "b":…, "distanceM":…}].
int sites_duplicates(int same_name_m, int same_place_m, std::string &json);
int sites_merge(uint32_t keep, uint32_t other, std::string &json, std::string &error); // MergeDiveSites
int sites_delete_unused(const std::vector<uint32_t> &uuids, std::string &json, std::string &error);
// One site, used or not (DeleteDiveSites): its dives stay without a site.
int site_delete(uint32_t uuid, std::string &json, std::string &error);
// Dives without a site: [{"id", "number", "date", "durationSeconds", "suggestedSite"}].
int dives_without_site(std::string &json);

// --- Tools (tools.cpp; spec, section 1, "Tools"), read-only ---------------

// The gas calculator and the gas blender are in JavaScript (app/src/lib/gas-calculator.js,
// gas-blend.js): the Tools gas math no longer goes through the façade.

// Gas calculator: cylinder types offered in Subsurface's lists (formatFullCylinderList):
// {"default": prefs.default_cylinder, "types": [{"name", "ml", "workingPressureMbar"}]}.
int gas_cylinder_types(std::string &json);

// Dive editor, weights: the weight types of Subsurface's list (ws_info_table),
// each with the weight last used for it in the log (fixup_dive() records it
// dive after dive, EditWeight on each edit; 0 when none), then the descriptions the dives use that the table
// does not list (0 grams), each with the number of dives it is in (plans left out):
// {"weightTypes":true,"types": [{"name", "grams", "dives"}]}. The built-in names are untranslated
// ("integrated", "belt", "ankle", "backplate", "clip-on"). Read only.
int weight_types(std::string &json);
// Renames a weight type (a Benthic addition, as cylinder_type_rename): the weight systems of that description in
// every dive (plans included) and its row of the table; one undoable step. Nothing changes when the new name is
// empty or the same; NAME_IN_USE when the new name is already a type's, NOT_FOUND when nothing has the old one.
// Writes weight_types().
int weight_type_rename(const std::string &old_name, const std::string &new_name, std::string &json,
		       std::string &error);
// Drops a type from the table (nothing else: the dives keep their weights, and the table is rebuilt at start). Not
// undoable. Writes weight_types().
int weight_type_remove(const std::string &name, std::string &json);

// Tissues at `now` (local wall-clock seconds, as the core's dive times; 0 for
// the current time), loaded by the core's init_decompression() with the
// logbook dives before now, as the planner does for a new dive, with the
// planner's model and gradient factors. Writes {"now", "surfaceSeconds" (since
// the last dive, -1 when no dive counts), "model", "gfLow", "gfHigh",
// "vpmbConservatism", "dives": [{"id", "number", "date", "endDate", "site",
// "maxDepthMm", "durationSeconds"}], "tissues": 16 × {"percent" (Subsurface's
// tissue graph: 50 = ambient pressure, 100 = M-value), "surfaceGf", "n2Bar",
// "heBar", "halfTimeMin"}}.
int desaturation(int64_t now, std::string &json);
// --- Dive planner (plan.cpp; spec, section 4, "Planner") -------------------
//
// Read-only: nothing is added to the logbook and the preferences are left as
// they were. The deco model, gradient factors and VPM-B conservatism are the
// core's preferences (Settings, "Décompression").

// The planner's settings as the preferences hold them:
// {"model":"buehlmann"|"vpmb"|"recreational", "gfLow", "gfHigh",
//  "vpmbConservatism", and the planner-only ones: "bottomSacMlMin",
//  "decoSacMlMin", "bottomPo2Mbar", "decoPo2Mbar", "descentMmMin",
//  "ascent75MmMin", "ascent50MmMin", "ascentStopsMmMin", "ascentLast6mMmMin",
//  "lastStop6m", "safetyStop", "switchAtRequiredStop", "minSwitchSeconds",
//  "o2Breaks", "reserveMbar" (recreational mode), "problemSolvingMinutes",
//  "sacFactor" (x100)}.
int planner_setup(std::string &json);

// Runs Subsurface's planner on a square profile. `request`: {"depthMm",
// "bottomTimeSeconds" (descent included), "cylinders":[{"o2Permille",
// "hePermille", "sizeMl", "startMbar", optional "switchDepthMm"}] (the first
// is the bottom gas, the others are switched to at their switch depth, by
// default the MOD at the ppO2 for deco rounded to 3 m / 10 ft), optional
// "surfacePressureMbar" (1013), "salinity" (10300, sea water), "when" (local
// timestamp; default an hour from now, or after the latest dive), and any
// planner-only setting of planner_setup(), for this plan only}.
// Writes {"error":""|"TIMEOUT"|"INAPPROPRIATE_GAS"|"NO_SUITABLE_BAILOUT_GAS"|
// "RECREATIONAL_EXCEEDS_NDL", "setup":{…as used}, "effGfLow", "effGfHigh",
// "when", "surfaceIntervalSeconds", "runtimeSeconds", "maxDepthMm", "cns",
// "otu", "points":[[s, mm]…], "segments":[{"timeSeconds", "depthMm",
// "cylinder", "entered"}], "stops":[{"depthMm", "durationSeconds",
// "runtimeSeconds", "cylinder", "gasChange"}], "cylinders":[{"o2Permille",
// "hePermille", "sizeMl", "startMbar", "endMbar", "gasUsedMl",
// "decoGasUsedMl", "decoPressureMbar", "switchDepthMm", "bottomModMm",
// "warning":""|"MORE_THAN_AVAILABLE"|"NO_RESERVE_FOR_SHARING"|
// "NO_GAS_FOR_PROBLEM_SOLVING"}], "minimumGas":null|{"cylinder", "depthMm",
// "pressureMbar", "deltaMbar" (negative: short), "sacFactor",
// "problemSolvingMinutes"}}, as plannernotes.cpp computes them.
// -1 with BAD_REQUEST.
int plan_dive(const std::string &request, std::string &json, std::string &error);

// Planned dives (spec, "Planner, redesigned"): dives whose only computer is
// Subsurface's "planned dive", kept in the logbook, listed here and nowhere
// else: left out of the dive list, statistics, desaturation and numbering.
// [{"id", "date", "when", "site", "maxDepthMm", "durationSeconds", "salinity",
//   "surfacePressureMbar", "profile", "levels": [{"depthMm", "durationSeconds"}],
//   "gases": [{"o2Permille", "hePermille"}], "request": the plan as saved by
//   Benthic, a JSON text, or "", "title": the title kept with the plan, or ""}],
//   newest first.
int list_plans(std::string &json);
// Saves the plan of `request` (as plan_dive; cylinders without size or
// pressure) as a planned dive, not numbered and in no trip, in one undoable
// step; replace_id, when not 0, is the plan it replaces (Subsurface's
// replan). INVALID_PLAN when the core refuses the plan. `title` is kept in the
// extra data of the planned dive's first dive computer ("Benthic title"),
// next to the plan; empty (after trimming) writes no key, so a replaced plan
// loses its previous title.
int save_plan(const std::string &request, int replace_id, std::string &result_json, std::string &error,
	      const std::string &title = std::string());
// --- Free filter (filter.cpp), read-only -----------------------------------
//
// One constraint in the text form of Subsurface's filter presets (the
// filter_constraint parser constructor): `type` a token of
// core/filterconstraint.cpp ("suit", "depth", "dive_mode"…), the modes as
// tokens or empty, `data` as filter_constraint_data_to_string() writes it
// (core units: mm, seconds, mK, mL/min, mL, permille; strings separated by
// commas; dive_mode and day_of_week as a bit field). Never accepted: weight,
// weight_type, water_density, cylinder_n2 (spec). Benthic additions, not in
// Subsurface's filter: "bc_country", "bc_region" (the site's taxonomy) and
// "bc_trip" (trip identifiers of the load), with comma-separated values.
// Text values may also be given one per line ('\n'): then each is kept
// whole, commas included (the preset text form splits at every comma).
struct filter_rule {
	std::string type, string_mode, range_mode, data;
	bool negate = false;
};

// Values present in the loaded log for each criterion, so that a criterion
// that applies to no dive is not offered: {"modes":["OC","CCR"…],
// "years":[min,max], "suits", "computers", "cylinderTypes", "tags", "people",
// "sites", "countries", "regions" (sorted lists), and flags "helium",
// "oxygen" (a gas other than air), "cylinderSize", "sac", "waterTemp",
// "airTemp", "planned" (both planned and logged dives), "notes", "rating",
// "visibility", "current", "wavesize", "surge", "chill"}.
int filter_options(std::string &json);
// The Logbook's search box, read-only: the identifiers of the dives that
// Subsurface's fulltext index finds for `text` (words starting with it), or
// whose site's region or city contains it; [] for an empty text.
int search_dives(const std::string &text, std::string &json, std::string &error);

// Identifiers of the dives of the loaded log that match every rule and the
// fulltext query (mode "starts_with" by default, "substring" or "exact"),
// as a JSON array. BAD_REQUEST for a type or mode not accepted.
int filter_dives(const std::string &fulltext, const std::string &fulltext_mode, const std::vector<filter_rule> &rules,
		 std::string &json, std::string &error);

// --- Adding and importing dives, filter presets (edit.cpp) ------------------
// Each is one undoable step, saved and synced like an edit. A dive list step
// gives {"listChange":true, "dives":<dives in the log>, "id":<first dive
// added, 0 if none>}, also on its undo and redo.

// Logs a dive by hand (spec, section 3, "Add"): Subsurface-mobile's
// QMLManager::addDive() (the core's default dive) with the values of the form
// as its commitChanges() sets them (a simple profile from the depth and the
// duration, fake_dc()), added by AddDive (autogroup, new number). Fields:
// "date" ("YYYY-MM-DDTHH:MM", local time), "durationSeconds", "maxDepthMm",
// "site" (uuid, 0 for none), "notes", "suit", "buddies", "guides", "tags"
// (lists), "rating", "visibility" (0 to 5), "waterTempMk", "airTempMk", and
// for the first cylinder "cylinderType" (a name of the cylinder types table,
// which gives its size and working pressure), "startMbar", "endMbar",
// "o2Permille", "hePermille".
int create_dive(const std::string &fields_json, std::string &result_json, std::string &error);

// Deletes a dive: its trip goes too if it was the last one. Later numbered
// dives shift down; undo restores the dive, trip and original numbers together.
int delete_dive(int id, std::string &result_json, std::string &error);
// The same for several dives, one undoable step ("delete N dive(s) [...]").
int delete_dives(const std::vector<int> &ids, std::string &result_json, std::string &error);

// Merges two or more dives of the log into one (MergeDives, commands/
// command_divelist.cpp, through dive_table::merge_dives): profiles, cylinders,
// events and the other data are joined as Subsurface joins them. The merged
// dive takes the number of the first numbered dive, the following dives are
// renumbered as Subsurface does, and it sits in the preferred trip and site.
// One undoable step ("merge dive"); undo puts the original dives back as they
// were. The result is {"listChange":true,"dives":<count>,"id":<merged dive>}.
// The rule "consecutive and at most 60 minutes apart" is the caller's
// (app/src/lib/multi-dive.js): the core merges any dives it is given.
// NOTHING_TO_DO with fewer than two dives.
int merge_dives(const std::vector<int> &ids, std::string &result_json, std::string &error);

// Merges each dive noted by hand with the dive a computer recorded of it (task 2026-12-17-614): `ids` holds pairs, the
// noted dive then the downloaded one. The merged dive is the downloaded one (time, duration, depths, temperatures,
// samples, gas pressures, its computers) with the noted one's site, buddies, guide, notes, suit, tags, ratings, weights,
// pictures, trip, number and Benthic id (and its other "Benthic " extra data); a cylinder whose type the computer left
// empty keeps the noted one's. One undoable step ("merge noted dives") for every pair; undo puts both dives back.
// NOT_NOTED when the first dive of a pair has computer data, or the second has none. The result is
// {"listChange":true,"dives":<count>,"id":<first merged dive>}.
int merge_noted_dives(const std::vector<int> &ids, std::string &result_json, std::string &error);

// Applies the same changes to several dives as one undoable step (the multi-
// dive edits of commands/command_edit.cpp, EditDivesBase). `changes_json` is
// an object with any of: "site" (uuid, 0 for none), "notes", "suit" (strings),
// "userSalinity" (water type, 0 clears), "buddiesAdd", "buddiesRemove",
// "diveguideAdd", "diveguideRemove", "tagsAdd", "tagsRemove" (lists of names:
// added at the end of each dive's list, removed from each dive that has them,
// nothing else touched) and "diveguide" (a list that replaces the guides of
// every dive, as EditDiveGuide). Since 24 November 2026 also: "rating" and "visibility" (0 to 5), "divemode" (OC, CCR,
// PSCR, Freedive: the first dive computer of each dive, no cylinder touched), "weightGrams" (the total weight: one weight
// system of that weight, keeping the description of the first one) and "notesAppend" (a text added on a new line at the
// end of each dive's notes). Dives that already have the values are left
// alone; no step is added when nothing changes. Result:
// {"listChange":true,"dives":<count>,"id":0}.
int edit_dives(const std::vector<int> &ids, const std::string &changes_json, std::string &result_json, std::string &error);

// Shifts the start time of the listed dives by `seconds` (negative: earlier) as one undoable step (Command::shiftTime,
// ShiftTime in commands/command_divelist.cpp: "shift time of 3 dives [#1, #2, #3]"). The dive and trip tables are sorted
// again; numbers, durations, profiles and gases are untouched. Result: {"listChange":true,"dives":<count>,"id":0}.
// Errors: WRITE_LOCKED, NOT_FOUND (no such dive), NOTHING_TO_DO (no dive or a zero shift), BAD_REQUEST (more than 10 years).
int shift_time(const std::vector<int> &ids, long long seconds, std::string &result_json, std::string &error);

// Stable dive ids (23 November 2026). Every dive carries a "Benthic id" in the extra data of its first dive computer (the
// key and the shape are in internal.h; "benthicId" in list_dives(), get_dive() and list_plans()). The core never makes
// an id: the app does (app/src/lib/short-id.js) and passes them, so that there is one generator.
//
// benthic_ids_json(): every dive of the log, plans included, as
// [{"id":<core id>,"benthicId":"..."|"","when":<start>,"plan":true|false}], in table order: the app finds out which dives
// have none and which share one.
int benthic_ids_json(std::string &json);

// Writes ids: `assignments_json` is a flat object {"<core id>":"<Benthic id>", ...}. A dive that already has an id gets the new one
// instead (a duplicate: the app picks the later dive by start time). Not an undo step: ids must not go with an undo.
// The copies the undo history keeps of those dives get the id too. The change is saved with the next save, as the commit
// "Benthic ids". Result: {"assigned":<dives changed>}. Errors: WRITE_LOCKED (the log is not writable), BAD_REQUEST
// (malformed list or id), NOT_FOUND (no such dive; nothing is changed then).
int assign_benthic_ids(const std::string &assignments_json, std::string &result_json, std::string &error);

// Renumbers dives as Subsurface's Renumber dialog (RenumberDialog, then
// RenumberDives in commands/command_divelist.cpp): the listed dives (all of
// them if `ids` is empty), in date order, get consecutive numbers from
// `start`. One undoable step; error NOTHING_TO_DO if no dive is concerned.
// With `numbers` (one per id), each listed dive gets its own number instead,
// as RenumberDives takes any list of (dive, number) pairs ("Renuméroter la
// plongée", which shifts the dives it affects).
int renumber_dives(const std::vector<int> &ids, int start, std::string &result_json, std::string &error,
		   const std::vector<int> &numbers = {});

// Imports a file (.ssrf, .xml and the other formats the core reads) into the
// log: parse_file(), then ImportDives with merge_all_trips, as
// QMLManager::importDivesFromFile() does; `source` names the file in the
// command text. IMPORT_FAILED, NO_DIVES, NO_NEW_DIVES (all already there).
int import_dives(const std::string &file, const std::string &source, std::string &result_json, std::string &error);

// Imports a CSV file with the column mapping the diver chose (the core refuses a .csv opened directly:
// import_dives() cannot read it). `params_json` is a flat object: "format" is "samples" (a profile per
// file, parse_csv_file), "dives" (a dive per line, parse_manual_file), "seabear" (parse_seabear_log, and
// the mapping below when the file is of the older HUDC kind) or "poseidon" (parse_txt_file: `file` is the
// .csv, `companion` the .txt of the same dive); "template" names the stylesheet of "samples" ("csv" by
// default, "SensusCSV" for Sensus); every other key goes to the stylesheets as Subsurface's dialog gives
// it: numbers are column indexes (-1: none; "timeField", "depthField", "tempField", ..., "dateField",
// "starttimeField", "numberField", "maxDepthField", ...) or option indexes ("separatorIndex" 0 tab,
// 1 comma, 2 semicolon, 3 pipe; "units" 0 metric, 1 imperial; "datefmt" 0 dd.mm.yyyy, 1 mm/dd/yyyy,
// 2 yyyy-mm-dd; "durationfmt" 0 seconds, 1 minutes, 2 mm:ss), texts are the dive's "date" (YYYYMMDD) and
// "time" ("1" and HHMM: a leading zero would be lost) when the file has none, "hw" (the hardware name).
// In key order: "date" must come first when given. With `dry_run` nothing is added: the result is
// {"dives":[{"when", "number", "durationSeconds", "maxDepthMm", "profile":[[seconds, mm]…]}]} (the
// preview); otherwise the dives are imported as import_dives(). IMPORT_FAILED, NO_DIVES, BAD_REQUEST.
int import_csv(const std::string &file, const std::string &companion, const std::string &params_json,
	       const std::string &source, bool dry_run, std::string &result_json, std::string &error);

// Several files at once, as the desktop import does (MainWindow::importFiles()): a Suunto app
// .json and the .fit with the same base name are read as one dive (suunto_json_fit_pair_import(),
// which brings the gas mix and the gradient factors of the .fit), every other file is read on its
// own; one undoable step. A file that cannot be read is ignored when another one gives dives;
// IMPORT_FAILED when none could be read, NO_DIVES, NO_NEW_DIVES as import_dives. A single file
// goes through import_dives.
int import_dives_files(const std::vector<std::string> &files, const std::string &source, std::string &result_json,
		       std::string &error);

// Filter presets of the log (Subsurface's filter_presets):
// {"presetList":[{"index", "name", "filter":{"fulltext", "mode", "rules"}}]}.
int filter_presets_json(std::string &json);
// CreateFilterPreset, or EditFilterPreset when the name exists; rules as
// filter_dives() takes them. NOT_IN_PRESET for country, region, trip, or a
// text value with a comma (the log could not keep them).
int filter_preset_save(const std::string &name, const std::string &fulltext, const std::string &fulltext_mode,
		       const std::vector<filter_rule> &rules, std::string &json, std::string &error);
int filter_preset_delete(int index, std::string &json, std::string &error); // RemoveFilterPreset

// --- Sync conflict (edit.cpp; spec, section 6, a Benthic addition) ------
// After Subsurface's automatic merge (union of the lines of each file), the
// dives whose same line both sides changed differently. Read-only:
// {"conflict":false} or {"conflict":true, "deviceTime", "cloudTime" (commit
// times, UTC), "items":[{"path", "diveId", "number", "date", "lines":[{"key",
// "device", "cloud"}]}]}.
int sync_conflicts(std::string &json, std::string &error);
// Keeps, for each conflicting file, the side chosen by the diver:
// `choices_json` is {"<path>":"device"|"cloud", …}, every conflicting path
// included. One new commit on the merge, then the log is read again (no
// network); the app syncs it like an edit. Cloud writes as save_local(): the
// test account only.
int resolve_conflicts(const std::string &choices_json, std::string &error);
// Takes back the last resolve_conflicts() while it is not sent ("Annuler"): the
// conflict is as it was. ALREADY_SENT once the server has it.
int cancel_conflict_resolution(std::string &error);
// --- Statistics (stats.cpp), read-only --------------------------------------
//
// Figures of a set of dives, Subsurface's stats_t (core/statistics.h):
// S = {"dives", "totalSeconds", "shortestSeconds", "longestSeconds",
// "maxDepthMm", "minDepthMm", "meanDepthMm", "meanMaxDepthMm", "meanSacMlMin",
// "minTempMk", "maxTempMk", "meanTempMk"}; 0 when unknown. Invalid dives are
// left out, as Subsurface does.
//
// `criteria_json`: {"<field>":["value", …], …}, fields suit, tag, buddy,
// guide, site, trip, mode, gas, cylinder, computer, year, month, rating, with
// the keys stats_values() gives ("" for "not set"), and "id" (dive identifiers
// of the load, for the free filter's result). Several values of a field:
// any of them; several fields: all of them. "{}": every dive. The dives are
// marked through their `selected` flag, in memory only and put back, and
// counted by calculate_stats_summary() and calculate_stats_selected().
// Writes {"logDives":n, "total":S, "yearly":[S+"year"], "monthly":[S+"year",
// "month"], "byTrip":[S+"start","location"], "byMode":[S+"mode"],
// "bySuit":[S+"value"], "byBuddy":[S+"value"], "diveIds":[…]}.
// BAD_REQUEST for an unknown field.
int stats(const std::string &criteria_json, std::string &json, std::string &error);

// The values of one field in the loaded log, with their number of dives:
// [{"key", "dives"}] sorted by key, "" for dives without one; for "trip",
// the key is the date of the trip's first dive (trips have no stable
// identifier) and "location" is added. Gas keys are "o2/he" in per mille.
int stats_values(const std::string &field, std::string &json, std::string &error);

// --- Download from a dive computer (download.cpp; spec, "Download") ---------
//
// Over Bluetooth, as Subsurface-mobile on Android: Bluetooth Low Energy and
// Bluetooth Classic (RFCOMM). The platform provides the transport
// (core/compat/bt_transport.h, set with benthic_compat::set_bt_transport);
// Subsurface's own Bluetooth code, ported in core/compat/bluetooth_compat.cpp,
// drives it through libdivecomputer's custom I/O.
//
// Over USB (docs/architecture.md, section 16): a USB serial cable (the
// models with libdivecomputer's serial transport) and, on the desktop, a USB
// HID computer (its USB HID transport). On Android the serial cable is the
// platform's (core/compat/serial_transport.h, set with
// benthic_compat::set_serial_transport), reached by Subsurface's own
// serial_usb_android_open() path; on the desktop libdivecomputer opens the
// serial port (dc_serial_open) and the HID device (hidapi) itself.

// The dive computer a Bluetooth device name stands for, as Subsurface's
// btdiscovery.cpp (getDeviceType) tells: {"vendor", "product"} (a model of
// libdivecomputer's list), or null when the name is not a known dive
// computer. Reentrant: may run on any thread.
std::string dc_from_bluetooth_name(const std::string &name);

// The models that download over Bluetooth, for a device whose name says
// nothing: [{"vendor", "products":[{"name", "ble", "classic"}]}] sorted as
// Subsurface's vendor and product lists. Reentrant.
std::string dc_bluetooth_models();

// The models that download over USB on this build, for a cable whose
// computer cannot be told: [{"vendor", "products":[{"name", "serial",
// "hid"}]}], "serial" for libdivecomputer's serial transport, "hid" for its
// USB HID transport (only when libdivecomputer was built with hidapi or
// libusb: the desktop). Sorted as dc_bluetooth_models. Reentrant.
std::string dc_usb_models();

// The USB HID dive computers plugged in now, found by libdivecomputer's own
// USB HID enumeration (the vendor and product ids of each model's filter):
// [{"vendor", "product" (empty when several models of the vendor share the
// ids, e.g. Scubapro's G2 family), "vid", "pid"}]. Empty without hidapi or
// libusb (Android, iOS). Reentrant: touches no core state.
std::string usb_hid_devices();

// Progress of a download, called on the download's thread with a JSON
// object: {"state":"connecting"|"connected", "fraction" (0 to 1, -1 when
// unknown), "dives" (dives received), "newDives":[{"date", "maxDepthMm",
// "durationSeconds", "profile"}] (received since the last call)}.
using download_progress = void (*)(const std::string &json, void *userdata);

// Downloads the new dives of a dive computer and adds them to the log as one
// undoable step, saved and synced like an edit: Subsurface-mobile's
// DownloadThread::run() then DiveImportedModel::recordDives(). Blocks until
// the end. `request_json`: {"vendor", "product" (a model of
// dc_bluetooth_models or dc_usb_models), "transport" ("bluetooth", the
// default; "serial", a USB serial cable; "usbhid", a USB HID computer),
// "address" (Bluetooth: "LE:" + MAC for Bluetooth Low Energy, the MAC alone
// to try Classic first when the model has both, as Subsurface; "serial": the
// port on the desktop ("COM3", "/dev/ttyUSB0"), the platform's name of the
// device on Android ("usb:0403:f680"); "usbhid": any text, the device is the
// first one libdivecomputer finds for the model), "classicAddress" (optional, the MAC of the same device paired
// as Bluetooth Classic: when the BLE link fails, not the computer's protocol
// nor a cancellation, the download is tried once more over Classic, with a
// "retrying" progress state; a Benthic addition), "name" (the device's
// Bluetooth name, or the USB device's label), "forceDownload" (all
// dives, not only the new ones; default false), "defaultSalinity" (an
// Benthic addition: 10000, 10100, 10200 or 10300, the water type written
// as the dive's user salinity, like EditWaterTypeUser, on the received dives
// that have no salinity from the computer and none of their own; 0 or
// absent leaves them as they are), "syncTime" (true: once the dives are
// read, the computer's clock is set to the device's local time, Subsurface's
// own sync_time step (divecomputer_sync_time); default false), "logFile" (path of
// libdivecomputer's log, optional)}. The computer is remembered (Settings,
// dive computers) as Subsurface does after each attempt. Writes
// {"downloaded":n, "vendor", "product" (as the computer told), "serial",
// "firmware", "list":{…} (the dive list step, as import_dives; absent when
// n is 0), "undo", "diveComputerList" (get_prefs'), "clock":{"status":
// "set"|"unsupported"|"failed"} (only with "syncTime": what the computer
// answered; a failed clock write never fails the download)}. Errors: NO_LOG,
// FORMAT_NEWER, BAD_REQUEST (also a transport the model does not have),
// UNKNOWN_COMPUTER, NO_TRANSPORT, CANCELLED,
// NOT_FOUND (the connection could not be opened), FAILED (it was, then the
// download failed), each followed by ": " and Subsurface's message.
int download_dives(const std::string &request_json, download_progress progress, void *userdata, std::string &json,
		   std::string &error);

// The dives received before a download failed or was cancelled (FAILED,
// NOT_FOUND, CANCELLED), as Subsurface-mobile offers them. `action`:
// "count" writes {"dives":n}; "keep" adds them as one undoable step, as a
// full download (with the fingerprint of the newest dive received, taken
// away by undo) and writes download_dives()'s object; "discard" drops them.
// Dropped too by the next download and by every load. NO_PARTIAL when there
// are none to keep.
int download_partial(const std::string &action, std::string &json, std::string &error);

// Asks the download running on another thread to stop (Subsurface's
// import_thread_cancelled); the platform also ends the transport's waits.
void download_cancel();

// Undo stack of the session; cleared by every load. The result is the dive
// changed, as get_dive() gives it.
int undo(std::string &result_json, std::string &error);
int redo(std::string &result_json, std::string &error);
bool can_undo();
bool can_redo();
std::string undo_text(); // e.g. "Edit notes [#12]"; empty when nothing to undo
std::string redo_text();

// True when the log in memory differs from the last local save.
bool has_unsaved_changes();

// Saves the log in memory to its local git repository, without network.
// Refused unless Subsurface's classify_git_save() says "normal"
// (SAVE_REPLACEMENT, SAVE_ERROR), and for a cloud log unless writes are
// allowed (WRITE_LOCKED). The commit message lists the changes since the
// last save, as Subsurface writes them.
int save_local(std::string &error);

// Saves the log in memory to another git repository ("path[branch]"), with
// the same check; for tests.
int save_as(const std::string &destination, std::string &error);

// Local save if needed, then for a cloud log (or a git log with a remote of
// its own) Subsurface's exchange with the server (fetch, then fast-forward,
// merge or push). When only this device's commits were sent, the log in
// memory is kept, and so is the undo history (as desktop Subsurface after a
// cloud save); when the cloud brought changes, the merged log is read again
// with its settings (as Subsurface-mobile). Writes {"status":…, "pending":n,
// "reloaded":true|false} with status "local" (log without account),
// "up_to_date", "pushed", "pulled", "merged", "offline" (saved locally,
// server unreachable; "cause" is "auth" when it answered and refused the
// credentials, otherwise "server") or "stopped" (sync failed; the local commits wait).
// After a reload the dives are new: list them again with
// list_loaded_dives(); the undo stack is cleared.
int sync(std::string &status_json, std::string &error);

// Progress of the cloud log's git work (Subsurface's set_git_update_cb):
// `progress` receives each message of the core, on the thread doing the
// work, e.g. "Sync with cloud storage", "Transfer from storage (30/80)",
// "Checkout from storage (12/40)", "Transfer to storage (3/5)", "Done
// syncing with cloud storage". Read-only: it never changes what is synced.
// nullptr stops it.
using sync_progress = void (*)(const char *message);
void set_sync_progress(sync_progress progress);

// Progress of reading a big file in pieces (a UDDF file of 2 MB or more is cut, edit.cpp): `progress`
// receives (pieces done, pieces in all) on the thread doing the read, first with done 0, then after each
// piece. A file read whole reports nothing. Used by import_count, import_dives and import_dives_files;
// the caller knows which of them is running. nullptr stops it.
using import_progress = void (*)(int done, int total);
void set_import_progress(import_progress progress);

// Local commits of the cloud log not yet on the server, newest first:
// [{"id":…, "summary":…, "message":…}]. Empty for a log without account.
int pending_changes(std::string &json);

// History of the configured logbook (task 2026-11-19-290): its versions are the commits of its local repository, read
// without network. `action` and `args` (strings): "info" -> {"head","remote","branch"}; "log" [skip, limit, changes 0|1]
// (bgit_history_log); "stats" [commit…]; "diff" [from, to]; "read" [commit, path]; "files" [commit, prefix] (the
// same JSON as bgit_history_*); "restore" [commit, message, path…] adds a commit with that version's content (all
// of it, or only the paths), reads the log again from it, and leaves the sending to sync(); "open" [commit] loads
// that version READ ONLY (no address: nothing can be saved or sent) and writes the dives as list_dives() does; "close"
// reads the logbook again (as list_cloud_cached_dives) and forgets the opened version. Errors: NO_REPOSITORY,
// UNKNOWN_COMMIT, BAD_PATH, BAD_ACTION, GIT_ERROR.
int history_call(const std::string &action, const std::vector<std::string> &args, std::string &json, std::string &error);

// The dives of the log in memory, as list_dives() returns them, without
// loading anything (plans left out).
int list_loaded_dives(std::string &json);

// Cloud write lock (plan, section 4). Writing to a cloud log is refused
// unless the account email equals `email` (the test account), or writes
// were enabled with the developer setting. Logs without account are not
// affected.
void set_cloud_test_email(const std::string &email);
void set_cloud_writes_enabled(bool enabled);

} // namespace benthic

#endif
