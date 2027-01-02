#!/usr/bin/env bash
# Bundles the offline game into the Android WebView app assets directory.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/android/app/src/main/assets/www"
rm -rf "$DEST"
mkdir -p "$DEST"
cp -R "$ROOT/index.html" "$ROOT/manifest.webmanifest" "$ROOT/icon.svg" "$ROOT/sw.js" "$ROOT/css" "$ROOT/js" "$DEST/"
echo "Packed offline game assets into $DEST"
