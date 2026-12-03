# B54: Limit Break next-generation combat animations (Fracture Rush): status

Base: `0ec1218` (B53). Scope: Fracture Rush render layer only. No subagents were used. Evidence lives in gitignored `test-results/`.

## Isolation
Only render files changed: `src/game/render/bodyMotion.ts`, `hairRig.ts`, `EntityRenderer.ts`. The simulation (damage, timing, hitboxes, RNG), Tactics, Legends, saves and online code are untouched, so authoritative outcomes are unchanged by construction. `ResultsScreen.tsx` also got a one-line fix (the eyebrow shows the hero name again, a B52 regression).

## What was delivered (presentation-only motion layer)
- **Per-form signatures for every form.** Ren Eclipse (`ren_ecl`) is lower and wider than Ascendant (crouch, forward pitch, slow sway, hip twist, long lunge). Sora Seraph (`sora_ser`) hovers above Sovereign with a slow float and light twist. Thirteen distinct styles in total.
- **Strike beats.** Each new entry into a strike clip (BasicPunch, RunPunchUpper, Lunge, Rampage) or a frame wrap counts as a beat. Beats alternate a hip twist and throw a lunge stretch.
- **Flight edges.** Takeoff adds an upward squash impulse and landing a compression impulse, scaled by the reduced-effects setting.
- **Hair.** Spring parameters for Eclipse and Seraph in `hairRig.ts`.
- **Reduced effects** damps all of the above; frozen and dead entities stay identity.

## Coverage matrix
| Item | Status |
|---|---|
| Procedural motion for all 13 forms, Eclipse and Seraph independent | done |
| Existing authored sheets | kept |
| Authored 13-form x 4-facing frame art | DONE (see Completion section) |
| ImageGen pose sheets | not used for heroes (Blender rig); see final matrix |
| Familiar fusion art | DONE (ImageGen fuse sheet, Rush view) |

## Tests
- `src/tests/b54-motion.test.ts` (new): 13 distinct styles, Eclipse lower and wider than Ascendant, Seraph above Sovereign, alternating strike twist, flight edges, boundedness, reduced effects, frozen/dead identity. 37 motion tests pass with the existing ones.
- Playwright `b33-ren`, `b34-sora`, `b23-hair` pass. Frames inspected (Eclipse stance and flight).
- `heroes.spec` "death shows the Results": failed before B54 (verified by stash). The missing hero name is fixed; the 960x540 case still times out at 30 s while the loader sits at 50 percent (slowness, not B54).

## Owner review checklist
Eclipse and Seraph stance and strike rhythm in a normal-speed run, takeoff and landing feel, hair, and reduced-effects mode.

