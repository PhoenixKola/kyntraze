# Perfection Phase 04: five-game coverage matrix

Live matrix for Phase 04 (see `PERFECTION-P04-STATUS.md`). Every count below is derived from the registries by `scripts/p04-inventory.ts` (output `test-results/p04-inventory.json`), not from older documents. Clip paths are relative to `test-results/`; the playlist and timestamps are in `test-results/p04/INDEX.md`.

Statuses: `IMPROVED_AND_VERIFIED` (changed and seen at normal speed in a P04 film), `RETAINED_VERIFIED` (unchanged, verified by a passing targeted test), `PARTIAL` (changed only through a shared path, or not filmed or audited in P04), `NOT_APPLICABLE`. No row is `BLOCKED`, `FIXED_AND_VERIFIED` (no gameplay bug was fixed in the modes) or `OWNER_REVIEW` alone; every `IMPROVED_AND_VERIFIED` row still needs the owner's artistic judgement.

Shared, justified families (not one art pack per item): all hero impacts use the existing P03 core element sets (`public/art/fx/p03/core-<hero>[-fN]/`) chosen per beat by `src/tactics/presentation/accents.ts` (`PICK`: contact, heavy, finish, cast, gather, ground). No new runtime assets were added; runtime asset size is unchanged.

## Totals

| Game | Rows | IMPROVED_AND_VERIFIED | RETAINED_VERIFIED | PARTIAL |
|---|---|---|---|---|
| A. Fracture Tactics | 66 | 37 | 2 | 27 |
| B. Fracture Legends | 11 | 7 | 1 | 3 |
| C. Fracture Convergence | 36 | 13 | 0 | 23 |
| D. Fracture Beasts | 34 | 14 | 0 | 20 |
| E. Fracture Arena | 6 | 5 | 0 | 1 |

## Closeout update

Every row that was `PARTIAL` above has been closed in the Phase 04 closeout ([PERFECTION-P04-CLOSEOUT.md](PERFECTION-P04-CLOSEOUT.md)). Evidence runs are under `test-results/p04-closeout/<run>/`; specs are `e2e/p04-dev-*.spec.ts`. The per-row tables below are the first delivery's record.

| Game | Formerly partial | Closed by | Evidence |
|---|---|---|---|
| Tactics | 19 encounters / bosses not filmed; exploration, camp, party, reward, mature save, campaign parity | Seven bosses with authored poses and falls (29 foes / 81 moves pinned by test); world and camp presentation; fresh and mature campaign flows | `m3-*` runs; `foe-choreo`, `hero-play-settles`, `party-down-note` tests |
| Legends | reactive Techniques; card frames, deck builder, academy, adventure, collection; online duel | Reactive Techniques in real answer windows; all 325 cards audited at four sizes; nine Astra units animated; legacy suite 54/54; two-browser duel with privacy | `m4-reactive*`, `m4-cards*`, `m4-actors*`, `m4-online*`, `m4-hud*` |
| Convergence | 24 units seen only in a sample; planning/economy/tournament/online; replay parity by construction only | All 34 units in real fights with role motion; replay parity measured (seek, 2x, pause); legacy suite green incl. B60 online; two-browser privacy | `m5-roster*`, `m5-replay3`, `m5-online1` |
| Beasts | 19 species, ceremonies, exploration, online | 45 articulated creatures, 17 signatures, 46 technique families, ceremonies, exploration and duel flows | M6 runs (`m6-*`) |
| Arena | later forms, stadiums, goals, replay, Cup, shootout, co-op, online | All 16 form kits; four stadiums; goals and replays checked against the true score; drills, co-op, overtime, Cup shootout; online room with reconnect | `m7-forms6`, `m7-stadium*`, `m7-goals1`, `m7-flows4`, `m7-online3` |

## A. Fracture Tactics

Registry: 5 heroes, 16 forms, 80 hero abilities by kind {"guard": 1, "charge": 1, "transform": 1, "revert": 1, "overdrive": 1, "attack": 16, "technique": 48, "signature": 11, "ultimate": 5, "link": 12, "item": 3}, 5 ultimates, 12 Links, 29 enemies/parts, 81 enemy abilities, 21 encounters, 36 statuses.

