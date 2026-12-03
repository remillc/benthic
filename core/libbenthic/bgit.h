// SPDX-License-Identifier: GPL-2.0
// Git on the device (docs/architecture.md, "Git on the device"): a few generic calls over libgit2 that move the files
// of a logbook's working copy to and from the Benthic server. The core never reads the format: JavaScript writes and
// reads the JSON files in the working copy's folder, and these calls clone, fetch and merge, commit a list of files,
// push, and tell what changed. They use libgit2 directly, not Subsurface's logbook functions (those are tied to the
// open divelog), and need neither init() nor the core's thread: any thread, one call at a time per working copy.
//
// The working copy is a plain folder of files with its `.git`; it is only ever touched by these calls (and by the
// files JavaScript writes), never by another git implementation.
//
// Results are JSON objects; errors are -1 with `error` set to a code, optionally followed by ": " and details:
//   BAD_ADDRESS     not an https address (http only after bgit_allow_http(true), for the development server)
//   BAD_CREDENTIALS a token with a space or a control character
//   EXISTS          clone: the folder already holds a working copy
//   NO_WORKING_COPY the folder holds no repository
//   BAD_PATH        a path that leaves the working copy, or points into .git
//   UNREACHABLE     no answer from the server, a 5xx, a TLS failure
//   REFUSED         the server refused the token (401, 403, 404) or a push
//   REJECTED        push: the server has commits the device does not (pull first)
//   CANCELLED       bgit_cancel() was called
//   GIT_ERROR       anything else libgit2 reports, with its message
// The token is only passed through: it is never kept, logged or put in an error text.
#ifndef BENTHIC_BGIT_H
#define BENTHIC_BGIT_H

#include <cstdint>
#include <functional>
#include <string>
#include <vector>

