#!/usr/bin/env bash
# Builds patricia.js and patricia.wasm. Needs the Emscripten SDK (made with 7.0.5) on the PATH.
# Run it inside Patricia's "engine" folder after applying patricia-browser.patch.
set -e
em++ src/patricia.cpp -x c++ src/fathom/src/tbprobe.c -o patricia.js \
  -O3 -std=c++20 -ffast-math -msimd128 -mavx2 -DNDEBUG \
  -sENVIRONMENT=worker,node -sMODULARIZE -sEXPORT_NAME=Patricia -sEXPORTED_RUNTIME_METHODS=ccall \
  -sEXPORTED_FUNCTIONS=_patricia_init,_patricia_command -sINITIAL_MEMORY=134217728 -sSTACK_SIZE=16777216 \
  -sALLOW_MEMORY_GROWTH -sFILESYSTEM=0 -sFORCE_FILESYSTEM=0 -sNO_EXIT_RUNTIME=1
