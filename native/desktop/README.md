# Desktop build of the core

Builds Subsurface's core (unmodified) + `core/compat` + the façade `core/libbenthic` as a
static library `benthic_core`, with the test programs `roundtrip` and `facade` (and
`benthic-host` when `desktop/host/` exists). Mbed TLS is the TLS library on every target except macOS, which uses the system's Secure Transport (libgit2) and NSURLSession (`core/compat/https_apple.mm`), with no encryption library of its own.

Targets: `linux-x64`, `win-x64` (cross-compiled from Linux or WSL with llvm-mingw, UCRT,
C++ runtime linked statically), `mac-arm64` and `mac-x64` (native clang on macOS).

## Build

Needs: cmake, ninja, autoconf, automake, libtool, pkg-config, curl, git, a C/C++ compiler.

```sh
git submodule update --init third_party/subsurface
git -C third_party/subsurface submodule update --init libdivecomputer
TARGET=win-x64 native/desktop/install-llvm-mingw.sh   # once, win-x64 only: installs under ~
native/desktop/build.sh linux-x64                      # or win-x64, mac-arm64, mac-x64
```

Output goes to `build/desktop/<target>/`: `deps/` (static dependencies), `lib/libbenthic_core.a`,
`bin/` (programs; `.exe` on Windows). `native/desktop/build-deps.sh` alone builds the dependencies.
Dependency sources are cached in `build/desktop/src/`. `SS=<path>` overrides the Subsurface checkout.

## Proof

```sh
tests/run-roundtrip.sh build/desktop/linux-x64/bin/roundtrip build/rt \
  third_party/subsurface/dives/*.xml third_party/subsurface/dives/*.ssrf
```

Expected: `passed: 100  failed: 0`. On Windows the same script runs the `.exe` through WSL interop.

## Notes

- Windows uses Subsurface's `core/windows.cpp` instead of `core/unix.cpp` (chosen in CMake).
- `core/compat/https_mbedtls.cpp` has a Winsock branch. Mbed TLS has no system certificate
  store: the application passes a PEM file with `benthic_https_set_ca_file()` on every target.
- CI: `.github/workflows/desktop.yml`, manual only.
- Windows executables embed `utf8.manifest` (UTF-8 active code page): `argv` and narrow paths are UTF-8, as the core expects.
- macOS is not tested here; `build-deps.sh` and the CMake file use only portable options (`sed -i.bak`, `-arch`).