namespace benthic {

// Progress of a long call. `phase`: "receiving" (objects coming in; done/total are objects), "resolving" (indexing),
// "checkout" (files written; done/total are files), "sending" (objects going out). Called at most about ten times a
// second, always on the calling thread, and once more when a phase ends.
using BgitProgress = std::function<void(const char *phase, uint64_t done, uint64_t total)>;

// Who the server sees. `user` and `token` are the session's git credentials (Basic authentication).
struct BgitAuth {
	std::string user, token;
};

// Who the commits are made by.
struct BgitAuthor {
	std::string name = "Benthic", email = "noreply@benthicdivelog.app";
};

// http:// addresses are refused unless this is on. Only the development builds turn it on (the dev stack is plain
// http on 127.0.0.1 / 10.0.2.2); tests turn it on too.
void bgit_allow_http(bool allowed);

// Makes the running call stop as soon as libgit2 gives control back (then it fails with CANCELLED). Any thread.
// The flag is cleared when the next call starts.
void bgit_cancel();

// Makes the working copy `dir` from branch `branch` of `url` ("https://host/owner/repo.git", no credentials in it).
// Only that branch is fetched, no tags. A repository that has no such branch yet gives an empty working copy that
// will push it.  {"result":"cloned"|"empty", "head": sha|null}.
int bgit_clone(const std::string &url, const std::string &dir, const std::string &branch, const BgitAuth &auth,
		const BgitProgress &progress, std::string &json, std::string &error);

// Fetches the branch and merges it into the local one.
//   {"result":"upToDate"|"fastForward"|"merged"|"empty", "head": sha|null}
// "empty": the server has no such branch. On a conflict nothing changes on disk and the result is
//   {"result":"conflict", "ours": sha, "theirs": sha,
//    "files":[{"path", "base": text|null, "ours": text|null, "theirs": text|null}]}
// (null: the file does not exist on that side). The files that did not conflict are not listed: the merge is made
// again by bgit_commit() with `merge_parent` = "theirs". Renames are not detected. Contents must be UTF-8 text.
int bgit_pull(const std::string &dir, const std::string &branch, const BgitAuth &auth, const BgitAuthor &author,
	       const BgitProgress &progress, std::string &json, std::string &error);

// Stages `paths` (relative to the working copy, '/' separators; a path whose file is gone is staged as deleted) and
// commits them on the branch. {"commit": sha|null} (null: nothing changed). Other changes of the working copy are
// left alone.
// With `merge_parent` (the "theirs" of a conflict): the commit is the merge of the branch and that commit, in which
// the files of `paths` are taken from the working copy as the caller resolved them, every other file as the merge
// makes it; it has the two parents and the working copy is brought to it. Fails with GIT_ERROR if a conflict is left.
int bgit_commit(const std::string &dir, const std::vector<std::string> &paths, const std::string &message,
		 const BgitAuthor &author, const std::string &merge_parent, std::string &json, std::string &error);

// Sends the branch. {"result":"pushed"|"upToDate", "head": sha}. REJECTED when the server moved on.
int bgit_push(const std::string &dir, const std::string &branch, const BgitAuth &auth, const BgitProgress &progress,
	       std::string &json, std::string &error);

// What differs between the working copy and the last commit, for `paths` only when given (a status of the whole tree
// looks at every file). {"changes":[{"path", "state":"new"|"modified"|"deleted"}]}; unchanged files are not listed.
int bgit_status(const std::string &dir, const std::vector<std::string> &paths, std::string &json, std::string &error);

// Commits of the branch the server does not have, as of the last fetch or push. {"ahead": n, "behind": m}
// (all the commits when the server has no such branch).
int bgit_unpushed(const std::string &dir, const std::string &branch, std::string &json, std::string &error);

// {"head": sha|null, "remote": sha|null} (the server's branch as of the last fetch or push).
int bgit_head(const std::string &dir, const std::string &branch, std::string &json, std::string &error);

// The files of the last commit's index that start with `prefix` (all when empty). {"files":[…]}. No network.
int bgit_list_files(const std::string &dir, const std::string &prefix, std::string &json, std::string &error);

// --- History (task 2026-11-19-290): read the commits of a branch, restore an older state as a NEW commit. ---
// Nothing here rewrites history. They work on a working copy or on a bare repository (the core's own cache).

// The commits of `branch` (the local branch, else the server's as of the last fetch), newest first by time, `limit`
// (1..1000) after `skip`. {"commits":[{"id","time","author","summary","message","parents":[…],"changes":[{"path",
// "state"}] (with_changes: the difference with the first parent)}], "more": bool}. The commits adopted by
// bgit_history_adopt come after those of the branch.
int bgit_history_log(const std::string &dir, const std::string &branch, int skip, int limit, bool with_changes,
		      std::string &json, std::string &error);

// Brings the commits of `source_branch` of the repository in the folder `source` (the device's own logbook, from
// before the account) into `dir`, under refs/benthic/device/<head>, so that the history of the logbook before the
// account is read and restored from like any other. Nothing is sent anywhere and nothing is replaced: a head that is
// already there is left, and each new head of the source gets its own reference. A source that holds no repository
// or no such branch is not an error. {"result":"adopted"|"unchanged"|"none","head":sha|null}.
int bgit_history_adopt(const std::string &dir, const std::string &source, const std::string &source_branch,
			std::string &json, std::string &error);

// Counts of Subsurface's git format at each commit: {"stats":[{"id","dives","sites","pieces":n|null}]}. A dive is a
// "Dive" or "Dive-<n>" file; a site a "Site-*" file of 01-Divesites; the pieces are the files of gear/ (Benthic's branch).
int bgit_history_stats(const std::string &dir, const std::vector<std::string> &commits, std::string &json,
			std::string &error);

// {"changes":[{"path","state":"new"|"modified"|"deleted"}]} from commit `from` ("" = nothing) to commit `to`.
int bgit_history_diff(const std::string &dir, const std::string &from, const std::string &to, std::string &json,
		       std::string &error);

// A file as of a commit: {"text": string|null} (null: absent; also {"binary":true} for a file that is not UTF-8 text).
int bgit_history_read(const std::string &dir, const std::string &commit, const std::string &path, std::string &json,
		       std::string &error);

// The files of a commit that start with `prefix`: {"files":[…]}.
int bgit_history_files(const std::string &dir, const std::string &commit, const std::string &prefix, std::string &json,
			std::string &error);

// Adds a commit on top of the local `branch` whose content is that of `commit`: all of it when `paths` is empty, else
// only those paths (a folder or a file), the rest staying as the branch has it now (a path absent from `commit` is
// removed). A working copy follows. {"commit": sha|null} (null: nothing would change). UNKNOWN_COMMIT, BAD_PATH.
int bgit_history_restore(const std::string &dir, const std::string &branch, const std::string &commit,
			  const std::vector<std::string> &paths, const std::string &message, const BgitAuthor &author,
			  std::string &json, std::string &error);

// Makes the bare repository `into` (replaced if it exists) that reads the objects of `dir` and has the commit as its
// branch "v": a version that a reader of "<folder>[v]" can open, with nothing copied. {"branch":"v"}.
int bgit_history_borrow(const std::string &dir, const std::string &commit, const std::string &into, std::string &json,
			 std::string &error);

// --- The working copy of an account's data branch (docs/account-sync.md): plain files in, plain files out. ---

// One file to write into the working copy: `remove` deletes it, else `text` becomes its whole content.
struct BgitFile {
	std::string path;
	bool remove = false;
	std::string text;
};

// Writes or deletes files inside the working copy, creating folders as needed (a deleted file leaves no empty
// folder behind). The same path checks as bgit_commit(): BAD_PATH for an absolute path, "..", ".git" or an empty
// part, checked for all the files before any is touched. Nothing is staged or committed (bgit_commit does that).
// {"written":n,"deleted":m}.
int bgit_write(const std::string &dir, const std::vector<BgitFile> &files, std::string &json, std::string &error);

// The text of each path as of HEAD, in the same order: {"texts":[text|null,…]} (null: absent, or not UTF-8 text; a
// working copy with no commit yet gives nulls). BAD_PATH. No network.
int bgit_read(const std::string &dir, const std::vector<std::string> &paths, std::string &json, std::string &error);

// {"changes":[{"path","state":"new"|"modified"|"deleted"}]} from commit `from` ("" = nothing, so everything at `to`)
// to commit `to` ("" or "HEAD" = HEAD). UNKNOWN_COMMIT. No network.
int bgit_diff(const std::string &dir, const std::string &from, const std::string &to, std::string &json,
	       std::string &error);

// The paths that existed in some commit reachable from `branch`'s head but are absent from that head (deleted along
// its history; a path deleted then re-added is not listed), limited to those starting with one of `prefixes` when
// any is given: {"paths":[…]} (empty when the branch does not exist). No network.
int bgit_deleted_paths(const std::string &dir, const std::string &branch, const std::vector<std::string> &prefixes,
		       std::string &json, std::string &error);

// The paths of every file as of HEAD: {"files":[…]} (empty with no commit yet). No network.
int bgit_files(const std::string &dir, std::string &json, std::string &error);

// Removes the working copy's folder and everything in it. No error when it is already gone.
int bgit_remove(const std::string &dir, std::string &error);

} // namespace benthic

#endif
