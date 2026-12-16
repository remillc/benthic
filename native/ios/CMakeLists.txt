# SPDX-License-Identifier: GPL-2.0
# Subsurface core (unmodified) + core/compat + facade, as a static library for
# iOS. Same sources and flags as Benthic's native/CMakeLists.txt, without the
# JNI bridge. Run by native/ios/build-ios.sh.
cmake_minimum_required(VERSION 3.22)
project(benthic_ios LANGUAGES C CXX OBJCXX)

option(BENTHIC_TESTS "Also build the test programs" OFF)

get_filename_component(ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../.." ABSOLUTE)
set(SS "${ROOT}/third_party/subsurface")
set(COMPAT "${ROOT}/core/compat")

file(STRINGS "${COMPAT}/core-files.txt" CORE_FILES)
set(SOURCES "")
foreach(f ${CORE_FILES})
  list(APPEND SOURCES "${SS}/core/${f}.cpp")
endforeach()
list(APPEND SOURCES
  "${COMPAT}/qthelper_compat.cpp"
  "${COMPAT}/notifier_compat.cpp"
  "${COMPAT}/cloud_compat.cpp"
  "${COMPAT}/https_apple.mm"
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

# Written once: a new time stamp at each configuration would rebuild the whole core.
if(NOT EXISTS "${CMAKE_BINARY_DIR}/gen/build-defs.h")
  file(WRITE "${CMAKE_BINARY_DIR}/gen/build-defs.h" "#define SUBSURFACE_SOURCE \"\"\n")
endif()

set(COMMON_OPTIONS -w -O2 -fvisibility=hidden
  "SHELL:-iquote ${COMPAT}/shadow"
  "SHELL:-include ${CMAKE_BINARY_DIR}/gen/build-defs.h")
set(COMMON_INCLUDES
  "${COMPAT}/qtshim" "${COMPAT}/gen" "${CMAKE_BINARY_DIR}/gen"
  "${ROOT}" "${SS}" "${SS}/libdivecomputer/include"
  "${DEPS}/include" "${DEPS}/include/libxml2")

function(benthic_setup target)
  target_compile_features(${target} PRIVATE cxx_std_20)
  target_compile_definitions(${target} PRIVATE BT_SUPPORT BLE_SUPPORT)
  target_compile_options(${target} PRIVATE ${COMMON_OPTIONS})
  target_include_directories(${target} PRIVATE ${COMMON_INCLUDES})
endfunction()

set_source_files_properties("${COMPAT}/https_apple.mm" PROPERTIES COMPILE_OPTIONS "-fobjc-arc")
add_library(core_objs OBJECT ${SOURCES})
benthic_setup(core_objs)

add_library(benthic STATIC $<TARGET_OBJECTS:core_objs>)

# The programs of Benthic's tests, unchanged, to be run in the simulator.
if(BENTHIC_TESTS)
  foreach(test roundtrip plan_test plan_oracle)
    add_executable(${test} "${ROOT}/tests/${test}.cpp" $<TARGET_OBJECTS:core_objs>)
    benthic_setup(${test})
    # A plain executable: on iOS, CMake would otherwise make an .app of it.
    set_target_properties(${test} PROPERTIES MACOSX_BUNDLE OFF)
    target_link_directories(${test} PRIVATE "${DEPS}/lib")
    target_link_libraries(${test} PRIVATE divecomputer git2 zip xslt xml2 sqlite3 z iconv m "-framework Foundation" "-framework Security" "-framework CoreFoundation")
  endforeach()
endif()
