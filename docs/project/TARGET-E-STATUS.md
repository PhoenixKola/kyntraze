# Targeted Pass E: status

Four-hero ability VFX (Ren, Sora, Vex, Astra). Baseline `d07f9b4`. Brief: `prompts/kyntraze-targeted-pass-e-four-hero-ability-vfx.md`.

This pass changes presentation only. Mechanics, damage, timing, cooldowns, targeting, forms, companions, HUD, menus, Kai and other modes are untouched. Protocol stays 7, and no server or network change was made.

## Commits

| Commit | Part | What |
|---|---|---|
| `387ce88` | Ren + shared | `te/` stage, pools and depth bands; ImageGen plates for all four heroes (masters and prompts in `art/fx/target-e/<hero>/`, runtime WebP in `public/art/fx/te-<hero>/`); Ren presenter (`renVfx.ts`, `renShapes.ts`); browser harness `e2e/te-dev-moves.spec.ts`; geometry tests |
| `ab7f952` | Sora | `soraVfx.ts`, `soraShapes.ts`; legacy Sora layers keep only reactions, presence and Overdrive |
| `003ba21` | Vex | `vexVfx.ts`, `vexShapes.ts`; legacy Vex layers keep reactions and the Legion clones (dark-mirrored); the realm layer no longer redraws Vex marks |
| `6989783` | Astra | `astraVfx.ts`, `astraShapes.ts`, owned by `AstraFxView`; `UltFx` no longer stamps a second Worldbreaker sigil |
| closing commit | checks | perf, co-op and Reduced Effects specs; three plate edge fixes; this document |

## Architecture

- **One owner per move.** Each hero has one presenter (`src/game/render/te/<hero>Vfx.ts`). It reads the sim's own events and state for its slot: `abilityEvents` plus the slot's `b22.ev`, and `hx.ax` for Astra. It draws through a pooled `TeStage` (sprite pool, graphics bands, fixed depth bands). `TE_HEROES` gates the old renderers (`heroFxView`, `b32Fx`, `realmWorld`, `UltFx` stamps), so nothing is drawn twice. Damage numbers, threat telegraphs, hit reactions, companions and audio are unchanged.
- **Truthful footprints.** Every radius, lane width, reach and clock the presenters draw comes from pure `<hero>Shapes.ts` functions that read the sim's published constants. `src/tests/characters/targetE-shapes.test.ts` drives the real sim and checks each drawn value against the resolved one (54 tests).
- **Honest outcomes.** Impacts, snaps and bursts spawn only on the sim's hit, pulse or detonation events. Misses, blocks, cancels, fizzles, empty grabs and late guards have their own quiet resolutions and never flash a hit.
- **Preview vs committed.** Previews (Lance, Fang and Severance lanes, Bloodstar target, Oath seals before commit) are thin, desaturated and outline-only. Committed marks are filled, carry a progression front toward the real clock, and sit on the ground band.
- **Assets.** Each run loads only the plate sets for the heroes on the field (`assetPlan.ts` groups `renVfx` / `soraVfx` / `vexVfx` / `astraVfx`; BootScene loads `TE_NAMES[hero]`). The plates are registered in `vfxCatalog.ts`.

## Coverage matrix (68 rows)

Evidence frames are in `test-results/target-e/films/film/<hero>-f<form>/<slot>-<ms>.png`, and the per-hero best-of film is `test-results/target-e/best-of/<hero>.webm`. Real key input drives every row on the dev build. The Test column refers to `targetE-shapes.test.ts`; "events" means the row is event-driven only, with outcome honesty checked in the browser runs.

### Ren