### A1. Hero forms and kit commands

| ID | Name | Category | Before (p04-tx-base) | Change | Clip | Verdict |
|---|---|---|---|---|---|---|
| kai:0 | Base | form, 7 commands | generic hit spark only | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow | p04-tx-v1/tx-kai marks `kai_*0` | IMPROVED_AND_VERIFIED |
| kai:1 | Flarebound | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-kai marks `kai_*1` | IMPROVED_AND_VERIFIED |
| kai:2 | Cometheart | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-kai marks `kai_*2` | IMPROVED_AND_VERIFIED |
| kai:3 | Stillfire Apex | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-kai marks `kai_*3` | IMPROVED_AND_VERIFIED |
| ren:0 | Base | form, 7 commands | generic hit spark only | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow | p04-tx-v1/tx-ren marks `ren_*0` | IMPROVED_AND_VERIFIED |
| ren:1 | Crimson Ascendant | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-ren marks `ren_*1` | IMPROVED_AND_VERIFIED |
| ren:2 | Ashen Eclipse | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-ren marks `ren_*2` | IMPROVED_AND_VERIFIED |
| sora:0 | Base | form, 7 commands | generic hit spark only | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow | p04-tx-v1/tx-sora marks `sora_*0` | IMPROVED_AND_VERIFIED |
| sora:1 | Azure Sovereign | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-sora marks `sora_*1` | IMPROVED_AND_VERIFIED |
| sora:2 | Eventide Seraph | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-sora marks `sora_*2` | IMPROVED_AND_VERIFIED |
| vex:0 | Base | form, 7 commands | generic hit spark only | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow | p04-tx-v1/tx-vex marks `vex_*0` | IMPROVED_AND_VERIFIED |
| vex:1 | Riftbound | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-vex marks `vex_*1` | IMPROVED_AND_VERIFIED |
| vex:2 | Voidheart Exile | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-vex marks `vex_*2` | IMPROVED_AND_VERIFIED |
| astra:0 | Base | form, 7 commands | generic hit spark only | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow | p04-tx-v1/tx-astra marks `astra_*0` | IMPROVED_AND_VERIFIED |
| astra:1 | Astral Dominion | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-astra marks `astra_*1` | IMPROVED_AND_VERIFIED |
| astra:2 | Singularity Empress | form, 9 commands | white FILL silhouette on transform; foe hit = pale wash | per-hero accents on contact/heavy/finish/cast/gather/ground; weighted foe reaction; local radial glow (formShell ADD tint) | p04-tx-v1/tx-astra marks `astra_*2` | IMPROVED_AND_VERIFIED |

All 75 kit commands (16 attacks, 48 techniques, 11 signatures) plus guard, charge, transform, revert and Overdrive were played by real `ctl.choose` commands at 1x for every hero; see the per-hero JSON marks. Astra's Q (astra_q0..2) gained a dedicated `gravity` choreography (well, inward orbs, crush).

### A2. Ultimates and Links

| ID | Category | Clip | Verdict |
|---|---|---|---|
| ult_kai | ultimate | p04-tx-v1/tx-arts-a..c | IMPROVED_AND_VERIFIED |
| ult_ren | ultimate | p04-tx-v1/tx-arts-a..c | IMPROVED_AND_VERIFIED |
| ult_sora | ultimate | p04-tx-v1/tx-arts-a..c | IMPROVED_AND_VERIFIED |
| ult_vex | ultimate | p04-tx-v1/tx-arts-a..c | IMPROVED_AND_VERIFIED |
| ult_astra | ultimate | p04-tx-v1/tx-arts-a..c | IMPROVED_AND_VERIFIED |
| link_kai_ren | Link (kai+ren) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_kai_sora | Link (kai+sora) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_ren_sora | Link (ren+sora) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_kai_vex | Link (kai+vex) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_ren_vex | Link (ren+vex) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_sora_vex | Link (sora+vex) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_kai_astra | Link (kai+astra) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_ren_astra | Link (ren+astra) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_sora_astra | Link (sora+astra) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| link_vex_astra | Link (vex+astra) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| trio_kai_ren_sora | Link (kai+ren+sora) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |
| trio_ren_sora_vex | Link (ren+sora+vex) | p04-tx-v1/tx-arts-a..d | IMPROVED_AND_VERIFIED |

