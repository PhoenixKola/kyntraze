# B39 — Fracture Tactics: full roster, all techniques and transformations

Prompt: `prompts/b39-fracture-tactics-full-roster-and-forms.md`. Status: **built, checked on tests and stills, committed locally (not pushed).** Owner go-ahead is the gate for B40.

## What exists
- **Four heroes, thirteen kits, nine transformations**, all playable: 61 hero commands, each with its own choreography on that form's real side sheets.
- **Party select** between the encounter and the battle: one to three distinct heroes, formation by role (front / middle / back), animated previews, per-form strength, cost, kit and a clearly labelled practice sandbox with the planned progression unlock. The last party is remembered in the Tactics save.
- **Party battle:** stable slots, turn queue with hero portraits per form, compact party cards with statuses and KO state, form picker, ally targeting, foes weighted toward the front hero.
- **Transformations:** Rush's contour shader traces each transformed hero in its form colour (Surge Step too) and breathes at rest; the reveal dims the stage, leans the camera in, ignites the contour while energy gathers, then breaks into the form with flash, shockwaves, rising light and the form's crest. Party-select previews pulse in the same colour.
- **Encounters** scaled per party size: Hollow Patrol (3 to 4 foes) and the Fracture Warden (more HP, attack and speed).

## Rules added
- Target modes `ally` and `chain` (round-robin from the chosen foe with a per-target cap).
- Marks (Ash Brand, Star Trace, Oath Mark: 3 stacks, spent once for a bounded burst that never re-marks), delayed blows (Spear Mark lands before the foe acts; Crystal Prison shatters; Oath Mark grows with damage taken), evasion, counter stances, summoned echoes, an end-of-turn domain, execution, aimed-at-me and marked bonuses.
- Passives: Fury, Perfect Evasion (every 3 turns), Riposte, Hunter. Form tiers follow the contract ceilings (×1.3 / ×1.6 / ×1.9 damage; a form may sit below). Entry 65 Drive for Flarebound, 100 otherwise; switching forms requires reverting.
- Snapshot version 2. A battle saved by B38 cannot be resumed and is not offered.
- Fixed from B38: Kai's Flarebound signature is **Solar Vortex** (B38 called it Solar Lunge).

## Adaptation notes (live behaviour, turn form)
Read from the content tables and sim dispatch listed per hero below. Real-time cooldowns, frame damage and radii were not imported.
- Silver Echo targets any hero: it draws and absorbs one attack there, and repeats after Kai's strikes.
- Ash Brand: Cinderfang adds one; at 3 the next Cinderfang bursts them; Maul, Rupture and Fang burst any number; Cataclysm brands everyone.
- Oathbreaker Seal detonates on its fuse only; the manual re-press is not adapted.
- Azure Prison slows and shatters; Heaven's Spear is a delayed blow; Zero Horizon and Collapse are multi-hit area bursts.
- Parry Halo and Mirror Guard are stances answering the next attack, stronger on a perfect parry.
- Numbers were tuned in this batch: Fracture Lance and Nova Bloom raised; Parry Halo and Mirror Guard softened; Rift Execution gained the evasive step it has in Rush.

## Coverage matrix
Ultimates (Celestial Dragonbreaker, Scarlet Cataclysm, Azure Event Horizon, Judgment of the Exile) are recorded identities only: they are earned in B42 and have no command yet. Tests: `src/tests/tactics/roster.test.ts` runs every command of every kit against its preview, all nine transformations and the mechanics; `e2e/tactics-roster.spec.ts` casts every command in the real scene.

### Kai — HP 500, ATK 52, POW 48, DEF 32, SPD 100, crit 8%
Sources: content/{kaiCombat,kaiKit,abilities,stillfire}.ts; sim/{KaiKit,ApexSystem}.ts. Art: `public/art/kai[-fN]/east`.

**Base**

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Comet Fists | 0 / 1 / 0 | single | 3 (1.00) | — | BasicPunch (combo) |
| Q | Surge Step | 14 / 0.9 / 2 | self | 0 (0.00) | Surge | Uppercut (self) |
| E | Fracture Lance | 22 / 1.15 / 0 | adjacent | 6 (3.00) | — | Beam (kai_lance) |
| R | Nova Bloom | 38 / 1.45 / 2 | all | 2 (2.00) | — | Sphere (kai_nova) |

