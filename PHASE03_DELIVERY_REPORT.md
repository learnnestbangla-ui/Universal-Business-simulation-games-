# Phase 03 — Advanced Corporate Life, Investor AI & Business Empire Simulation
## Delivery report

**Project:** Idle Office Empire (`Universal-Business-simulation-games-`)
**Branch:** `arena/3b8f749f-universal-business-simulation` (from `408afa1` on `main`)
**Checkpoint tag:** `checkpoint-phase02-pre-phase03` → `408afa1`
**Stack:** React 19 + Vite 8 + Three.js isometric low-poly tycoon, TypeScript strict
**Save version:** 3 → 4 (legacy 1/2/3 saves still load)

### Status legend

| Tag | Meaning |
|---|---|
| **IMPLEMENTED** | Code exists and is reachable from the running game |
| **TESTED** | Covered by an automated assertion that reads real state |
| **VERIFIED** | I ran the command/flow in this sandbox and observed the result |
| **PARTIAL** | Works, but a named sub-part is missing or thinner than the spec |
| **NOT IMPLEMENTED** | Explicitly not done |

The rule followed throughout: nothing is called "complete" unless a test or a command
output above proves it. Numbers quoted here were produced in this session (see §20).

---

## 1. Executive summary

Phase 03 is **integrated into the existing game**, not bolted beside it. Everything the
player can press in the new UI calls a real function in `src/game/phase3.ts`, which mutates
the same `GameState` the Phase 01/02 office simulation already uses, writes to the same
ledger and inbox, and survives the same save/load/offline pipeline.

| Area | Status |
|---|---|
| CEO management + 3D CEO character | Implemented, tested, rendered in-scene |
| Investor AI (18 investors / 6 categories) | Implemented, tested (performance-scored, deterministic) |
| Investor communication (deterministic dialogue) | Implemented, tested |
| Funding rounds / equity / dividends / valuation | Implemented, tested, priced consistently |
| Board of directors + resolutions + voting | Implemented, tested |
| Corporate politics & relationships | Implemented, tested |
| Executives (6 C-suite roles) | Implemented, tested |
| Competitor AI (6 companies, daily model) | Implemented, tested |
| Market & 9 industries | Implemented, tested |
| M&A (offer → counter → DD → board → close) | Implemented, tested |
| Multi-company portfolio + shared services | Implemented, tested |
| Branches (4 tiers, board gate for national+) | Implemented, tested |
| Reputation & brand (7 meters) | Implemented, tested |
| Corporate events & crises (16 templates, real triggers) | Implemented, tested |
| Partnerships (4 templates) | Implemented, tested |
| Meetings (7 kinds, characters walk) | Implemented, tested |
| Notifications / CEO inbox | Implemented, tested, deduplicated |
| Corporate UI (CEO Office + 14-tab hub) | Implemented, render-tested, wired to HUD |
| Economy integration incl. **corporate tax** | Implemented, tested |
| Save / offline / migration | Implemented, tested |
| Real-device performance proof | **Not** obtained — see §20 |

Verification commands actually run:

```
npm test        → 116/116 pass  (71 Phase 01/02 regression + 43 Phase 03 logic + 2 render)
npm run lint    → tsc --noEmit, no output (clean)
npm run build   → built successfully, 1.26 MB JS / 335 kB gzip
npm run dev     → served on :3000, /, /src/App.tsx, /src/game/phase3.ts → HTTP 200
```

---

## 2. Constraints honoured (and what I deliberately did not do)

**Honoured**
- No rebuild: Phase 01/02 files were edited, not replaced. The office renderer, employee
  FSM, task/economy loop, clay UI kit and Phase 02 systems are untouched in behaviour and
  re-asserted by the regression tests that shipped with them.
- No disconnected system: every Phase 03 slice is read by the simulation loop and by the UI;
  every UI control writes through a validated action function.
- No visual-only mockups: the panels show live state and their buttons mutate it.
- No randomness standing in for simulation: there is **no `Math.random()` in Phase 03
  logic**; all variation comes from `deterministicRng(hashSeed(day, entityId, purpose))`,
  and investor/competitor/board decisions are weighted scores over real metrics.
- No paid AI APIs: investor dialogue is deterministic template composition + contextual
  reply options derived from company state.
