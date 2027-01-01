# Phase 03 — Advanced Corporate Life, Investor AI & Business Empire Simulation
## Architecture, Audit & Integration Plan

Status: written **before** implementation, then amended with verified facts after delivery.
Checkpoint tag: `checkpoint-phase02-pre-phase03` (Phase 02 head, commit `408afa1`).
Base save format on entry: **v3**. Target: **v4** (v1/v2/v3 migrate forward).

---

## 1. Existing repository audit (what Phase 01 + 02 actually are)

| Layer | File | Size | Role |
|---|---|---|---|
| State schema | `src/game/types.ts` | 633 lines | All shared types: `GameState`, `Employee`, `Workstation`, `BusinessContract`, `CityProperty`, `GameMessage`, `InvestorProposal`, Phase 02 slices |
| Static data | `src/game/config.ts` | 450 lines | Departments, workstations (16 + CEO desk), city properties, contract pool, task templates, equipment catalog (17), rooms (14), floors (3), constants |
| Simulation core | `src/game/simulation.ts` | 3627 lines | State factory, employee AI, productivity, day rollover, ledger, messages, contracts, bank, infrastructure, offline sim, save/load |
| 3D scene | `src/game/OfficeScene.ts` + `models3d.ts` + `textures.ts` | 803 / 1381 / 341 | Three.js isometric office, character rigs, stacked floors, pick/select, HUD projection, day/night |
| Pathfinding | `src/game/pathfinding.ts` | 238 | A* over per-floor grids with static obstacles |
| UI | `src/components/*.tsx`, `src/App.tsx` | ~3.0k | HUD, clay-styled modals, employee/desk/finance/banking/expansion panels |
| Tests | `src/game/*.test.ts` | 1128 | 71 passing tests (Phase 01 + 02 + finalization) |

Baseline verified on entry to Phase 03:

```
npm test   -> 71 tests, 71 pass, 0 fail
npm run lint (tsc --noEmit) -> clean
```

### 1.1 Dependency map (must be preserved)

```
types.ts ─────────────┐
config.ts ────────────┤
                      ▼
                 simulation.ts ─────────────┐
   (ledger, messages, day rollover,         │
    productivity, employee AI, offline)     │
                      │                     │
        ┌─────────────┼─────────────┬───────┴────────┐
        ▼             ▼             ▼                ▼
    App.tsx      GameHud.tsx   ManagementModals   Phase2*Modals
        │             │             │                │
        └─────────────┴─────────────┴────────────────┘
                      ▼
             OfficeSceneController (3D)
```

Live integration points that Phase 03 must use (no parallel systems):

1. **Money**: every value moves through `addLedger()` (deduped by `processedTxIds`) and `state.cash` / `state.totalRevenue` / `state.totalExpenses`.
2. **Messages**: `pushMessage()` feeds the single inbox; `MessageCategory` is the routing key.
3. **Day boundary**: `processDayRollover()` pays payroll/rent/branches/electricity/interest, snapshots finances, runs manager AI and resignation checks.
4. **Offline**: `computeOfflineReport()` → `applyOfflineReport()` (capped 12 h, clock-safe, idempotent via `claimed`).
5. **Productivity/revenue**: `calculateEmployeeProductivity()`, `stepEmployeeAI()` task completion, `getBranchDailyIncome()`.
6. **Save**: single key `ube_phase1_save_v1`, `SAVE_VERSION`, `validateAndRestoreGameState()` forward-migrates v1/v2/v3.
7. **3D**: `syncEntities()` / `animateCharacters()` in `OfficeSceneController` render from `GameState` each frame; picking opens modals through `App` callbacks.

### 1.2 Gaps found that Phase 03 must close

