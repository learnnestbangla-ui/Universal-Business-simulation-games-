# Idle Office Empire — Phase 04 Release Checklist

**Date:** 2027-01-01 (UTC)  
**Branch:** `arena/25b3d5f4-universal-business-simulation`  
**Safety checkpoint:** `checkpoint-phase04-pre-integration` at `5ba1b2b1f7696e187332f5627967b3b8daa3d461`  
**Status vocabulary:** `Implemented`, `Tested`, `Verified`, `Partial`, `Not implemented`.

## Verification commands

| Command | Result | Evidence |
|---|---|---|
| `npm test` | **Tested — 161/161 passed** | Node test runner, including the Phase 03 and Phase 04 suites |
| `npm run lint` | **Tested — `tsc --noEmit` exited 0** | TypeScript check |
| `npm run build` | **Tested — Vite production build exited 0** | 1,702 modules; JS 1,386.27 kB / 369.40 kB gzip; CSS 58.50 kB / 10.44 kB gzip |
| Production preview | **Verified** | `vite preview` on port 4173; manifest HTTP 200; service worker controlled the page; offline reload rendered one canvas |

Build warnings are non-fatal: Vite's native config loader warns about `__dirname`, and the main JavaScript chunk exceeds 500 kB. These are recorded in `docs/PERFORMANCE_REPORT.md`, not hidden.

## Feature and release gates

| Gate | Status | Evidence / remaining condition |
|---|---|---|
| Preserve Phases 01–03 and low-poly isometric identity | **Implemented** | Existing scene, AI, pathfinding, management, banking, equipment, contracts, branches and tests remain in the checkout. |
| Productive work requires an eligible workplace | **Implemented / Tested** | Desk occupancy, floor, condition and duplicate-assignment checks are in the simulation; existing task/navigation regressions remain passing. |
| Navigation and character animation | **Implemented / Tested / Verified** | A* and elevator regression tests pass; real Chromium screenshots show the 3D office and employee rigs. Physical-device animation quality is **Partial**. |
| Corporate executives, weighted board votes and motions | **Implemented / Tested** | `src/game/corporate.ts`, `src/components/Phase4Modals.tsx`; duplicate votes/roles and one-time acquisition charges have regression coverage. |
| Competitors, acquisitions, partnerships and corporate tax | **Implemented / Tested** | Daily portfolio settlement and market movement use the shared ledger; integrated tax uses Phase 03's filing schedule without a duplicate daily charge. Browser board validation was also exercised. |
| Branch and loan accounting | **Implemented / Tested** | Previous-day ledger totals, branch double-count regression, accrued-interest behavior and corporate daily totals are covered. |
| Offline progression | **Implemented / Tested / Verified** | Shift/workplace eligibility, signed losses, contract allocation, 12-hour cap, persistent receipts and backup-overlap protection. Browser report settlement was exercised. |
| Save migration, integrity and recovery | **Implemented / Tested / Verified** | v1–v3 to v4 migration, checksum rejection, backups, quarantine and explicit restore. Browser recovery was exercised with QA-only suppression of unload autosaves during corruption injection. |
| Audio and settings | **Implemented / Verified / Partial** | Master/SFX/music controls, graphics/animation quality, reduced motion, UI scale, language and tutorial are wired. Headless QA did not audition audible output, so listening quality is **Partial**. |
| Bengali support | **Partial** | Settings, guide and primary navigation labels have Bengali text with bundled Noto Sans Bengali. The rest of the game remains English. |
| PWA manifest, icons and offline shell | **Implemented / Verified** | `public/manifest.webmanifest`, local icons and `public/sw.js`; production offline reload was verified in Chromium. |
| Small-screen layout | **Verified in Chromium emulation** | 390×844 viewport: one canvas, corporate dialog visible, `scrollWidth = 390`; no horizontal document overflow. This is not a physical-device certification. |
| Physical low-end Android testing | **Not implemented** | No Android device or device benchmark was available. |
| Native Android APK / Gradle / Capacitor packaging | **Not implemented** | This is a web/PWA repository; see `docs/ANDROID_COMPATIBILITY.md`. No APK is included. |
| Store approval or production-readiness certification | **Not implemented** | No store submission, approval, cloud backend, or production-readiness claim is made. |

## Browser evidence

Actual screenshots are in `docs/qa/`:

- `desktop-office.png` — desktop 3D gameplay.
- `desktop-corporate.png` — corporate overview.
- `desktop-board.png` — weighted board motion and level validation feedback.
- `desktop-settings.png` — Bengali settings with bundled font.
- `desktop-save-recovery.png` — save recovery dialog.
- `mobile-office.png` and `mobile-corporate.png` — 390×844 mobile layout.
- `pwa-offline.png` — production offline reload.

Browser runs used Chromium from `@sparticuz/chromium` 158.0.1 with Playwright Core 1.66.1 on Linux. They were headless browser runs, not physical Android or GPU benchmarks.

## Release decision

**Partial.** The web/PWA implementation and automated/browser checks are complete for this delivery, but native Android packaging, physical-device validation, full localization, cloud synchronization and store approval are not implemented. Do not label this build production-ready or Android-store-ready from these results alone.