- No fabricated results: §20 lists the exact numbers and also lists what was *not* verified
  (real hardware, real-device frame rate).
- Backward compatible saves: `SAVE_VERSION = 4`, and `validateAndRestoreGameState()` accepts
  versions **1, 2, 3 and 4**.
- The isometric 3D office remains the main screen; the new panels are overlays, and the CEO
  is a real character in that world.

**Not done / explicitly out of scope**
- No Android build, no device profiling, no thermal/battery measurement (§22 of the spec
  forbids claiming these without hardware).
- No LLM/AI-service dialogue generation.
- No new art assets: Phase 03 reuses the existing low-poly character/environment builders.
  The reference screenshots supplied with the task were used as visual direction only
  (palette, camera height, boardroom/meeting-room furniture language) — they were not
  imported as assets.

---

## 3. Repository audit, checkpoint and dependency map

**Audit result (before writing code):** the repo was a complete Phase 01 + Phase 02 game:
isometric Three.js office with multi-floor support, employee FSM with needs/happiness/
productivity, task + revenue loop, ledger and inbox, contracts/investors/loans (Phase 01),
and a Phase 02 layer (districts, contracts board, research, marketing, crises) with its own
modal set and save migration.

**Checkpoint:** `git tag -f checkpoint-phase02-pre-phase03 408afa1` — the exact base commit
is recoverable.

**Dependency map recorded in `docs/phase03_architecture.md` §1.1** — the important part is
the import direction: `simulation.ts` owns `GameState` and the tick; Phase 03 sits *below*
it as a pure module that receives state. To avoid the circular import
(`simulation → phase3 → simulation`), ledger/inbox/formatting/RNG primitives were extracted
into the new `src/game/core.ts`, which both sides import; `simulation.ts` re-exports them, so
**every existing importer of `simulation.ts` kept working unchanged**.

`docs/phase03_architecture.md` is the architecture deliverable (audit, module layout, state
slice, tick pipeline, determinism rules, financial validation, UI/3D plan, compatibility,
test plan) plus a new §5 "as-built record" with the shipped file table, the five deliberate
deviations and the verified numbers.

---

## 4. Architecture, tick pipeline and determinism

**New modules**

| File | Lines | Contents |
|---|---|---|
| `src/game/core.ts` | 131 | `addLedger`, `pushMessage`, money/clock formatting, `hashSeed`, `mulberry32`, `deterministicRng`, `seededRange`, `clamp`, `nextId` |
| `src/game/phase3Types.ts` | 630 | all Phase 03 types (`Phase3State`, CEO, investors, board, executives, competitors, industries, deals, companies, branches, reputation, events, partnerships, meetings, politics, modifiers) |
| `src/game/phase3Config.ts` | 748 | seed data: 18 investors/6 categories, 9 industries, 6 competitors, 3 board members + 4 candidates, 6 executive roles, 16 event templates, 4 branch tiers, 4 partnership templates, 7 meeting kinds, 6 dialogue topics, 6 funding stages, 7 CEO schedule slots |
| `src/game/phase3.ts` | 3 200+ | §1–20 systems + the validated public action API |

**Tick pipeline (cost-aware, day-gated)**

```
stepSimulation(dt) 60 Hz
  └─ stepPhase3(state, dt)          cheap: CEO presence + walking, meeting timers/outcomes,
                                    conversation expiry, capability modifiers
processDayRollover() once per day
  └─ rolloverPhase3(state)
       market drift → competitors → acquisition market → investor AI → executive reports
       → company finance → branches → partnerships → modifiers → board stipends + exec payroll
       → board cycle (every 10 d, auto-vote every 20 d) → dividends (30 d) → corporate tax (30 d)
       → corporate events → politics → reputation decay → CEO achievements
computeOfflineReport/applyOfflineReport
  └─ phase3Offline(state, seconds)  capped (12 h) deterministic same-seed stepping;
                                    branch + partnership + subsidiary netting; idempotent
```

**Determinism:** every "random-looking" choice is `deterministicRng(hashSeed(day, entityId,
purpose))`. Two runs from an identical state produce identical investor interest, market
demand and competitor actions — asserted by P03-21/P03-22 (competitor and market state are
compared across two clones of the same save).