**Flarebound** (tier 1: ×1.3 damage, ×1.05 speed, 65 Drive, drain 10, 6 actions). Edge: Solar strikes that sweep and burn; the earliest form to reach. Cost: Takes 10% more damage.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Solar Barrage | 0 / 1 / 0 | single | 4 (1.00) | — | BasicPunch+BasicPunch+BasicPunch+Uppercut (combo) |
| Q | Scatter Burst | 26 / 1.2 / 0 | all | 4 (1.12) | — | Beam (kai_scatter) |
| E | Rising Flare | 28 / 1.25 / 0 | adjacent | 6 (2.70) | Burning | Slam (kai_rise) |
| R | Sunfall Crucible | 42 / 1.55 / 2 | all | 4 (1.80) | — | Slam (kai_crucible) |
| Signature | Solar Vortex | 35 / 1.4 / 2 | single | 2 (3.00) | — | Lunge (kai_lunge) |

**Cometheart** (tier 2: ×1.6 damage, ×1.08 speed, 100 Drive, drain 15, 5 actions). Edge: Breaks guards 40% faster and finishes weakened foes. Cost: Gains 30% less Energy.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Thunder Fangs | 0 / 1 / 0 | single | 4 (1.00) | — | BasicPunch+Kick+BasicPunch+Uppercut (combo) |
| Q | Meteor Drive | 20 / 1.05 / 0 | single | 3 (1.85) | — | BasicPunch+Kick+Uppercut (combo) |
| E | Dragonfang Rush | 30 / 1.3 / 0 | adjacent | 2 (3.20) | finishes ≤22% HP | Lunge (creature) |
| R | Cometbreaker Cannon | 45 / 1.6 / 3 | all | 4 (2.20) | — | Beam (beam) |
| Signature | Thunderstar Breaker | 40 / 1.45 / 2 | adjacent | 5 (4.10) | — | Lunge+Uppercut (rush) |

**Stillfire Apex** (tier 3: ×1.65 damage, ×1.1 speed, 100 Drive, drain 20, 4 actions, passive evasion). Edge: Evades one attack every 3 turns and answers it; +15% critical chance. Cost: Breaks guards 30% slower; heavy Drive drain.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Phantom Strikes | 0 / 1 / 0 | single | 4 (1.00) | — | BasicPunch+Kick+BasicPunch+Uppercut (combo) |
| Q | Silver Echo | 18 / 0.9 / 3 | ally | 0 (0.00) | Echo Guard, Silver Echo | Uppercut (ally) |
| E | Silver Rift | 30 / 1.2 / 0 | chain | 6 (2.85) | — | Beam (beam) |
| R | Instinct Reversal | 40 / 1.35 / 2 | chain | 8 (3.36) | — | BasicPunch+Kick+Uppercut+BasicPunch (combo) |
| Signature | Singularity Palm | 40 / 1.35 / 2 | adjacent | 4 (4.60) | — | Lunge+BasicPunch (rush) |

### Ren — HP 560, ATK 58, POW 40, DEF 38, SPD 92, crit 7%
Sources: content/{heroKits,renCombat,renEclipse}.ts; sim/{RenCombat,RenEclipse}.ts. Art: `public/art/ren[-fN]/east`.

**Base**

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Hammer Chain | 0 / 1 / 0 | single | 3 (1.00) | — | BasicPunch (combo) |
| Q | Crimson Break | 18 / 1.05 / 0 | single | 6 (1.70) | — | BasicPunch (combo) |
| E | Meteor Rush | 26 / 1.15 / 0 | chain | 3 (1.95) | — | Dash+BasicPunch+BasicPunch (combo) |
| R | Bloodstar Impact | 40 / 1.5 / 2 | all | 2 (1.65) | — | Sphere (leap) |

**Crimson Ascendant** (tier 1: ×1.25 damage, ×1.05 speed, 100 Drive, drain 10, 6 actions, passive fury). Edge: Fury: up to 20% more damage the lower Ren’s HP is. Cost: Takes 10% more damage.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Crimson Fury | 0 / 1 / 0 | single | 4 (1.00) | — | Jab+Kick+Hook+Uppercut (combo) |
| Q | Infernal Cyclone | 26 / 1.2 / 0 | all | 5 (1.55) | — | Cyclone (field) |
| E | Scarlet Rampage | 30 / 1.3 / 0 | adjacent | 3 (3.45) | ×0.85 vs boss | Rampage+Pound (combo) |
| R | Crimson Catastrophe | 42 / 1.55 / 2 | adjacent | 6 (5.20) | — | Pound (rain) |
| Signature | Crimson Nova Fist | 38 / 1.4 / 2 | adjacent | 4 (3.95) | — | NovaCharge+Lunge (rush) |