| # | Gap | Phase 03 answer |
|---|---|---|
| 1 | No CEO entity at all — no profile, schedule, reputation, leadership, decision log; the "CEO" exists only as an `InvestorProposal`-era HUD label | `phase3.ceo` + CEO presence in the 3D office + CEO Office modal |
| 2 | Investors are 3 static `InvestorProposal` term sheets with no behaviour and no link to company performance | Full investor AI: 18 seeded profiles, 6 categories, performance evaluation, deterministic proposals, trust/confidence, communication threads |
| 3 | No equity ledger — `ownershipPct` only decrements; no shareholders, rounds, dividends | `shareholders[]`, `investmentRounds[]`, `dividendRecords[]`, all validated to 100 % and CEO ≥ 25 % |
| 4 | No board, no executives, no corporate politics | Board with weighted voting + resolutions; 6 C-suite roles with real multipliers; relationship/conflict graph |
| 5 | No competitors and no market | 6 deterministic competitor AIs + 9 industries with demand/saturation/price/cost/tech trends |
| 6 | No acquisitions, no multi-company, no holding structure | Acquisition marketplace with negotiation + due diligence, company portfolio, shared services |
| 7 | Branches are static city properties with flat income | Phase 03 branches with tiers (local→international), manager assignment, market-driven revenue, real setup/opex, board gating |
| 8 | No reputation model | Reputation state (7 metrics) driven by real events, feeding contracts, investment, recruitment, valuation |
| 9 | Events are random revenue multipliers unrelated to state | Corporate events with explicit trigger conditions, stakeholders, decision options, financial + reputational + long-term effects, history |
| 10 | No partnerships, no meetings | Partnership contracts with duration/revenue share/commitments; schedulable meetings that move real characters in the 3D office and change simulation state |

---

## 2. Phase 03 architecture

### 2.1 Module layout (new files)

```
src/game/core.ts           shared primitives (clamp, nextId, money/clock formatting,
                           addLedger, pushMessage, deterministic RNG).  Extracted from
                           simulation.ts so Phase 03 never needs a circular import.
src/game/phase3Types.ts    all Phase 03 types + Phase3State slice
src/game/phase3Config.ts   seed data: investor categories/profiles, industries,
                           competitors, board/executive templates, dialogue trees,
                           corporate event definitions, branch/partnership/meeting catalogs
src/game/phase3.ts         Phase 03 systems (valuation, reputation, market, investor AI,
                           funding rounds, board, executives, competitors, acquisitions,
                           companies, branches, events, partnerships, meetings,
                           conversations, politics, offline, save normalization)
src/components/Phase3Modals.tsx   CEO Office + tabbed Corporate Hub (12 tabs)
src/game/phase3.test.ts    Phase 03 automated tests
```

### 2.2 State slice

`GameState.phase3?: Phase3State` — a single optional slice so legacy object literals keep
compiling (same pattern Phase 02 used). `ensurePhase3(state)` backfills every field on
create / restore / first tick and is cheap (guarded by a boolean check).

```
Phase3State
├─ ceo                 profile, leadership, schedule, activity, position, decisions, achievements
├─ investorPool[]      profile, category, capital, risk, personality, industries, trust, confidence,
│                      invested equity, relationship status, history
├─ conversations[]     investor dialogue threads (deterministic template graph, state-driven)
├─ shareholders[]      ceo / investor / esop / public, must sum to 100
├─ rounds[]            seed → series A/B/C → growth → strategic, one per stage (no duplicates)
├─ dividends[]         monthly distributions with per-shareholder amounts
├─ board[]             seats, voting power, relationship, expertise
├─ boardMeetings[]     scheduled/open/resolved + per-member votes
├─ resolutions[]       pending board decisions with effect payload
├─ executives[]        COO/CFO/CTO/CMO/CHRO/CSO, performance, loyalty, style
├─ competitors[]       deterministic background companies with strategy + condition
├─ industries[]        demand, growth, saturation, price/cost index, tech trend
├─ market              cycle phase, index, revenue multiplier (cached daily)
├─ acquisitionDeals[]  targets, asking price, negotiation state, due diligence
├─ companies[]         HQ + subsidiaries (independent finance/reputation/employees)
├─ branches[]          tier, location, manager, headcount, daily revenue/expense
├─ reputation          company/customer/employee/investor/credibility/brand/reliability + log
├─ corporateEvents[]   triggered events with options + effects
├─ partnerships[]      agreements with duration/revenue share/commitments
├─ meetings[]          corporate meetings with attendees, agenda, outcome
├─ relationships[]     NPC trust/respect/rivalry graph (politics)
└─ ticks               last investor/competitor/market/board/ceo day markers
```

### 2.3 Tick pipeline (performance-aware)

