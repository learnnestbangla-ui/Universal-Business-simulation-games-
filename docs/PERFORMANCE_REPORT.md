# Performance Report — Phase 04

**Status: Partial.** Build and browser smoke evidence exists; physical low-end Android performance is **Not implemented**.

## Production build

Final `npm run build` result:

- Modules transformed: **1,702** after Phase 03/04 integration.
- Main JavaScript: **1,386.27 kB**, approximately **369.40 kB gzip**.
- Main CSS: **58.50 kB**, approximately **10.44 kB gzip**.
- Vite build completed successfully.
- Non-fatal warnings: native config-loader compatibility with `__dirname`; main chunk larger than 500 kB.

Font imports are limited to the Latin and Bengali subsets used by the interface. Fonts are bundled locally instead of fetched from Google Fonts, reducing external dependency and improving offline behavior.

## Implemented runtime measures

| Measure | Implementation | Status |
|---|---|---|
| Avoid React reconciliation every simulation frame | Mutable game state in a ref; HUD synchronization throttled to approximately 4 Hz with immediate event updates | **Implemented** |
| Bound simulation catch-up | Frame delta is capped before simulation updates | **Implemented** |
| Reduce rendering cost on software WebGL | Software renderer detection, pixel-ratio reduction and shadow behavior | **Implemented** |
| Graphics quality choices | Low, balanced and high affect pixel ratio, shadows and shadow-map size | **Implemented / Tested by type check and browser settings flow** |
| Animation choices | Low/high animation and reduced-motion mode affect scene animation | **Implemented** |
| Autosave frequency | Existing 20-second autosave plus visibility/unload saves | **Implemented** |
| Offline application shell | Production service worker caches navigation and static assets | **Implemented / Verified in Chromium** |
| Local font delivery | Nunito, Fredoka and Noto Sans Bengali assets bundled with the build | **Implemented / Verified in browser screenshots** |

## Browser observations

Real Chromium runs used `@sparticuz/chromium` 158.0.1 and Playwright Core 1.66.1 on Linux with software-compatible WebGL settings.

- Desktop viewport: 1280×800; one WebGL canvas rendered.
- Mobile emulation viewport: 390×844; one canvas rendered, corporate dialog opened, and `document.documentElement.scrollWidth` was 390.
- Production offline reload: one canvas rendered with no page errors.
- Final desktop and mobile runs reported no application page errors and no failed resource requests after local fonts were bundled.
- Post-merge smoke checks opened both Phase 03 corporate entry points and the Phase 04 Corp modal at 1280×800 and 390×844; the navigation dock remained in the viewport and `scrollWidth` stayed at 390 on mobile.

These are functional smoke observations, **not FPS, memory, thermal, battery, or device benchmarks**.

## Not measured / not claimed

- Physical low-end Android frame rate, memory use, thermals, battery drain or touch latency: **Not implemented**.
- Comparison against a representative Android device or a production performance budget: **Not implemented**.
- Store performance approval: **Not implemented**.

## Remaining optimization opportunities

The main Three.js/React bundle still exceeds Vite's chunk warning threshold. A future optimization pass can code-split the 3D scene, lazy-load secondary modal content, compress art assets and profile real devices. Those changes are **Not implemented** in this delivery; the existing low-poly gameplay identity was preserved rather than removing features for a benchmark claim.