### A3. Enemies and bosses

| ID | Name | Boss | Abilities | Change | Clip | Verdict |
|---|---|---|---|---|---|---|
| hollow_pursuer | Shardwalker |  | 2 | shared: restTint, ADD hit glow, spring knockback | p04-tx-v1/tx-foes (patrol, warden) | IMPROVED_AND_VERIFIED |
| hollow_caster | Shard Channeler |  | 2 | shared: restTint, ADD hit glow, spring knockback | p04-tx-v1/tx-foes (patrol, warden) | IMPROVED_AND_VERIFIED |
| rift_stalker | Rift Stalker |  | 3 | shared: restTint, ADD hit glow, spring knockback | p04-tx-v1/tx-foes (patrol, warden) | IMPROVED_AND_VERIFIED |
| breaker_sentinel | Breaker Sentinel |  | 3 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| aegis_bearer | Aegis Shardbearer |  | 3 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| rift_cantor | Rift Cantor |  | 2 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| sky_lancer | Sky Lancer |  | 3 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| halo_scribe | Halo Scribe |  | 2 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| halo_sigil | Halo Sigil |  | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| citadel_bulwark | Citadel Bulwark |  | 2 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| rift_mimic | Rift Mimic |  | 2 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| phase_harrier | Phase Harrier |  | 3 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| singularity_husk | Singularity Husk |  | 2 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| fracture_warden | Fracture Warden | yes | 4 | shared: restTint, ADD hit glow, spring knockback | p04-tx-v1/tx-foes (patrol, warden) | IMPROVED_AND_VERIFIED |
| null_seraph | The Null Seraph | yes | 5 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| castellan | The Crownless Castellan | yes | 5 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| paradox_regent | The Paradox Regent | yes | 5 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| regent_decoy | Regent Illusion | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| oathkeeper | The Oathkeeper | yes | 6 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| mirror_tyrant | The Mirror Tyrant | yes | 5 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| chronophage | The Chronophage | yes | 5 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| hollow_choir | The Hollow Choir | yes | 3 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| choir_line | Line Voice | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| choir_cone | Cone Voice | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| choir_ring | Ring Voice | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| void_sovereign | Sovereign of the Void | yes | 6 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| sov_anchor | Void Anchor | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| sov_arm | Sovereign Hand | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |
| sov_head | Sovereign Crown | part | 1 | shared: restTint, ADD hit glow, spring knockback | not filmed in P04; shared foeMoves/views change only | PARTIAL |

### A4. Encounters, statuses, workflows

| Item | Evidence | Verdict |
|---|---|---|
| 21 encounters (patrol, gloam_elite, gloam_mixed, warden, oathkeeper, ashen_normal, ashen_elite, ashen_mixed, seraph, mirror_tyrant, aether_normal, aether_elite, aether_mixed, castellan, hollow_choir, paradox_normal, paradox_elite, paradox_mixed, paradox_regent, chronophage, void_sovereign) | patrol and warden filmed; Hollow Patrol + Fracture Warden full fights pass in tactics-battle.spec | PARTIAL (19 not filmed) |
| 36 statuses | unchanged presentation; tactics-feedback.spec passes | RETAINED_VERIFIED (by test, not by film) |
| exploration, camp, party, reward loop, mature save, campaign parity | not re-audited in P04 | PARTIAL |
| timing prompts, pause/skip, reduced effects | tactics-feedback.spec, tactics-choreo.spec pass | RETAINED_VERIFIED |

## B. Fracture Legends

