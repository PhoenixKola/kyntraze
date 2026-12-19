# Feel pass: Rush sound, enemies and run shape; Kai dodge, basics and ultimate; Astra in-betweens

One pass over how Rush and Kai feel moment to moment, plus the cheap middle option for Astra's animation (more drawings and procedural hair sway, no rig). Evidence is in `test-results/target-e/feel*/`, which stays local and is not committed.

| Item | Status | Checks |
|------|--------|--------|
| Rush 1: sound | Done | `combatFeedback.test.ts`, `audioB16.test.ts`, browser `te-dev-feel` (audio log) |
| Rush 2: enemies that react | Done | browser `te-dev-feel` kills-*.png, rhythm-champion.png |
| Rush 3: run shape | Done | `feel-pass.test.ts`, `enemies.test.ts`, `run.test.ts`, `b31b-living.test.ts` |
| Kai 2: perfect dodge | Done | `feel-pass.test.ts`, browser dodge-slowmo.png, counter.png |
| Kai 3: form-specific basics | Done | parity digests re-recorded, browser |
| Kai 4: ultimate cinematic | Done | browser ult-*.png |
| Astra: in-betweens and sway | Done | Astra tests, packs check, sheet review |

## Rush 1: sound
- Light hits rotate through three synthesised variants and heavy hits through two, each with a pitch spread of 0.90 to 1.12. A swarm no longer repeats one waveform.
- A kill adds a crunch (three variants) on its own slot, capped at two voices. A heavy kill adds a deeper crunch with a glassy shatter. Boss hits are unchanged.
- The perfect dodge and the counter each have their own cue.
- New music stings play for a transformation (every hero), for an ultimate starting, and for the run-rhythm banners (surge, elite pack, champion, storm). A felled champion plays the reward sting.
- The four combat themes (Gloam, Ashen, Warden, Seraph) gain an intensity stem: same length, tempo and harmony, started in phase with the base track. Its level follows the fight: enemies near Kai, a boss (louder as it weakens), the swarm beat, low health and higher forms. The stem starts only once the fight heats up.
- Sources: `art/combat/audio/synth_feel.py`, `art/audio/music/compose_layers.py`.

## Rush 2: enemies that react
- Death variants: a heavy killing blow launches the body in an arc with spin and one bounce. About a third of the other deaths dissolve upward with a white flash and glints. The rest keep the authored death strip.
- Elites flash a pulsing glow through their whole wind-up, with a glint as it starts.
- Champions are drawn 1.45 times larger, with a gold floor ring.

## Rush 3: run shape (Classic campaign only)
- Every 75 s cycle from 0:45 goes calm, build, swarm and then after. The calm beat runs at half budget. The swarm beat runs at 1.7 times budget with spawns 0.45 times as far apart and is announced.
- Each cycle's after beat brings an elite pack from one bearing: a lead elite (respecting live caps) and three escorts.
- There are two champions (oversized elites at 4:00 and 11:30). Felling one heals 20% and drops a shower of experience.
- There are two rift storms (6:00 and 12:30). The arena's own hazard fires on a fast cadence for 22 s.
- The rhythm pauses around bosses and stays quiet from the finale warning on. A clock jump skips beats that are stale by more than 20 s instead of firing them late.
- Modifier runs of Classic (Living, Bond Arts, Mastery) keep the rhythm. Endless, expeditions, challenges, practice and Odyssey keep their own pacing.

## Kai 2: perfect dodge
- When a dash carries Kai through a real attack (a shot, a hazard or a melee hit, not body contact), time slows to 0.28 for 460 ms with time-ripple rims.
- Nearby foes are staggered for 0.8 s, their wind-ups are cancelled and they are shoved away.
- The next auto fires at once as a counter at triple damage, with its own hit burst and shake.
- The perfect dodge has a 1.4 s cooldown. Every hero has it now (see the last section). Mastery keeps its own evade, and co-op and online have no slow-mo.

## Kai 3: form-specific basics
- Form 1 (Flarebound): the finisher sends a flame wave along the strike line.
- Form 2 (Thunder): the chain jumps up to three times with damage decay.
- Form 3 (Stillfire): a phantom beat strikes the farthest foe in 1.5 times the attack range.