| # | Form | Slot | Move | Presentation | Truth source | Test | Status |
|---|---|---|---|---|---|---|---|
| 1 | Base | Auto | Hammer Chain | Hand pressure cone, directional arc, contact kernel only on `auto_hit`; finisher crack | `ren_auto`, `auto_hit`, `auto_finisher` | events | PASS |
| 2 | Base | Q | Crimson Break | Wind-up cone, released break arc at the real reach | `ren_q_start`, `ren_q_release`, `crimson_break` | events | PASS |
| 3 | Base | E | Meteor Rush | Rush streak on the real path, strike impact, hop dust | `rush_start`, `rush_strike`, `rush_hop`, `meteor_rush` | events | PASS |
| 4 | Base | R | Bloodstar Impact | Target preview, leap trail, slam and later ring at the sim radius | `bloodstar_*` | Bloodstar slam/ring at sphereRadius 1 and 1.3 | PASS |
| 5 | F1 | Auto | Crimson Fury | Crimson arcs, flame fist on real hits | `ren_auto`, `auto_hit` | events | PASS |
| 6 | F1 | Q | Infernal Cyclone | Vortex at true radius, a tick flash per real tick | `ren_q_tick`, `infernal_cyclone` | events | PASS |
| 7 | F1 | E | Scarlet Rampage | Grab, then a slam only when the grab connects; an empty grab resolves quietly | `ren_e_start`, `ren_e_grab`, `ren_e_hit`, `ren_e_slam` | events | PASS |
| 8 | F1 | R | Crimson Catastrophe | Marks, fist barrage per beat, finisher arc | `ren_r_mark`, `ren_r_hit`, `hero_q_beat` | events | PASS |
| 9 | F1 | V | Crimson Nova Fist | Ember sphere in the fist through each tier; release pulses at the published radii; separate miss/block/cancel endings | `ren_v_*`, `nova_fist` | Nova pulses: every tier and pulse radius | PASS |
| 10 | F2 | Auto | Cinderfang Chain | Ashen claw arcs, brand on real hits, finisher sweep ring | `ash_auto`, `ash_brand` | events | PASS |
| 11 | F2 | Q | Eclipse Maul | Jaw closing on the real target, hit kernel on `ash_q_hit` | `ash_q_start`, `ash_q_hit`, `eclipse_maul` | events | PASS |
| 12 | F2 | E | Ninefold Rupture | Ruptures along the real lane at width mod | `ash_e_rupture`, `ninefold_rupture` | Rupture width/radius mod 1 and 1.25 | PASS |
| 13 | F2 | R | Ashen Cataclysm | Strikes and ruptures at the resolved radius | `ash_r_strike`, `ash_r_rupture`, `ashen_cataclysm` | Ruptures at mod 1 and 1.25 | PASS |
| 14 | F2 | V | Eclipse Fang | Charged fang through each tier, pulses at published radii, quiet miss/block/cancel | `ash_v_*`, `eclipse_fang` | Fang pulses: every tier and pulse radius | PASS |
| 15 | Base | Ult | Scarlet Cataclysm | Charge, start, one collapse at the sim's area radius and point | `ult_charge`, `ult_start`, `ult_collapse` | Contact and miss: radius and point drawn once | PASS |
| 16 | F1 | Ult | Scarlet Cataclysm | Same timeline, Crimson palette and plates | as above | as above | PASS |
| 17 | F2 | Ult | Scarlet Cataclysm | Same timeline, Ashen palette and plates | as above | as above | PASS |

### Sora

| # | Form | Slot | Move | Presentation | Truth source | Test | Status |
|---|---|---|---|---|---|---|---|
| 18 | Base | Auto | Azure Needle | Needles on live bolts, flash only on sim hits | `sora_auto`, `needle_fire` | events | PASS |
| 19 | Base | Q | Azure Volley | Volley shards on live bolts | `volley_fire`, `azure_volley` | events | PASS |
| 20 | Base | E | Celestial Lance | Preview lane through each tier, then a layered beam at its true half-width | `lance_tier`, `lance_pulse`, `lance_fire` | Lance tiers: half-width and reach at beamWidth 1 and 1.3 | PASS |
| 21 | Base | R | Zero Horizon | Orbs close on their locked points and burst at the published radius | `horizon_summon`, `horizon_burst` | Orb detonations at sphereRadius 1 and 1.3 | PASS |
| 22 | F1 | Auto | Astral Blades | Blades on live bolts | `sora_auto`, `astral` | events | PASS |
| 23 | F1 | Q | Azure Prison | Panels rise in sequence, hold at field radius, shatter 5% wider | `sora_q_cast`, `sora_q_tick`, `sora_q_shatter` | Prison hold and shatter radius | PASS |
| 24 | F1 | E | Heaven's Spear | Spears fall on true landing clocks and radii | `sora_e_land`, `spears` | Spear radius and clock at beamWidth 1 and 1.25 | PASS |
| 25 | F1 | R | Celestial Collapse | Pull and burst as two marks | `sora_r_burst`, `collapse` | Pull and burst radii at sphereRadius 1 and 1.3 | PASS |
| 26 | F1 | V | Astral Devastation | Sphere between hands through each tier, pulse per tier radius, fizzle/miss/block endings | `sora_v_*`, `astral_devastation` | sora_v_pulse: every tier and pulse radius | PASS |
| 27 | F2 | Auto | Prism Feathers | Feathers on live bolts, star trace mark | `sera_auto`, `sera_trace` | events | PASS |
| 28 | F2 | Q | Constellation Pierce | Five lances, each on its own clock | `sera_q_cast`, `sera_q_lance`, `pierce` | Five lances, each clock | PASS |
| 29 | F2 | E | Seraph's Descent | Converges on the real centre, strike at node radius | `sera_e_conv`, `sera_e_strike` | Node radius and convergence at beamWidth 1 and 1.25 | PASS |
| 30 | F2 | R | Eventide Judgment | Hold, sweep and nova kept distinct | `sera_r_node`, `sera_r_link`, `sera_r_sweep`, `sera_r_nova` | Hold radius, sweep and nova clocks | PASS |
| 31 | F2 | V | Astral Rebirth | Rebirth sphere through each tier, published pulse radii | `sera_v_*`, `astral_rebirth` | sera_v_pulse: every tier and pulse radius | PASS |
| 32 | Base | Ult | Azure Event Horizon | Lock, charge, one beam on the sim's line (820 × half-width 48) | `ult_start`, `ult_lock`, `ult_beam` | Form 0: beam is the lineFx line at 1.4 s | PASS |
| 33 | F1 | Ult | Azure Event Horizon | Same, Sovereign plates | as above | Form 1 | PASS |
| 34 | F2 | Ult | Azure Event Horizon | Same, Eventide plates | as above | Form 2 | PASS |