**Ashen Eclipse** (tier 2: ×1.55 damage, ×1.08 speed, 100 Drive, drain 15, 5 actions). Edge: Ash Brands: set up with strikes, burst with finishers. Cost: Needs setup for its peak; gains 15% less Energy.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Cinderfang Chain | 0 / 1 / 0 | single | 4 (1.00) | Ash Brand, bursts Ash Brand | Hook+Kick+Jab+Uppercut (combo) |
| Q | Eclipse Maul | 18 / 1 / 0 | single | 3 (1.63) | bursts Ash Brand | Jab+Hook+Uppercut (combo) |
| E | Ninefold Rupture | 30 / 1.25 / 0 | adjacent | 2 (2.95) | bursts Ash Brand | Pound (leap) |
| R | Ashen Cataclysm | 44 / 1.6 / 2 | all | 2 (2.05) | Ash Brand | Pound+Beam (creature) |
| Signature | Eclipse Fang | 40 / 1.45 / 2 | adjacent | 4 (4.10) | bursts Ash Brand | NovaCharge+Lunge (rush) |

### Sora — HP 440, ATK 38, POW 62, DEF 25, SPD 112, crit 10%
Sources: content/{heroKits,soraCombat,soraSeraph}.ts; sim/{SoraCombat,SoraSeraph}.ts. Art: `public/art/sora[-fN]/east`.

**Base**

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Azure Needle | 0 / 1 / 0 | single | 2 (1.00) | — | BasicPunch (volley) |
| Q | Azure Volley | 16 / 1 / 0 | chain | 7 (1.47) | — | Beam (volley) |
| E | Celestial Lance | 28 / 1.35 / 0 | adjacent | 4 (3.15) | — | Beam (beam) |
| R | Zero Horizon | 40 / 1.5 / 2 | all | 4 (1.75) | — | Sphere (orb) |

**Azure Sovereign** (tier 1: ×1.3 damage, ×1.05 speed, 100 Drive, drain 10, 6 actions). Edge: Control: prisons slow foes and spears land before they act. Cost: Takes 15% more damage.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Astral Blades | 0 / 1 / 0 | adjacent | 4 (1.15) | — | BasicPunch (volley) |
| Q | Azure Prison | 24 / 1.05 / 0 | adjacent | 6 (1.20) | Crystal Prison | Beam (field) |
| E | Heaven’s Spear | 28 / 0.9 / 0 | single | 0 (0.00) | Spear Mark | Sphere (mark) |
| R | Celestial Collapse | 42 / 1.5 / 2 | all | 4 (2.01) | — | Sphere (orb) |
| Signature | Astral Devastation | 38 / 1.45 / 2 | adjacent | 5 (4.50) | — | Sphere (orb) |

**Eventide Seraph** (tier 2: ×1.55 damage, ×1.08 speed, 100 Drive, drain 15, 5 actions). Edge: Star Traces: seed with feathers, burst with constellations; +5% critical chance. Cost: Takes 10% more damage; needs traces for its peak.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Prism Feathers | 0 / 1 / 0 | single | 3 (1.00) | Star Trace | BasicPunch (volley) |
| Q | Constellation Pierce | 18 / 0.95 / 0 | chain | 5 (1.50) | bursts Star Trace | Beam (volley) |
| E | Seraph’s Descent | 30 / 1.2 / 0 | all | 4 (1.20) | bursts Star Trace | Sphere (rain) |
| R | Eventide Judgment | 44 / 1.6 / 2 | all | 2 (2.15) | Starbound, bursts Star Trace | Beam+Sphere (creature) |
| Signature | Astral Rebirth | 40 / 1.45 / 2 | adjacent | 5 (4.30) | bursts Star Trace | Sphere (orb) |

### Vex — HP 490, ATK 50, POW 50, DEF 34, SPD 104, crit 9%
Sources: content/{heroKits,vexCombat}.ts; sim/{VexSystem,VexCombat}.ts. Art: `public/art/vex[-fN]/east`.

**Base**

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Null Blade | 0 / 1 / 0 | single | 3 (1.00) | ×1.35 vs marked | BasicPunch (combo) |
| Q | Parry Halo | 14 / 0.9 / 2 | self | 0 (0.00) | Parry Halo | Guard (self) |
| E | Rift Reversal | 24 / 1.05 / 2 | single | 2 (1.70) | Rift Shift, ×1.35 vs aimedAtMe | Dash+Riposte (rush) |
| R | Oathbreaker Seal | 36 / 1.3 / 2 | all | 1 (0.30) | Oath Mark | Sphere (field) |