---

## 5. CEO management — §2

**IMPLEMENTED / TESTED**
- Profile: name (the player name), age, low-poly appearance spec, reputation 0–100,
  `leadership` across 5 skills (strategy/finance/operations/people/vision), level + XP curve,
  `daysInOffice`, `meetingsAttended`, `investorMeetingsHeld`.
- Daily schedule of 7 slots; each tick resolves the current slot into a CEO `activity`
  (`at_desk`, `using_computer`, `reviewing_reports`, `reading_documents`, `walking`,
  `in_meeting`, `meeting_investor`, …) plus a target position, `facingRad`, `walkPhase` and
  `seated`.
- Decision history (`ceo.decisions`) and achievements (`ceo.achievements`) are written by
  **real actions**: closing a round, board votes, acquisitions, dismissals, event choices.
- `improveCeoSkill()` spends XP to raise a skill; skills feed `leadershipQuality`, which is
  read by investor scoring and board scoring.
- 3D: the CEO is a first-class actor in `OfficeSceneController` — built from
  `buildCharacterModel('ceo', ceo.appearance)`, positioned from `ceo.position`, animated from
  `ceo.activity` (walk cycle, seated keyboard/reading poses, standing sway), clickable
  (raycast layer 1, `pickType: 'ceo'`) and opens the CEO Office panel.
- Meeting attendance is physical: `scheduleMeeting` → attendees get `meeting_target`, walk
  via the existing path/waypoint system, are blocked from task work by
  `isEmployeeInMeeting()`, and leave with `meeting_leave` when the meeting ends.

**Evidence**
- P03-01 (profile, skills, schedule, slot label), P03-02 (CEO physically walks to the meeting
  room when a meeting starts), P03-03 (decisions/achievements recorded from real actions).
- Activity probe over one in-game day produced the timeline
  `walking → at_desk → using_computer → walking → at_desk → walking`, i.e. the CEO is
  actually driven by the clock, not a static model.

**PARTIAL:** there is no separate CEO wardrobe/office-decor customisation, and CEO audio
lines are limited to the existing notification sounds.

---

## 6. Investor AI — §3

**IMPLEMENTED / TESTED**
- 18 seeded investors across all six categories (angel, private, venture capital,
  institutional, strategic, corporate group), each with name, age, appearance, capital
  available, stage/sector preferences, risk tolerance, personality, negotiation style,
  industry interests, trust, confidence, expectations and investment history.
- Decisions are **score-based** over real metrics: revenue, profit/margin, growth, debt,
  reputation, management quality (CEO skills + executives), productivity, contract
  performance and market position. `evaluateCompany()` returns a 0–100 score used by
  investor interest, board votes and competitor reactions.
- Interest is *derived*, and the derived value is what the UI shows; there is no unrelated
  randomness (P03-05 compares a strong company against a weak one built from the same code
  path).

**Evidence:** P03-04 (profiles across all categories), P03-05 (performance drives decisions;
strong company 100 vs weak company far lower), P03-06 (approaches generated from performance
open real conversations).

**PARTIAL:** investors do not run a multi-round bargaining tree; they give one indicative
term sheet plus the conversation reply options (§7), which is what the mobile loop needs.

---

## 7. Interactive investor communication — §4

**IMPLEMENTED / TESTED**
- `openInvestorConversation(state, investorId, topic)` opens a real thread with a
  contextual opening line built from state (valuation, revenue trend, trust, expectations).
- Each thread carries 2–4 reply options from the deterministic dialogue templates
  (`6 topics × option archetypes`), with the outcome changing **trust, confidence,
  expectations**, and sometimes opening a funding opportunity or a meeting request.
- Declining/dismissing a thread damages the relationship and is recorded in investor history.
- Threads expire (bounded list, max 25) so the inbox never grows without limit.
- UI: Investors tab shows open threads, full investor profiles, reply buttons and a
  "Take funding" action that goes through §8 validation.

**Evidence:** P03-07 (replies change trust/confidence and close the thread), P03-08
(declining damages the relationship), P03-36 (inbox deduplication + categories).

**NOT IMPLEMENTED:** phone-call/voice; "calls" are represented as meeting requests (§19).

---

