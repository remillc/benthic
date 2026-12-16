#!/bin/bash
# SPDX-License-Identifier: GPL-2.0
# Builds the core for iOS and packages it:
#   build/ios/BenthicCore.xcframework   the core and all its dependencies
#   build/ios/assets/                     SampleDivesV2.ssrf and Subsurface's stylesheets
# The test programs are built for the slice sim-arm64, the one the runner can run.
# usage: native/ios/build-ios.sh [slice...]     (default: every slice)
set -euo pipefail
source "$(dirname "$0")/env.sh"
SLICES=${*:-$ALL_SLICES}
bash "$ROOT/native/ios/build-deps.sh" $SLICES

for S in $SLICES; do
  slice "$S"
  echo "== $S : core"
  B=$OUT/core/$S
  TESTS=OFF
  [ "$S" = sim-arm64 ] && TESTS=ON
  cmake -S "$ROOT/native/ios" -B "$B" -G Ninja -Wno-dev $(cmake_slice_args) \
    -DCMAKE_BUILD_TYPE=Release -DDEPS="$OUT/deps/$S" -DBENTHIC_TESTS="$TESTS" >/dev/null
  cmake --build "$B" -j"$JOBS"

  # One archive per slice, holding the core and everything it needs.
  D=$OUT/deps/$S/lib
  mkdir -p "$OUT/merged/$S"
  xcrun libtool -static -no_warning_for_no_symbols -o "$OUT/merged/$S/libBenthicCore.a" "$B/libbenthic.a" \
    "$D/libdivecomputer.a" "$D/libgit2.a" \
    "$D/libzip.a" "$D/libxslt.a" "$D/libxml2.a" "$D/libsqlite3.a"
done

rm -rf "$OUT/headers"
mkdir -p "$OUT/assets/xslt" "$OUT/headers/core/libbenthic" "$OUT/headers/core/compat"
cp "$(dirname "$0")/../../core/sample/SampleLogbook.ssrf" "$OUT/assets/SampleDivesV2.ssrf"
cp "$SS"/xslt/*.xsl* "$OUT/assets/xslt/"
# Benthic's own copies (core/compat/xslt/) replace Subsurface's of the same name.
cp "$(dirname "$0")"/../../core/compat/xslt/*.xsl* "$OUT/assets/xslt/"
# TLS is the system's (Secure Transport): no list of authorities ships with the app. The file stays,
# empty, for the extra authority of a development build (see the workflow).
: > "$OUT/assets/cacert.pem"
cp "$ROOT"/core/libbenthic/*.h "$OUT/headers/core/libbenthic/"
cp "$ROOT/core/compat/bt_transport.h" "$OUT/headers/core/compat/"

# The xcframework needs every slice; a partial build stops here.
for S in $ALL_SLICES; do
  [ -f "$OUT/merged/$S/libBenthicCore.a" ] || { echo "slice $S not built: no xcframework"; exit 0; }
done
mkdir -p "$OUT/merged/sim"
xcrun lipo -create "$OUT/merged/sim-arm64/libBenthicCore.a" "$OUT/merged/sim-x86_64/libBenthicCore.a" \
  -output "$OUT/merged/sim/libBenthicCore.a"
rm -rf "$OUT/BenthicCore.xcframework"
xcodebuild -create-xcframework \
  -library "$OUT/merged/device-arm64/libBenthicCore.a" -headers "$OUT/headers" \
  -library "$OUT/merged/sim/libBenthicCore.a" -headers "$OUT/headers" \
  -output "$OUT/BenthicCore.xcframework"
ls -l "$OUT"/merged/*/libBenthicCore.a
