# Office Empire — Installation & Running

## Direct APK install (ready to download)
- File: `OfficeEmpire.apk` — 96,880 bytes (94.6 KB), signed with v1/v2/v3, zipaligned, zero permissions.
- Requires **Android 5.0 (API 21) or newer**, landscape touchscreen, ~2 GB RAM recommended, ~2 MB app storage + local save data (~few hundred KB).
- Download the APK and open it on your Android phone (allow installation from this source), or `adb install -r OfficeEmpire.apk`.
- Tested build integrity: `apksigner verify`, `zipalign -c`, `aapt2 dump badging`, DEX inspection and bundled-game boot/gameplay harness (18/18 tests).

## Play right now (offline-capable web / PWA)
1. Open the live preview URL provided by the running server (`node scripts/serve.js`, binds `0.0.0.0:8080`) in a landscape browser.
2. On Android Chrome: menu → **Add to Home screen / Install app** to get a fullscreen landscape offline icon. The service worker precaches every asset so it launches without internet after first load.
3. Opening `index.html` directly from storage also works (classic scripts, no ES-module CORS requirement; service worker is skipped on `file:`).

## Install on Android as a native app (APK)
Requires **JDK 17+**, **Android SDK Platform 35 + Build Tools**, and **Gradle 8.x**:

```bash
bash scripts/build-apk.sh aab
# APK: android/app/build/outputs/apk/release/app-release-unsigned.apk
# AAB: android/app/build/outputs/bundle/release/app-release.aab
```
Sign the unsigned APK with `apksigner` / your keystore, then install:
```bash
adb install -r app-release-signed.apk
```
The Android manifest requests **no INTERNET permission** — the installed app is fully offline. Game progress is stored in the app's private WebView localStorage; use Settings → Save Data for manual slots and backups.

## Run tests
```bash
npm install --save-dev jsdom
npm test
```

## Re-pack game assets into the Android app after edits
```bash
bash scripts/pack-android.sh
```