```
stepSimulation(dt)                 (existing, 60 Hz)
 └─ stepPhase3(state, simDt)       cheap: CEO presence movement, meeting timers,
                                   conversation expiry; heavy work is day-gated
processDayRollover()               (existing, once per in-game day)
 └─ rolloverPhase3(state)          market drift → competitors → investor AI →
                                   dividends (every 30 d) → board (every 10 d) →
                                   executive reports → reputation decay →
                                   corporate event triggers → branch/partnership
                                   cash flows → company portfolio finance
computeOfflineReport/applyOfflineReport
 └─ phase3Offline(state, seconds)  deterministic same-day stepping for market,
                                   competitors, investor sentiment + branch/partnership
                                   netting; capped and de-duplicated
```

All heavy loops are O(investors + competitors + industries + branches), all small and bounded;
no per-frame allocation. Distant companies/competitors use a single daily closed-form update
(not full detail), matching the low-end requirement.

### 2.4 Determinism

* No `Math.random()` in Phase 03 logic. All stochastic-looking behaviour comes from
  `deterministicRng(seed)` where the seed is a stable hash of `(day, entityId, purpose)`.
* Investor decisions are **score-based** (`evaluateCompany()`), never coin flips.
* Competitor actions derive from their own financial state + market demand + strategy.
* Corporate events have explicit, testable trigger predicates.

### 2.5 Financial validation rules

* Money is rounded to whole dollars at every ledger write (`addLedger` clamps and rounds).
* Ownership is validated: `sum(shareholders) === 100`, `ceo >= 25`, no negative equity,
  funding rounds cannot repeat a stage, and a round is rejected if the CEO would fall
  below 25 % or the valuation/price is inconsistent with company performance.
* Acquisitions require `price <= cash + financing` and are refused when they would leave
  the company insolvent or below the branch/company caps.
* Dividends can never exceed available cash and are excluded from P&L revenue.

### 2.6 UI plan

* `ModalId` gains `'ceo'`, `'empire'`, and sub-panels are tabs inside `'empire'`
  (Investors, Funding, Board, Executives, Competitors, Market, Acquisitions, Companies,
  Branches, Reputation, Events, Partnerships, Meetings).
* Same clay visual language and `ClayModal`/`clay-btn-*`/`clay-card` classes as Phase 01/02.
* HUD: two new nav buttons (CEO, Empire) + investor/board alert badges.
* Conversation UI for investor messaging with contextual reply options that mutate trust,
  confidence and future offers.

### 2.7 3D plan

* CEO character rig in `OfficeSceneController` (`buildCharacterModel`) placed from
  `phase3.ceo.position`, driven by `phase3.ceo.activity` (desk / meeting / touring / reviewing).
* Meeting attendees reuse the existing `meeting_manager` state and `startWalkingTo()` so
  executives physically walk to the meeting room; the CEO rig joins them.

---

## 3. Backward compatibility

* New state is one optional slice; nothing is removed from `GameState`.
* `SAVE_VERSION` 3 → 4, and `validateAndRestoreGameState()` accepts 1, 2, 3 and 4.
* Legacy `state.investors` term sheets keep working; accepting one now also registers a
  shareholder + funding round through Phase 03 so equity stays consistent.
* Legacy `ownershipPct` remains the CEO share and is always mirrored from shareholders.
* Every Phase 02 field, action and test keeps functioning (regression suite re-run).

## 4. Test plan (see `src/game/phase3.test.ts`)

CEO • investor profiles • investor communication • investment offers • equity math •
funding rounds • dividends • board appointments • board voting • board decisions •
relationships • conflicts • executives • competitors • market • valuation • acquisitions •
mergers • multi-company • holding/shared services • branches • reputation • corporate events •
crisis decisions • partnerships • meeting scheduling • meeting outcomes • notifications •
save/load • offline simulation • financial consistency • Phase 01 + Phase 02 regression.

---

## 5. As-built record (implementation finished — matches the plan above)

### 5.1 Files as shipped

| File | Lines | Role |
|---|---|---|
| `src/game/core.ts` | 131 | ledger / inbox / formatting / deterministic RNG primitives (breaks the sim↔phase3 cycle) |
| `src/game/phase3Types.ts` | 630 | full Phase 03 type surface |
| `src/game/phase3Config.ts` | 748 | seed content & catalogs |
| `src/game/phase3.ts` | 3 200+ | §1–20 systems + public action API |
| `src/game/phase3.test.ts` | 950+ | 43 logic tests (P03-01…P03-45) |
| `src/components/Phase3Modals.tsx` | 870 | CEO Office + 14-tab Corporate Hub |
| `src/components/phase3Render.test.tsx` | 63 | 2 render tests (P03-41, P03-42) |