### Vex

| # | Form | Slot | Move | Presentation | Truth source | Test | Status |
|---|---|---|---|---|---|---|---|
| 35 | Base | Auto | Null Blade | Dark edge under a bright incision, contact only on real hits | `vex_auto`, `auto_hit`, `auto_finisher` | events | PASS |
| 36 | Base | Q | Parry Halo | Glass guard on the real arc; mirror break and riposte only on a real perfect parry; late guard shows no counter | `vex_q_guard`, `parry_guard`, `parry_perfect`, `parry_halo` | events | PASS |
| 37 | Base | E | Rift Reversal | Departure seam, arrival fracture, struck flares; no damaging strip along the path | `vex_e_open`, `vex_e_arrive`, `reversal_*` | events | PASS |
| 38 | Base | R | Oathbreaker Seal | Mark sigils with fuse; one burst per mark at the resolved wave | `seal_mark`, `seal_detonate` | Each burst is the resolved wave at sphereRadius 1 and 1.3 | PASS |
| 39 | F1 | Auto | Phantom Edge | Phantom cuts on real hits | `vex_auto`, `auto_hit` | events | PASS |
| 40 | F1 | Q | Mirror Guard | Prism mirror on the guard arc; on a real perfect parry a split and echo strikes at the real targets | `mirror_guard`, `vex_q_echo` | events | PASS |
| 41 | F1 | E | Rift Execution | Portal open, cut, arrival shock | `vex_e_cut`, `vex_e_shock` | events | PASS |
| 42 | F1 | R | Oath of Ruin | Seals fill toward rupture at true radii, erupt upward on their own clocks | `vex_r_cast`, `vex_r_tick`, `vex_r_erupt`, `vex_r_end` | Every seal's radius and rupture clock | PASS |
| 43 | F1 | V | Abyssal Fang | Preview lane, then the committed lane, stopping where a block stops it | `vex_v_*`, `abyssal_fang` | Committed lane never past its tier reach | PASS |
| 44 | F2 | Auto | Invisible Judgment | Distortion at committed points, a cut only on a real hit | `vex_judg_cut`, `judg` | events | PASS |
| 45 | F2 | Q | Phantom Legion | Dark-mirrored clones, a cut per clone hit | `vex_q_legion`, `vex_q_clone_cut` | events | PASS |
| 46 | F2 | E | Dimensional Severance | Preview and tear on the field's own endpoints and width | `sever` | Tear endpoints and width at beamWidth 1 and 1.25 | PASS |
| 47 | F2 | R | Domain of the Exile | Domain at true radius; pulses only on selected targets | `domain` | Domain radius at sphereRadius 1 and 1.3 | PASS |
| 48 | F2 | V | Event Horizon | Pull, eruption and shock at published radii; a fizzle shows no collapse | `vex_v_*`, `event_horizon` | Every tier eruption and shock radius | PASS |
| 49 | Base | Ult | Judgment of the Exile | Seal array, aperture per mark at 0.3 s, one cut per mark from 0.9 s (doubled when timed); contracts with no targets | `ult_start`, `ult_mark`, `ult_judge` | Form 0: marks, cuts, cap 6; no-target case | PASS |
| 50 | F1 | Ult | Judgment of the Exile | Same, Riftbound plates | as above | Form 1 | PASS |
| 51 | F2 | Ult | Judgment of the Exile | Same, Voidheart plates | as above | Form 2 | PASS |

