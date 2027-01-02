#!/usr/bin/env bash
# Builds the installable offline Android APK (and optionally AAB).
# Requires JDK 17+, Android SDK (API 35) and Gradle wrapper / gradle on PATH.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "== Checking Android build toolchain =="
MISSING=0
for tool in java gradle; do
  if ! command -v "$tool" >/dev/null 2>&1; then echo "MISSING: $tool"; MISSING=1; fi
done
if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ]; then
  echo "MISSING: ANDROID_HOME / ANDROID_SDK_ROOT"; MISSING=1
fi
if [ "$MISSING" -ne 0 ]; then
  echo "Cannot build APK here. Install JDK 17+, Android SDK Platform 35 + Build Tools, and Gradle 8.x."
  exit 1
fi
bash "$ROOT/scripts/pack-android.sh"
cd "$ROOT/android"
gradle assembleRelease
if [ "${1:-}" = "aab" ]; then gradle bundleRelease; fi
echo "APK: $ROOT/android/app/build/outputs/apk/release/app-release-unsigned.apk"
