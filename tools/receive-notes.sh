#!/bin/bash
# Collects notes sent from an offline copy and adds them to the live inbox:  tools/receive-notes.sh CODE
set -euo pipefail
cd "$(dirname "$0")/.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
(cd offline && python3 -I -c 'import sys;sys.path.insert(0,".");from jfm_app.beamit import BeamIt;BeamIt().receive(sys.argv[1],sys.argv[2])' "$1" "$T")
f=$(ls "$T"/*.json | head -1)
DATA_DIR="$PWD/data" node tools/import-notes.js "$f"
