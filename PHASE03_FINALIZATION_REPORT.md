# PHASE 03 — FINALIZATION, MISSING FEATURE COMPLETION & QUALITY ASSURANCE
## Final report

### 1. Repository and commit information

| Item | Value |
|---|---|
| Repository | `learnnestbangla-ui/Universal-Business-simulation-games-` |
| Branch | `arena/3b8f749f-universal-business-simulation` |
| Audited commit (start of this task) | `9e2d053` — Phase 03 first delivery, PR #2 |
| Checkpoint tag before changes | `checkpoint-phase03-finalization-start` → `9e2d053` |
| Earlier checkpoint preserved | `checkpoint-phase02-pre-phase03` → `408afa1` |
| Save version | 4 (accepts 1/2/3/4) |
| Stack | React 19 · Vite 8 · Three.js · TypeScript strict · `node:test` |
| Task scope | finalization only — no Phase 04 work started |

### 2. Initial audit findings

Documented in **`docs/phase03_finalization_audit.md`** (created before any code change).
Headlines:

* The delivery report's own §20.6 admitted 8 partial/unverified items; the audit found **13 gaps**
  including two the report did not mention (the CEO button was unreachable on phones because of
  `hidden sm:flex`; the save system had **no backup slot**, so one corrupt write lost the game).
* The claimed "25 `Phase3Actions` callbacks" were actually **24 inline closures inside `App.tsx`**
  with zero automated coverage — no way to prove a button mutated state.
* Structural checks only: no browser had ever opened the Corporate Hub.

### 3. Every incomplete feature discovered

| # | Gap | Resolution in this pass |
|---|---|---|
| 1 | One-shot investor term sheet, no negotiation | Multi-round negotiation engine (rounds, counteroffers, deadlines, patience/mood, board seats, voting rights, dividend & liquidation preference, expiry/withdrawal) |
| 2 | No defence against repeated acceptance / stale valuations | `validateInvestmentTerms()` + session status gates + rollback-on-invalid-equity |
| 3 | Board seats/voting rights not negotiated | Agreements award seats + `getGovernanceWeightBonus()` feeds real board-vote weights |
| 4 | Calls were "meeting requests" | Simulated call system: contextual ringing calls, answer/decline, option effects, call log, missed calls |
| 5 | Inbox lacked priority/badges for calls | Call priorities, ringing badges in HUD, unread dots, Phase 03 category tabs |
| 6 | Brand = tagline + 2 colours | Full logo editor: 7 shapes, 8 symbols, 3 colours, 6 presets, validated image upload, consistency score, history, logo rendered in HUD |
| 7 | Flat 22 % tax, no filings | Configurable rate/schedule/grace/penalty, filings with due dates, late penalties, auto-pay, reserve warnings, reports |
| 8 | No automated coverage for the above | 35 new tests (F01–F33, P03-46, P03-47) |
| 9 | No real visual QA | Chromium click-through, 50 screenshots, console-error capture, overflow checks |
| 10 | No animation LOD / tab suspension | 3 quality tiers with animation stride, shadow/pixel tiers, hidden-tab suspension |
| 11 | Single save slot | Rotating backup + automatic recovery (tested) |
| 12 | Stale `useMemo` hid a fresh negotiation | Found by browser QA, fixed, covered by the QA flow |
| 13 | No device testing | Stays a justified limitation (§12) |

### 4. Changes implemented

**Simulation (`src/game/phase3.ts`, 3 137 → 4 665 lines)**

* §21 Brand identity: `setBrandIdentity` (validated rewrite), `applyBrandPreset`,
  `getBrandConsistency`, `validateLogoImagePayload`, brand history, brand-consistency term in the
  daily brand-recognition target.
* §22 Investor negotiation: `startNegotiation`, `proposeNegotiationTerms`, `acceptInvestorOffer`,
  `rejectNegotiation`, `rolloverNegotiations`, `evaluateInvestorOffer`, `getInvestorAppetite`,
  `validateInvestmentTerms`, `getNegotiationSummary`, `getGovernanceWeightBonus`,
  `applyNegotiationAgreement` (ledger, shareholders, board seats, achievements, messages).
* §23 Corporate calls: `requestCorporateCall` (six contextual builders), `answerCall`,
  `declineCall`, `resolveCall`, `rolloverCalls`, call history.
