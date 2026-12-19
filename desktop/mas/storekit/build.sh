#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0
# Builds benthic-storekit, the StoreKit 2 helper of the Mac App Store build (BenthicStoreKit.swift, tasks 586 and 587), into
# build/desktop/stage/mas/benthic-storekit. On a Mac with Xcode's command line tools; the mas job of the desktop workflow runs it.
#   desktop/mas/storekit/build.sh <arm64|x64>
set -euo pipefail

arch="${1:?arm64 or x64}"
case "$arch" in
  arm64) target=arm64-apple-macos12.0 ;;
  x64) target=x86_64-apple-macos12.0 ;;
  *) echo "arm64 or x64" >&2; exit 1 ;;
esac
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
out="$root/build/desktop/stage/mas"
mkdir -p "$out"
xcrun swiftc -O -parse-as-library -target "$target" -framework StoreKit "$here/BenthicStoreKit.swift" -o "$out/benthic-storekit"
file "$out/benthic-storekit"
# Signed ad hoc right away: the arm64 linker does this by itself, the x86_64 one does not. electron-builder signs the app's
# executable before this helper (same depth in Contents/MacOS), and codesign refuses a bundle executable whose sibling
# has no signature at all; the helper is then signed again with the App Store identity.
codesign --force -s - "$out/benthic-storekit"