**Riftbound** (tier 1: ×1.28 damage, ×1.05 speed, 100 Drive, drain 10, 6 actions, passive riposte). Edge: Perfect-parry counters hit 60% harder; two-echo guard. Cost: A smaller damage boost than Flarebound or Azure Sovereign.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Phantom Edge | 0 / 1 / 0 | adjacent | 5 (1.22) | — | Strike1+Strike2+Strike3+Strike4 (combo) |
| Q | Mirror Guard | 16 / 0.9 / 1 | self | 0 (0.00) | Mirror Guard | CastQ (self) |
| E | Rift Execution | 28 / 1.15 / 2 | adjacent | 2 (2.90) | Rift Shift, ×1.35 vs aimedAtMe | CastE+Strike3 (rush) |
| R | Oath of Ruin | 40 / 1.45 / 2 | all | 4 (1.65) | Oath Mark | CastR (field) |
| Signature | Abyssal Fang | 36 / 1.35 / 2 | adjacent | 4 (4.25) | — | VCharge+VRelease (rush) |

**Voidheart Exile** (tier 2: ×1.45 damage, ×1.08 speed, 100 Drive, drain 15, 5 actions, passive hunter). Edge: +20% against foes aiming at Vex or marked; a perfect parry from a guard marks the attacker. Cost: Gains 20% less Energy.

| Slot | Name | Cost / delay / CD | Target | Strikes (sum coef) | Effects | Clips |
|---|---|---|---|---|---|---|
| Basic | Invisible Judgment | 0 / 1 / 0 | single | 3 (1.00) | — | Strike1 (cut) |
| Q | Phantom Legion | 28 / 0.9 / 3 | self | 0 (0.00) | Phantom Legion | CastQ (self) |
| E | Dimensional Severance | 32 / 1.25 / 0 | all | 2 (1.65) | — | CastE (cut) |
| R | Domain of the Exile | 42 / 1.35 / 3 | all | 1 (0.80) | Exile Domain | CastR (field) |
| Signature | Event Horizon | 42 / 1.5 / 2 | adjacent | 4 (4.80) | — | VCharge+VRelease (orb) |

## Art and audio
No new ImageGen assets: every form already had side sheets, portraits, technique icons and effect textures in the Rush library (`art/kaikit`, `fx/b14`, `fx/ren`, `fx/sora`, `fx/vex`, `fx/ren-fox`, `fx/sora-phoenix`, `fx/vex-guardian`, `fx/kai-o`, `b32`, `b33`, `b34`), and a test checks that every referenced clip, texture, icon and portrait exists. Sound reuses the B38 synthesised cues; there are no hero-specific sounds.

## Verification
- `tsc` clean; production build succeeded and the full unit suite passed (1017 passed, 2 skipped) before the contour / reveal change; the Tactics suite (103 passed, 1 opt-in report skipped) and `tsc` were rerun after it.
- Browser (Chrome, dev server): all Tactics specs passed, including every command of all 13 kits, two full three-hero battles by keyboard with timed prompts, knock-outs, defeat, retry, resume with the party, and 1920x1080 / 960x540 / 640x360. These ran before the contour / reveal change; after it only a capture pass of all nine reveals and idle contours ran (no console errors).
- Rush smoke (boot, menus, Nexus, heroes): 13 pass, the same 6 stale specs as in B38 fail (old menu flow, old results copy, decorative overflow).
- Frame time in headless software GL, **measured before the contour shader**: Tactics patrol 32.0 ms average, Rush baseline 32.0 ms, three heroes on four foes 34.4 ms; display objects return to rest (62). Not re-measured with contours, and no real-GPU figure.
- Per the owner, heavy testing is deferred to the final batch. Electron and the built-app asset check were not rerun for B39.

## Balance (seeded bots with the automatic ×0.7 defence, no dodging; 60 battles each)
| Warden | attack only | smart, first form | note |
|---|---|---|---|
| Kai / Ren / Sora / Vex solo | 0% | 90% / 73% / 55% / 100% | |
| Two heroes | 0% | 57% to 93% | |
| Three heroes | 0% | 85% to 95% | |

Hollow Patrol is 100% for every party (teaching fight). Run `TX_BALANCE=1 npx vitest run src/tests/tactics/balance.report` for the full table.

## Not verified / unresolved
- Nothing was watched in motion by a person; sound and gamepad are untested.
- Flight (Skybreaker) is **not part of Tactics** by owner decision; leap choreography remains on a few techniques. Rush's instant Form Shift is deliberately absent (revert first).
- For B42 tuning (recorded in the B42 prompt): base Vex is the strongest solo hero (beats the Warden without transforming), base Kai cannot beat it without a form, second and third forms win almost always when Drive starts full, and the patrol is too easy for parties.
- Foes still loop their walk cycle and their attacks are procedural (B40 / B41). The HUD and menus keep the code-drawn look (B43).
- Overdrive, familiars (B41), links and ultimates (B42) have no commands.