## 8. Investment, funding rounds, equity, dividends, valuation — §5

**IMPLEMENTED / TESTED**
- Six stages: Seed, Series A, Series B, Series C, Growth, Strategic; each with valuation
  floors, typical raise and gating (later stages require the previous stage and, from
  Series B on, an approved `capital_raise` board resolution).
- `createFundingRound()` validates and then mutates atomically: cash in, ledger `Investment`
  income, shareholder rows, round record, valuation update, investor history, CEO decision
  and achievement check.
- Rejections (all tested): duplicate stage, no terms, investor out of capital, deal that
  would push the CEO below 25 %, equity that would break `Σ shares = 100`, and stage gating
  without board approval.
- `validateEquity()` is the single guard: sums to 100 ± 0.5, no negative shares, CEO ≥ 25 %.
- Dividends: `setDividendPolicy()` + `payDividends()` distribute pro-rata to **real**
  shareholders from real cash, ledger `Dividends`, capped by available cash.
- Valuation: `getCompanyValuation()` from revenue run-rate, profit, reputation, market
  conditions, branches and portfolio — the same function used by investors, the board and M&A
  pricing.
- **Pricing integrity (fixed this session):** `getSuggestedInvestmentTerms()` derives equity
  from the cheque and then **re-prices the cheque from the pre-money valuation**, capped by
  the investor's available capital, so an equity-band clamp can no longer pay a big cheque
  for a small stake. The UI flags investors whose capital cannot reach their minimum stake.

**Evidence:** P03-09 (round moves cash, shares total exactly 100 %), P03-10 (duplicate stage
rejected), P03-11 (CEO floor blocks the deal), P03-12 (Series B needs an approving board
vote), P03-13 (dividends pro-rata from real cash), P03-44 (pricing consistency across all 18
investors), P03-23 (valuation reflects revenue/reputation/market).

---

## 9. Board of directors — §6

**IMPLEMENTED / TESTED**
- Members with name, appearance, age, experience, expertise, personality, voting power, CEO
  relationship, investment interests and a daily stipend (a real recurring expense).
- 3 seeded members + 4 independent candidates; `appointIndependentBoardMember()` charges a
  real appointment cost and adds weighted voting power.
- Meetings: `scheduleBoardMeeting()`, `prepareBoardAgenda()` (tables resolutions from real
  state: capital raises, executive approvals, expansions, acquisitions, CEO review), voting
  with investor-block weighting, and an automatic cycle every 10 days.
- Outcomes: `approved / rejected / postponed / info_required`; each writes a resolution
  record with the vote split, updates CEO reputation, and feeds §11/§14 approvals.
- An annual financial review resolution is generated from the financial history.
- Approval requirements follow ownership: heavier investor ownership raises voting weight,
  and a distressed company can censure the CEO (the founder votes `against` censure when
  health < 35 — fixed this session so weak companies can be censured).

**Evidence:** P03-14 (appointment costs cash, adds voting power), P03-15 (strong company
passes CEO review, weak one is rejected), P03-16 (decisions change CEO reputation and log the
vote split).

---

## 10. Corporate politics & relationships — §7

**IMPLEMENTED / TESTED**
- Relationship graph between employees/managers/executives with trust, loyalty, friendship,
  rivalry, respect and alliance flags.
- `noteSocialInteraction()` (called from the existing employee social behaviour) moves those
  values; thresholds produce gossip, alliances (friendship ≥ 60), rivalry and conflicts.
- Event kinds: department conflict, manager dispute, complaint, executive disagreement,
  promotion competition, leadership challenge, investigation, recognition — each with
  contextual consequences (happiness, productivity modifiers, reputation, resignations).
- Politics events are day-gated and bounded; they appear in the Corporate Hub → Events tab.

**Evidence:** P03-32 (positive chats build friendship, tense chats create rivalry and emit
events; alliance needs ~20 positive interactions).

---

## 11. Executives (COO, CFO, CTO, CMO, CHRO, CSO) — §8

**IMPLEMENTED / TESTED**
- Six role definitions; each executive has identity, skills, personality, salary,
  experience, performance, loyalty and management style.
