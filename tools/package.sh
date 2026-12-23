#!/bin/bash
# Makes the backend copy: package-out/jfm-windows.zip (with portable Node) and jfm-small.zip (without; also unzips over an older copy).
# Both hold your update-key, so give them only to people you trust with updates. Reports, likes and old versions are left out.
set -euo pipefail
cd "$(dirname "$0")/.."; ROOT=$PWD; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
P=$W/JFM; mkdir -p "$P" package-out
python3 tools/offline.py backend "$P"
cp tools/pack/* "$P/"; chmod +x "$P/start-backend-mac-linux.sh"
node -e 'require("./src/build")(require("./src/store").load(),process.argv[1],true)' "$P/site"
(cd "$W" && rm -f "$ROOT/package-out/jfm-small.zip" && zip -qr -9 "$ROOT/package-out/jfm-small.zip" JFM)
if [ "${1:-}" != small ]; then
  V=$(curl -sSf https://nodejs.org/dist/index.json | python3 -I -c 'import sys,json; print(next(x["version"] for x in json.load(sys.stdin) if x["lts"] and "win-x64-zip" in x["files"]))')
  mkdir "$W/dl" "$P/node"; cd "$W/dl"; curl -sSfO "https://nodejs.org/dist/$V/node-$V-win-x64.zip"; curl -sSfO "https://nodejs.org/dist/$V/SHASUMS256.txt"
  grep " node-$V-win-x64.zip\$" SHASUMS256.txt | sha256sum -c
  unzip -q -j "node-$V-win-x64.zip" "node-$V-win-x64/node.exe" "node-$V-win-x64/LICENSE" -d "$P/node"
  cd "$W"; rm -f "$ROOT/package-out/jfm-windows.zip"; zip -qr -9 "$ROOT/package-out/jfm-windows.zip" JFM
fi
ls -lh "$ROOT/package-out"