### Astra

| # | Form | Slot | Move | Presentation | Truth source | Test | Status |
|---|---|---|---|---|---|---|---|
| 52 | Base | Auto | Orbital Shards | Metal crescents flying the sim's shard timeline, short wake, contact on real hits | `hx.ax.shards`, `astra:shard_hit` | events | PASS |
| 53 | Base | Q | Gravity Crush | Committed field and rim, fill toward each pulse, compress-and-break snap | `astra:crush_cast`, `crush_snap` | Crush form 0: radius and pulse clocks | PASS |
| 54 | Base | E | Orbit Blades | Blades on `bladePos` with front/back depth | `hx.ax.orbit`, `astra:orbit_hit` | Orbit radius at beamWidth 1 and 1.3 | PASS |
| 55 | Base | R | Event Horizon | Accretion disc, fuse to the real collapse, absorbed shots curl in | `hx.ax.wells`, `astra:horizon_absorb`, `horizon_collapse` | Well radius and collapse clock | PASS |
| 56 | F1 | Auto | Dominion Blades | Dominion crescents on the shard timeline | as row 52 | events | PASS |
| 57 | F1 | Q | Gravitic Collapse | Field per jump, gravitational tear to the real next centre | `astra:crush_pull`, `crush_snap` | Crush form 1 | PASS |
| 58 | F1 | E | Crown of Blades | Crown at its committed centre, expiry burst there | `astra:orbit_end` | Crown keeps its committed centre and bursts there | PASS |
| 59 | F1 | R | Astral Horizon | Mobile annulus with a safe centre; aftershock only when earned | `hx.ax.wells`, `horizon_collapse` (n & 8) | Well radius, collapse clock, aftershock only f2 | PASS |
| 60 | F1 | V | Dominion Verdict | Halo and mass gather at the true radius, one snap | `astra:verdict_snap` | Verdict form 1: radius and single snap | PASS |
| 61 | F2 | Auto | Sovereign Orbit | Imperial crescents; finisher at its true radius | `astra:finisher` | events | PASS |
| 62 | F2 | Q | Imperial Crush | Slam fractures the ground, zone ticks on the real clock | `astra:crush_slam`, zone `orbit_hit` | Crush form 2: slam | PASS |
| 63 | F2 | E | Celestial Arsenal | Single blade lines at real targets, then one 320 × 56 piercing line | `astra:orbit_release` | Arsenal final line | PASS |
| 64 | F2 | R | Singularity Throne | Throne under a broken crown, fuse, aftershock when earned | `hx.ax.wells`, `horizon_collapse` | Aftershock only f2 | PASS |
| 65 | F2 | V | Empress's Decree | Gathering halo, dark mass at the true radius, one snap | `astra:verdict_snap` | Verdict form 2 | PASS |
| 66 | Base | Ult | Worldbreaker | Ring architecture, lift (shadows and tethers, positions authoritative), strain to the real slam, fracture, front, restrained column | `astra:ult_cast`, `ult_lift`, `ult_slam` | Form 0: lift and slam on the registered timeline | PASS |
| 67 | F1 | Ult | Worldbreaker | Same, Dominion architecture | as above | Form 1 | PASS |
| 68 | F2 | Ult | Worldbreaker | Same, Empress architecture | as above | Form 2 | PASS |

Base Astra has no V. The test "Base Orbital Verdict stays locked" checks that it stays locked.

## Cross-cutting checks

