#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0
# The Mac App Store build without Apple's certificates (task 2026-12-12-584): the sandboxed app of Electron's MAS
# variant (process.mas is true), signed ad hoc with the same entitlements as the real package, and an unsigned .pkg.
# It runs on a Mac and can be tried locally; the App Store refuses it (no Apple Distribution signature, no profile).
#   desktop/scripts/mas-adhoc.sh <arm64|x64>     after `node desktop/scripts/prepare.cjs mac-<arch>`
set -euo pipefail

arch="${1:?arm64 or x64}"
here="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$here/.." && pwd)"
out="$root/build/desktop/dist"
work="${RUNNER_TEMP:-$(mktemp -d)}/mas-$arch"
rm -rf "$work"
mkdir -p "$work/electron"

version="$(node -p "require('$here/node_modules/electron/package.json').version")"
zip="electron-v$version-mas-$arch.zip"
echo "Electron $version, MAS variant, $arch"
curl -fsSL -o "$work/$zip" "https://github.com/electron/electron/releases/download/v$version/$zip"
unzip -q "$work/$zip" -d "$work/electron"

cd "$here"
export CSC_IDENTITY_AUTO_DISCOVERY=false
appVersion="$(node -p "require('../app/package.json').version")"
npx electron-builder --mac dir "--$arch" --publish never \
  -c.productName=Benthic \
  -c.electronDist="$work/electron" \
  -c.extraMetadata.version="$appVersion"

app="$(find "$out" -maxdepth 2 -name '*.app' | head -n 1)"
[ -d "$app" ] || { echo "no .app in $out"; exit 1; }
echo "App: $app"

node "$here/scripts/mas-entitlements.cjs" "$work/main.plist"
main="$here/mas/entitlements.mas.inherit.plist"
child="$main"
mainPlist="$work/main.plist"

# Inside out: the libraries and frameworks, the helper apps and benthic-host (children of the sandbox), then the app.
find "$app/Contents" \( -name '*.dylib' -o -name '*.so' \) -print0 | xargs -0 -n1 codesign --force -s - 
find "$app/Contents/Frameworks" -maxdepth 1 -name '*.framework' -print0 | xargs -0 -n1 codesign --force -s -
find "$app/Contents/Frameworks" -maxdepth 1 -name '*.app' -print0 | xargs -0 -n1 codesign --force -s - --entitlements "$child"
[ -d "$app/Contents/Library/LoginItems" ] && find "$app/Contents/Library/LoginItems" -maxdepth 1 -name '*.app' -print0 | xargs -0 -n1 codesign --force -s - --entitlements "$child"
codesign --force -s - --entitlements "$child" "$app/Contents/Resources/bin/benthic-host"
# The StoreKit 2 helper (desktop/mas/storekit), next to the app's executable so that its main bundle is the app.
helper="$root/build/desktop/stage/mas/benthic-storekit"
if [ -x "$helper" ]; then
  cp "$helper" "$app/Contents/MacOS/benthic-storekit"
  codesign --force -s - --entitlements "$child" "$app/Contents/MacOS/benthic-storekit"
else
  echo "no StoreKit helper: run desktop/mas/storekit/build.sh $arch first"
fi
codesign --force -s - --entitlements "$mainPlist" "$app"
codesign --verify --deep --strict "$app"
echo '--- entitlements of the app'
codesign -d --entitlements :- "$app" 2>/dev/null || true
echo '--- entitlements of benthic-storekit'
codesign -d --entitlements :- "$app/Contents/MacOS/benthic-storekit" 2>/dev/null || true
echo '--- entitlements of benthic-host'
codesign -d --entitlements :- "$app/Contents/Resources/bin/benthic-host" 2>/dev/null || true

mkdir -p "$out/mas"
name="Benthic-$appVersion-mas-adhoc-$arch"
pkgbuild --component "$app" --install-location /Applications "$out/mas/$name.pkg"
ditto -c -k --keepParent "$app" "$out/mas/$name.app.zip"
ls -l "$out/mas"
echo "app: $(du -sh "$app" | cut -f1)" 
