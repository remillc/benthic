#!/usr/bin/env bash
# Development only: prepares the path from the iOS Simulator (in the macOS VM) to the local Benthic development stack.
# Run it on Windows (Git Bash) after the stack and the VM are up; see native/ios/README.md, "Simulator against the
# local dev stack".
#
# Usage: tools/dev/ios-sim-relay.sh [--artifact <run-id>]
#
#   1. checks that the stack answers inside the WSL distro that runs QEMU (macos-vm): QEMU shows that distro's
#      loopback to the guest as 10.0.2.2, and Docker Desktop publishes the stack's 127.0.0.1 ports there too, so the
#      guest already reaches 10.0.2.2:8080, :3443 and :9000. Nothing is opened beyond loopback.
#   2. copies to the shared folder (served to the guest at http://10.0.2.2:8000): the Mac-side relay
#      (tools/dev/ios-sim-relay.py) and the stack's PUBLIC certificate authority (ca.pem, never ca.key);
#   3. with --artifact, downloads the Benthic-simulator-dev artifact of that iOS workflow run into the same folder;
#   4. prints the command that builds the development app in CI.
#
# Nothing has to be restarted after a reboot on this side: start Docker Desktop (the stack) and the VM, run this
# script again to check; inside macOS, start the relay again (README).
set -euo pipefail
export MSYS_NO_PATHCONV=1

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
server="${BENTHIC_SERVER_DIR:-$here/../benthic-server}"
# From a worktree: next to the main clone.
[ -d "$server" ] || server="$(cd "$(cd "$here" && git rev-parse --path-format=absolute --git-common-dir)/../.." && pwd)/benthic-server"
share="${BENTHIC_SIM_SHARE:-/f/machines-virtuelles/partage}/benthic-sim"
distro="${BENTHIC_VM_DISTRO:-macos-vm}"
run=""
[ "${1:-}" = "--artifact" ] && run="${2:?--artifact needs a run id}"

ca="$server/.data/tls/ca.pem"
[ -f "$ca" ] || { echo "Certificate authority missing: $ca (the stack creates it on its first start)." >&2; exit 1; }

echo "Checking the stack from the $distro distro (the guest's 10.0.2.2):"
wsl.exe -d "$distro" -- sh -c '
  ok=0
  curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:8080/v1/health && echo "  8080 API: ok" || { echo "  8080 API: no answer"; ok=1; }
  curl -ksS --max-time 5 -o /dev/null https://127.0.0.1:3443/ && echo "  3443 git front: ok" || { echo "  3443 git front: no answer"; ok=1; }
  curl -sS --max-time 5 -o /dev/null http://127.0.0.1:9000/ && echo "  9000 media storage: ok" || { echo "  9000 media storage: no answer"; ok=1; }
  exit $ok' || { echo "The stack does not answer in $distro: start Docker Desktop and the stack ($server/scripts/start.sh)." >&2; exit 1; }

mkdir -p "$share"
cp "$here/tools/dev/ios-sim-relay.py" "$share/ios-sim-relay.py"
cp "$ca" "$share/dev-ca.pem"
echo "Copied to $share: ios-sim-relay.py, dev-ca.pem"

if [ -n "$run" ]; then
  # gh is a Windows program: give it a Windows path (MSYS_NO_PATHCONV is set). The artifact holds Benthic-simulator.zip.
  tmp="$share/download-$run"
  mkdir -p "$tmp"
  gh run download "$run" -R remillc/benthic -n Benthic-simulator-dev -D "$(cygpath -m "$tmp")"
  mv -f "$tmp/Benthic-simulator.zip" "$share/Benthic-simulator-dev.zip"
  rmdir "$tmp"
  echo "Downloaded $share/Benthic-simulator-dev.zip"
fi

cat <<EOF

To build the development app for the simulator (the authority is public, it only lets the app trust this stack):

  gh workflow run ios.yml -R remillc/benthic --ref main -f dev_server=http://127.0.0.1:8080 -f dev_accounts=true \\
    -f dev_ca="\$(base64 -w0 '$ca')"

then: tools/dev/ios-sim-relay.sh --artifact <run-id>
EOF