## Kai 4: ultimate cinematic
- The camera pushes in to 1.14 times over 0.45 s and creeps closer while the floor dims.
- Each strike gets a short hit-stop. The cannon release freezes for 130 ms, slows to 0.4 for 380 ms and flashes.
- The camera then settles back.
- Off with reduced motion, and local solo only.

## Astra: in-betweens and procedural sway
- Five new pose sheets for every form and view: idle and dash, strike and Q cast, E/R casts and hurt recovery, victory/transform/fuse, and a hover loop. That is 45 sheets in total. Three sheets turned to the wrong view or lost hair volume, so they were regenerated.
- Unique drawings per clip: Strike 5 to 9, CastQ 5 to 9, CastE 6 to 10, CastR 5 to 8, Dash 2 to 6, Hurt 4 to 6, Victory 3 to 6, Fly 2 to 8, Fuse 5 to 8, Transform 5 to 7. Run, Walk, RunStrike and Death already had 8.
- Every clip keeps its frame count, fps and event indices, so gameplay timing, the clipstage publish contract and the 16-frame Tactics previews are unchanged. The sheets were published with `clipstage.py publish --pixels replace`, joint-sealed, the Tactics Tx clips were re-derived and the packs rebuilt.
- Idle keeps the drawings approved in P07: `astraIdle.test.ts` locks its head and ground line to the neutral frame after the "looking up" and levitation reports. The new idle in-betweens redraw the head, so they are not used in Idle. Its life comes from the procedural sway instead. The level-headed breath pose replaces the old upward-looking inhale pose in Hurt, CastE and Ult.
- `rig/sway.py`: on the Idle, Victory and Fly loops, the outermost hair run and the coat hem stretch by 1 to 2 px along a travelling wave. Arms, face and outline never move. On Idle, the head region is left untouched.
- Generation: `art/characters/astra/scripts/gen_inbetweens.sh`.

## Re-recorded baselines
- `p01-baseline.json` and `pre-b64-rush-parity.json`: with the rhythm switched off, only the cases with Kai in them differed (the new basics). Every other engine and hero matched exactly.

## World feel pass
- Enemy motion sheets: each of the six regular kinds (pursuer, flanker, bruiser, ranged, aegis, cantor) gets 16 drawings in each of three views (east, south and north). Walk or hover uses 8 frames, then wind-up, strike, recover, hurt and idle. Sources are in `art/enemies/motion/` (prompts from `make_prompts.py`, generated by `gen_motion.sh`). Three sheets that turned to the wrong view were regenerated.
- `scripts/build-enemy-motion.py` cuts the sheets and cleans them: spill from neighbouring cells, magenta fringes and drawn ground lines are removed. Frames are anchored on the feet and scaled to each kind's B07 height. Output goes to `public/art/enemies/motion/<kind>.webp` + `.json`.
- `enemyRenderer.ts` chooses the view from smoothed velocity, or from the aim direction while attacking. Hysteresis stops the view from flickering on diagonals. Frames are picked from the AI mode (`enemyMotion.ts`). Ghost trails and deaths still use the B07 sheets.
- Screen grade (`gradeFilter.ts` with `screenGrade.ts`): a single camera filter pass for saturation, tint, vignette, brightness and up to four shockwave rings with chromatic split. It handles storm tint, ult accent, the low-HP desaturated red edge with a heartbeat pulse, and the death fade. Ripples fire on ults, boss deaths, transforms, champion kills, slams, perfect dodges and heavy kills. Reduced motion halves the grade and turns ripples off. The pass only runs while something is active.
- World particles (`worldFeel.ts` with `worldParticles.ts`): impact sparks aimed along the hit direction, debris tinted by enemy kind (heavier for bruiser, aegis and champions), dash dust and slam dust. Capped at 70 particles per frame; reduced motion uses fewer.
- Astra: own body-motion profiles and hair styles per form (no hover, so the idle ground line stays put). New visuals for every Astra event that had none: volley, orbit start, horizon and verdict casts, verdict pull, fly start/land, ult lift, coil pulse, overdrive end.
- Checks: `world-feel.test.ts` (16), `e2e/te-dev-world.spec.ts` (Kai world feel + Astra events), full vitest 2563 passed, tsc, build, packs check.