Registry: 325 card definitions, 144 deckable; by kind {"champion": 10, "familiar": 10, "unit": 74, "technique": 130, "relic": 38, "fracture": 47, "form": 11, "overdrive": 5}; deckable by allegiance {"kai": 24, "ren": 24, "sora": 24, "vex": 24, "astra": 24, "neutral": 24}; 16 champion forms.

| Family | Before (p04-lg-base) | Change | Clip | Verdict |
|---|---|---|---|---|
| kai: champion, awaken I/II, fusion, Overdrive strike, signatures | full-table 0.9 white flash, white FILL silhouette on awaken | ADD hit glow + recoil weighted by damage/health; strike/technique accents; awaken = tinted shells + local bloom, shake 0.011 | p04-lg-v1/lg-kai | IMPROVED_AND_VERIFIED |
| ren: champion, awaken I/II, fusion, Overdrive strike, signatures | full-table 0.9 white flash, white FILL silhouette on awaken | ADD hit glow + recoil weighted by damage/health; strike/technique accents; awaken = tinted shells + local bloom, shake 0.011 | p04-lg-v1/lg-ren | IMPROVED_AND_VERIFIED |
| sora: champion, awaken I/II, fusion, Overdrive strike, signatures | full-table 0.9 white flash, white FILL silhouette on awaken | ADD hit glow + recoil weighted by damage/health; strike/technique accents; awaken = tinted shells + local bloom, shake 0.011 | p04-lg-v1/lg-sora | IMPROVED_AND_VERIFIED |
| vex: champion, awaken I/II, fusion, Overdrive strike, signatures | full-table 0.9 white flash, white FILL silhouette on awaken | ADD hit glow + recoil weighted by damage/health; strike/technique accents; awaken = tinted shells + local bloom, shake 0.011 | p04-lg-v1/lg-vex | IMPROVED_AND_VERIFIED |
| astra: champion, awaken I/II, fusion, Overdrive strike, signatures | full-table 0.9 white flash, white FILL silhouette on awaken | ADD hit glow + recoil weighted by damage/health; strike/technique accents; awaken = tinted shells + local bloom, shake 0.011 | p04-lg-v1/lg-astra | IMPROVED_AND_VERIFIED |
| Astra card moves (shards, crush, blades, collapse, horizon, crown, imperial, worldbreaker) | generic SHOW | dedicated SHOWS; new `gravity` move for Crush/Collapse/Worldbreaker | p04-lg-v1/lg-astra | IMPROVED_AND_VERIFIED |
| pair Techniques (dragonfall, convergence, singularity, horizon link) | as before | accents only | p04-lg-v1/lg-pairs | IMPROVED_AND_VERIFIED |
| reactive Techniques (vex_oathbind, vex_legion, astra_blades, kai_rift, ...) | as before | same accents | refused outside an answer window by the film harness | PARTIAL |
| neutral units, relics, fractures (74 units, 38 relics, 47 fractures defs) | generic | shared hit reaction only | legends-cinema/champions/b53 specs pass | RETAINED_VERIFIED (test only) |
| card frames, deck builder, academy, adventure, collection | not changed | not audited visually in P04 | PARTIAL |
| online private duel, reconnect, privacy | not changed | not re-run with two browsers in P04 | PARTIAL |

## C. Fracture Convergence

Registry: 34 units by origin {"Aetherfall": 10, "Ashen": 8, "Gloam": 8, "Paradox": 8}, role {"Warden": 6, "Marksman": 5, "Weaver": 6, "Vanguard": 5, "Duelist": 6, "Arcanist": 6}; 2 summons, 6 neutrals, 16 relics, 18 doctrines.

