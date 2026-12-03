# B53: Fracture Legends / The Living Duel: status

Base: `f5bd481` (B52 fixes). Scope: Legends only. Rush, Tactics, B52, the 120 cards, rules, saves, `?unlock=all` isolation and online server authority are untouched. No subagents were used. Evidence lives in gitignored `test-results/legends/b53/`.

## Architecture and design decisions
- **Kit** ([Kit.tsx](../../src/legends/ui/Kit.tsx), [lgui.css](../../src/legends/lgui.css), loaded last): `Page` shell (Back + title always visible, body fits, optional footer), `Dialog` (top-layer Escape, outside press, focus restore), `LgClose` (the one Legends close button), `Seg` (visible segmented choice), `Switch`, `Tabs`, `Pager`, button family (primary / attack / grow / danger / quiet / icon).
- **Card frames** ([Card.tsx](../../src/legends/ui/Card.tsx)): nine ImageGen frames (champion, unit, familiar, deliberate, reactive, relic, field, awakened, overdrive) laid over every `CardFace`; picture and live text sit inside the measured window (`frameInsets.json`). The frame follows `kind`/`timing`; rarity is shown by emblem and foil only, so it never implies a mechanical benefit.
- **Home / deck chooser / options / rules / champions** are full pages, not stacked rows or scrolled modals. Choosing a deck no longer starts it: `lg-deck-<id>` selects, `lg-start` starts. Playstyle text is authored per starter and mixed deck; type mix, curve, key cards and awakening path are derived from the real `Deck.list`.
- **Duel**: full-bleed backdrop (blurred arena + moving cloud layer around the 16:9 play stage, arena edges feathered; the painted board geometry stays unstretched), two distinct card backs, Core vessels that fill with light, status icon row, announcer, event feed with full-log dialog, deal animations, engraved slot sigils and projector rings in place of dashed boxes and corner brackets.
- **Attack facing** (`Actor.face`, `LegendsScene.strike`): facing comes from the target point relative to the strike position (never the owner's side), heroes swap to their authored east/west sheet, creatures and familiars mirror with a mirrored origin, and every actor turns home on return. Core attacks step toward the visible Core.
- **Pacing**: Normal is now 1.3x the previous scene timings and hero clips play at the same tempo (`Actor.tempo`), Fast is 0.7x, Instant never reaches the scene timers. AI search and rules are not touched.

## Issue matrix (01 to 30)
| # | Change | Status |
|---|---|---|
| 01 Title | Home with three art-led tiles (Duel, Fractured Paths, Online) and five compact doors; Options/Back footer | done |
| 02 Options | Grouped Pace / Sound / Play with segmented choices and switches; Profile on its own tab | done |
| 03 Rules | Six-chapter tabbed field guide, also used by the pause menu | done (text guide; no new diagrams) |
| 04 Champions | Page with hero tabs and the live `Chain` with the new frames | partial (no animated preview or stat-delta view) |
| 05 Buttons | One button family and the Legends close button in every Legends dialog | done |
| 06 Practice Lab | Inherits buttons and close; layout not recomposed | open |
| 07 Collection | Rarity emblems on cards, unowned cards no longer grey mud, shard icon | partial (filters/page size unchanged) |
| 08 Milestones | Echo Shard icon; progress layout unchanged | partial |
| 09 Decks | "COPY x" became "Use x as template" with an explanatory tooltip; editor unchanged | partial |
| 10 Academy | Buttons and close only | open |
| 11 Online | Buttons, close and frames only | open |
| 12 Codex / badges | unchanged | open |
| 13 Origin | The one-value difficulty dropdown became a truthful "Standard" label, a segmented choice once more levels unlock | done |
| 14 Map | Authored node emblems replace the black circles; glow for reachable nodes | partial (no new connectors or ambient layers) |
| 15 Deck chooser | Page with groups, inspector, setup, explicit Start | done |
| 16 Mulligan | Staggered deal-in of the opening hand | partial (no back-to-face flip or replacement animation) |
| 17 Hand | Cards deal in from the deck, stable ids | partial |
| 18 Full width | Full-bleed backdrop, Core vessels, feed/history, header | partial (one geometry contract not rebuilt; board art is not re-layered) |
| 19 Board | Sigils, rings, ambient clouds | partial |
| 20 Card art | Nine frame silhouettes, rarity emblems, kind labels | done (framed per kind; foil unchanged) |
| 21 Holograms | Not changed | open |
| 22 Two backs | Warm "you" back and cool "foe" back on piles, opponent hand and the opponent draw | done |
| 23 Attack controls | Attack button restyled; forecast unchanged | partial |
| 24 Announcer | Round and "Your turn" banners; prompts unchanged | partial |
| 25 Facing | See above | done |
| 26 Pacing | See above | done (tuned by reasoning and replay, not measured clips) |
| 27 Draw | Real back on an arc for the opponent, real face landing for you | done |
| 28 Summons | Existing lay animation kept; no new transitions | open |
| 29 Tracker | Unchanged | open |
| 30 Status | Icon family with counts and titles | done |

## ImageGen inventory (art/legends/run_b53.py, process_b53.py, provenance in art/legends/source/PROVENANCE.md)
Two card backs, nine card frames, two Core vessels, ten status, six resource, six action, four rarity, eight map node and four slot emblems, four feature tiles (three used), cloud / rune / mote layers (clouds used). 65 files, about 2.8 MB, in `public/art/legends/b53/`. Originals stay in gitignored `art/legends/source`.

## Commands and results
- `npx tsc --noEmit`: clean.
- `npx vitest run legends`: 16 files / 314 tests passed (8 skipped as before), including the new `src/tests/legends/legends-b53.test.ts` (frame mapping for every card, insets, asset presence).
- Playwright, all green: `legends.spec.ts`, `legends-cinema.spec.ts`, `legends-champions.spec.ts` (12), `legends-academy.spec.ts`, `legends-collection.spec.ts`, `legends-adventure.spec.ts`, `legends-online.spec.ts` (two server-clock/unlock cases rerun after the dev server dropped mid-run: 8 of 8), and the new `legends-b53.spec.ts` (4). Specs were updated for explicit Start (`lg-start`), the deck groups (`lg-dtab-*`) and the profile tab (`lg-optab-profile`); no assertion was weakened.
- Captures: `test-results/legends/b53/` (home, decks, options, rules, champions at 1920 and 1280; duel at 1920 and 2560x1080). Not captured: a recorded full-speed duel, so pacing was tuned by reasoning and replays, not timed footage.

## Limitations and owner review
Open items are listed as "open" or "partial" above. The duel still draws one painted 16:9 table inside a larger blurred backdrop, so at ultra-wide ratios the sides are scenery, not play area. Review: Home, Duel deck chooser, a full duel at 1920x1080 and 2560x1080 (pacing, deal animation, attack facing on Core attacks by both seats), Options, Rules, Champions, a collection page, and the adventure map nodes.
