# Idle Office Empire — Phase 04 Initial Audit

**Audited commit:** `5ba1b2b1f7696e187332f5627967b3b8daa3d461`  
**Working branch:** `arena/25b3d5f4-universal-business-simulation`  
**Pre-change checkpoint:** local tag `checkpoint-phase04-pre-integration` at the audited commit.  
**Audit method:** source inspection of the simulation, state types, configuration, React screens, 3D controller/models, pathfinding, audio, existing tests, package configuration, delivery reports, and asset inventory. Previous reports were treated as claims, not evidence.

## 1. What is actually present

The checkout is an existing React + TypeScript + Three.js web game. It is not a native Android project and contains no Gradle, Capacitor, Cordova, or Android manifest packaging configuration.

### Phase 01 — core foundation

- Authoritative mutable `GameState`, fixed-step simulation, day/night clock, employee AI states, needs, work tasks, task-driven revenue, contracts, dynamic events, investor proposals, city properties, missions, achievements, lucky spin, local save/load, and A* navigation.
- `src/game/simulation.ts` contains the simulation and player actions; `src/game/types.ts` and `src/game/config.ts` define the state and catalogs.
- The 3D scene is implemented in `OfficeScene.ts` and `models3d.ts`, with shared low-poly geometry/materials, camera controls, character poses, lighting, and floor visibility.

### Phase 02 — office and business management

- Recruitment profiles, employee career actions, department budgets/custom departments, manager requests, room/floor unlocks, equipment catalog and degradation, banking/loans, infrastructure faults/repairs, financial snapshots, and offline reports.
- Three logical floors have separate heights and A* grids. Employees use an elevator state to move between floors rather than changing floor instantly.
- The scene has floor-specific props and department details. Only the viewed floor is rendered.

### Phase 02 finalization / partial Phase 03 foundations

- The existing finalization report describes stacked floor geometry, elevator navigation, room props, department visuals, and 13 additional tests. Source inspection confirms those implementations are present.
- There is **no complete Phase 03 corporate layer** in this checkout: no board-of-directors state/actions, competitor companies/AI, acquisitions distinct from city-property purchases, partnership system, or corporate tax system. CEO/executive behavior is mostly employee/manager behavior plus investor negotiation; it is not a separate executive simulation.

## 2. Baseline verification

Dependencies were absent initially. `npm install` then failed because the declared `esbuild ^0.25.0` conflicted with the installed Vite/tsx peer range. The direct esbuild range was aligned to `^0.28.2`, matching the existing lockfile's tsx/Vite-compatible generation, and installation succeeded.

At the audited source (with only that dependency-range correction):

- `npm test`: **71/71 passed** (21 Phase 01, 37 Phase 02, 13 finalization).
- `npm run lint` (`tsc --noEmit`): **passed**.
- `npm run build`: **passed**; Vite emitted the existing large-chunk warning (about 1.09 MB minified / 289 KB gzip).

These are baseline results, not Phase 04 acceptance evidence.

## 3. Release-blocking findings from source inspection

| Priority | Finding | Evidence / required correction |
|---|---|---|
| Critical | Investor principal is counted as operating revenue | `respondToInvestor` adds `offerCash` to `totalRevenue`; this inflates profit and revenue missions/achievements. Financing must be balance-sheet capital, not earned revenue. |
| Critical | Offline work is not restricted to eligible staff | `computeOfflineReport` gives every employee at least one task, including off-shift, on-leave, non-working-day, or invalid-desk employees. It also clamps losses to zero. |
| Critical | Offline settlement is not durable/idempotent across reloads or backups | A report only has an in-memory `claimed` flag; restore clears it and no persistent settlement receipt exists. |
| Critical | Save writes have no backup, checksum, or recovery path | `saveToLocalStorage` overwrites the primary key directly; restore accepts weakly validated data and clears pending reports. |
| High | Branch revenue is double-counted in a financial snapshot | Branch income is added to the ledger and then added again to `revenueSnap`. |
| High | Loan interest can be both paid in cash and capitalized | Daily rollover deducts cash interest and also adds the full interest to `loan.remaining`. |
| High | Productive-work validation is incomplete | The working state checks seated/task but not desk occupancy, desk/floor consistency, task/department consistency, or workstation condition. |
| High | Hourly maintenance is outside the ledger and can disappear when cash is insufficient | `stepSimulation` directly subtracts cash without a ledger entry or liability handling. |
| High | Cross-floor collision separation ignores floor IDs | Employees on stacked floors at the same x/z coordinates can push one another. |
| Medium | Department reassignment accepts invalid IDs and can leave inconsistent desk assignments | `reassignEmployeeDepartment` does not validate the target department or normalize the employee's work location. |
| Medium | Graphics/audio settings are incomplete | Only low/high graphics exist; there is no separate master volume, balanced mode, UI scale, reduced-motion setting, or persistent audio diagnostics. |
| Medium | No guided tutorial/onboarding or Phase 03 corporate progression | No tutorial state/UI and no board/competitor/partnership/tax/acquisition systems were found. |
| Medium | No PWA manifest/service worker or native packaging path | `index.html` and Vite config were inspected; no manifest or service worker is present. |
| Verification | No browser executable was found in the initial environment scan | Actual browser gameplay and device benchmarks cannot be claimed from unit tests alone. Browser/tool availability will be re-checked before QA; no fabricated screenshots or Android results will be reported. |

## 4. Existing systems that must be preserved

The implementation work will retain the existing simulation APIs and tests, employee needs/behavior, multi-floor navigation, recruitment, equipment, banking, infrastructure, contracts, branches, investors, events, 3D art direction, and current UI language. New corporate and persistence systems will be additive and will use the same state/economy model.

## 5. Release assessment at audit time

**Partial.** The foundation is substantial and the baseline automated checks pass, but Phase 04 is not complete. The critical economy/save/offline issues above, missing corporate systems, missing onboarding/PWA work, and lack of actual browser/device QA prevent a production-ready claim.
