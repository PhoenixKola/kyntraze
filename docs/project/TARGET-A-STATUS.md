# Targeted Pass A: status

Brief: `prompts/kyntraze-targeted-pass-a-title-rush-ui-and-reliability.md`. Baseline: `9bc2135` (tag `target-a-baseline`, Phase 07 complete).
Every commit is local and unpushed. Pass B (Kai combat art) has not been started, and Kai's Arena E is unchanged.

## Commits

| Commit | Milestone |
|---|---|
| 97a7e1e | A1: "The Fracture Gate" title |
| 88f5a5b | A2: Quick Play, Settings, Archives and Credits sheets |
| 0a905a7 | A3 + A4: Rush hub, button family, pause dossier and combat HUD |
| 0998ac8 | A5: registry-derived `?unlock=all` preview |
| 5c8ce7b, e414866, efce617 | A6: enemies route around terrain, the optimisation, and browser evidence |
| (this file) | A7: status |

## Owner items

| # | What changed | Where | Proof |
|---|---|---|---|
| 1 | New title composition: an ImageGen world with a gold gate over six districts and a calm left field. It has one dominant gold "Enter the Nexus", a slate "Quick Play" and a Settings / Archives / Credits rail. First arrival plays a curtain and portal reveal; returns skip it. The four-hero poster is kept as an asset. The four global sheets are rebuilt on one `kx` sheet and button family. | `src/nexus/ui/Title.tsx`, `title.css`, `QuickPlay.tsx`/`quickplay.css`, `Archives.tsx`/`archives.css`, `SettingsPanel.tsx`/`settingsGlobal.css`, `src/ui/kx.css`, `src/ui/emblems.tsx`, `src/ui/tokens.css`. Art: `public/art/nexus/title-gate.webp` (198 KB) and `title-gate-960.webp` (69 KB); source `art/target-a/title/gate.png` | `test-results/target-a/a0/before/*` against `test-results/target-a/a7/after/*`; `p05-dev-title` |
| 2 | Rush hub: grouped destinations with authored emblems, one status line each, and selected and focus states. The colour-strip rows are gone. | `src/app/ui/NexusHub.tsx`, `src/app/nexus.css` | `a7/after/1280/rush-*.png`; `menus`, `p05-dev-rush` |
| 3 | `?unlock=all` reads canonical content lists in every game and shows a "Preview profile · nothing earned" badge. Stale Beasts fixtures are topped up. Normal stores stay byte-identical. | `src/nemesis/ledger.ts`, `src/nexus/status.ts`, `src/beasts/core/session.ts`, `src/beasts/save/save.ts`, `src/arena/save/save.ts`, `src/app/ui/b29/Kit.tsx` | `src/tests/target-a/unlock-matrix.test.ts` (12 tests); `e2e/ta-dev-unlock.spec.ts`; `a7/after/unlock/*` |
| 4 | HUD status: octagon portrait medallion, one vitals rail (HP with a hatched trail and LOW state, slim XP with level, form gauge with ticks and ready ring), and a partner panel with a face. Colours come from the registry form accent. | `src/app/ui/Hud.tsx`, `src/app/hud.css` (superseded rules deleted from `ui.css`, `kit.css`, `b30*.css`, `b35.css`, `b31.css`) | `a7/after/1280/hud-*.png`; `hud-responsive`, `b22-hud`, `p03-dev-hud` (5 heroes × 4 sizes), `p05c` couch co-op |
| 5 | Pause dossier: real run facts, then Resume (primary), Settings (secondary) and Abandon (restrained danger). The pill chips are removed. | `src/app/ui/PauseMenu.tsx`, `src/app/pause.css` | `a7/after/1280/pause.png`; `menus` |
| 6 | Chronometer: trapezoid glass, a large clock, a run track in flow, and a gold contract seal. | `Hud.tsx`, `hud.css` | `hud-*.png` |
| 7 | Ability bar: slot silhouettes by role (base cut corners, F octagon, signature pointed, Overdrive shield), a bottom-up cooldown sweep and a keycap seated on the bottom edge. Ready edges stay neutral; only F, V and G carry an accent. | `Hud.tsx`, `hud.css` | `a7/after/{1920,960,640}/hud-combat.png` (60 live foes) |
| 11 | Foes caught on props: reproduced in 631 of 909 seeded placements, now 0 in every shipped arena and kind. Details below. | `src/sim/Navigation.ts`, `EnemyAiSystem.ts`, `RealmEnemies.ts`, `CollisionSystem.ts` (`activeArena`), `GameState.ts` (`navT`, `lineT`) | `src/tests/target-a/terrain-routing.test.ts` (11); `e2e/ta-dev-terrain.spec.ts`; `a6/after/terrain/*` and its video |

## A6 design (owner item 11)

