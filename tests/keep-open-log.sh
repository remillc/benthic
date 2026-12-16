#!/bin/bash
# Signing out of Benthic+ without erasing the copy (15 December 2026): keep_open_log saves the log in memory as a new
# log without account. Checks that the new log has every dive and the same sites, that it has no remote, that the
# source log is byte-identical after, and that an existing log is never written over (KEEP_TARGET_EXISTS).
#
# usage: keep-open-log.sh <build/poc dir> <workdir> [sample]
B=$1; W=$2; S=${3:-third_party/subsurface/dives/SampleDivesV2.ssrf}
pass=0; fail=0
ok() { pass=$((pass+1)); echo "PASS $1"; }
ko() { fail=$((fail+1)); echo "FAIL $1"; }
sum() { (cd "$1" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1); }

rm -rf "$W"; mkdir -p "$W/home"
export HOME="$W/home"
git init -q -b main "$W/account"
N=$("$B/facade" import "$S" "$W/account[main]" 2>/dev/null | tail -1)
[ "${N:-0}" -gt 0 ] && ok "fixture has $N dives" || { ko "fixture has no dive"; exit 1; }
BEFORE=$(sum "$W/account")

OUT=$("$B/facade" keep "$W/account[main]" "$W/carnet.new[main]" 2>/dev/null)
[ "$OUT" = "kept=$N" ] && ok "kept $N dives" || ko "keep: $OUT"
[ "$(sum "$W/account")" = "$BEFORE" ] && ok "the account's copy is not touched" || ko "the account's copy changed"
[ -z "$(git -C "$W/carnet.new" remote)" ] && ok "the new log has no remote" || ko "the new log has a remote"
A=$("$B/facade" list "$W/account[main]" 2>/dev/null | tail -1)
K=$("$B/facade" list "$W/carnet.new[main]" 2>/dev/null | tail -1)
[ -n "$A" ] && [ "$A" = "$K" ] && ok "the new log lists the same dives" || ko "the dives differ"
AS=$(git -C "$W/account" ls-tree -r --name-only main | grep -c '^01-Divesites/')
KS=$(git -C "$W/carnet.new" ls-tree -r --name-only main | grep -c '^01-Divesites/')
[ "$AS" = "$KS" ] && ok "the same $AS sites" || ko "sites: $AS then $KS"

HEAD=$(git -C "$W/carnet.new" rev-parse main)
OUT=$("$B/facade" keep "$W/account[main]" "$W/carnet.new[main]" 2>/dev/null)
[ "$OUT" = "error=KEEP_TARGET_EXISTS" ] && ok "an existing log is refused" || ko "existing log: $OUT"
[ "$(git -C "$W/carnet.new" rev-parse main)" = "$HEAD" ] && ok "the existing log is not written" || ko "the existing log was written"

echo "keep-open-log: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