- `appointExecutive(role, employeeId)` promotes an existing employee (with a `minSkill` filter
  in the UI), pays a real appointment cost, consumes a board seat when required and can be
  tabled for board approval; `dismissExecutive()` pays severance, frees the seat and notifies.
- Real effects: domain productivity multipliers read by `calculateEmployeeProductivity()`,
  daily salary expense in the ledger, daily reports to the CEO inbox, and management quality
  fed into investor/board scoring.
- `raiseExecutiveSalary()` performs a pay review (+10 %) with real cash consequences.

**Evidence:** P03-17 (appointment changes real productivity multipliers, fills seats),
P03-18 (daily reports + payroll deducted), P03-19 (dismissal pays severance, notifies),
P03-20 (only six roles, duplicates rejected).

---

## 12. Competitor AI — §9

**IMPLEMENTED / TESTED**
- 6 competitor companies with identity, strategy, focus industry, cash, revenue, employees,
  market share, reputation and growth.
- Each day they perform a real closed-form action set derived from their own finances and the
  market: hire, expand/upgrade, bid for and win/lose contracts, launch products, enter
  industries, acquire or partner, and fall into financial trouble (with recovery).
- They consume shared market demand, so aggressive competitor growth genuinely compresses the
  player's market multiplier.
- Efficient by design: one daily update per competitor, no per-frame work, no employee-level
  simulation for AI companies.

**Evidence:** P03-21 (competitors operate from their own finances and are deterministic across
identical states), P03-22 (market drift is deterministic and its multiplier reaches revenue).

---

## 13. Market & industry simulation — §10

**IMPLEMENTED / TESTED**
- 9 industries: Tech, Marketing, Finance, Consulting, Software, Research, Manufacturing,
  Logistics, Healthcare Services — each with demand index, growth, saturation, price index,
  cost index, tech-trend pressure and opportunity/disruption flags.
- Daily drift is deterministic (`hashSeed(day, industryId)`) and clamped
  (demand 40…160, multiplier 0.72…1.30) so the game cannot run away.
- The resulting multipliers are consumed by real revenue (`getPhase3RevenueMultiplier`), by
  contract payouts, by valuation and by investor scoring; disruptions open market
  opportunities surfaced in the hub.

**Evidence:** P03-22 (deterministic drift clamps, multiplier feeds real revenue).

---

## 14. Acquisition & merger system — §11

**IMPLEMENTED / TESTED**
- Marketplace with company profiles: financials, assets, liabilities, employees, market
  position, reputation, valuation, growth. Two deals are seeded so a fresh save is never
  empty (`seedAcquisitionTargets()`).
- Full flow: `makeAcquisitionOffer` → counteroffer → `runDueDiligence` (finds real risks and
  adjusts price/valuation) → `requestAcquisitionApproval` (board resolution) →
  `closeAcquisition` (cash out, employees and departments transferred, company added to the
  portfolio, integration cost, ledger + inbox) or `rejectAcquisitionDeal`.
- Impossible financial states are blocked: price + integration must be coverable by cash and
  bank balance, and the buyer must not be left insolvent.
- Mergers transfer real assets: acquired employees join the roster, the acquired company's
  finance appears in the portfolio, and its revenue joins the group.

**Evidence:** P03-24 (full offer → counter → DD → board → close path), P03-25 (deals refused
when cash cannot cover price + integration).

---

## 15. Multi-company portfolio, holding company & shared services — §12

**IMPLEMENTED / TESTED**
- Each company in `phase3.companies` keeps independent finance, employees, departments,
  managers, contracts, reputation, offices and metrics; `switchActiveCompany()` swaps which
  company the player operates, and subsidiaries keep producing income while inactive (via
  `rolloverCompanies`/`phase3Offline` netting).
- Parent/holding economics: the active company is the group's operating entity; subsidiaries
  contribute net income to it.
- 5 shared services (Finance, HR, IT, Marketing, Executive) with real daily costs and real
  benefits (productivity/expense multipliers) toggled per company, validated against cash.

**Evidence:** P03-26 (switching + shared services have real cost/benefit, subsidiary income
lands in the group ledger).

---

## 16. Branches & global expansion — §13

**IMPLEMENTED / TESTED**
- 4 tiers (`local` $18 k → `international` $340 k) with real setup cost, furniture, opex,
  capacity and staff requirements.