- **Cause.** `slideMove` resolves movement one axis at a time. A foe whose pursuit points into a prop face stops dead, or slides until it lines up with the target and then stops. Nothing ever routes it around the prop.
- **Fix.** Each arena has a 32 px clearance grid per 8 px radius bucket, built once and immutable. A chamfer cost field toward the target cell is computed with an allocation-free bucket queue and cached in a 12-entry LRU per grid. The routed heading is a pure function of arena, radius and target cell, so it is deterministic and room-local. Snapshots are unchanged, because `navT` and `lineT` stay on the server.
- **When it applies.** A foe routes only while its own move-mode heading is walled off by static geometry (crowds never trigger it). It keeps the routed heading for 0.45 s, so it does not flip every tick. It aims at the farthest path cell it can reach in a clear straight line, so it never cuts a corner.
- **Spacing roles.** Backing off or strafing turns along the wall to the foe's fixed side.
- **Bolt casters** (ranged, cantor). Their shots end on props, so with no line of fire they route toward the target until they have held a line for 0.6 s.
- **Unreachable targets.** If the target stands over a prop, the field seeds from the nearest ring of open cells, and the foe waits there without jitter.
- **Unchanged.** Speed (routing returns a unit heading and the caller's speed), attacks, timings, spawns, flight, `blocked` semantics, separation, bosses and the realm sigil.
- **Realm mobs.** Their move headings route the same way, because the probe reproduced the same pinning. Their authored attacks are untouched.
- **Parity.** With routing switched off, every recorded digest (P01 cross-engine, B64 parity, B69 fingerprints) matched exactly. The Rush digests were then re-captured. Tactics, Legends, Convergence, Beasts and Arena digests are unchanged.
- **Cost.** Crowded Rush: 80 foes, 4 arenas × 3 repeats, 60 s scripted movement, same seed. The harness is `test-results/target-a/a6/perf-a6.test.ts.txt`.

  | | Simulation ms per tick (median) | p90 |
  |---|---|---|
  | Routing off (pre-A6 behaviour) | 0.137 | 0.144–0.159 |
  | Routing on | 0.31–0.32 | 0.33–0.35 |

  Time inside the navigation code is 0.05 ms per tick. The rest is gameplay: foes that used to idle behind props now reach and fight the player, which adds contact, separation and attack work. Either way it is far below the 16.7 ms frame.

## Gates

| Gate | State | Proof |
|---|---|---|
| A-01 Title | Closed | Fracture Gate art and layout; `a0/before` against `a7/after/*/title.png`; `p05-dev-title`; return skips the curtain |
| A-02 Quick Play, Settings, Archives, Credits | Closed | `a7/after/*/{quickplay,settings,archives,credits}.png`; `menus` (close, focus, Escape) |
| A-03 Rush navigation and buttons | Closed | `rush-hub/heroes/modes/online.png`; `menus`, `p05-dev-rush` |
| A-04 Pause dossier | Closed | `pause.png`, `pause-settings.png`; `menus`; `b22-coop` and `p05c` (co-op) |
| A-05 Character HUD | Closed | `hud-base/form/combat.png`; `p03-dev-hud` (5 heroes × 4 sizes); `p05c` partner, down and revive |
| A-06 Timer and objectives | Closed | chronometer, contract seal and quest panel on `--hu`; `hud-responsive`, `bosses` |
| A-07 Ability bar | Closed | role silhouettes and states; `b22-hud`, `p03-dev-hud` |
| A-08 Four sizes | Closed | `a7/after/{1920,1280,960,640}`; `p05-dev-rush` 640x360 |
| A-09 Unlock-all matrix | Closed | `unlock-matrix.test.ts` (12, every game plus the Nexus); stale Beasts fixture top-up; `ta-dev-unlock` |
| A-10 Isolation | Closed | the storage-isolation unit test; the browser normal-key byte check; `p01-css-leak`, `p01c-dev-css` |
| A-11 Terrain snagging | Closed | from 631/909 placements stuck to 0 across 6 arenas and 12 kinds; `terrain-routing.test.ts`; `ta-dev-terrain` and its video |
| A-12 No unrelated regressions | Closed | routing-off parity matched all digests; the 5 other engines are unchanged; full suite green |
| A-13 Real assets and evidence | Closed | real DOM UI with no screenshot overlays; webp title art with its source PNG; normal-speed captures inspected |
| A-14 Checks | Closed | see Checks |

## Checks (final pass)

| Check | Result |
|---|---|
| `npm run typecheck`, `typecheck:core` | clean |
| `npm run test:smoke` | 8 groups passed |
| `npm run characters:check` | 116 passed |
| `npm test` | 2438 passed, 12 skipped (the known 12) |
| `npm run build` | built |
| CSS isolation (`p01-css-leak`, `p01c-dev-css`) | 1 + 3 passed |
| Target A browser (`ta-dev-capture`, `ta-dev-unlock`, `ta-dev-terrain`) | 10 passed (after-captures in `test-results/target-a/a7/after/`) |
| Legacy Rush UI (`menus`, `hud-responsive`, `b22-hud`, `arenas`, `bosses`, `b22-coop`, `nemesis`, `nexus`) | 38 passed; 1 failure ("Esc on hero select", known batch flake) passed on rerun alone |
| Phase 05 (`p05-dev-title`, `p05-dev-rush`, `p05-dev-rushrun`) | 16 passed; 1 failure in the batch (co-op partner row, 640x360) passed on rerun, and the whole `p05-dev-rush` file then passed 6/6 |

## Known failures that predate Pass A (not changed here)

- `living-fractures` opt-in expects lowercase "off", but the toggle has read "Off · ranked" since B68.
- `b23-coop-hud` clicks `coop-<hero>` without first choosing `coop-local`.
- `b22-modes` (about 40 s) and the Nemesis duels (about 1.5 min) exceed the 30 s legacy budget; they pass with a longer timeout.
- The `menus` test "Esc on hero select" is flaky in a batch and passes alone. `characters/packs` (hash check) once timed out under full-suite load and passed alone.

## Remaining (owner)

- Owner review of the new title, sheets, hub, pause and HUD on real hardware, including a gamepad.
- Balance feel: foes now reach the player around props, so runs in prop-heavy arenas are slightly busier.
- Push, and a Render redeploy only if the owner wants it (no protocol change in this pass).
