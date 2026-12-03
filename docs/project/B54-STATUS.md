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
| Authored 13-form x 4-facing frame art | BLOCKED, not produced |
| ImageGen pose sheets | not done |
| Familiar fusion art | not done |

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
- **Still NOT done:** authored Idle/Run/Strike for the other 12 kits, ImageGen pose sheets, authored Overdrive fusion art, Dash/Flight/Death rebuilds, boss finisher accents. Each remaining form needs its own pose module and 4 builds (~12 min).