## Rush fixes
- Every Rush view and the app root sit behind a crash screen (`ModeBoundary`) with a way back to the hub, or a reload.
- The save keeps its last readable copy (`.bak`). A damaged save is set aside (`.corrupt`) and the copy is loaded. Settings has a Save data tab with export and import.
- Ordinary enemies share attack slots (`attackSlots.ts`): 4 at the start, one more every 180 s, up to 8 (12 in Endless, 4 in a boss fight, 1.5 times that in a party). The rest circle just outside reach. With all five heroes on one seed, peak attackers fell from 15 to 27 down to 8 at most, with similar average pressure.
- Enemies die in the view they fought in. The sheets come from `art/enemies/motion/gen_death.sh` and `scripts/build-enemy-death.py`. The old side-only strips are kept in `art/enemies/death/b23-strips/` and no longer ship.
- Lines over 400 characters went from about 1,600 to 13. `sourceHygiene.test.ts` fails if the number grows.
- `.github/workflows/check.yml` runs the type check and all unit tests on every push to main. It skips `art/` except the few files that tests look for; a test that reads a new file there needs a line in that list.
- Checks: `crash-save-slots.test.ts`, `world-feel.test.ts`, `e2e/te-dev-fixes.spec.ts`, full vitest on Windows and Linux, tsc, build, packs check.

## Perfect dodge for every hero
- Same rule for all five: a dash through a real attack slows time, staggers nearby foes and arms a counter. The code is `src/sim/perfectDodge.ts`. It is off in Mastery, co-op and online.
- Counters (`src/content/counters.ts`, `src/sim/heroCounters.ts`): Kai Breaker Counter (triple damage), Ren Reaping Circle (full-circle cut that throws foes back), Sora Starfall Answer (seven seeking stars), Vex Twice-Cut Rift (a line through the crowd that cuts again), Astra Collapsing Star (a well that pulls foes in and bursts).
- The counter waits for the dash to land, then fires with the hero's next auto, or by itself when a foe is inside its longer reach.
- `src/game/render/dodgeFx.ts` draws the afterimages, the slip streak, a ground ring while the counter is armed, and each counter from the current form's own art. Each counter has its own sound. The dash text names it in the Abilities tab and the HUD tooltip.
- `pre-b64-rush-parity.json`: the Sora and Vex cases were re-recorded. With the dodge limited to Kai, every old digest still matched, so the new dodge is the only cause.

## Danger warnings
- One shared look (`src/game/render/teleDraw.ts`) for enemies, bosses and arena hazards: a red rim over a dark seam, the attack's own colour inside, and a white beat in the last 0.2 s, which is the moment to dash. A thin copy of the rim is drawn above fighters so a crowd cannot hide it.
- Attack lanes are as wide as the real hit, faint while the enemy still tracks and strong once the aim is locked. Attackers whiten just before they hit, hostile shots have a red halo, and attackers off screen get a marker at the edge.
- Safe gaps are mint and harmless markers have no red rim. The Cantor's support ring is violet and quiet.
- Fixed: the Gloam lane hazard was also drawn as a boss sigil.
- Checks: `feel-pass.test.ts`, `danger-warnings.test.ts`, `e2e/te-dev-dodge.spec.ts`, the boss, enemy and arena browser specs, full vitest, tsc and build. Viewed in all six arenas, at 1280x720 and 640x360 in Gloam, and with reduced effects.

## Owner fixes after the perfect dodge
- Kai's boots stay under the trouser cuffs through the whole side-view run (base, Flarebound and Cometheart, both facings, outfits). The earlier fixed boot offset only fitted the standing pose; `scripts/art/seat_run_boots.py` now seats each boot per frame in the rig data.
- Vex's flight no longer shows a diagonal shard panel: a leftover jet sprite from before the shared flight effects was still drawn on top of them, in both forms.
- Transformation cooldowns match Kai's: 6 s after a first form (and both Vex and Astra forms), 8 s after Ashen Eclipse and Eventide Seraph. They were 22 to 24 s.
- Transformations last about 10 s longer for every hero (25 to 43 s from a full bar), and flying costs half the extra Drive it did.
