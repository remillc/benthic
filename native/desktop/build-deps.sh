#!/bin/bash
# Builds the core dependencies as static libraries for a desktop target:
# zlib, Mbed TLS, libgit2 (HTTPS through Mbed TLS, no SSH), libxml2, libxslt,
# sqlite3, libzip, hidapi, libdivecomputer. Same options as native/build-deps.sh (Android), except that
# libdivecomputer reads USB HID dive computers through hidapi here (Android has no hidapi).
# On macOS there is no Mbed TLS: libgit2 uses the system's Secure Transport and CommonCrypto.
# Output: build/desktop/<target>/deps/{include,lib}
# usage: [TARGET=linux-x64|win-x64|mac-arm64|mac-x64] native/desktop/build-deps.sh
set -euo pipefail
source "$(dirname "$0")/env.sh"
SRC=$ROOT/build/desktop/src   # sources, shared by the targets
P=$DEPS
W=$OUT/work
mkdir -p "$SRC" "$P/lib" "$P/include" "$W"

clone() { # name url tag
  [ -d "$SRC/$1/.git" ] || git clone -q --depth 1 --branch "$3" "$2" "$SRC/$1"
}
clone zlib https://github.com/madler/zlib.git "$ZLIB_TAG"
case $TARGET in mac-*) APPLE_TLS=1 ;; *) APPLE_TLS= ;; esac
[ -n "$APPLE_TLS" ] || [ -d "$SRC/mbedtls/.git" ] || git clone -q --depth 1 --recurse-submodules --shallow-submodules --branch "$MBEDTLS_TAG" https://github.com/Mbed-TLS/mbedtls.git "$SRC/mbedtls"
# The core and libgit2 reach the network from two threads; libgit2's client
# speaks up to TLS 1.2. In the source's configuration, so that the installed
# headers, read by libgit2 and the core, say the same as the library.
# Done once (the sources are shared by the targets, which may build in parallel).
MBEDTLS_CONFIG=$SRC/mbedtls/include/mbedtls/mbedtls_config.h
if [ -z "$APPLE_TLS" ] && grep -q '^//#define MBEDTLS_THREADING_PTHREAD' "$MBEDTLS_CONFIG"; then
  sed -i.bak -E 's|^//(#define MBEDTLS_THREADING_(C\|PTHREAD))|\1|; s|^(#define MBEDTLS_SSL_(PROTO_TLS1_3\|TLS1_3_[A-Z0-9_]+))|//\1|' "$MBEDTLS_CONFIG"
  rm -f "$MBEDTLS_CONFIG.bak"
fi
clone libgit2 https://github.com/libgit2/libgit2.git "$LIBGIT2_TAG"
clone libxml2 https://github.com/GNOME/libxml2.git "$LIBXML2_TAG"
clone libxslt https://github.com/GNOME/libxslt.git "$LIBXSLT_TAG"
clone libzip https://github.com/nih-at/libzip.git "$LIBZIP_TAG"
clone hidapi https://github.com/libusb/hidapi.git "$HIDAPI_TAG"
if [ ! -f "$SRC/sqlite/sqlite3.c" ]; then
  mkdir -p "$SRC/sqlite"
  curl -fL --retry 3 "https://sqlite.org/$SQLITE_YEAR/sqlite-autoconf-$SQLITE_VERSION.tar.gz" |
    tar xz --strip-components=1 -C "$SRC/sqlite"
fi

cm() { # name [cmake options...] — rebuilt if the options change
  local name=$1; shift
  [ -f "$W/$name.done" ] && [ "$(cat "$W/$name.done")" = "$*" ] && return 0
  rm -rf "$W/$name"
  echo "== $TARGET : $name"
  cmake -S "$SRC/$name" -B "$W/$name" -G Ninja -Wno-dev ${CMAKE_TARGET_ARGS[@]+"${CMAKE_TARGET_ARGS[@]}"} \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$P" -DCMAKE_INSTALL_LIBDIR=lib \
    -DCMAKE_FIND_ROOT_PATH="$P" -DCMAKE_PREFIX_PATH="$P" -DBUILD_SHARED_LIBS=OFF \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON -DCMAKE_POLICY_VERSION_MINIMUM=3.5 "$@" >"$W/$name.log" 2>&1 || { tail -30 "$W/$name.log"; exit 1; }
  cmake --build "$W/$name" --target install -j"$JOBS" >>"$W/$name.log" 2>&1 || { tail -30 "$W/$name.log"; exit 1; }
  echo "$*" > "$W/$name.done"
}

# zlib: keep only the static library, named libz.a on every target.
cm zlib
rm -f "$P"/lib/libz.so* "$P"/lib/libz.dylib "$P"/lib/libzlib.dll.a "$P"/lib/libz.dll.a "$P"/bin/zlib1.dll "$P"/bin/libzlib.dll
[ -f "$P/lib/libz.a" ] || cp "$P/lib/libzlibstatic.a" "$P/lib/libz.a"

if [ -n "$APPLE_TLS" ]; then
  LIBGIT2_TLS=(-DUSE_HTTPS=SecureTransport -DUSE_SHA256=CommonCrypto)
