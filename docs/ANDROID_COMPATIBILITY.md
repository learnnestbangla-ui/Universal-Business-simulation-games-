# Android Compatibility — Idle Office Empire

**Status: Partial for web/PWA compatibility; Not implemented for native Android packaging.**  
**Verification date:** 2027-01-01 UTC.

## What this repository is

This is an existing React, TypeScript, Three.js and Vite web game. It does **not** contain an Android Studio project, Gradle build, Android manifest, Capacitor configuration, Cordova configuration, signed APK, or store metadata. No native Android binary is included in this delivery.

The installable target is the production web/PWA build:

- `public/manifest.webmanifest` defines standalone display, start URL, theme colors and 192/512 px icons.
- `public/sw.js` provides an app-shell cache and navigation fallback in production.
- `src/main.tsx` registers the service worker only for production builds.
- Game progress is stored in browser `localStorage`; there is no account or cloud synchronization.

## Compatibility target

The intended target is a modern Android Chrome browser with WebGL, touch input, service workers and local storage. The renderer includes a software-WebGL fallback and the settings expose low/balanced/high graphics, low/high animation, reduced motion and UI scale. These are implementation provisions, not proof of performance on a particular phone.

| Area | Status | Evidence / limitation |
|---|---|---|
| Desktop Chromium gameplay | **Verified** | Real headless Chromium rendered the canvas and supported corporate, settings, offline and save flows. |
| Narrow mobile viewport | **Verified in emulation** | 390×844 Chromium viewport had no horizontal document overflow and displayed the corporate dialog. |
| Production PWA offline reload | **Verified** | Service worker controlled the page and offline reload rendered the canvas. |
| Physical Android phone | **Not implemented** | No physical device was available; no device benchmark or compatibility certification is claimed. |
| Low-end Android frame rate / memory | **Not implemented** | No physical or representative low-end-device benchmark was run. |
| Android install prompt | **Partial** | Manifest and service worker are present; install-prompt behavior depends on the browser, HTTPS hosting and user gesture. |
| APK generation | **Not implemented** | No Gradle/Capacitor wrapper or APK was built. |
| Google Play / Samsung Galaxy Store approval | **Not implemented** | No submission or approval occurred. |

## Installing the PWA on a supported Android browser

1. Host `dist/` over HTTPS on a reachable web origin. Service workers generally require HTTPS outside localhost.
2. Open that origin in a supported Android browser.
3. Use the browser's **Install app**, **Add to Home screen**, or equivalent menu item.
4. Launch the installed standalone app and allow local storage.
5. Keep the origin available for initial caching. Later offline reloads use the service-worker shell; game saves remain device-local.

The PWA start URL is `/?autostart=1`. Clearing browser site data, using private browsing, or clearing storage can delete saves. Export/cloud backup is **Not implemented**.

## If a native APK is required later

A separate native packaging effort would need an explicit Capacitor or native Android wrapper, Android Studio/Gradle configuration, app ID and signing setup, permissions review, native lifecycle testing, and physical-device QA. Those steps are **Not implemented** here and must not be represented as completed by the PWA result.

## Release recommendation

Do not distribute an APK or claim store readiness from this checkout. For an Android release, first choose a native packaging strategy, then test the actual signed artifact on representative low-end and current Android devices.
