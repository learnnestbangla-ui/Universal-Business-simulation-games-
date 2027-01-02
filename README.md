# Office Empire — Offline Business Tycoon

A complete, playable, offline 2.5D isometric business simulation for Android touchscreens, modeled on the four supplied reference designs.

**Build status:** `OfficeEmpire.apk` is built, signed (v1/v2/v3), aligned, zero-permission, and verified (96,880 bytes; 18/18 tests pass). It bundles a zero-dependency offline HTML5 + Canvas 2.5D engine inside a native Android WebView shell (`android/`). **Unity is not installed in this sandbox**, so no Unity C# project / AAB was produced; see [docs/PROGRESS_REPORT.md](docs/PROGRESS_REPORT.md) for the honest status.

## Quick start
```bash
node scripts/serve.js          # live preview on 0.0.0.0:8080
npm test                       # 15 automated simulation + UI tests
bash scripts/pack-android.sh   # bundle assets into android/app/src/main/assets/www
bash scripts/build-apk-native.sh # builds signed OfficeEmpire.apk (JDK + SDK tools)
```

## Features
Isometric city & cutaway offices · 10 buildings · 17 room types · 15 furniture items with grid placement/collision/rotation · 10 company sectors · employee hiring, training, promotion & FSM AI with A* movement · client contracts & projects · full accounting & charts · missions, achievements, research tree, random events · city districts, corporate blueprint, lucky spin, piggy bank, message board, E-Mobile · 3-slot versioned local saves with checksum, backup recovery & offline earnings · adaptive LOW/MEDIUM/HIGH graphics for 2GB Android devices.

## Docs
[Screen Inventory](docs/SCREEN_INVENTORY.md) · [UI Components](docs/UI_COMPONENTS.md) · [Architecture](docs/ARCHITECTURE.md) · [Progress Report](docs/PROGRESS_REPORT.md) · [Test Report](docs/TEST_REPORT.md) · [Installation](docs/INSTALLATION.md)
