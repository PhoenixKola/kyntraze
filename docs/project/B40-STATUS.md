# B40 — Fracture Tactics: cinematic combat, animation, VFX and sound

Prompt: `prompts/b40-fracture-tactics-cinematic-animation-and-vfx.md`. Status: **presentation pass built, checked on tests, stills and recorded clips, committed locally (not pushed). One part of the prompt is not done: no new character animation frames were made** (see "Not done"). Owner review is the gate for B41.

Combat rules, tuning, saves and Fracture Rush source are unchanged.

## Before and after
| Area | B39 | B40 |
|---|---|---|
| Choreography | one shared style per command | a declarative timeline (prepare, camera, hit markers, settle, guaranteed cleanup) over every command; 14 bespoke finishers, at least one per kit |
| Signature moments | move name banner | portrait cut-in, dimmed stage, gathering energy, own travel and payoff; shorter on repeat |
| Transformations | one reveal, nine colours | nine bespoke gathers and breaks, own sounds; short version on repeat |
| Foes | walk cycle looping, procedural attacks | still and breathing at rest; wind-up, strike, hurt and death frames; walk only while travelling; new staging for all 8 moves |
| Defence and strike prompts | code-drawn rings, text | generated converging ring (white, teal good, gold perfect), timing meter drawn to scale, danger sigil, PERFECT / GOOD / MISSED stamps, hit-stop, parry clash and knockback, barrier, dodge afterimages |
| Hit identity | shared sparks | solar-silver (Kai), ember pressure (Ren), crystal (Sora), rift tear (Vex) impacts; marks arrive and burst; Ren / Sora / Vex beams leave measured hands |
| Sound | synthesised cues | the project's own Rush samples and synth voices per kit, foe move, reveal and result; music per encounter, ducking under big moments, victory and defeat themes |
| HUD | static bars | trailing damage chip, Energy cost preview, Skip (button, Tab, gamepad Y) on hero animations |

Pause now freezes the whole stage and cuts effect sounds (before, only the timing window stopped). Skip only hurries a hero's own animation: the same events land in the same order and defensive prompts cannot be skipped. A test runs the same battle under quick, reduced and skipped settings and gets identical state.

Timing windows are unchanged (600 ms, Standard / Extended / Automatic). A test checks that the ring's colours agree with the grades the rules give at every 5 ms.

## Inventory
KEPT = a B38 bespoke sequence, now inside the timeline with new sound and streaks. REFINED = same act, new staging, impact identity and sound. REBUILT = new sequence. Sound is one voice per kit; finishers override parts of it.

**Kai / Base**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Comet Fists | REFINED | basic: combo | b14/jab + kai impact | sphere_gather · beam_fire · ~ka_0 · sphere_burst |
| Surge Step | REFINED | technique: self | b14/bloom, kk/halo + kai impact | sphere_gather · beam_fire · ~ka_0 · sphere_burst |
| Fracture Lance | KEPT | technique: kai_lance | bespoke (B38) + kai impact | sphere_gather · beam_fire · ~ka_0 · sphere_burst |
| Nova Bloom | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + kai impact | sphere_gather · beam_fire · ~ka_0 · sphere_burst |

**Kai / Flarebound**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Solar Barrage | REFINED | basic: combo | b14/jab, kk/slash + kai impact | sphere_gather_f1 · beam_fire_f1 · ~ka_1 · sphere_burst_f1 |
| Scatter Burst | KEPT | technique: kai_scatter | bespoke (B38) + kai impact | sphere_gather_f1 · beam_fire_f1 · ~ka_1 · sphere_burst_f1 |
| Rising Flare | KEPT | technique: kai_rise | bespoke (B38) + kai impact | sphere_gather_f1 · beam_fire_f1 · ~ka_1 · sphere_burst_f1 |
| Sunfall Crucible | KEPT | technique: kai_crucible | bespoke (B38) + kai impact | sphere_gather_f1 · beam_fire_f1 · ~ka_1 · sphere_burst_f1 |
| Solar Vortex | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + kai impact | sphere_gather_f1 · beam_fire_f1 · ~ka_1 · sphere_burst_f1 |

