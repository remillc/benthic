#!/bin/bash
# Benthic POC — builds Subsurface's core (unmodified, without Qt) and the
# round-trip test program. Linux / WSL. Needs: g++ (C++20), autotools,
# pkg-config, libgit2, libxml2, libxslt, libzip, sqlite3, zlib.
#   Debian/Ubuntu: apt install build-essential autoconf automake libtool \
#                  pkg-config libgit2-dev libxml2-dev libxslt1-dev libzip-dev \
#                  libsqlite3-dev zlib1g-dev libssl-dev
# usage: poc/build.sh [build-dir]     (default: build/poc)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SS=$ROOT/third_party/subsurface
B=${1:-$ROOT/build/poc}
COMPAT=$ROOT/core/compat
JOBS=$(nproc 2>/dev/null || echo 4)

[ -f "$SS/core/dive.cpp" ] || { echo "missing $SS: run  git submodule update --init --recursive"; exit 1; }
mkdir -p "$B/obj" "$B/gen"

# 1. libdivecomputer (Subsurface fork, pinned by Subsurface itself), static.
if [ ! -f "$B/libdc/lib/libdivecomputer.a" ]; then
  rm -rf "$B/libdc-src"; cp -r "$SS/libdivecomputer" "$B/libdc-src"
  (cd "$B/libdc-src" && autoreconf --install --force >/dev/null 2>&1 &&
   ./configure --prefix="$B/libdc" --disable-shared --enable-static \
     --without-libusb --without-hidapi --without-bluez --disable-examples >/dev/null &&
   make -j"$JOBS" >/dev/null && make install >/dev/null)
fi

# 2. Generated headers.
# Written only when its text changes, so that its date does not rebuild every object that includes it.
defs=$(printf '#define SUBSURFACE_SOURCE "%s"' "$SS")
defs="$defs
$(printf '#define BENTHIC_XSLT_OVERRIDE "%s"' "$COMPAT/xslt")"
[ "$(cat "$B/gen/build-defs.h" 2>/dev/null)" = "$defs" ] || printf '%s\n' "$defs" > "$B/gen/build-defs.h"

# 3. Subsurface core files, compiled as they are.
# The list is shared with native/CMakeLists.txt (Android build).
CORE=$(cat "$COMPAT/core-files.txt")

FLAGS="-std=c++20 -O1 -w
 -iquote $COMPAT/shadow -I$COMPAT/qtshim -I$COMPAT/gen -I$B/gen
 -I$ROOT -I$SS -I$SS/libdivecomputer/include -I$B/libdc/include
 -include $B/gen/build-defs.h -DBT_SUPPORT -DBLE_SUPPORT
 $(pkg-config --cflags libgit2 libxml-2.0 libxslt libzip sqlite3)"

{ for f in $CORE; do echo "$SS/core/$f.cpp"; done
  echo "$COMPAT/qthelper_compat.cpp"; echo "$COMPAT/notifier_compat.cpp"
  echo "$COMPAT/cloud_compat.cpp"; echo "$COMPAT/https_openssl.cpp"; echo "$COMPAT/bluetooth_compat.cpp"; echo "$COMPAT/usb_serial_compat.cpp"
  echo "$COMPAT/import-shearwater_compat.cpp"; echo "$COMPAT/import-cobalt_compat.cpp"; echo "$COMPAT/import-divinglog_compat.cpp"
  echo "$ROOT/tests/roundtrip.cpp"; echo "$ROOT/tests/facade.cpp"; echo "$ROOT/tests/cloud.cpp"
  echo "$ROOT/tests/edit_roundtrip.cpp"; echo "$ROOT/tests/cloud_write.cpp"
  echo "$ROOT/tests/tools_test.cpp"; echo "$ROOT/tests/plan_test.cpp"
  echo "$ROOT/tests/account_test.cpp"; echo "$ROOT/tests/git_remote_test.cpp"; echo "$ROOT/tests/plan_oracle.cpp"
  echo "$ROOT/core/libbenthic/benthic.cpp"; echo "$ROOT/core/libbenthic/edit.cpp"
  echo "$ROOT/core/libbenthic/tools.cpp"
  echo "$ROOT/core/libbenthic/settings.cpp"; echo "$ROOT/core/libbenthic/plan.cpp"
  echo "$ROOT/core/libbenthic/filter.cpp"; echo "$ROOT/core/libbenthic/account.cpp"
  echo "$ROOT/core/libbenthic/stats.cpp"; echo "$ROOT/tests/stats_test.cpp"
  echo "$ROOT/core/libbenthic/download.cpp"; echo "$ROOT/core/libbenthic/bgit.cpp"; echo "$ROOT/tests/bgit_test.cpp"; echo "$ROOT/tests/download_test.cpp"; echo "$ROOT/tests/cylinder_reorder_test.cpp"; echo "$ROOT/tests/cylinder_delete_test.cpp"; echo "$ROOT/tests/fit_import_test.cpp"; echo "$ROOT/tests/multi_dive_test.cpp"; echo "$ROOT/tests/import_formats_test.cpp"; echo "$ROOT/tests/import_csv_test.cpp"; echo "$ROOT/tests/save_logbook_test.cpp"; echo "$ROOT/tests/json_int64_test.cpp"; echo "$ROOT/tests/uddf_pieces_test.cpp"; } > "$B/sources.txt"

