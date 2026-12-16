#!/usr/bin/env bash
# Development only: gives a git worktree of Benthic the local files that git does not hold, copied from the main
# folder, so that an APK or a desktop build made there reaches the local server like one made in the main folder.
#
# Usage: tools/dev/worktree-setup.sh [main-folder]      (default: F:/projets/benthic)
#
# Without them a build from a worktree silently points to the production server, without development accounts and
# without the route badge (29 November 2026: the devices "lost" the local server after an APK built in a worktree):
#   - app/.env.local                                   VITE_SERVER_URL, VITE_DEV_ACCOUNTS, VITE_SHOW_ROUTE, …
#   - app/android/app/src/debug/assets/dev-ca.pem      the local stack's certificate authority (debug builds)
#   - build/android/{jniLibs,assets}                   the native core (native/build-android.sh)
#   - build/desktop/win-x64/bin                        the desktop core's helper (native/desktop/build.sh)
#   - desktop/oauth-clients.local.json                 the desktop's OAuth clients (Google sign-in, the personal clouds)
#   - third_party/subsurface/xslt                      read by the desktop stage (submodule not checked out)
set -euo pipefail
export MSYS_NO_PATHCONV=1

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
main="${1:-F:/projets/benthic}"
[ "$(cd "$main" && pwd)" != "$here" ] || { echo "This is the main folder: nothing to copy." >&2; exit 2; }

copy() { # copy <relative path>: a file or a folder, when the main folder has it
  local rel="$1"
  if [ -e "$main/$rel" ]; then
    mkdir -p "$here/$(dirname "$rel")"
    rm -rf "${here:?}/$rel"
    cp -r "$main/$rel" "$here/$rel"
    echo "copied   $rel"
  else
    echo "missing  $rel (not in $main)" >&2
  fi
}

copy app/.env.local
copy app/android/app/src/debug/assets/dev-ca.pem
copy build/android/jniLibs
copy build/android/assets
copy build/desktop/win-x64/bin
copy desktop/oauth-clients.local.json
[ -d "$here/third_party/subsurface/xslt" ] || copy third_party/subsurface/xslt