else
  cm mbedtls -DENABLE_PROGRAMS=OFF -DENABLE_TESTING=OFF -DMBEDTLS_FATAL_WARNINGS=OFF -DGEN_FILES=OFF -DUSE_SHARED_MBEDTLS_LIBRARY=OFF
  LIBGIT2_TLS=(-DUSE_HTTPS=mbedTLS -DUSE_SHA256=Builtin)
fi

cm libgit2 "${LIBGIT2_TLS[@]}" -DUSE_SHA1=CollisionDetection -DUSE_WINHTTP=OFF \
  -DUSE_SSH=OFF -DBUILD_TESTS=OFF -DBUILD_CLI=OFF -DBUILD_EXAMPLES=OFF \
  -DUSE_BUNDLED_ZLIB=OFF -DREGEX_BACKEND=builtin -DUSE_HTTP_PARSER=builtin -DUSE_NTLMCLIENT=OFF -DUSE_GSSAPI=OFF
cm libxml2 -DLIBXML2_WITH_PYTHON=OFF -DLIBXML2_WITH_ICONV=OFF -DLIBXML2_WITH_ICU=OFF -DLIBXML2_WITH_LZMA=OFF \
  -DLIBXML2_WITH_ZLIB=OFF -DLIBXML2_WITH_PROGRAMS=OFF -DLIBXML2_WITH_TESTS=OFF -DLIBXML2_WITH_DOCS=OFF
cm libxslt -DLIBXSLT_WITH_PYTHON=OFF -DLIBXSLT_WITH_CRYPTO=OFF -DLIBXSLT_WITH_MODULES=OFF \
  -DLIBXSLT_WITH_PROFILER=OFF -DLIBXSLT_WITH_PROGRAMS=OFF -DLIBXSLT_WITH_TESTS=OFF
# libzip 1.5.1 has no ENABLE_BZIP2 or ENABLE_LZMA: it links bzip2 whenever it finds it (Ubuntu runners have it), so the
# search itself is turned off, as native/ios/build-deps.sh does.
cm libzip -DCMAKE_DISABLE_FIND_PACKAGE_BZip2=ON -DCMAKE_DISABLE_FIND_PACKAGE_LibLZMA=ON -DENABLE_BZIP2=OFF -DENABLE_LZMA=OFF -DENABLE_GNUTLS=OFF -DENABLE_MBEDTLS=OFF -DENABLE_OPENSSL=OFF \
  -DENABLE_COMMONCRYPTO=OFF -DENABLE_WINDOWS_CRYPTO=OFF -DBUILD_TOOLS=OFF -DBUILD_REGRESS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_DOC=OFF

if [ ! -f "$P/lib/libsqlite3.a" ]; then
  echo "== $TARGET : sqlite3"
  $CC -O2 -fPIC -DSQLITE_OMIT_LOAD_EXTENSION -c "$SRC/sqlite/sqlite3.c" -o "$W/sqlite3.o"
  $AR rcs "$P/lib/libsqlite3.a" "$W/sqlite3.o"
  cp "$SRC/sqlite/sqlite3.h" "$P/include/"
fi

# hidapi: hidraw on Linux (libudev, linked from the system), the system's HID API on Windows and macOS.
case $TARGET in
  linux-*) cm hidapi -DHIDAPI_WITH_LIBUSB=OFF -DHIDAPI_WITH_HIDRAW=ON -DHIDAPI_BUILD_HIDTEST=OFF ;;
  *) cm hidapi -DHIDAPI_BUILD_HIDTEST=OFF ;;
esac

# libdivecomputer: rebuilt when its options change (hidapi was added for USB HID on 5 December 2026).
LIBDC_OPTS="--without-libusb --with-hidapi=$HIDAPI_PC --without-bluez --disable-examples"
if [ ! -f "$P/lib/libdivecomputer.a" ] || [ "$(cat "$W/libdc.done" 2>/dev/null)" != "$LIBDC_OPTS" ]; then
  echo "== $TARGET : libdivecomputer"
  rm -rf "$W/libdc"; cp -r "$SS/libdivecomputer" "$W/libdc"
  # The hidapi just built is found first (a cross build has no other).
  (cd "$W/libdc" && autoreconf --install --force >/dev/null 2>&1 &&
   PKG_CONFIG_PATH="$P/lib/pkgconfig${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}" \
   ./configure ${CONFIGURE_HOST_ARGS[@]+"${CONFIGURE_HOST_ARGS[@]}"} --prefix="$P" --disable-shared --enable-static --with-pic \
     $LIBDC_OPTS CC="$CC" AR="$AR" RANLIB="$RANLIB" >"$W/libdc.log" 2>&1 &&
   make -j"$JOBS" >>"$W/libdc.log" 2>&1 && make install >>"$W/libdc.log" 2>&1) ||
    { tail -30 "$W/libdc.log"; exit 1; }
  # USB HID must be in: without it the EON Steel and G2 families would silently not download over USB.
  grep -q '^#define HAVE_HIDAPI 1' "$W/libdc/config.h" || { echo "libdivecomputer was configured without hidapi"; tail -30 "$W/libdc.log"; exit 1; }
  echo "$LIBDC_OPTS" > "$W/libdc.done"
fi
echo "dependencies ready in $P"