| Check | Result |
|---|---|
| Geometry (`targetE-shapes.test.ts`) | 54/54 |
| Full `vitest` | 2,524 passed, 12 skipped (212 files passed, 6 skipped). The run logs one worker RPC timeout ("Timeout calling onTaskUpdate"). This is the known slow `terrain-routing` worker flake recorded in Target B and C, not a failing test. |
| `tsc -p . --noEmit` | clean |
| `npm run build` | passes |
| `characters:check` (visual validator, vfxCatalog, packs lock) | passes within the full run |
| Asset plan | `src/tests/p01/asset-plan.test.ts` now states each hero's plate group, e.g. an Astra-only run expects `['astraVfx']` |
| Plate edges (108 runtime WebP) | Three plates had a hard cut tip on the top edge: Astra `f2_ring`, Ren `f1_fist`, Vex `f1_pillar`. Their top 10 rows now fade to transparent, with size and pivot unchanged (noted in each PROVENANCE.md). The six band plates (`b_lance`, `f1_beam`, `f2_lance`, `f1_tear`, `f2_line`, `f2_tear`) run to their left and right ends on purpose: they tile along a lane. |
| Reduced Effects (`TE_REDUCED=1`, game setting and OS preference) | All four heroes, Form II, every slot. Silhouettes, true-radius rings and lanes remain; fills and plate counts are lighter. Frames: `test-results/target-e/reduced/` |
| Co-op (`e2e/te-dev-coop.spec.ts`, Kai P1 + each hero P2 in Form II, P2 keys) | 4/4. The partner's effects draw on its own slot, with no page errors. No Pass E presenter shakes the camera for P2. The only camera shakes recorded come from `EffectsRenderer`'s shared heavy and kill-hit kick, which fires for any fighter's heavy hit. It predates this pass, is softened in co-op (k ≤ 0.0012), and was left as is because it is hit feedback rather than an ability effect. |
| Online | No network or protocol change. Presenters read the same slot events in online play. No separate two-client film was made in this pass. |

## Performance (`e2e/te-dev-perf.spec.ts`)

Form II, 44 foes, uncapped rAF, real keys cycling Q/E/R/V for 9 s, then the ultimate (3.2 s) and a 2 s tail, three rounds. `d07f9b4` ran from a `git archive` copy on its own port. Values are from round 3, in ms; "over 33" counts frames over 33 ms across all rounds.

| Hero | Moves p50 / p95 / p99 (base → final) | Ult p50 / p95 | Over 33 | Textures | Objects | Heap MB |
|---|---|---|---|---|---|---|
| Ren | 2.1 / 4.4 / 10.7 → 2.0 / 4.4 / 11.6 | 2.0 / 4.4 → 1.8 / 4.2 | 4 → 2 | 1209 → 1241 | 441 → 499 | 111.7 → 110.3 |
| Sora | 2.0 / 3.7 / 11.8 → 2.0 / 3.9 / 11.5 | 1.8 / 3.2 → 1.8 / 3.2 | 0 → 0 | 1131 → 1158 | 477 → 484 | 106.0 → 105.6 |
| Vex | 2.0 / 4.1 / 12.0 → 2.0 / 4.0 / 11.6 | 1.8 / 3.4 → 1.9 / 3.6 | 0 → 0 | 1281 → 1225 | 443 → 515 | 106.7 → 125.6 |
| Astra | 2.0 / 3.5 / 10.4 → 2.3 / 4.0 / 10.6 | 1.8 / 2.8 → 2.0 / 3.4 | 0 → 0 | 1039 → 1067 | 421 → 459 | 109.7 → 114.0 |

Frame times stay within about 0.3 ms at p50 and comparable at p95/p99. Textures are flat across rounds, so the plates load once per hero. Object counts are bounded and flat after round 2, because pooled sprites are kept rather than freed. Vex's round-3 heap reading sits between GC cycles (round 1 was 117.7 MB), while its textures and objects are flat. Reports are in `test-results/target-e/perf-final/` and `perf-base/`.

## Evidence index

`test-results/target-e/INDEX.md` (local, not committed) lists every run: per-hero iteration runs (`ren1-3`, `sora1-3`, `vex1-3`, `astra1-2`), `best-of/` (one film per hero covering all three forms and the ultimate, 1280 × 720 at play speed), `films/` (final frames per move), `reduced/`, `coop/`, `perf-base/` and `perf-final/`.

## Known limits

- The shared heavy-hit camera kick in co-op (see above) predates this pass and was not changed.
- The vitest worker RPC timeout is the known pre-existing flake.
- Masters in `art/fx/target-e/` still have the three top-edge cuts. Re-running `cut.py` would bring them back unless the same 10-row fade is applied.
