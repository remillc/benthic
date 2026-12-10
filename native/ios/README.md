# iOS build

The iPhone and iPad app is built on a Mac, or by the `iOS` workflow on a
GitHub macOS runner (`.github/workflows/ios.yml`). It uses the same web layer
(`app/`), the same Subsurface core and the same dependency versions
(`native/env.sh`) as Android.

## Encryption: the operating system's only

The iOS app links no encryption library of its own, so that its Info.plist can
declare `ITSAppUsesNonExemptEncryption = NO` (export compliance, option A).
libgit2 is built with `USE_HTTPS=SecureTransport` and `USE_SHA256=CommonCrypto`
(its SHA-1 stays `CollisionDetection`, libgit2's own hash code, not an
encryption library); the core's own HTTPS calls (`core/compat/https_apple.mm`)
go through NSURLSession. There is no Mbed TLS in the iOS build and no bundled
list of authorities (`cacert.pem` is empty). The macOS desktop helper is built
the same way (`native/desktop/build-deps.sh`, targets `mac-*`); Android, Windows
and Linux keep Mbed TLS (`core/compat/https_mbedtls.cpp`). Check:
`nm`/`otool -L` on the built library show no `mbedtls_` or `EVP_` symbols.

## What is where

- `native/ios/build-ios.sh` builds Subsurface's core, the compatibility layer,
  the facade and their dependencies into `build/ios/BenthicCore.xcframework`,
  for iPhone (arm64) and the simulator (arm64 and x86_64).
- `native/ios/prepare-app.sh` puts the framework, its headers and its assets in
  the plugin (`plugins/benthic-core/ios/`), builds the web layer and runs
  `cap sync ios`.
- `plugins/benthic-core/ios/Plugin/` is the Swift side of the plugin, the
  counterpart of the Kotlin side in `plugins/benthic-core/android/`; its pod
  is `plugins/benthic-core/BenthicCore.podspec`.
- `app/ios/` is the Capacitor iOS project (icon, launch screen, Info.plist).
- `tests/ios/` runs the round-trip and planner tests in a simulator
  (`run-simulator.sh`; expected round-trip result: 100 passed,
  0 failed), starts the app (`run-app.sh`) and starts the app many times
  (`run-launches.sh`).

## Building on a Mac

```sh
git submodule update --init --recursive
brew install autoconf automake libtool ninja cmake
bash native/ios/build-ios.sh
bash tests/ios/run-simulator.sh
bash native/ios/prepare-app.sh
open app/ios/App/App.xcworkspace
```

## The workflow

It runs on `main` when the native side changes, and by hand (Actions → iOS →
Run workflow) on any branch. The `Benthic-simulator` artifact is the app for
the simulator, to upload to Appetize. The minimum iOS version is 15.0 (App Store Connect's
minimum from April 2027, ITMS-90068): `IOS_MIN` in `native/ios/env.sh`, the
Xcode project, the Podfile and the plugin's podspec move together.

## Simulator against the local dev stack

Development only: the simulator app (in the macOS VM) signs in with the
development accounts and syncs with the Benthic+ stack running on Windows
(`benthic-server`, docs/dev-accounts.md). Never for TestFlight: the workflow
refuses `testflight` with the development inputs.

How it connects: QEMU shows the loopback of the `macos-vm` WSL distro to the
guest as `10.0.2.2`, and Docker Desktop publishes the stack's `127.0.0.1` ports
there too, so the Mac reaches the stack at `10.0.2.2:8080` (API), `:3443` (git,
https) and `:9000` (media). The server hands out `127.0.0.1` addresses
(repository `https://127.0.0.1:3443/...`), so a small relay in macOS
(`tools/dev/ios-sim-relay.py`, loopback only) makes the Mac's `127.0.0.1`
lead to `10.0.2.2`; the simulator shares the Mac's network, and the app is
built for `http://127.0.0.1:8080`, like an Android phone over adb reverse.

The development build (by hand, from the workflow) carries
`VITE_SERVER_URL`, `VITE_DEV_ACCOUNTS=1` and `VITE_SHOW_ROUTE=1`, an App
Transport Security exception (`NSAllowsLocalNetworking`, added to Info.plist in
the workflow only) and the stack's certificate authority appended to the
plugin's `cacert.pem`. Only the core's own HTTPS calls read that file (extra
trusted authority); the git code (libgit2) uses the system's trust store, so
the authority must also be in the simulator's keychain:
`xcrun simctl keychain booted add-root-cert ca.pem`. The authority is public; its key (`ca.key`) never leaves the server folder. If the
stack is reset and makes a new authority, build again.

On Windows (Git Bash), with the stack and the VM running:

```sh
tools/dev/ios-sim-relay.sh        # checks 8080/3443/9000 as the VM sees them, copies the relay and ca.pem to the share
gh workflow run ios.yml -R remillc/benthic --ref main -f dev_server=http://127.0.0.1:8080 \
  -f dev_accounts=true -f dev_ca="$(base64 -w0 ../benthic-server/.data/tls/ca.pem)"
tools/dev/ios-sim-relay.sh --artifact <run-id>   # puts Benthic-simulator-dev.zip in the share
```

In macOS, Terminal (leave the window open while testing; after a restart of
the Mac, run the last line again):

```sh
mkdir -p ~/benthic-sim && cd ~/benthic-sim
curl -fO http://10.0.2.2:8000/benthic-sim/Benthic-simulator-dev.zip -fO http://10.0.2.2:8000/benthic-sim/ios-sim-relay.py
rm -rf App.app && unzip -q Benthic-simulator-dev.zip
python3 ios-sim-relay.py
```

Then drag `~/benthic-sim/App.app` onto each simulator window (iPhone, iPad);
it replaces the app already installed. In the app: « Se connecter » →
« Continuer avec Google » → the simulated sheet.
