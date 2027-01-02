# Office Empire — Test Report

Command: `npm test` (Node 22 built-in test runner + jsdom 27)

| Suite | Tests | Result |
|---|---|---|
| `tests/sim.test.js` — data models, economy duplicate guard, construction, upgrades/relocation, furniture collision, employee hire/train/FSM, companies & project completion, missions/achievements/research/events, versioned save + backup recovery + offline earnings | 9 | 9 pass |
| `tests/ui.test.js` — HUD boot, all screen renderers + tabs, all popup renderers, 26 routes via dispatcher, live gameplay actions, exhaustive `data-act` coverage | 6 | 6 pass |
| `tests/apk.test.js` — APK signature (v1/v2/v3), zipalign, zero-permission offline manifest, byte-identical bundled assets, **launch + essential gameplay simulation from APK-extracted bundle** | 3 | 3 pass |
| **Total** | **18** | **18 pass, 0 fail** |

## Built APK verification
- File: `OfficeEmpire.apk`
- Size: **96,880 bytes** (94.6 KB)
- SHA-256: `897a28907cc6f2f9cc8fd0ce339f9b14bf460cf091e9aeb598d63dc8745cff78`
- `apksigner verify --verbose`: **Verifies** — v1 JAR, v2, v3 signing enabled
- `zipalign -c -p 4`: pass
- `aapt2 dump badging`: `com.officeempire.game`, v1.0.0, minSdk 21, targetSdk 34, launchable `MainActivity`, **0 uses-permission entries**
- DEX (`classes.dex`, 3,344 bytes): `Lcom/officeempire/game/MainActivity;` extends `Landroid/app/Activity;`
- ZIP integrity: 36 entries, 23 game asset files byte-identical to source, no corrupt entry

## Not tested (environment limitations)
- Physical Android device installation/launch, 2GB RAM performance, 30/60 FPS measurement, battery/thermal profiling — no Android device or emulator is available in this sandbox. Launch verification was performed by executing the APK's extracted bundle in a jsdom harness. Device results are not claimed.
