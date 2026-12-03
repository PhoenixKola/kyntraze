# B58 Fracture Convergence: awakenings, celestial fusion, cinematics (status)

Written honestly: items marked UNVERIFIED or NOT DONE were not confirmed. Not claimed accepted by the owner. B59 not started.

## Done and checked
- **Rules (core, deterministic, `RULES_VERSION cv-0.3`)**: per-hero Resonance from real hits, resolved casts and damage taken; forms entered one stage at a time at an idle boundary; HP proportion kept on max-HP change; Bond for matched hero + familiar; automatic fusion only at final form with full Bond, once per pair per round; 6 s Overdrive with a swapped signature; familiar removed from targeting while merged; return to the nearest free cell, wait then stay out, eject when the hero dies; new `brand` family (Ren Ashen Eclipse). 13 forms, 9 transformations, 4 Overdrives in `src/convergence/content/forms.ts`.
- **Tests**: vitest `src/tests/convergence` (forms, report, core replay) pass; `tsc --noEmit` clean.
- **Balance sample** (seeded sample in the forms test): roughly a quarter of ordinary fights fuse and about half reach a final form. Not final balance (no B59 bots).
- **Presentation**: all 13 form sheets load and swap with constant sprite scale; familiars follow the owner's form (silver dragon at Stillfire); Resonance and Bond bars; Overdrive aura; four fusion cinematics (dragon, fox, phoenix, guardian) using the fuse sprites; form banner; status icons with distinct shapes; aggregated damage numbers with a separate BLOCKED label; pair link line in planning; audio cues for transform, Overdrive, familiar return.
- **UI**: Inspector FORMS/BOND tab, Compendium awakenings section, paged Combat Report (damage, support, awakening timeline, why) built only from events, Practice awakening fixture (collapsed, practice only, start form I-III and full Bond), arena picker with art cards and motion previews.
- **Arenas**: Gloam Circuit, Ashen Reliquary, Paradox Expanse generated with ImageGen (`art/convergence/run_b58.py`, `process_b58.py`, `public/art/convergence/arenas/`); Aetherfall Citadel is the accepted B56 plate. Each has its own ambient animation; plates load lazily; layout and hitboxes identical.
- **Browser (Playwright, `e2e/convergence-b58*.spec.ts`)**: form gallery screenshots for all 13 forms and familiars; all four fusion fixtures (Kai, Ren, Sora, Vex) run with frames inspected, each cinematic visibly distinct; arena switching; report modal pages; pause freezes playback; exit and replay leave no leftover effects.
- **Also in this push (owner requests)**: Legends online duels now accept any browser origin when `KYNT_ORIGINS` is unset (the official server rejected the site; **Render must redeploy**); fusion art is neutral-then-tinted in Rush, Tactics and Legends (no orange dragon in Stillfire); Stillfire's base dash lines are silver.

## Not verified or not done (do not read this release as complete)
- No organic (non-fixture) transformation or fusion was captured on screen, and no normal-speed footage was reviewed. The Transform clip playback over 14 ticks was not seen.
- The transform-window length (0.7 s) may be too short for the authored Transform clips; unreviewed.
- Blocked-reform timeout could not be reproduced in simulation; untested organically.
- Audio is synthesized and was not listened to; concurrency cap covers hit/cast/heal/death only.
- 16-unit stress: headless Chrome on SwiftShader (software GL) measured p50 about 100-117 ms for both base and final form, so B58 added no measurable cost, but this says nothing about real GPUs. No real-hardware frame percentiles. Raw numbers: `test-results/convergence/b58/perf.json` (gitignored).
- Per-hero Ren/Sora/Vex form art, foreign-form "effect variants" for familiars, per-unit new attack art for the 32 units, arena intros/victory accents, and a camera accent were not authored. The new fusion cinematics reuse the existing fuse sprites.
- Viewport fit of the new UI (practice fixture, arena picker, report modal) was checked at 1280x720, 960x540, 854x480 and 2560x1080 by test; 1920x1080 was not run separately. This pass found and fixed the fixture card overflowing the left panel (it now sits in the right panel, with compact dock controls) and the unit palette hiding Rank and Side at 720p.
- Unit suites for Convergence, Legends and Tactics pass. Rush unit suites and the existing Playwright suites (convergence.spec and others) were not re-run.

## Owner checklist
1. Redeploy the Render server, then try Legends online duels.
2. Practice: open AWAKENING FIXTURE, choose form III + full Bond, run each hero + familiar pair and judge the fusion and the silver Kai dragon.
3. Options > Graphics: check all four arenas.
4. Run the report after a fight.