**Kai / Cometheart**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Thunder Fangs | REFINED | basic: combo | b32/ki_claw, b32/ki_star, b32/kl_strike + kai impact | comet_gather · comet_fire · ~ka_2 · dragon_hit |
| Meteor Drive | REFINED | technique: combo | b32/ki_comet, ko/comet_burst, b32/ki_crack + kai impact | comet_gather · comet_fire · ~ka_2 · dragon_hit |
| Dragonfang Rush | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + kai impact | dragon_windup · dragon_launch · ~ka_2 · dragon_hit |
| Cometbreaker Cannon | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + kai impact | comet_gather · comet_fire · ~ka_2 · beam_pulse_1 |
| Thunderstar Breaker | REFINED | finisher: rush | ko/comet_orb, b32/kl_web, b32/kl_strike + kai impact | comet_gather · comet_fire · ~ka_2 · dragon_hit |

**Kai / Stillfire Apex**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Phantom Strikes | REFINED | basic: combo | b32/ks_cut, ko/still_burst, b32/ks_shards + kai impact | rift_charge · rift_fire · ~ka_3 · reversal_hit_b |
| Silver Echo | REFINED | technique: ally | ko/still_burst, b32/ks_sigil + kai impact | rift_charge · rift_fire · ~ka_3 · reversal_hit_b |
| Silver Rift | REFINED | technique: beam | b32/ks_wisp, b32/ks_shards, b32/ks_reticle + kai impact | rift_charge · rift_fire · ~ka_3 · reversal_hit_b |
| Instinct Reversal | REFINED | technique: combo | b32/ks_cut, b32/ks_shards, ko/still_burst + kai impact | rift_charge · rift_fire · ~ka_3 · reversal_hit_b |
| Singularity Palm | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + kai impact | rift_charge · rift_blink · ~ka_3 · reversal_hit_c |

**Ren / Base**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Hammer Chain | REFINED | basic: combo | ren/rs_slash1, ren/rs_impact + ren impact | bloodstar_crouch · ren_q_start · ~rn_jab · ren_q_fin |
| Crimson Break | REFINED | technique: combo | ren/rs_slash1, ren/rs_impact, ren/rs_finisher + ren impact | bloodstar_crouch · ren_q_start · ~rn_jab · ren_q_fin |
| Meteor Rush | REFINED | technique: combo | ren/rs_rush, ren/rs_impact, ren/rs_fissure + ren impact | bloodstar_crouch · ren_q_start · ~rn_jab · ren_q_fin |
| Bloodstar Impact | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + ren impact | bloodstar_crouch · bloodstar_leap · ~rn_jab · bloodstar_slam |

**Ren / Crimson Ascendant**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Crimson Fury | REFINED | basic: combo | b32/rf_claws, ren/rs_impact, b32/rf_cross + ren impact | bloodstar_crouch · rush_strike · ~rn_hook · bloodstar_slam |
| Infernal Cyclone | REFINED | technique: field | fox/cyclone_arc, b32/rf_cinders, fox/cyclone_crack, b32/rf_front + ren impact | bloodstar_crouch · rush_strike · ~rn_hook · bloodstar_slam |
| Scarlet Rampage | REFINED | technique: combo | fox/paw_only, b32/rf_crater, ren/rs_finisher + ren impact | bloodstar_crouch · rush_strike · ~rn_hook · bloodstar_slam |
| Crimson Catastrophe | REFINED | technique: rain | fox/fist_r, b32/rf_crater, ren/rs_fissure + ren impact | bloodstar_crouch · rush_strike · ~rn_hook · bloodstar_slam |
| Crimson Nova Fist | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + ren impact | bloodstar_crouch · rush_strike · ~rn_hook · bloodstar_slam |

