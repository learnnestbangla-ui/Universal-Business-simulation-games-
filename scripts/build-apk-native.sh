#!/usr/bin/env bash
# Builds the signed, installable Office Empire APK directly with JDK + Android SDK tools.
# Env (optional): JAVA_HOME, ANDROID_BUILD_TOOLS (dir containing aapt2/d8/apksigner/zipalign),
#                 ANDROID_JAR (path to android.jar), KEYSTORE, STOREPASS
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
java_bin="${JAVA_HOME:-/tmp/oe-tools/jdk}/bin"
BT="${ANDROID_BUILD_TOOLS:-/tmp/oe-tools/bt34/android-14}"
AJAR="${ANDROID_JAR:-/tmp/oe-tools/pl34/android-34/android.jar}"
export PATH="$java_bin:$BT:$PATH"
export JAVA_HOME="${JAVA_HOME:-/tmp/oe-tools/jdk}"
OUT="$ROOT/OfficeEmpire.apk"
BUILD="/tmp/oe-apk-build"

bash "$ROOT/scripts/pack-android.sh"
rm -rf "$BUILD"; mkdir -p "$BUILD/res" "$BUILD/obj" "$BUILD/dex" "$BUILD/gen"
cp -R "$ROOT/android/app/src/main/res/." "$BUILD/res/"

echo "== Compiling resources =="
"$BT/aapt2" compile --dir "$BUILD/res" -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/base.apk" -I "$AJAR" \
  --manifest "$ROOT/android/app/src/main/AndroidManifest.xml" \
  -R "$BUILD/res.zip" --auto-add-overlay \
  -A "$ROOT/android/app/src/main/assets" \
  --java "$BUILD/gen" --min-sdk-version 21 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0.0

echo "== Compiling Java host =="
"$java_bin/javac" -source 8 -target 8 -cp "$AJAR" -d "$BUILD/obj" \
  "$ROOT/android/app/src/main/java/com/officeempire/game/MainActivity.java" 2>&1 | grep -v "bootstrap class path" || true

echo "== Dexing =="
"$BT/d8" --min-api 21 --lib "$AJAR" --output "$BUILD/dex" "$BUILD/obj/com/officeempire/game/MainActivity.class"
(cd "$BUILD/dex" && zip -q "$BUILD/base.apk" classes.dex)

echo "== Aligning & signing =="
"$BT/zipalign" -f -p 4 "$BUILD/base.apk" "$BUILD/aligned.apk"
KS="${KEYSTORE:-$BUILD/officeempire.jks}"
PASS="${STOREPASS:-officeempire2027}"
if [ ! -f "$KS" ]; then
  "$java_bin/keytool" -genkeypair -keystore "$KS" -alias officeempire \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=Office Empire, OU=Game Studio, O=Office Empire, L=Bogura, S=Rajshahi, C=BD" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$PASS" --v1-signing-enabled true \
  --v2-signing-enabled true --out "$OUT" "$BUILD/aligned.apk"

echo "== Verifying APK =="
"$BT/apksigner" verify --verbose "$OUT" | head -12
"$BT/zipalign" -c -p 4 "$OUT"
"$BT/aapt2" dump badging "$OUT" | head -8
ls -lh "$OUT"
echo "SHA256: $(sha256sum "$OUT" | cut -d' ' -f1)"