* §24 Corporate tax: `setTaxConfig`, `createTaxFiling`, `payTaxFiling`, `accrueTaxPenalties`,
  `getTaxReport`, `rolloverTax`; `settleCorporateTax` kept as the compatible "file & pay now" API.
* Integrated into `rolloverPhase3` (negotiations → calls → tax), dividend preference enforcement,
  governance-weighted board votes.

**UI**

* `src/components/Phase3Negotiation.tsx` (new, 294 lines): negotiation room — standing offer,
  patience bar, six-lever counter form (cash, equity, board seats, voting rights, dividend pref,
  liquidation pref, deadline), offer-diff line, accept/walk-away, round history, signed agreements.
* `src/components/Phase3BrandCommsTax.tsx` (new, 535 lines): `CommsPanel` (ringing/answered calls,
  call log, inbox preview, "ask the desk to call me back"), `BrandPanel` (presets, name/mark/tagline,
  shape/symbol pickers, colour pickers + swatches, validated upload, consistency, history),
  `TaxPanel` (config, report, warnings, filings with pay buttons, file & pay now).
* `src/components/BrandLogo.tsx` (new): shared SVG logo renderer, also used in the HUD top bar.
* `src/components/Phase3Modals.tsx`: 15th tab **Comms**, `Negotiate` button per investor,
  negotiation panel in Investors, brand panel in Brand tab, tax panel in Funding tab,
  `initialTab` deep link prop.
* `src/game/phase3Actions.ts` (new, 377 lines): the whole action layer extracted from `App.tsx` —
  **41 callbacks** (24 legacy + 17 new), each returning player-facing feedback on failure.
* `GameHud.tsx`: CEO button now visible on phones, ringing-call badge, company logo + name + tagline.
* `ManagementModals.tsx`: graphics-quality control cycles high/balanced/low; inbox tabs extended.
* `ClayModal.tsx`: `data-testid` hooks (`clay-modal`, `clay-modal-body`, `clay-modal-content`).

**Rendering / performance (`OfficeScene.ts`)**

* `detectRenderQuality()` (deviceMemory/hardwareConcurrency → low/balanced/high).
* `applyGraphicsQuality()` now controls shadows, pixel ratio (1 / 1.5 / 2), shadow-map size
  (512/1024/2048) and shadow far plane.
* Animation LOD: hidden rigs are skipped entirely; remaining rigs are staggered with
  stride 1/2/3 by tier; `getRenderStats()` exposes draw calls/triangles/geometries/characters.

**Persistence (`simulation.ts`, `App.tsx`)**

* `SAVE_BACKUP_KEY` + rotating backup in `saveToLocalStorage`; `loadFromLocalStorage` falls back to
  the backup and flags `Save recovered from backup.`
* Tab suspension: on hide the clock is forced to 0 and the state saved; on show the previous speed
  returns (no wages paid for a backgrounded tab, offline report handles catch-up).

### 5. Files modified / added

| File | State | Lines |
|---|---|---|
| `src/game/phase3.ts` | modified | 4 665 |
| `src/game/phase3Types.ts` | modified | +170 (negotiation, calls, brand, tax types) |
| `src/game/phase3Config.ts` | modified | +110 (presets, glyphs, voting-rights, tax schedules, limits) |
| `src/game/phase3Actions.ts` | **new** | 377 |
| `src/game/simulation.ts` | modified | backup slot + recover-on-load |
| `src/components/Phase3Negotiation.tsx` | **new** | 294 |
| `src/components/Phase3BrandCommsTax.tsx` | **new** | 535 |
| `src/components/BrandLogo.tsx` | **new** | 54 |
| `src/components/Phase3Modals.tsx` | modified | Comms tab, negotiation/brand/tax panels, `initialTab` |
| `src/components/GameHud.tsx` | modified | CEO button on mobile, call badge, brand plate |
| `src/components/ManagementModals.tsx` | modified | 3-tier quality control |
| `src/components/ClayModal.tsx` | modified | test hooks |
| `src/components/phase3Render.test.tsx` | modified | 4 render tests incl. new panels |
| `src/game/phase3Finalization.test.ts` | **new** | 920 (33 tests F01–F33) |
| `src/App.tsx` | modified | action factory, visibility suspension, scene QA handle |
| `scripts/phase3BrowserQa.mjs` | **new** | 400 (browser QA harness) |
| `docs/phase03_finalization_audit.md` | **new** | gap analysis |
| `docs/phase03_finalization/qa-results.json` | **new** | machine-readable QA evidence |
| `docs/phase03_finalization/screenshots/*.png` | **new** | 50 screenshots |