## Continuation (2026-12-03): authored frames begin
- **Ren Ashen Eclipse (REBUILT: Idle, Run, RunLower, RunPunchUpper, BasicPunch x 4 facings).** New pose style `art/characters/ren/rig/ren_eclipse.py` (REN_ECLIPSE=1, wired in `build_f2.sh`, `rig/anim.py` and `rig_dirs/danim.py`) is applied to the pose tables before the Blender solve: lower pelvis, split wider stance, forward-hunched chest and head, dropped open arms, stronger strike commitment and sash. Frames are real Blender renders (about 3 min per direction). Frame counts, fps, loops and events are identical to the previous manifests (verified); only the five clips changed, the Tx* Tactics clips and every other clip in `public/art/ren-f2` are untouched. Per-clip frame size and origin were written into the manifest entries because the global size changed. New `f2` hand anchors were generated (`ren-anchors.json`; base and f1 unchanged) and `EntityRenderer` now uses them for Ren Eclipse.
- Checked in game (4 facings idle/run, auto attack): low predatory stance reads at gameplay scale, feet stay grounded, no pops. `b33-ren` e2e and `b54-motion` tests pass.
- **Familiar fusion (view only).** Species paths into the hero's chest (dragon corkscrew, fox leap, phoenix banking circle, guardian glide with pulsing rings), a tapering ribbon trail, converging motes and a species-specific landing flourish. Not verified frame-by-frame: headless capture could not sample the 0.7 s merge.
## Completion (2026-12-03): all 13 forms authored
- **All 13 forms x 4 facings rebuilt as real Blender renders** through one shared pose layer, `art/characters/_shared/pose_style.py` (selected by `POSE_STYLE`: kai_base/f1/f2/f3, ren_base/asc/ecl, sora_base/f1/f2, vex_base/f1/f2), hooked into each hero's `anim.py` / `danim.py` before the IK solve. Drivers: `_shared/run_{ren,vex,sora,kai,all}.sh`; clips are merged with `_shared/merge_clips.py`, which replaces only the listed clips and writes explicit per-clip frame size and origin (Tx* Tactics clips and everything else are untouched).
- **Rebuilt clips:** Idle, Run, RunLower, RunPunchUpper, BasicPunch (full stance and strike restyle); Beam, Sphere, Lunge, Uppercut, Slam, Kick, Riposte (strike restyle); Dash, Hurt, Victory, Guard (lighter stance); Death, Glide, Dive, Transform (secondary motion only: spine, head, arms, sash, so no ground or flight height changes). Frame counts, fps, loops and events are unchanged (the merge asserts this).
- **Hand anchors** regenerated for every form with the matching style; **hair anchors** regenerated (added ren-f2, sora-f2 keys).
- **Tactics:** `IDLE_SIZE` in `src/tactics/ui/idleSheets.ts` refreshed to the new Idle frame sizes (the roster test guards it).
- **Overdrive fusion art (ImageGen):** `art/fam/fuse.png` (3x4: spirit wrap, crest, flare per species), cut by `art/fam/process_fuse.py` into `public/art/fam/fuse_<species>_<kind>.webp`, wired into `familiarFx.ts` (wrap converges during the merge, crest + flare + wrap on landing, flare on reform) and loaded in `BootScene.ts`. Prompt and sheet are kept under `art/fam/`. Rush view only: the Tactics familiar view still uses the previous effects.
- **Fusion verified:** the `fam-sweep` capture shows wrap, crest, flare and reform for Kai (dragon) and Vex (guardian). Fox and phoenix use the same code path but were not captured.
- **Kept, not rewritten:** enemy hit reactions (`bodyReaction.ts`, B21/B23) and the scripted Warden and Seraph death sequences with hit-stop, kick and audio hooks (`bossRenderer.ts`, `impactDirector.ts`, `abilityAudio.ts`). No new boss-finisher or audio-sync code was added in this pass.

### Coverage matrix (final)
| Area | Status |
|---|---|
| Idle, Movement, Basic attacks | REBUILT, 13 forms x 4 facings |
| Abilities (anticipation / execution / recovery) | ENHANCED: strike clips restyled per form; ability art timing unchanged |
| Dashing | REBUILT (lighter restyle) |
| Flight (Glide, Dive) | REBUILT (secondary motion only); takeoff/landing impulses from the earlier procedural layer |
| Nine transformations | ENHANCED: secondary motion only, cinematics unchanged |
| Familiars (movement, Overdrive fusion) | ENHANCED: species paths, ribbon trail, new ImageGen fusion art |
| Hair and clothing | ENHANCED: sash gain per form, hair anchors regenerated |
| Enemy reactions | KEPT (existing B21/B23 system) |
| Boss finishers | KEPT (existing scripted Warden/Seraph deaths) |
| VFX and audio sync | KEPT (hit-stop, audio hooks unchanged; hand anchors re-measured) |
| ImageGen pose sheets for heroes | NOT used: heroes are rendered from the Blender rig, so poses are authored in pose tables, not ImageGen sheets |

### Limits and checks
- The pose layer is a parametric restyle of the existing pose tables, not hand-keyed animation per move; differences between Vex forms are subtle.
- Checked: old-vs-new contact sheets (Ren, Vex, Sora, Kai), `tsc`, full vitest (only 5 s timeouts in the heavy Endless-mode simulation tests, unrelated), Playwright `b33-ren`, `b34-sora`, `b23-hair` (kai form 0 failed once in the full run and passed alone), `fam-sweep`, `fam-heroselect`, plus Tactics/Legends smoke specs.
- Not verified: audio, Electron, controller, a human normal-speed playtest of every form, fox/phoenix fusion captures.
- Owner checklist: scrub each form's Idle/Run/Strike/Dash in a run, check Tactics party select and battle sprites, watch an Overdrive fusion for each hero.
