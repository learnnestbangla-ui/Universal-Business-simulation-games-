# Office Empire — UI Component & Visual Design System

## Visual authority
All colors, ribbon headers, rounded cards, glossy buttons and HUD composition are derived from the four reference screenshots. All art (sprites, portraits, isometric buildings, icons) is original procedural vector/canvas artwork — no proprietary assets are copied.

## Palette (`css/design.css`)
| Token | Hex | Use |
|---|---|---|
| `--deep` | `#0b1d4d` | Screen background / navy panels |
| `--navy` | `#122d6e` | Panel gradient base |
| `--royal` | `#1f63d6` | Ribbon / tab active |
| `--blue` | `#2f82f0` | Primary glossy buttons |
| `--sky` | `#7fd3ff` | Panel borders |
| `--ice` | `#e8f6ff` | Card surfaces |
| `--gold` | `#ffc83d` | Rewards, level, upgrades |
| `--green` | `#2fc456` | Confirm / positive / cash |
| `--red` | `#e54848` | Close / cancel / danger |
| `--purple` | `#9352e8` | Premium / badges |
| `--cyan` | `#24d2e8` | Information |

## Reusable components (`js/ui/components.js`)
`oe-panel`, `oe-ribbon` (with ring decorations), `oe-btn` (+ green/red/gold/purple/gray/sm/xs/block), `oe-close`, `oe-icon-btn`, `oe-card` (+ dark/gold), `oe-grid` (c2–c5), `oe-tabs`/`oe-tab`, `oe-progress`, `oe-pill`, `oe-avatar`, `oe-stars`, `oe-currency`, `item-card`, `setting-row`, `toggle`, `toast`, `reward-chips`.

## HUD composition (matching Img1)
- Top-left starburst **Level badge**, cash / gems / energy pills with `+`, income-rate pill, clock/day pill, notification + settings buttons.
- Left column: **Main Mission** and **Daily Mission** cards + live **minimap**.
- Right column: glossy gold **Shop / Achievements / Research / Upgrade** shortcuts + illustrated advisor bubble.
- Bottom: 8 glossy navigation buttons (**Build, Rooms, Employees, Business, Finance, Missions, Settings, More**).

## Adaptive touch layout
UI scale uses `--ui: clamp(9px, 1.55vmin, 16px)` (with a compact media query under 420px height) so every panel fits 640×360 landscape phones and larger tablets. All controls respond to `pointerdown`/`click`; the world canvas supports drag-pan, pinch-zoom, wheel zoom and tap selection with `touch-action: none`.