**Ren / Ashen Eclipse**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Cinderfang Chain | REFINED | basic: combo | b33/af_claws, b33/af_cinders + ren impact | ~ash_r_core · ~ash_r_strike · ~ash_claw · ~ash_r_rupture |
| Eclipse Maul | REFINED | technique: combo | b33/af_claws, b33/af_cinders, b33/af_bite + ren impact | ~ash_r_core · ~ash_r_strike · ~ash_claw · ~ash_r_rupture |
| Ninefold Rupture | REFINED | technique: leap | b33/af_tail, b33/af_erupt, b33/af_crater, b33/ef_tails + ren impact | ~ash_r_core · ~ash_r_strike · ~ash_claw · ~ash_r_rupture |
| Ashen Cataclysm | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + ren impact | ~ash_r_core · ~ash_r_strike · ~ash_claw · ~ash_r_rupture |
| Eclipse Fang | REFINED | finisher: rush | b33/af_core, b33/af_claws, b33/ef_jaw + ren impact | ~ash_r_core · ~ash_r_strike · ~ash_claw · ~ash_r_rupture |

**Sora / Base**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Azure Needle | REFINED | basic: volley | sora/sm_needle, sora/sm_hit + sora impact | lance_charge · volley_fire · needle_fire · horizon_burst |
| Azure Volley | REFINED | technique: volley | sora/sm_needle, sora/sm_hit + sora impact | lance_charge · volley_fire · needle_fire · horizon_burst |
| Celestial Lance | REFINED | technique: beam | sora/sm_needle, sora/sm_hit, sora/sl_vortex + sora impact | lance_charge · volley_fire · needle_fire · horizon_burst |
| Zero Horizon | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + sora impact | lance_charge · horizon_converge · needle_fire · horizon_burst |

**Sora / Azure Sovereign**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Astral Blades | REFINED | basic: volley | phx/feather_blade, sora/sm_hit + sora impact | horizon_summon · lance_fire · needle_fire · horizon_burst |
| Azure Prison | REFINED | technique: field | phx/prison_form, sora/sm_hit, phx/mark_sigil + sora impact | horizon_summon · lance_fire · needle_fire · horizon_burst |
| Heaven’s Spear | REFINED | technique: mark | b32/sc_star, phx/mark_sigil + sora impact | horizon_summon · lance_fire · needle_fire · horizon_burst |
| Celestial Collapse | REFINED | technique: orb | phx/collapse_vortex, phx/astral_burst, sora/sm_ground, phx/collapse_burst + sora impact | horizon_summon · lance_fire · needle_fire · horizon_burst |
| Astral Devastation | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + sora impact | horizon_summon · lance_fire · needle_fire · horizon_burst |

**Sora / Eventide Seraph**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Prism Feathers | REFINED | basic: volley | b34/sf_feather, b34/sf_burst + sora impact | ~sera_r_cast · ~sera_lance · ~sera_feather · ~sera_r_nova |
| Constellation Pierce | REFINED | technique: volley | b34/sf_lance, b34/sf_burst + sora impact | ~sera_r_cast · ~sera_lance · ~sera_feather · ~sera_r_nova |
| Seraph’s Descent | REFINED | technique: rain | b34/sf_spear, b34/sf_burst, b34/sf_node + sora impact | ~sera_r_cast · ~sera_lance · ~sera_feather · ~sera_r_nova |
| Eventide Judgment | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + sora impact | ~sera_r_cast · ~sera_lance · ~sera_feather · ~sera_r_nova |
| Astral Rebirth | REFINED | finisher: orb | b34/sf_star, b34/sf_burst, b34/ph_front + sora impact | ~sera_r_cast · ~sera_lance · ~sera_feather · ~sera_r_nova |

**Vex / Base**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Null Blade | REFINED | basic: combo | vex/rs_slash1, vex/rs_impact + vex impact | ~vx_cast · ~vx_portal · ~vx_cut_a · ~vx_seal_final |
| Parry Halo | REFINED | technique: self | vg/r_mirror, vex/rs_ring + vex impact | ~vx_cast · ~vx_portal · ~vx_cut_a · ~vx_seal_final |
| Rift Reversal | REFINED | technique: rush | vg/r_portal, vex/rs_finisher + vex impact | ~vx_cast · ~vx_portal · ~vx_cut_a · ~vx_seal_final |
| Oathbreaker Seal | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + vex impact | ~vx_cast · ~vx_portal · ~vx_cut_a · ~vx_seal_final |