Modified: `src/App.tsx` (+228), `src/game/simulation.ts`, `src/game/types.ts`,
`src/game/config.ts`, `src/components/GameHud.tsx`, `src/components/ManagementModals.tsx`
(inbox tabs), `src/game/OfficeScene.ts` (CEO rig + pick + animation), plus the two
save-version assertions in the Phase 02 tests.

### 5.2 Deviations from the plan (all deliberate)

1. **Taxes were missing from the original design** — added `settleCorporateTax()`:
   22 % of trailing 30-day realised profit, settled at each 30-day close, written to the
   ledger as `Corporate Tax`, liability-capped when cash is short, one settlement per day.
   Surfaced in the Corporate Hub → Funding tab.
2. **Investment pricing had a free-money hole** — the equity band clamp could pay a
   Size-A cheque for a 4 % stake. `getSuggestedInvestmentTerms()` now re-prices the cheque
   from the pre-money valuation, caps it at the investor's available capital, and the UI
   flags investors whose capital cannot reach their minimum stake.
3. **`MessageCategory` gained `'finance'`** and the CEO inbox gained the Phase 03 tabs
   (board / executive / competitor / crisis / finance); previously those messages were
   only reachable under "all".
4. **Phase 03 seed M&A deals** (`seedAcquisitionTargets()`) so the marketplace is never
   empty on a fresh save.
5. **Board `ceo_review` censure** now requires an explicit `against` vote from the founder
   when company health is below 35 — otherwise a weak company could never be censured.

### 5.3 Verified numbers (sandbox, Node 22 — *not* a phone)

```
npm test        → 116/116 pass (71 Phase 01/02 + 43 Phase 03 logic + 2 render)
npm run lint    → tsc --noEmit clean
npm run build   → built in ~0.6 s, 1.26 MB JS / 335 kB gzip (single chunk warning only)
stepSimulation  → 0.0395 ms / frame avg (2 000 frames, mid-game state)
one day rollover→ 0.691 ms avg (60 days, full Phase 03 pipeline)
save payload    → 175 kB JSON, parse 0.82 ms, restore + ensurePhase3 1.79 ms
mature state    → 7 employees, 18 investors, 6 competitors, 9 industries, 3 board seats,
                  75 messages (cap), 150 ledger rows (cap)
```

---

## 6. Finalization pass (post-delivery hardening)

Added on top of the original design:

* **§21 brand identity** — `BrandIdentity` gained `companyName`, `shape`, `glyph`, `accentColor`,
  `presetId`, `imageDataUrl`, `updatedDay`; `setBrandIdentity` validates every field,
  `applyBrandPreset` applies one of six presets, `getBrandConsistency` scores completeness and
  feeds the daily brand-recognition target, `validateLogoImagePayload` gates uploads.
* **§22 negotiation** — `NegotiationSession`/`NegotiationRound`/`InvestmentTerms`/`InvestmentAgreement`
  with a deterministic investor scoring function (`evaluateInvestorOffer`), patience/mood,
  deadlines, board-seat and voting-rights bargaining, and rollback-safe agreement application.
* **§23 calls** — `CorporateCall` with typed `CallEffect`s, six contextual builders, answer/decline/
  resolve, missed-call handling, history.
* **§24 tax filings** — `TaxConfig`/`TaxFiling`/`TaxReport`, period close → filing → due date →
  penalties → auto-pay, plus the legacy `settleCorporateTax` file-and-pay API.
* **Pipeline additions** in `rolloverPhase3`: `rolloverNegotiations` → `rolloverCalls` →
  `rolloverTax` (after dividends), and governance weights in board voting.
* **Action layer** — `src/game/phase3Actions.ts` now owns all 41 UI callbacks so the
  button → state path is unit-testable; `Phase3Modals` only renders.
* **Rendering/perf** — `detectRenderQuality`, 3-tier `applyGraphicsQuality` (shadows, DPR, shadow
  map, animation stride), hidden-rig skipping, tab-suspension frame skipping, `getRenderStats()`.
* **Persistence** — rotating backup slot (`ube_phase1_save_v1__backup`) with automatic recovery.
