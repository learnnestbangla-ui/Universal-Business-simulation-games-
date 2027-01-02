# Office Empire — Technical Architecture

## Platform reality & environment
The supplied development sandbox has **no Unity editor, no .NET/JDK, no Android SDK and no Gradle**, so a Unity C# / APK / AAB binary could not be compiled here. To satisfy "installable and playable directly on an Android phone" as fully as the available toolchain permits, the game is implemented as a **zero-dependency offline HTML5 + Canvas 2.5D engine** wrapped in a **native Android WebView application** (`android/`) with **no INTERNET permission**, bundled assets (`assets/www/`), landscape fullscreen, hardware acceleration and a JS back-key bridge. The same build runs directly as an offline PWA (service worker precache + manifest).

## Modules
```
js/core/utils.js       RNG, EventBus, A* pathfinding, formatting, hashing
js/data/config.js      Static ScriptableObject-style tables (buildings, rooms, furniture,
                       employees, companies, projects, missions, achievements, research,
                       events, gems, spin, districts)
js/sim/state.js        All serializable data models + createNewGame
js/sim/economy.js      Transactions, duplicate-payment guard, accrual, P&L, net worth, XP
js/sim/world.js        Grid placement validation, construction, rooms, furniture collision
js/sim/employees.js    Hiring/training/promotion + throttled FSM AI & A* navigation
js/sim/business.js     Companies, departments, projects, contracts, reputation
js/sim/progression.js  Missions, achievements, research, events, spin, piggy, districts
js/sim/save.js         Versioned JSON, checksum, atomic writes, 3 slots, backup recovery,
                       offline earnings (capped 8h)
js/sim/engine.js       Fixed-step simulation orchestrator (0.25s step, 0.5s AI, 20s autosave)
js/render/sprites.js   Original procedural isometric art + SVG portraits/currency icons
js/render/iso.js       Adaptive 2.5D world renderer (LOW/MED/HIGH), room & finance charts
js/ui/components.js    Reusable reference-styled DOM component library
js/ui/screens.js       9 primary functional screens
js/ui/screens_extra.js 24 special/secondary screens
js/ui/popups.js        20 functional popups
js/ui/app.js           HUD, router, action dispatcher, gestures, WebAudio SFX, main loop
```

## Low-end Android optimizations
- Auto graphics profile from `navigator.deviceMemory` / `hardwareConcurrency` (LOW caps DPR=1, disables vehicle/extra detail and reduces building layers).
- Fixed timestep with clamped `dt`; AI updates throttled to 0.5s (not per frame); simulation stops when paused.
- Object reuse via DOM node reuse for HUD rows, transaction log capped at 300, event log at 30, chart at 30 days.
- Zero external images/audio/CDN requests; WebAudio tones generated locally; WebGL not required (Canvas 2D).
- No background services, no network permission, no remote backend.

## Offline save architecture
`OFFICE_EMPIRE_SAVE` envelope with `magic`, `version`, `slot`, `savedAt`, `checksum` (FNV-1a), and `payload`. Writes back up the previous slot before replacing it; load validates checksum + shape and falls back to the backup automatically. Missing fields are migrated via `normalize()`. Autosave every 20 simulated seconds, manual save, 3 slots, delete/load, and capped 8-hour offline earnings on resume.