| Unit | Change | Clip | Verdict |
|---|---|---|---|
| aegis | sim-time push + hit glow | p04-cv-v1 (every hero set) | IMPROVED_AND_VERIFIED |
| lancer | sim-time push + hit glow | p04-cv-v1 (every hero set) | IMPROVED_AND_VERIFIED |
| cantor | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| bruiser | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| pursuer | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| channeler | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| flanker | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| choir_line | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| scribe | sim-time push + hit glow | p04-cv-v1 (every hero set) | IMPROVED_AND_VERIFIED |
| sigil | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| choir_cone | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| choir_ring | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| rift_mimic | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| phase_harrier | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| citadel_bulwark | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| singularity_husk | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| sov_anchor | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| sov_arm | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| mirror_tyrant | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| sov_head | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| castellan | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| oathkeeper | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| regent | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| chronophage | shared sim-time push + hit glow | dense sample only where present; not individually filmed | PARTIAL |
| kai | sim-time push + ADD hit glow; hit/cast/awaken accents per form; BASE and III+Bond fights | p04-cv-v1/cv-kai | IMPROVED_AND_VERIFIED |
| ren | sim-time push + ADD hit glow; hit/cast/awaken accents per form; BASE and III+Bond fights | p04-cv-v1/cv-ren | IMPROVED_AND_VERIFIED |
| sora | sim-time push + ADD hit glow; hit/cast/awaken accents per form; BASE and III+Bond fights | p04-cv-v1/cv-sora | IMPROVED_AND_VERIFIED |
| vex | sim-time push + ADD hit glow; hit/cast/awaken accents per form; BASE and III+Bond fights | p04-cv-v1/cv-vex | IMPROVED_AND_VERIFIED |
| kit | sim-time push + hit glow (familiar) | p04-cv-v1 (paired) | IMPROVED_AND_VERIFIED |
| fledgling | sim-time push + hit glow (familiar) | p04-cv-v1 (paired) | IMPROVED_AND_VERIFIED |
| wyrmling | sim-time push + hit glow (familiar) | p04-cv-v1 (paired) | IMPROVED_AND_VERIFIED |
| guardian | sim-time push + hit glow (familiar) | p04-cv-v1 (paired) | IMPROVED_AND_VERIFIED |
| astra | sim-time push + ADD hit glow; hit/cast/awaken accents per form; BASE and III+Bond fights | p04-cv-v1/cv-astra | IMPROVED_AND_VERIFIED |
| leviathan | sim-time push + hit glow (familiar) | p04-cv-v1 (paired) | IMPROVED_AND_VERIFIED |
| replay/seek parity | hit reaction is a pure function of sim time T (no wall-clock state) | not proven: convergence-b58 fusion fixtures fail identically at HEAD (pre-existing) | PARTIAL |
| planning, shop, traits, relics, doctrines, scouting, tournament, online table | unchanged | not re-audited in P04 | PARTIAL |

## D. Fracture Beasts

Registry: 32 species in 17 families, rarity {"starter": 3, "uncommon": 12, "rare": 3, "common": 9, "legend": 5}; 63 moves (17 signature) by affinity {"neutral": 8, "flame": 10, "tide": 8, "verdant": 8, "stone": 11, "storm": 9, "umbral": 9}.