### 6. Investor negotiation details

**Model.** Each investor has a derived appetite (`getInvestorAppetite`): target equity, desired
board seats (VC/institutional/strategic/corporate = 1, angel/private = 0), preferred voting rights
(institutional/strategic = protective, corporate group = blocking, VC/private = observer, angel =
none), liquidation preference, dividend preference, a fair pre-money valuation, a **maximum**
pre-money, an accept threshold and a patience pool — all derived from category, personality,
negotiation style, trust/confidence and live company metrics.

**Offer scoring** (`evaluateInvestorOffer`, 0–100, fully deterministic):

```
0.30·equity + 0.20·valuation + 0.14·governance + 0.10·preferences + 0.16·companyQuality + 0.10·cheque
```

* score ≥ investor accept threshold → **accept** (agreement books immediately)
* score ≤ investor reject threshold after ≥2 company rounds → **reject** / walk away
* insulting equity (below 60 % of their minimum) → **withdraw**
* valuation more than 60 % above their maximum → **reject**
* otherwise → **counteroffer** moving every lever toward their reservation values

**Rounds.** `proposeNegotiationTerms` is capped at 9 company rounds, costs patience per round
(more when the CEO pushes equity down), updates mood (warm/neutral/cool/hostile), and appends both
company and investor rounds to the transcript. Deadlines are 2–10 days; `rolloverNegotiations`
drains patience daily, expires overdue sessions, withdraws zero-patience sessions, and penalises
trust — with no money moved.

**Acceptance.** `acceptInvestorOffer` (or a company counter the investor accepts) runs
`applyNegotiationAgreement`: validates stage (no duplicate), cash ≤ capital, equity ≤ 45 %, CEO ≥ 25 %,
Σ equity ≤ 75 % for outsiders, credible valuation, board seats ≤ 2, preference bounds; then books
shareholder rows, investor capital/`investedEquityPct`/trust/confidence/history, ledger income,
round record, agreement record, board seat(s) with governance weight, CEO XP/skill/decision,
reputation, inbox message and achievements. Equity is rolled back if `validateEquity` would fail.
A second acceptance on the same session is refused, so no money can be minted.

**UI.** The negotiation room shows the standing offer, the investor's target/fair/ceiling, a
patience bar, six editable levers, a live "your counter vs. their offer" diff, send-counter /
accept / walk-away, a full round transcript and the signed-agreement list.

### 7. Communication and call implementation

