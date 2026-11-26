# B38 — Fracture Tactics: battle foundation and vertical slice

Prompt: `prompts/b38-fracture-tactics-battle-foundation.md` (the first Tactics batch; the old B36–B41 prompt numbers were shifted to B38–B43 after Rush's own B36 and the Celestial Familiars B37). Contract copy: `docs/project/TACTICS-DESIGN.md`.
Status: **built, tested and visually reviewed on stills and timed bursts; not committed or pushed.** Owner review is the gate for B39.

## What exists
A separate, single-player, turn-based party-battle mode behind a **FRACTURE TACTICS** button on the title screen. It has its own root, menu, battle scene, HUD and save; Rush code paths are untouched (one new button, one new view in `App.tsx`).

- **Slice scope:** Kai base + Flarebound, two foe archetypes (Hollow Pursuer = melee, Hollow Caster = ranged), the Fracture Warden mini-boss (two phases), one Gloam Circuit battlefield, two practice encounters (**Hollow Patrol**, **The Fracture Warden**). Both can be won, lost, retried and exited.
- **Organic transformation:** Drive is earned in play (Attack +15, techniques +10, being hit +8, Charge +25); Flarebound needs 65. An optional, clearly labelled **Training: Drive starts full** setting exists for evaluating the form at once.

## Architecture
| Layer | Files | Notes |
|---|---|---|
| Pure core | `src/tactics/core/{types,rules,rng,engine}.ts` | No Phaser, DOM, clock or `Math.random`. Commands → validated transition → ordered typed events. Serializable seeded RNG (mulberry32, one uint32 in the state). |
| Data | `src/tactics/content/index.ts` | Typed, versioned: abilities, statuses, forms, heroes, foes, encounters, plus `validateContent()`. Every number the engine reads lives here or in `rules.ts`. |
| Flow | `presentation/BattleController.ts` | Event batches for the presenter, timing windows on the presenter's frame clock (frozen by pause/blur), a display model the scene advances as each event lands. |
| Scene | `presentation/{BattleScene,views,audio}.ts` | Plays events only; never decides damage. Real Kai sheets at native scale, Warden named poses, Rush effect sprites, synthesised cues. |
| UI | `ui/{TacticsRoot,BattleHud}.tsx`, `tactics.css` | Fixed 16:9 stage (1280×720 design units), real buttons, keyboard/pointer/gamepad. |
| Save | `save/save.ts` | Own key `kyntraze-tactics-v1` (QA: `-qa`), validation, backup generation, read-after-write verification, safe recovery. |

## Rules implemented (contract v1)
Tick timeline `nextAct = ceil(1000/SPD)`, tie-break by higher SPD then actor id; projected queue of 8. Commands: Attack, Techniques (Surge Step / Fracture Lance / Nova Bloom; Scatter Burst / Rising Flare / Sunfall Crucible / Solar Lunge signature), Guard (×0.55 next hostile action), Charge, Transform, Revert. Hit formula `max(1, round(stat·coef·100/(100+DEF)·form·weakness·crit·timing·guard·reaction·exposed·statuses))` with per-hit coefficients; crit decided once per damaging action; previews use the same `calcHit`. Cooldowns count own decisions and do not tick on the cast. Statuses count the owner's own turns (not the application turn): Surge, Burning (DOT, no recursion). Break gauge → exposure ×1.25 until the end of the foe's next own turn; ordinary foes also lose that turn, bosses lose only their plan then resist for a turn. Warden phase at 50% (once): faster, gauge refilled, two new moves. Forms: entry 65 Drive / cost 20, drain 10 per later own action, ≤6 actions, half Drive gain, Charge gives no Drive in a form, KO clears the form. Foe intents are locked and shown before they act; a changed target is announced.

Defence and timing: one prompt per hostile action; 600 ms window, perfect = central 160 ms, good = central 400 ms; dodge perfect 0 / parry perfect ×0.25 + one counter (×0.6 basic) / good ×0.7 / miss ×1. Standard (600 ms), Extended (×1.6) and **Automatic defence** (×0.7, no prompts, no progression penalty). Optional attack ring: perfect ×1.15, never a penalty. Pause / blur freezes a window.

Tuning (first pass; seeded bots, real resolver): Hollow Patrol — 100% for a basic-only and a balanced bot (it is a teaching fight; bots lose ~120–270 of 500 HP). Warden — balanced bot with no dodging **55%**, basic-only **3%** (skilled dodging should do better). Warden attack stats were lowered from 44 to 38 after a 3% win rate for the balanced bot.

## Coverage
| Action | Choreography | Source |
|---|---|---|
| Comet Fists / Solar Barrage | approach, `BasicPunch` ×3 / ×4 (+`Uppercut` finisher in Flarebound), contact-frame hits | Kai sheets |
| Surge Step | `Uppercut` coil, halo + bloom | Kai + kaikit FX |
| Fracture Lance | `Beam`, hand-anchored muzzle, 3 pulses, neighbour arcs | `handAnchors.ts` |
| Nova Bloom | `Sphere`, gathered orb, arc throw, burst + echo on every foe | Kai + kaikit |
| Scatter Burst | `Beam`, 12 blasts in 4 waves across foes | Kai + ability FX |
| Rising Flare | `Slam`, pillars under the target then neighbours, burn | kaikit |
| Sunfall Crucible | `Slam`, sigil, foes pulled in, 3 pulses, eruption | kaikit |
| Solar Lunge | `Lunge` charge, `Dash` rush, contact, comet detonation | Kai + kaikit |
| Guard / Charge / Transform / Revert | dome, converging rings, f1 `Transform` clip with sigil + eruption + banner, halo | Kai + kaikit |
| Foe attacks | procedural windup/strike for Pursuer and Caster; Warden uses its real named poses (rupture, sweep, charge, roar, death) | Rush enemy/boss sheets |
| Reactions / flinch / KO / break / phase / victory | flash + recoil, hero `Hurt`/`Death`, boss roar banner, hero victory pose | — |

## Assets and ImageGen (provenance in `art/tactics/PROVENANCE.md`, prompts beside the outputs)
- **ImageGen:** `gloam_bg` (battlefield, referenced on the Rush Gloam art), `light_overlay` (cropped to the lit upper-left for cost), `crest` (mode emblem), `icons` (Guard, Charge, Transform, Revert, Claw, Crystal Bolt, Shard Volley, Quake). Cut by `art/tactics/process.py` into `public/art/tactics/` and `public/ui/icons/tx_*.png`.
- **Reused:** Kai east sheets (`public/art/kai`, `kai-f1`), enemy/boss sheets, kaikit/ability/b14/enemy FX, Kai portraits, existing technique icons, Rush synth recipe system.
- **Asset spike result:** Kai's east-facing sheets are already clean side-view pixel art at native scale (≈140 px tall, ≈210 px at 1080p) and foes face the party once mirrored, so no new battle poses were needed. Foe sheets have only a walk loop (the Warden also has named attack poses).

## Verification
- `npx tsc`, `npm run build`: clean. Full unit suite: **964 passed**, 1 skipped (50 new Tactics tests: determinism, tie-breaks, resource clamping, targeting, duplicate rejection, per-hit math + preview parity, guard/dodge/parry, cooldown semantics, status clocks, form entry/drain/reversion, break, phase, outcomes, snapshot restore and corruption, controller windows, early cue, pause, auto mode, save validation/backup/recovery, seeded simulations).
- **Real UI end to end** (`e2e/tactics-*.spec.ts`, Chrome, keyboard only, real timed presses): a full Hollow Patrol and a full Warden fight (training, Flarebound) play to the results screen without forced outcomes; retry; pause → leave → resume restores identical HP/Energy/tick and the new timing setting; exactly one canvas at a time; Rush save keys byte-identical before/after; menu and battle fit at 640×360, 960×540, 1920×1080; quick presentation and automatic defence play a round.
- Built app (`vite preview`) loads every Tactics asset with zero failed requests; **Electron** (desktop smoke driven through the Tactics flow) renders the canvas, zero failed requests, zero errors, profile persists across launches.
- **Rush smoke** (boot, menus, Nexus, heroes specs; 17 tests): 13 pass. Four failures are stale specs, not Tactics: `menus` "Esc on hero select goes back to the title" (hero select now opens from the Nexus), three `menus` "hero select fits without scrolling" (the decorative `.b29-bg` layer is deliberately inset −3%, so `scrollHeight` exceeds `clientHeight` by 11–27 px; nothing scrolls on screen; my familiar preview is not the overflowing element), and `heroes` "death shows the Results with the hero name" at two sizes (expects pre-B35 results copy). A first `boot` failure was a cold dev-server timeout and passed on rerun. I left those specs alone as unrelated.
- **Performance** (headless software GL, same machine and method): Tactics AoE loop on three foes avg 40 ms / p95 50 ms; Rush crowd baseline (Kai vs 40) avg 35 ms / p95 67 ms. The full-screen light overlay cost ~14 ms there and was cropped (53 → 40 ms); antialiasing was turned off. Real-GPU numbers were not measured.

## Evidence (gitignored `test-results/tx/`)
Menu, battle, technique picker, timing ring, reaction cue, Flarebound reveal, pause, resume menu, results, small-viewport menus and battles, and dense frame bursts of every action under `test-results/tx/choreo/`. Playwright clears the folder on each run, so only the last run's stills remain.

## Not verified / limits (honest list)
- **Nothing was watched in motion by a person.** I reviewed stills and frame bursts, and ran the whole fights at real speed with real key presses. Animation feel, hit-stop weight and pacing are unjudged.
- **Audio is synthesised and untested by ear;** gamepad mapping in the battle HUD is written but untested on a real pad (the menu uses the app's existing pad navigation, also untested here).
- Pursuer/Caster attacks are procedural motion (lean, dash, tint, bolt), not bespoke poses; the Warden has real poses. A richer foe pack is a B40/B41 job.
- Only Kai is playable; no Overdrive, familiars, links, items or party: those controls are hidden, not disabled.
- Hollow Patrol is easy for the bots; it is the teaching fight and should be tuned in B42 with the harness.
- `npm run desktop:smoke` as shipped fails: its driver still expects the pre-Nexus flow (Play → hero select → Start). It does not touch Tactics and was not changed; Tactics was verified with a temporary driver that was then reverted.
- Camera focus is intentionally mild (zoom 1.04–1.07, clamped to the backdrop).

## Play it
Title → **FRACTURE TACTICS** → pick an encounter. Arrows/WASD move, Enter/Space confirm, Esc back/pause, 1–5 pick a command. In a defensive prompt: **Space** dodge, **F** parry. Options (timing mode, quick presentation, reduced effects, training Drive) are on the menu and in the pause panel.

## Owner-review fix pass (after first play)
Fixed: neighbour-frame spill on the Pursuer and Warden (cleaned copies `public/art/tactics/foe_{pursuer,warden}.webp` made by `art/tactics/clean_foes.py`; Rush's own sheets untouched), target list / toast / preview overlap, preview description overflow, automatic targeting when only one foe is legal, a close X on the pause menu, and removal of the orbiting halo while Flarebound.
Deferred by decision (written into the B40, B41 and B43 prompts): per-state foe animation, defence/strike prompt feel, transformation VFX (B40); foe state sheets and sheet hygiene (B41); the full generated-art UI polish including pause, HUD, target selection and the main-game title-screen buttons (B43).
Re-verified: tsc clean, 964 unit tests, 8 of 8 Tactics browser specs, stills of menu cards, technique and target lists, toast and pause. Motion still not watched by a person.