# An object is rebuilt when its source or any header it includes is newer (the .d file g++ writes beside it,
# -MMD): a header changed by a new Subsurface pin or by libbenthic rebuilds every object that reads it. Without
# that, objects built against the former headers were linked with new ones, and build/poc/plan asked for 94 TB
# (11 December 2026). Compiled again in full when the flags change (BT_SUPPORT and BLE_SUPPORT enable
# Subsurface's Bluetooth paths in core/libdivecomputer.cpp, see bluetooth_compat.cpp).
if [ "$(cat "$B/flags.txt" 2>/dev/null)" != "$FLAGS" ]; then
  rm -f "$B"/obj/*.o "$B"/obj/*.d
  printf '%s' "$FLAGS" > "$B/flags.txt"
fi

# Whether the object $1 is up to date: it exists, has its .d, and is newer than every file listed there.
fresh() {
  local o=$1 d=${1%.o}.d f
  [ -f "$o" ] && [ -f "$d" ] || return 1
  for f in $(sed -e 's/^[^:]*://' -e 's/\\$//' "$d" | tr -s ' \t' '\n' | grep -v ':$'); do
    [ "$f" -nt "$o" ] && return 1
  done
  return 0
}
export -f fresh
export FLAGS B
xargs -P"$JOBS" -I{} bash -c 'o="$B/obj/$(basename {} .cpp).o"; fresh "$o" || g++ $FLAGS -MMD -MP -c {} -o "$o"' < "$B/sources.txt"

# 4. Link.
OBJS=$(ls "$B"/obj/*.o | grep -Ev '/(roundtrip|facade|cloud|edit_roundtrip|cloud_write|tools_test|plan_test|plan_oracle|account_test|git_remote_test|stats_test|download_test|cylinder_reorder_test|cylinder_delete_test|fit_import_test|multi_dive_test|import_formats_test|import_csv_test|save_logbook_test|json_int64_test|uddf_pieces_test|benthic|edit|tools|settings|plan|filter|account|stats|download|bgit|bgit_test)[.]o$')
FACADE="$B/obj/benthic.o $B/obj/edit.o $B/obj/tools.o $B/obj/settings.o $B/obj/plan.o $B/obj/filter.o $B/obj/account.o $B/obj/stats.o $B/obj/download.o $B/obj/bgit.o"
LIBS="$B/libdc/lib/libdivecomputer.a $(pkg-config --libs libgit2 libxml-2.0 libxslt libzip sqlite3) -lssl -lcrypto -lz -lm"
g++ $OBJS $FACADE "$B/obj/roundtrip.o" -o "$B/roundtrip" $LIBS
g++ $OBJS $FACADE "$B/obj/facade.o" -o "$B/facade" $LIBS
g++ $OBJS $FACADE "$B/obj/cloud.o" -o "$B/cloud" $LIBS
g++ $OBJS $FACADE "$B/obj/edit_roundtrip.o" -o "$B/edit-roundtrip" $LIBS
g++ $OBJS $FACADE "$B/obj/cloud_write.o" -o "$B/cloud-write" $LIBS
g++ $OBJS $FACADE "$B/obj/tools_test.o" -o "$B/tools" $LIBS
g++ $OBJS $FACADE "$B/obj/plan_test.o" -o "$B/plan" $LIBS
g++ $OBJS $FACADE "$B/obj/plan_oracle.o" -o "$B/plan-oracle" $LIBS
g++ $OBJS $FACADE "$B/obj/account_test.o" -o "$B/account" $LIBS
g++ $OBJS $FACADE "$B/obj/git_remote_test.o" -o "$B/git-remote" $LIBS
g++ $OBJS $FACADE "$B/obj/stats_test.o" -o "$B/stats" $LIBS
g++ $OBJS $FACADE "$B/obj/download_test.o" -o "$B/download" $LIBS
g++ $OBJS $FACADE "$B/obj/cylinder_reorder_test.o" -o "$B/cylinder-reorder" $LIBS
g++ $OBJS $FACADE "$B/obj/cylinder_delete_test.o" -o "$B/cylinder-delete" $LIBS
g++ $OBJS $FACADE "$B/obj/fit_import_test.o" -o "$B/fit-import" $LIBS
g++ $OBJS $FACADE "$B/obj/multi_dive_test.o" -o "$B/multi-dive" $LIBS
g++ $OBJS $FACADE "$B/obj/import_formats_test.o" -o "$B/import-formats" $LIBS
g++ $OBJS $FACADE "$B/obj/import_csv_test.o" -o "$B/import-csv" $LIBS
g++ $OBJS $FACADE "$B/obj/save_logbook_test.o" -o "$B/save-logbook" $LIBS
g++ $OBJS $FACADE "$B/obj/bgit_test.o" -o "$B/bgit-test" $LIBS
g++ $OBJS $FACADE "$B/obj/json_int64_test.o" -o "$B/json-int64" $LIBS
g++ $OBJS $FACADE "$B/obj/uddf_pieces_test.o" -o "$B/uddf-pieces" $LIBS
# No part of the core: the header alone.
g++ -std=c++20 -O1 -I"$ROOT" "$ROOT/tests/http_response_test.cpp" -o "$B/http-response"
echo "built $B/account $B/git-remote $B/stats $B/download $B/plan $B/tools $B/roundtrip $B/facade $B/cloud $B/edit-roundtrip $B/cloud-write $B/multi-dive $B/import-formats $B/import-csv $B/save-logbook"