**Vex / Riftbound**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Phantom Edge | REFINED | basic: combo | vg/r_slash, vex/rs_impact, b32/vv_crescent + vex impact | ~vx_v_charge · ~vx_v_release · ~vx_cut_b · ~vx_v_hit |
| Mirror Guard | REFINED | technique: self | vg/r_mirror, b32/vv_ripple + vex impact | ~vx_v_charge · ~vx_v_release · ~vx_cut_b · ~vx_v_hit |
| Rift Execution | REFINED | technique: rush | vg/r_portal, vg/r_fangcut, b32/vv_crescent + vex impact | ~vx_v_charge · ~vx_v_release · ~vx_cut_b · ~vx_v_hit |
| Oath of Ruin | REFINED | technique: field | vg/r_pillar, vg/r_impact, vg/r_seal, vg/r_crack + vex impact | ~vx_v_charge · ~vx_v_release · ~vx_cut_b · ~vx_v_hit |
| Abyssal Fang | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + vex impact | ~vx_v_charge · ~vx_v_release · ~vx_cut_b · ~vx_v_hit |

**Vex / Voidheart Exile**

| Command | Verdict | Staging | Effects | Sound (charge · release · swing · impact) |
|---|---|---|---|---|
| Invisible Judgment | REFINED | basic: cut | vg/v_cut, b32/vv_flash + vex impact | ~vx_domain · ~vx_sever · ~vx_judg · ~vx_horizon |
| Phantom Legion | REFINED | technique: self | vg/v_clone, b32/vv_ripple + vex impact | ~vx_domain · ~vx_sever · ~vx_judg · ~vx_horizon |
| Dimensional Severance | REFINED | technique: cut | b32/vv_tear, vg/v_cut, b32/vv_flash + vex impact | ~vx_domain · ~vx_sever · ~vx_judg · ~vx_horizon |
| Domain of the Exile | REFINED | technique: field | vg/v_cut, b32/vv_flash, vg/v_ring, b32/vv_ripple + vex impact | ~vx_domain · ~vx_sever · ~vx_judg · ~vx_horizon |
| Event Horizon | REBUILT | finisher: bespoke finisher | bespoke (finishers.ts) + vex impact | ~vx_domain · ~vx_sever · ~vx_judg · ~vx_horizon |

**Foes**

| Move | Verdict | Frames | Sound |
|---|---|---|---|
| Hollow Pursuer: Claw Rake | REBUILT | wind-up, strike, walk only in travel | pursuer_wind · slash |
| Hollow Pursuer: Rending Lunge | REBUILT | wind-up, strike, walk only in travel | pursuer_wind · lunge |
| Hollow Caster: Crystal Bolt | REBUILT | wind-up, strike, walk only in travel | ranged_charge · ranged_shot · bolt_hit |
| Hollow Caster: Shard Volley | REBUILT | wind-up, strike, walk only in travel | ranged_charge · ranged_shot · bolt_hit |
| Fracture Warden: Guard Smash | REBUILT | wind-up, strike, walk only in travel | rupture_warn · rupture_burst |
| Fracture Warden: Shard Spear | REBUILT | wind-up, strike, walk only in travel | sweep_wind · sweep_hit |
| Fracture Warden: Fracture Quake | REBUILT | wind-up, strike, walk only in travel | rupture_warn · rupture_burst |
| Fracture Warden: Crushing Charge | REBUILT | wind-up, strike, walk only in travel | charge_wind · charge_hit |

**Transformations (all REBUILT)**

