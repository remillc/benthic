# SPDX-License-Identifier: GPL-2.0
# Subsurface core (unmodified) + core/compat + façade, as a static library, for
# desktop targets (linux-x64, win-x64, mac-*), plus the test executables and,
# when desktop/host/ exists, the benthic-host executable.
# Run by native/desktop/build.sh. Options taken from native/CMakeLists.txt.
cmake_minimum_required(VERSION 3.22)
project(benthic_desktop LANGUAGES C CXX)

get_filename_component(ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../.." ABSOLUTE)
if(NOT SS)
  set(SS "${ROOT}/third_party/subsurface")
endif()
set(COMPAT "${ROOT}/core/compat")
if(NOT BC_BIN_DIR)
  set(BC_BIN_DIR "${CMAKE_BINARY_DIR}/bin")
endif()
# DEPS: prefix of the dependencies (native/desktop/build-deps.sh).

# List shared with poc/build.sh and native/CMakeLists.txt.
file(STRINGS "${COMPAT}/core-files.txt" CORE_FILES)
set(SOURCES "")
foreach(f ${CORE_FILES})
  # Subsurface's platform file: windows.cpp on Windows, unix.cpp elsewhere.
  if(WIN32 AND f STREQUAL "unix")
    set(f "windows")
  endif()
  list(APPEND SOURCES "${SS}/core/${f}.cpp")
endforeach()
# HTTPS: the system's on macOS (no encryption library of Benthic's own), Mbed TLS elsewhere.
if(APPLE)
  enable_language(OBJCXX)
  set(HTTPS_SOURCE "${COMPAT}/https_apple.mm")
  set_source_files_properties("${HTTPS_SOURCE}" PROPERTIES COMPILE_OPTIONS "-fobjc-arc")
else()
  set(HTTPS_SOURCE "${COMPAT}/https_mbedtls.cpp")
endif()
list(APPEND SOURCES
  "${COMPAT}/qthelper_compat.cpp"
  "${COMPAT}/notifier_compat.cpp"
  "${COMPAT}/cloud_compat.cpp"
  "${HTTPS_SOURCE}"
  "${COMPAT}/bluetooth_compat.cpp"
  "${COMPAT}/usb_serial_compat.cpp"
  "${COMPAT}/import-shearwater_compat.cpp"
  "${COMPAT}/import-cobalt_compat.cpp"
  "${COMPAT}/import-divinglog_compat.cpp"
  "${ROOT}/core/libbenthic/benthic.cpp"
  "${ROOT}/core/libbenthic/edit.cpp"
  "${ROOT}/core/libbenthic/tools.cpp"
  "${ROOT}/core/libbenthic/settings.cpp"
  "${ROOT}/core/libbenthic/plan.cpp"
  "${ROOT}/core/libbenthic/filter.cpp"
  "${ROOT}/core/libbenthic/account.cpp"
  "${ROOT}/core/libbenthic/stats.cpp"
  "${ROOT}/core/libbenthic/download.cpp"
  "${ROOT}/core/libbenthic/bgit.cpp")

file(WRITE "${CMAKE_BINARY_DIR}/gen/build-defs.h" "#define SUBSURFACE_SOURCE \"\"\n")

add_library(benthic_core STATIC ${SOURCES})
target_compile_features(benthic_core PUBLIC cxx_std_20)

# Flags shared by the library and the executables that include the façade.
set(BC_COMPILE_OPTIONS -w -O2
  "SHELL:-iquote ${COMPAT}/shadow"
  "SHELL:-include ${CMAKE_BINARY_DIR}/gen/build-defs.h")
set(BC_INCLUDES
  "${COMPAT}/qtshim" "${COMPAT}/gen" "${CMAKE_BINARY_DIR}/gen"
  "${ROOT}" "${SS}" "${SS}/libdivecomputer/include"
  "${DEPS}/include" "${DEPS}/include/libxml2")
# Subsurface's Bluetooth paths in core/libdivecomputer.cpp, with the transport
# of core/compat/bluetooth_compat.cpp.
set(BC_DEFINITIONS BT_SUPPORT BLE_SUPPORT)
if(WIN32)
  # Static libraries, as on the other targets; Subsurface's windows.cpp needs
  # a Windows 7 API level at least (Winsock, shlobj, registry).
  list(APPEND BC_DEFINITIONS LIBXML_STATIC LIBXSLT_STATIC LIBEXSLT_STATIC ZIP_STATIC NOMINMAX)
endif()

target_compile_options(benthic_core PRIVATE ${BC_COMPILE_OPTIONS})
target_compile_definitions(benthic_core PUBLIC ${BC_DEFINITIONS})
target_include_directories(benthic_core PUBLIC ${BC_INCLUDES})

# Link libraries, in dependency order. Static runtime on Windows.
# hidapi after libdivecomputer: its USB HID transport (USB HID dive computers, docs/architecture.md, section 16).
if(EXISTS "${DEPS}/lib/libhidapi-hidraw.a")
  set(BC_HIDAPI "${DEPS}/lib/libhidapi-hidraw.a")
else()
  set(BC_HIDAPI "${DEPS}/lib/libhidapi.a")
endif()
set(BC_LIBS "${DEPS}/lib/libdivecomputer.a" "${BC_HIDAPI}" "${DEPS}/lib/libgit2.a")
if(NOT APPLE)
  list(APPEND BC_LIBS "${DEPS}/lib/libmbedtls.a" "${DEPS}/lib/libmbedx509.a" "${DEPS}/lib/libmbedcrypto.a")
endif()
list(APPEND BC_LIBS "${DEPS}/lib/libzip.a" "${DEPS}/lib/libxslt.a" "${DEPS}/lib/libxml2.a"
  "${DEPS}/lib/libsqlite3.a" "${DEPS}/lib/libz.a")
if(WIN32)
  list(APPEND BC_LIBS pthread ws2_32 rpcrt4 crypt32 secur32 bcrypt advapi32 shell32 ole32 user32 shlwapi setupapi cfgmgr32 hid)
  target_link_options(benthic_core PUBLIC -static)
elseif(APPLE)
  list(APPEND BC_LIBS m iconv bz2 "-framework Foundation" "-framework CoreFoundation" "-framework Security" "-framework IOKit" "-framework AppKit")
else()
  list(APPEND BC_LIBS pthread dl m udev)
endif()
target_link_libraries(benthic_core PUBLIC ${BC_LIBS})

# Test executables: the same programs as poc/build.sh, against benthic_core.
# On Windows each executable carries a manifest that makes its narrow strings UTF-8.
set(BC_EXE_EXTRA "")
if(WIN32)
  enable_language(RC)
  set(BC_EXE_EXTRA "${CMAKE_CURRENT_SOURCE_DIR}/utf8.rc")
endif()

set(TESTS roundtrip facade)
foreach(t ${TESTS})
  add_executable(${t} "${ROOT}/tests/${t}.cpp" ${BC_EXE_EXTRA})
  target_compile_options(${t} PRIVATE ${BC_COMPILE_OPTIONS})
  target_link_libraries(${t} PRIVATE benthic_core)
endforeach()

# benthic-host: the desktop application's native host, written in desktop/host/.
file(GLOB HOST_SOURCES "${ROOT}/desktop/host/*.cpp")
if(HOST_SOURCES)
  add_executable(benthic-host ${HOST_SOURCES} ${BC_EXE_EXTRA})
  target_compile_options(benthic-host PRIVATE ${BC_COMPILE_OPTIONS})
  target_link_libraries(benthic-host PRIVATE benthic_core)
endif()

# Binaries in <build>/bin.
set_target_properties(${TESTS} PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${BC_BIN_DIR}")
if(HOST_SOURCES)
  set_target_properties(benthic-host PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${BC_BIN_DIR}")
endif()
