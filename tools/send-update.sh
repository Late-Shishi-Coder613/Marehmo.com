#!/bin/bash
# Makes a signed update and sends it with beamit. Prints the code; the transfer waits about 10 minutes.
set -euo pipefail
cd "$(dirname "$0")/.."
f=$(python3 tools/offline.py update "$@")
echo "Update file: $f"
exec beamit send "$f"
