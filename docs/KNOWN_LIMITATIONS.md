# Known Limitations — Idle Office Empire Phase 04

**Overall release status: Partial.** The following limitations are intentional disclosures, not hidden acceptance claims.

## Platform and verification

1. **No native Android artifact.** There is no Gradle project, Capacitor wrapper, signed APK, Android manifest, or store submission. See `docs/ANDROID_COMPATIBILITY.md`.
2. **No physical-device QA.** Android phone compatibility, low-end frame rate, memory, battery, thermals and touch behavior are **Not implemented** as verification activities. Chromium mobile emulation is not a device certification.
3. **Headless audio limitation.** Audio controls are wired, but the headless browser was muted; subjective listening quality and physical speaker/headphone behavior were not verified.
4. **Partial localization.** Bengali is applied to settings, the CEO guide and primary navigation labels. Most game content, employee messages and modal body text remains English.
5. **Browser-only persistence.** Saves use `localStorage`; there is no cloud sync, account recovery, cross-device transfer or export backup. Clearing site data can erase progress.
6. **Checksum scope.** Save integrity uses a deterministic FNV-style checksum for corruption detection, not a cryptographic signature or protection against a deliberately knowledgeable local attacker.
7. **Offline approximation.** Offline progress is a capped, deterministic estimate (maximum 12 hours), not a full replay of every AI decision. It respects shifts, leave, workplace eligibility and contract allocation, but it is not identical to watching every real-time frame.
8. **Service-worker requirements.** Offline PWA reload requires a successful initial production load and a browser that supports service workers, normally over HTTPS. Private browsing and storage eviction can prevent persistence.
9. **Bundle size.** The main JavaScript chunk remains above Vite's 500 kB warning threshold. No physical-device performance claim is made.
10. **Corporate content scope.** Executives, board votes, competitors, acquisitions, partnerships and tax are functional, but the catalog is a small initial game catalog rather than a large live-content economy.
11. **No backend or live-service audit.** There is no multiplayer backend, external economy service or production telemetry to verify.

## Recovery behavior

The app retains a previous valid save and quarantines an invalid primary payload. During browser corruption QA, unload/visibility autosaves were deliberately suppressed by the test harness so the corrupted payload would remain until the next load. Normal app behavior still autosaves on visibility/unload; this harness detail is not a claim that external corruption cannot be overwritten by a live session.

## Release wording

Use `Implemented`, `Tested`, `Verified`, `Partial`, or `Not implemented` accurately. Do not infer production readiness, Android compatibility certification, store approval, or device benchmarks from the passing web build and browser smoke tests.