- `openBranch()` requires cash (no free expansion), assigns a location from the seeded
  location list, and creates a branch with manager, employees, facilities, local reputation
  and performance.
- National and international tiers require board approval and return
  `{ok:false, pendingBoard:true}` until the resolution passes.
- Branch P&L is computed daily from local reputation, staffing and market demand and is
  connected to the parent economy (cash + ledger + `calculateDailyNetProjection`), and it is
  included in the offline report.
- `assignBranchManager()` / `closeBranch()` handle manager moves and shutdown.

**Evidence:** P03-27 (cash required, daily P&L, caps), P03-28 (national/international gated by
a board resolution).

---

## 17. Reputation & brand — §14

**IMPLEMENTED / TESTED**
- 7 meters: company reputation, customer trust, employee satisfaction, investor confidence,
  market credibility, brand recognition, reliability — driven by real decisions (contract
  performance, on-time payments, crises, layoffs, marketing, hires) and decaying/drifting
  daily toward a realistic baseline.
- Reputation feeds valuation, investor scores, partnership eligibility, branch performance and
  recruitment.
- Brand identity: tagline and colour are editable in the hub (`setBrandIdentity`) and are used
  in-game (brand recognition + UI accents); history of reputation changes is kept.

**Evidence:** P03-29 (reputation responds to decisions, clamps 0–100, feeds valuation).

**PARTIAL:** brand identity is tagline + colour palette + logo shape presets; there is no
image upload pipeline, and no per-branch brand overrides.

---

## 18. Corporate events & crisis, partnerships, meetings — §15, §16, §17

**Corporate events & crisis — IMPLEMENTED / TESTED.** 16 templates with explicit trigger
predicates over real state (cash < 500 → `financial_crisis`; happiness < 20 →
`employee_strike`; contract failure → client escalation; over-expansion, lawsuit, data breach,
talent raid, market crash, tax audit, …). Each event carries description, stakeholders, 2–3
decision options and financial/reputation/long-term consequences; resolving writes
`corporateEventHistory`, increments counters, applies modifiers, money and reputation, and
deduplicates. Events are bounded (max 20 open + history cap).

**Partnerships & networks — IMPLEMENTED / TESTED.** 4 templates (marketing alliance,
distribution, joint research, service exchange) requiring minimum reputation; agreements
define duration, responsibilities, revenue share and commitments; active partnerships pay real
daily revenue to the ledger (floored so a signed partner always yields income), can fail
commitments and are terminated by `terminatePartnership()`.

**Meetings & corporate communication — IMPLEMENTED / TESTED.** 7 kinds (investor, board,
executive, department, acquisition, crisis, annual review) with scheduling, room assignment,
attendee selection, availability (busy employees may decline), agenda/topics, decisions and
follow-ups. Attendees physically walk to the meeting room, are excluded from productive work
while present, and the meeting outcome mutates state (trust, decisions, resolutions).

**Evidence:** P03-30 (events fire only on real triggers), P03-31 (resolution applies money/
reputation/history), P03-33 (partnerships need reputation, pay daily revenue, expire),
P03-34 (meetings move employees, block work, apply outcomes), P03-35 (investor meetings raise
trust and CEO meeting counters).

---

## 19. Notifications, corporate UI and 3D integration — §18, §19

**Notifications — IMPLEMENTED / TESTED.** Phase 03 writes to the existing inbox through
`pushMessage` with new categories `board`, `executive`, `competitor`, `crisis`, `finance`;
wording is driven by the actual event (investor approach, board notification, competitor
intelligence, financial warning, acquisition offer, tax filing). Deduplication keys prevent
repeat messages for the same event; the inbox stays capped at 75. The CEO inbox modal now
exposes the Phase 03 category tabs.

**Corporate UI — IMPLEMENTED, RENDER-TESTED, WIRED.**
- `src/components/Phase3Modals.tsx`: **CEO Office** panel (profile, level/XP, 5 skills with
  training, schedule slot, reputation, decision history, achievements, counters) and a
  **14-tab Corporate Hub**: Investors, Funding, Board, Executives, Rivals, Market, M&A,
  Portfolio, Branches, Brand, Events, Partners, Meetings, plus the shared clay styling.