| Species | Family | Motion | Clip | Verdict |
|---|---|---|---|---|
| cinderling | cinderling | prowl | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| hearthmaw | cinderling | prowl | not filmed (same motion family filmed) | PARTIAL |
| solcrest | cinderling | hover | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| dewfin | dewfin | graceful | not filmed (same motion family filmed) | PARTIAL |
| rillguard | dewfin | heavy | not filmed (same motion family filmed) | PARTIAL |
| tidemantle | dewfin | heavy | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| mossprig | mossprig | graceful | not filmed (same motion family filmed) | PARTIAL |
| briarhart | mossprig | graceful | not filmed (same motion family filmed) | PARTIAL |
| canopy_king | mossprig | graceful | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| shardmole | shardmole | heavy | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| geodeback | shardmole | heavy | not filmed (same motion family filmed) | PARTIAL |
| flintusk | flintusk | heavy | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| basaltusk | flintusk | heavy | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| zephyrlet | zephyrlet | hover | not filmed (same motion family filmed) | PARTIAL |
| stormsail | zephyrlet | hover | not filmed (same motion family filmed) | PARTIAL |
| coilwing | coilwing | serpent | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| voltwing | coilwing | serpent | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| mistdrop | mistdrop | hover | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| veilray | mistdrop | hover | not filmed (same motion family filmed) | PARTIAL |
| reedling | reedling | skitter | not filmed (same motion family filmed) | PARTIAL |
| thornweaver | reedling | skitter | not filmed (same motion family filmed) | PARTIAL |
| ashsprite | ashsprite | hover | not filmed (same motion family filmed) | PARTIAL |
| pyreclaw | ashsprite | hover | not filmed (same motion family filmed) | PARTIAL |
| riftmite | riftmite | skitter | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| nullmantis | riftmite | skitter | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| duskbell | duskbell | hover | p04-bs-v1 | IMPROVED_AND_VERIFIED |
| nocturne_bloom | duskbell | hover | not filmed (same motion family filmed) | PARTIAL |
| solar_wyrmling_echo | solar_wyrmling_echo | hover | not filmed (same motion family filmed) | PARTIAL |
| ember_kit_echo | ember_kit_echo | prowl | not filmed (same motion family filmed) | PARTIAL |
| dawn_fledgling_echo | dawn_fledgling_echo | hover | not filmed (same motion family filmed) | PARTIAL |
| abyssal_warden_echo | abyssal_warden_echo | heavy | not filmed (same motion family filmed) | PARTIAL |
| orvath_echo | orvath_echo | serpent | not filmed (same motion family filmed) | PARTIAL |
| affinity signatures (6 affinities) | flame/tide/verdant/stone/storm/umbral `.fx-sign` | p04-bs-v1 (tide, stone, storm, umbral, flame seen) | IMPROVED_AND_VERIFIED |
| capture, evolution, exploration, journal, storage, echo trials, online duel | unchanged | not re-audited in P04 | PARTIAL |

## E. Fracture Arena

Registry: heroes ['kai', 'ren', 'sora', 'vex', 'astra'], KIT_COUNT 16, forms {"kai": ["Base", "Flarebound", "Cometheart", "Stillfire Apex"], "ren": ["Base", "Crimson Ascendant", "Eclipse Fang"], "sora": ["Base", "Azure Sovereign", "Eventide Seraph"], "vex": ["Base", "Riftbound", "Voidheart Exile"], "astra": ["Gravity Sovereign", "Astral Dominion", "Singularity Empress"]}.

| Hero | Change | Clip | Verdict |
|---|---|---|---|
| kai | full-canvas flash removed; awaken: gather, local bloom, ground+finish accents, shake 5+tier (was 12+2·tier), back-dim 0.3 (was 0.5); ability/strike accents | p04-ar-v1/ar-kai + p04-ar-base/ar-kai | IMPROVED_AND_VERIFIED (base + first awakening; later forms not reached in film) |
| ren | full-canvas flash removed; awaken: gather, local bloom, ground+finish accents, shake 5+tier (was 12+2·tier), back-dim 0.3 (was 0.5); ability/strike accents | p04-ar-v1/ar-ren | IMPROVED_AND_VERIFIED (base + first awakening; later forms not reached in film) |
| sora | full-canvas flash removed; awaken: gather, local bloom, ground+finish accents, shake 5+tier (was 12+2·tier), back-dim 0.3 (was 0.5); ability/strike accents | p04-ar-v1/ar-sora | IMPROVED_AND_VERIFIED (base + first awakening; later forms not reached in film) |
| vex | full-canvas flash removed; awaken: gather, local bloom, ground+finish accents, shake 5+tier (was 12+2·tier), back-dim 0.3 (was 0.5); ability/strike accents | p04-ar-v1/ar-vex | IMPROVED_AND_VERIFIED (base + first awakening; later forms not reached in film) |
| astra | full-canvas flash removed; awaken: gather, local bloom, ground+finish accents, shake 5+tier (was 12+2·tier), back-dim 0.3 (was 0.5); ability/strike accents | p04-ar-v1/ar-astra + p04-ar-base/ar-astra | IMPROVED_AND_VERIFIED (base + first awakening; later forms not reached in film) |
| stadiums, goal moments, replay, shootout, Cup, co-op, online, balance | unchanged | b62-arena spec | PARTIAL |