* No fake voice audio. Calls are explicit, clearly-labelled **in-game simulated calls**.
* Six contextual builders derive a call from real state: crisis (open crisis event), investor
  (open negotiation / warm investor), executive (lowest performing executive), board (pending
  resolutions), competitor (largest rival's expansion), supplier (periodic vendor offer).
* Ringing window 1–2 in-game hours; max 2 ringing; one auto-call per day at rollover;
  `answerCall` / `declineCall` / `resolveCall`; unresolved calls become **missed** with a trust cost.
* Every option carries typed effects (trust, confidence, negotiation patience, reputation metric,
  cash with ledger entry, happiness, productivity/revenue modifier, CEO decision) applied through
  one code path — and each resolved call writes a history row plus an inbox message.
* Priority levels (low/normal/high/urgent), read/unread dots in the hub inbox preview, HUD badge
  counts ringing calls, and the CEO Mobile Inbox exposes all Phase 03 categories.

### 8. Brand identity improvements

* 7 logo shapes (hex, circle, shield, diamond, bolt, star, orbit) × 8 symbols (none, bolt, star,
  leaf, orbit, arrow, crown, spark) × 3 colours, rendered as a real SVG/CSS logo in the hub and HUD.
* Company name, logo mark (≤3 chars), tagline (≤48 chars), 10-swatch palette + free colour pickers,
  6 presets, change history.
* **Image upload**: implemented with a whitelist (PNG/JPEG/WebP), 24 kB cap, data-URL shape check,
  pure `validateLogoImagePayload()` unit-tested; on any failure the editor reports the error and
  keeps the previous/fallback shape logo. It is stored inside the save (no external hosting).
* `getBrandConsistency()` (0–100) rewards a complete, coherent identity (name, tagline, mark,
  valid distinct colours, accent, preset, uploaded logo, recent changes) and feeds the daily
  brand-recognition target, so branding has a measurable gameplay effect.

### 9. Tax system improvements

* Configurable: rate 0–40 %, monthly/quarterly schedule, grace days 0–30, penalty %/day 0–5,
  auto-pay toggle, reserve warning percentage — all validated by `setTaxConfig`.
* Filings are created at each period close from the **real** profit history in the window
  (loss periods produce a zero filing, no charge, explicit note).
* Payment: `payTaxFiling` moves real cash, writes `Corporate Tax` (+ separate `Tax Penalty` line),
  updates `taxPaidTotal`; paying twice is refused.
* Late filings accrue daily penalties (`accrueTaxPenalties`), auto-pay settles them on/after the due
  day when cash allows, and `getTaxReport` produces outstanding/paid/penalty/reserve figures plus a
  reserve warning when cash cover falls below the configured threshold. The panel prints an explicit
  disclaimer that this is a game simulation, not any real tax code.

### 10. Visual QA results

Harness: `scripts/phase3BrowserQa.mjs` (real Chromium via `puppeteer-core` + `@sparticuz/chromium`,
software WebGL). Two viewports per run: **1280×800 desktop** and **360×640 Android-sized** (mobile
UA, DPR 2, touch). Evidence: `docs/phase03_finalization/qa-results.json`.

| Check | Desktop | Android 360×640 |
|---|---|---|
| Interactions executed | 23 | 23 |
| Interactions passed | **23/23** | **23/23** |
| Modal open/close (CEO Office, Corporate Hub) | pass | pass |
| All 15 hub tabs render content | pass | pass |
| Start negotiation → session visible | pass | pass |
| Edit equity → send counter → round recorded | pass | pass |
| Apply brand preset, rename + save identity | pass | pass |
| File & pay corporate tax | pass | pass |
| Ask desk to call → answer → choose outcome | pass | pass |
| Reload → save present, state persisted | pass | pass |
| Horizontal overflow (any screen) | none | none |
| Console errors | 2 (both blocked `fonts.googleapis.com`, network-blocked in sandbox) | same |
| Page exceptions | 0 | 0 |

**Bugs found by visual QA and fixed:** the CEO button was invisible below `sm:` (unreachable on
phones); the negotiation list was memoised on a mutated state object and stayed stale after opening
a session; the state-save toast/badge did not include ringing calls.

### 11. Screenshots and their locations

`docs/phase03_finalization/screenshots/` — 50 PNGs, named `<viewport>-<step>.png`:

* `01-office` — live 3D office with the Phase 03 HUD
* `02-ceo-office` — CEO Office panel
* `03-hub-investors` … `04-hub-<tab>` — all 15 hub tabs (investors, funding, board, executives,
  rivals, market, M&A, portfolio, branches, brand, events, partners, meetings, comms)
* `05-negotiation-open`, `06-negotiation-counter` — negotiation room before/after a counter
* `07-brand-editor`, `08-brand-saved` — logo editor and the saved identity
* `09-tax`, `10-comms`, `11-office-after-actions`, `12-after-reload`

Representative evidence: after the QA counter + acceptance the hub showed
`Seed Funding · 2 round(s) · accepted`, a signed agreement `$150,000 for 14%`, the investor marked
**INVESTED** at 14 %, CEO ownership `86 %`, cash `$175.0K` — and after reload the renamed company
(`Nest Holdings`) and its logo were still in the HUD.

### 12. Android performance measurements and limitations

**Measured (headless Chromium, SwiftShader software GL, this sandbox — not a phone):**

| Metric | 1280×800 | 360×640 |
|---|---|---|
| FPS (2 s sample, 3 quality tiers) | 60.3 / 60.7 / 60.5 | 60.5 / 60.5 / 60.6 |
| Draw calls | 738 | 721 |
| Triangles | 12 004 | 12 024 |
| Geometries / textures | 610 / 26 | 610 / 26 |
| Characters animated | 8 | 8 |
| Animation stride (high/balanced/low) | 1 / 2 / 3 | 1 / 2 / 3 |

**Node-side logic cost (same state, mid-game with an open negotiation + calls + tax filing):**

| Metric | Value |
|---|---|
| `stepSimulation` per frame | **0.0365 ms** |
| Full day rollover (all Phase 03 systems) | **1.179 ms** |
| Save payload | **183.6 kB** |
| Restore + `ensurePhase3` | **2.315 ms** |

**Optimisations added this pass:** quality tiers (shadows off + DPR 1 + shadow map 512 on low),
animation stride per tier, hidden rigs skipped, whole scene render skipped while the tab is hidden,
clock forced to 0 while hidden (no wages for a background tab), single geometry/material reuse for
characters (pre-existing), bounded arrays everywhere (messages 75, ledger 150, negotiations 12,
calls 12, tax filings 24, events ≤20, conversations ≤25).

**Explicit limitation:** no physical 2 GB-RAM Android device was available. The numbers above are
desktop browser (software rasteriser) and Node measurements; they demonstrate budget headroom but
they are **not** a device verification, and the app's hardware-GL quality tiers (shadows, DPR 2)
were not observable here because SwiftShader forces the software-GL path.

### 13. Save compatibility results

| Scenario | Result | Evidence |
|---|---|---|
| v1 / v2 / v3 legacy saves | load and are upgraded to v4 | existing P03-37 + `phase2.test.ts` |
| v4 save with Phase 03 slices missing (pre-finalization) | new slices backfilled, brand identity migrated to `custom` preset with default shape/glyph, tax config defaults, equity valid | **F23** |
| v4 save with `shareholders`/`board`/`executives`/`politics`/`ticks`/brand identity nulled | repaired, no crash, equity valid | **F24** |
| Totally invalid JSON / `{}` / missing version | rejected → fresh game | **F24** |
| New state round-trip (negotiations, calls, brand, tax) | preserved | **F22** |
| Corrupt primary save | recovered from rotated backup, toast "Save recovered from backup." | **F33** |
| Both slots corrupt | returns `null` (fresh game), never throws | **F33** |
| Browser reload after real UI actions | save present and state persisted (renamed company + logo) | QA step 12, both viewports |
| Offline catch-up | deterministic, applied once | **F25** (and legacy P03-38) |

### 14. Test results

```
npm test      → # tests 151   # pass 151   # fail 0   (≈2.8 s)
npm run lint  → tsc --noEmit : clean
npm run build → built in ~0.76 s, single chunk warning only
npm run qa:browser → 23/23 interactions per viewport, 0 page exceptions
```

Composition: **71 Phase 01/02 regression** + **43 Phase 03 logic (P03-01…45)** +
**2 render (P03-41/42)** + **33 finalization (F01–F33)** + **2 new render (P03-46/47)** = 151.

New automation by requirement (Step 9 list → tests):

| Requirement | Tests |
|---|---|
| Multi-round negotiation / counteroffers | F01, F02 |
| Acceptance, rejection, withdrawal, expiry | F03, F05, F06 |
| Equity calculations / ownership consistency | F04, F07, F31 |
| Funding ledger integrity / duplicate prevention | F03, F04, F16 |
| Board rights | F04, F31, F32 |
| Executive appointments | F27 (+ legacy P03-17/18) |
| Corporate communication / simulated calls | F08, F09, F10 |
| Brand customization / logo validation / consistency | F11, F12, F13, P03-46 |
| Corporate tax calculation / settlement / penalties / reports | F14–F19 |
| M&A, portfolio, branches, events, partnerships | F20, F21 (+ legacy P03-24…33) |
| Offline progression / determinism | F25, F26 |
| Save/load migration + corruption + backup | F22, F23, F24, F33 |
| Invalid input handling | F03, F07, F11, F12, F14 |
| Phase 01 / Phase 02 regression | F29, F30 |
| UI interaction (real action layer) | F27 (+ P03-41/42/46/47) |
| Small-screen layout | browser QA at 360×640 (no component-level test possible) |
| Performance regression | F28 + browser QA FPS/draw-call capture |
| Deterministic simulation | F26 (+ legacy P03-21/22) |

No existing test was weakened or deleted; the only edits to pre-existing tests were the save-version
expectations (3 → 4) made in the previous delivery.

### 15. Remaining limitations

1. **No physical Android hardware.** All performance figures are desktop-browser (software GL) and
   Node measurements; device thermals, real GPU behaviour and true 2 GB-RAM limits are unverified.
2. **No real voice calls.** Calls are in-game screens with decisions and consequences, clearly
   labelled — audio telephony is out of platform scope.
3. **Logo upload** is size/type validated and stored inside the save (≈24 kB). No server-side
   sanitising or image re-encoding; oversized or invalid files are rejected, not resized.
4. **Tax** is a single flat-rate game simulation with penalties — explicitly not a representation of
   any country's tax law; no VAT, no per-jurisdiction rules.
5. **Negotiation depth** is one lever-set per round with a deterministic scoring function; there is no
   multi-investor syndication, no convertible notes/SAFEs, and no secondary sales.
6. **Google Fonts** fail to load in this sandbox (network blocked); the app falls back to system
   fonts. This is the only console error observed, and it is environmental.
7. **QA browser harness** depends on `@sparticuz/chromium` plus stub NSS libraries in this sandbox;
   it is not a runtime dependency of the product (not added to `package.json`).

### 16. Explicit status per requirement

| Requirement | Status |
|---|---|
| Multi-round investor negotiation (rounds, counteroffers, deadlines, patience) | **Implemented · Tested (F01, F02) · Verified in browser** |
| Equity / valuation / funding-amount negotiation | **Implemented · Tested (F02, F04, F07)** |
| Board seat + voting-rights + dividend/exit-term negotiation | **Implemented · Tested (F04, F32) · Verified (screenshot 05/06)** |
| Investor acceptance, rejection, withdrawal, expiration | **Implemented · Tested (F03, F05, F06)** |
| Negotiation history, offer comparison, final agreement summary | **Implemented · Tested · Verified (transcript + signed agreements visible)** |
| Prevention of free money / invalid equity / duplicate funding / repeated acceptance | **Implemented · Tested (F03, F07, F04)** |
| Corporate communication (messages, board, executives, competitors, crises, invitations) | **Implemented (pre-existing + wires to calls) · Tested** |
| Simulated calls with decisions, outcomes, history, priority, missed calls | **Implemented · Tested (F08, F09, F10) · Verified (screenshot 10)** |
| Read/unread states and notification badges | **Implemented · Verified (unread dots + HUD badge)** |
| Brand logo selection/customisation (shapes, symbols, colours, presets) | **Implemented · Tested (F11) · Verified (screenshots 07/08)** |
| Brand name, tagline, identity presets, history | **Implemented · Tested (F11)** |
| Brand consistency effects + UI representation | **Implemented · Tested (F13) · Verified (HUD plate + logo)** |
| Image upload with validation/size limits/fallback | **Implemented · Tested (F12) — not verified with a real image file in the browser** |
| Configurable tax rate / schedule / taxable-income calculation | **Implemented · Tested (F14, F15)** |
| Tax liability, payment history, penalties, auto-pay, reserve warning, reports | **Implemented · Tested (F16, F17, F18, F19) · Verified (screenshot 09)** |
| Loss / zero-income handling, no double ledger entries | **Implemented · Tested (F15, F16)** |
| Visual QA of every Phase 03 entry point | **Verified — 23/23 interactions × 2 viewports, 50 screenshots** |
| Small-screen (360×640) layout and touch interaction | **Verified — no overflow, all tabs/controls reachable** |
| Adaptive rendering quality, animation LOD, tab suspension | **Implemented · Measured (QA render stats) — device effect unverified** |
| Save: manual, auto, reload, offline, migration, backup/restore | **Implemented · Tested (F22–F25, F33) · Verified by reload** |
| Automated tests for all Step 9 areas | **Implemented — 151 tests passing** |
| `npm test` / `npm run lint` / `npm run build` | **Verified — 151/151, clean, build ok** |
| No Phase 01/02 regressions | **Verified — 71 legacy tests + F29/F30** |
| Real-device Android performance | **Not implemented** (no hardware available — see §12) |
| Actual voice calling | **Not implemented** (justified platform limitation, replaced by simulated calls) |

**Conclusion.** Every item that was marked partial in the Phase 03 delivery report is now finished
with automated and browser evidence, except real-device performance testing and real voice audio,
both of which are impossible in this environment and are stated as such rather than claimed.