- Everything uses the existing `ClayModal` / `clay-card` / `clay-btn-*` language, rounded
  panels, icon headers and touch-sized targets — no spreadsheet tables.
- HUD: new **CEO** and **Empire** nav buttons, the Empire button carrying a live alert badge
  (open conversations + pending resolutions + open events).
- App wiring: 25 `Phase3Actions` callbacks implemented against `phase3.ts` with toast/audio/
  save feedback — no dead buttons.

**3D — IMPLEMENTED.** CEO rig built, positioned, animated, clickable; meeting attendees walk
to the room using the existing waypoint/path system; the office scene remains the main screen
and the panels are overlays. Existing Phase 01/02 3D code paths are untouched apart from the
additive CEO rig and the `onSelectCeo` callback.

**Evidence:** P03-41 (both panels render from live state; all 14 tab labels present; real
investor names rendered), P03-42 (HUD exposes CEO/Empire entry points), plus the dev-server
HTTP 200 checks in §20.

---

## 20. Economy integration, save/offline, performance, tests, acceptance and gaps

### 20.1 Economy integration (§20) — IMPLEMENTED / TESTED
- **No duplicated money:** every inflow/outflow goes through `addLedger` with a unique
  transaction id (`processedTxIds` dedupe, capped at 250) and whole-dollar rounding.
- **Validated flows:** investment inflows (P03-09), dividends never exceeding cash (P03-13),
  acquisition price + integration affordability (P03-25), branch setup/opex (P03-27),
  executive salaries + board stipends (P03-17/18), partnership revenue (P03-33),
  valuation consistency (P03-23), investor returns (P03-13/44).
- **Ownership validity:** `validateEquity()` gates every equity-changing action.
- **Numeric safety:** clamps on demand, multipliers, reputation, happiness, cash floor and
  liabilities; `roundMoney` rejects non-finite values. P03-43 runs a **45-day soak** asserting
  no NaN money, no deep-negative cash, valid equity every single day, bounded inbox/event/
  conversation lists, and a successful save→restore→offline round-trip afterwards.
- **Corporate tax (added this session to close the §20 tax requirement):**
  `settleCorporateTax()` charges 22 % of trailing 30-day realised profit at each 30-day close,
  writes `Corporate Tax` to the ledger, caps at available cash (shortfall becomes liability),
  refuses same-day re-settlement and never taxes losses. Surfaced in the Funding tab.
  Evidence: P03-45.

### 20.2 Save & offline (§21) — IMPLEMENTED / TESTED
- `SAVE_VERSION = 4`; `validateAndRestoreGameState()` accepts **1, 2, 3, 4** and
  `ensurePhase3()` re-seeds only missing slices, so old saves load and continue.
- Persisted: investors, conversations, relationships/politics, board members/meetings/
  resolutions, CEO profile & history, executives, competitors, market/industries, acquisition
  deals, portfolio companies + ownership, branches, reputation history, events, partnerships,
  meetings, tax total, tick markers.
- Offline: `computeOfflineReport` caps at 12 h, `phase3Offline` uses the same deterministic
  seed for the same timestamps; `applyOfflineReport` is idempotent (a second call returns
  `false`), so reopening the app cannot double-pay branches, partnership income or
  subsidiaries. No expensive loops while closed — no per-frame code runs, only closed-form
  daily steppping.
- Evidence: P03-37 (round-trip preserves every Phase 03 system **and** migrates a v3 save),
  P03-38 (offline deterministic, bounded, duplicate-safe).

### 20.3 Performance (§22) — MEASURED IN SANDBOX, NOT ON DEVICE
Measured on the sandbox CPU with Node 22:

| Metric | Value |
|---|---|
| `stepSimulation` (whole 60 Hz logic incl. Phase 03) | **0.0395 ms/frame** avg over 2 000 frames |
| One full in-game day rollover (all Phase 03 systems) | **0.691 ms** avg over 60 days |
| Save payload (mature state) | **175 kB**, JSON parse 0.82 ms |
| Restore + `ensurePhase3` | **1.79 ms** avg over 20 restores |
| Mature-state entity counts | 7 employees, 18 investors, 6 competitors, 9 industries, 3 board seats, 75 messages (cap), 150 ledger rows (cap) |

