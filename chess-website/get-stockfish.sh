#!/usr/bin/env bash
# Downloads Stockfish.js (lite, single-threaded build) from npm and copies the two files into ./public
set -e
cd "$(dirname "$0")"
mkdir -p public _sf
cd _sf
[ -f package.json ] || npm init -y >/dev/null 2>&1
npm install stockfish
JS=$(find node_modules/stockfish -name 'stockfish-*-lite-single.js' | head -1)
WASM=$(find node_modules/stockfish -name 'stockfish-*-lite-single.wasm' | head -1)
if [ -z "$JS" ] || [ -z "$WASM" ]; then
  echo "Could not find the lite single-threaded files inside node_modules/stockfish."
  echo "Look in that folder for the files whose names end in -lite-single.js and -lite-single.wasm and copy both into ./public"
  exit 1
fi
cp "$JS" "$WASM" ../public/
cd ..
echo "Copied:"; ls -la public | grep -i stockfish
echo
echo "Next: make sure the .js name matches SF_URL near the top of the engine code in public/index.html (currently stockfish-18-lite-single.js)."