| Form | Gather | Break |
|---|---|---|
| Flarebound | solar flame pillars close in a ring | eruption and pillar |
| Cometheart | comets fall into Kai, the dragon coils up | comet burst and ground ring |
| Stillfire Apex | near-black stage, silver cuts one by one | one silent ring and shards |
| Crimson Ascendant | ground cracks, pressure rings, foes shoved | fox and nova burst |
| Ashen Eclipse | embers spiral into a black sun | ember fox roars out |
| Azure Sovereign | crystal closes around Sora | crystal shatters, phoenix |
| Eventide Seraph | feathers fall into a constellation | phoenix unfurls |
| Riftbound | a rift tears open behind Vex | cross slashes |
| Voidheart Exile | reflections converge from the dark | void eruption and implosion |

## Assets and provenance
- 15 new ImageGen effect textures (cue ring, target ring, parry clash, barrier, perfect flare, warning sigil, shockwave, energy column, beam streak, speed lines, dust, four hero impacts). Prompts and sources: `art/tactics/{fx_*,hit_*}` with `PROVENANCE.md`; runtime cut by `art/tactics/process_b40.py` into `public/art/tactics/fx/` (about 0.7 MB). The PNG sources are about 20 MB.
- Hand anchors measured from the existing sheets by `art/tactics/anchors.py` into `presentation/anchors.ts`.
- Everything else (sheets, portraits, effect sequences, sounds, music) is existing project material. No downloads.
- Still code-drawn: foe HP / break bars and intent plates (HUD, B43), ground shadows, screen washes, floating text.

## Verification
- `tsc` clean, production build succeeded, full unit suite 1026 passed and 2 opt-in skipped. New: `src/tests/tactics/presentation.test.ts` (every command has a timeline and effects, every kit a finisher, every sound cue and texture exists and preloads for its party, ring-versus-rules, setting parity).
- Browser (Chrome headless, dev server): all 23 specs for battle, flow, look, choreography, roster and feedback ran; 22 passed and the Ren sweep failed on a foe claw texture that only loaded when Kai was in the party. Fixed; the Kai and Ren sweeps and two feedback specs then passed. The perf specs passed separately.
- Rush smoke (boot, menus, Nexus, heroes): 13 pass, the same 6 stale specs as B38 and B39 fail.
- Motion was reviewed from frames pulled out of the recorded clips, not watched live.

## Evidence (gitignored `test-results/tx/`)
`clips/before` (B39) and `clips/after` (kai, ren, sora, vex, foes `.webm`), `feedback/`, `roster/`, `party/`, `choreo/`. The default Playwright config empties `test-results/` on every run, so copy anything you want to keep. Re-record with `TX_CLIPS=<name> npx playwright test e2e/tactics-clips.spec.ts`.

## Frame time (headless software GL, 1280x720; only differences mean anything; one run each)
| Scene | B39 average / p95 | B40 average / p95 |
|---|---|---|
| Patrol, area techniques | 37.7 / 50.1 ms | 41.6 / 50.1 ms |
| Three heroes, four foes | 44.6 / 66.6 ms | 47.3 / 66.7 ms |
| Rush control (unchanged code) | 32.0 / 50.0 ms | 33.6 / 50.1 ms |

Display objects return to rest (63 after, 64 before); transient effects are capped at 220. No real-GPU or 60 fps figure.

## Not done
- **No new character sprite art.** No new anticipation, launch, brace, parry or recovery poses, and no layered hair, cloth or feather rigs. Heroes use their existing sheets; the new work is staging, effects, camera and timing around them. Only Vex has a Guard pose, so Kai, Ren and Sora parry with the barrier and clash effect over their idle pose.
- Cut-ins enlarge the existing 128 px portraits; no new cut-in art.
- Not every signature has its own sequence: Thunderstar Breaker, Crimson Catastrophe, Eclipse Fang, Astral Rebirth and similar get the finisher staging over a shared act (each kit has at least one bespoke finisher).
- Finishers share the same gathering ring, tinted per form.
- Cooldown transitions and the target readout are unchanged.

## Not verified
- Nobody has watched it live; no sound has been heard (the tests only prove the files exist and load without errors); gamepad (including Y to skip) untested.
- Electron and the built app were not run.