Design-level low-end measures: all Phase 03 arrays are bounded (investors 18, competitors 6,
industries 9, branches capped, deals refreshed not accumulated, conversations ≤ 25, events ≤ 20
open, messages ≤ 75, ledger ≤ 150), day-gated heavy work, one shared geometry/material set for
characters, and the existing software-GL fallback path untouched.

**Honest non-claim:** this is *not* a device measurement. No physical 2 GB RAM Android phone was
used, so I do not claim verified on-device frame rate, memory ceiling, thermals or battery.
The numbers above show the logic layer is far below a 16.7 ms frame budget on desktop-class
hardware; the mobile risk sits in the renderer, which Phase 03 did not materially change
(one extra character rig).

### 20.4 Automated tests (§23) — 116/116 PASS
```
npm test → # tests 116   # pass 116   # fail 0
```
- **71 Phase 01/02 regression tests** — unchanged behaviour, only the two save-version
  assertions were updated from 3 → 4.
- **43 Phase 03 logic tests** (`src/game/phase3.test.ts`) mapping to the 33 required areas:
  CEO profile/schedule/decisions/walking (P03-01…03), investor profiles/scoring/approaches
  (04…06), communication (07, 08, 35), funding/equity/dividends (09…13), board (14…16),
  executives (17…20), competitors (21), market (22), valuation (23), M&A (24, 25),
  portfolio/shared services (26), branches (27, 28), reputation (29), events (30, 31),
  politics (32), partnerships (33), meetings (34, 35), notifications (36), save/migration
  (37), offline (38), financial consistency (39), Phase 01/02 regression under Phase 03 (40),
  45-day soak (43), pricing integrity (44), corporate tax (45).
- **2 render tests** (`src/components/phase3Render.test.tsx`): P03-41 renders the CEO Office
  and the 14-tab hub from a populated state, P03-42 renders the HUD entry points/badges.
- `npm run lint` (`tsc --noEmit`) clean; `npm run build` succeeds.
- Dev server check: `curl` on `/`, `/src/App.tsx`, `/src/game/phase3.ts`,
  `/src/components/Phase3Modals.tsx` → all HTTP 200 (modules transform without error).

Bugs found by the tests and fixed during delivery (not worked around): missing achievement
check in `createFundingRound`; founder abstaining on a censure vote; empty M&A marketplace on
fresh saves; v3 saves rejected by the version whitelist; partnership income that could floor to
zero; free-money hole in investment pricing; and the missing corporate tax.

### 20.5 Acceptance criteria (§24) — self-assessment

| # | Criterion | Verdict |
|---|---|---|
| 1 | All Phase 03 systems functional and integrated | Yes — each has an action API, a tick hook and a UI surface |
| 2 | No Phase 01/02 regression | Yes — 71 legacy tests pass; save version widened, not narrowed |
| 3 | Save/load reliable | Yes for v1–v4 in tests; no manual QA on a real device browser session |
| 4 | Deterministic, no unrelated randomness | Yes — zero `Math.random()` in Phase 03 |
| 5 | Never turn the game into a spreadsheet | Yes — clay panels over the live 3D office |
| 6 | No paid AI API required | Yes — template dialogue only |
| 7 | Low-end performance | Designed for it and measured in logic; **device verification not performed** |

### 20.6 Known gaps and honest non-claims
1. **No real-device testing.** No Android hardware was available; all performance figures are
   sandbox logic benchmarks.
2. **Investor negotiation depth.** One indicative term sheet + contextual replies, not a
   multi-round bargaining tree with counteroffers per round.
3. **Brand logo.** Colour + tagline + shape presets, no image upload.
4. **Competitor companies are closed-form**, not employee-level simulations (deliberate, per
   §9's efficiency requirement).
5. **Voice calls** are represented as meeting requests; there is no audio call flow.
6. **Manager disagreements** appear through the politics event system and executive reports
   rather than as scheduled one-to-one manager meetings.
7. **Visual QA was structural** (render tests + dev-server 200s), not a human playtest: I did
   not click through the panels in a browser session, so layout polish on very small screens
   remains unverified visually.
8. **Tax is a single flat 22 % corporate rate**; there is no per-jurisdiction or progressive
   taxation, and no VAT/sales tax.
