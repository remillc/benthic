# SPDX-License-Identifier: GPL-2.0
# The planner tests (tests/plan_test.cpp, tests/plan_oracle.cpp) and the import formats test
# (tests/import_formats_test.cpp, run by tests/android/run-import-formats.sh) as Android
# executables, built from the same sources, the same flags and the same
# dependencies as libbenthic.so (native/CMakeLists.txt), to be pushed to a
# device with tests/android/run.sh. Nothing here ships in the app.
# Run by tests/android/build.sh.
cmake_minimum_required(VERSION 3.22)
project(benthic_plan_tests LANGUAGES C CXX)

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
  "${COMPAT}/https_mbedtls.cpp"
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

# The core and the façade once, the two tests on top.
add_library(core_objs OBJECT ${SOURCES})
set(COMMON_COMPILE_OPTIONS -w -O2 "SHELL:-iquote ${COMPAT}/shadow" "SHELL:-include ${CMAKE_BINARY_DIR}/gen/build-defs.h")
set(COMMON_INCLUDES "${COMPAT}/qtshim" "${COMPAT}/gen" "${CMAKE_BINARY_DIR}/gen" "${ROOT}" "${SS}" "${SS}/libdivecomputer/include"
  "${DEPS}/include" "${DEPS}/include/libxml2")
foreach(target core_objs)
  target_compile_features(${target} PRIVATE cxx_std_20)
  target_compile_definitions(${target} PRIVATE BT_SUPPORT BLE_SUPPORT)
  target_compile_options(${target} PRIVATE ${COMMON_COMPILE_OPTIONS})
  target_include_directories(${target} PRIVATE ${COMMON_INCLUDES})
endforeach()

foreach(test plan_test plan_oracle import_formats_test)
  add_executable(${test} "${ROOT}/tests/${test}.cpp" $<TARGET_OBJECTS:core_objs>)
  target_compile_features(${test} PRIVATE cxx_std_20)
  target_compile_definitions(${test} PRIVATE BT_SUPPORT BLE_SUPPORT)
  target_compile_options(${test} PRIVATE ${COMMON_COMPILE_OPTIONS})
  target_include_directories(${test} PRIVATE ${COMMON_INCLUDES})
  target_link_directories(${test} PRIVATE "${DEPS}/lib")
  # As libbenthic.so: Mbed TLS replaced OpenSSL (native/CMakeLists.txt).
  target_link_libraries(${test} PRIVATE divecomputer git2 mbedtls mbedx509 mbedcrypto zip xslt xml2 sqlite3 z m log)
endforeach()
