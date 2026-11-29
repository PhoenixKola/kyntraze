# B45 status: Fracture Legends champions and fusion

Champions now awaken during a duel and fuse with their familiars. **Gate: open for owner review.** The code, art and automated checks are in place; nobody has yet watched it live, heard it or judged the balance by playing.

## Playable path

- Main title → **FRACTURE LEGENDS** → **CHAMPIONS** shows all four chains: forms, costs, conditions, Overdrive and familiar.
- **DUEL** → choose an opponent deck or Random → pick Kai, Ren, Sora or Vex.
- In a duel, both champions have a tracker on the left with stage, progress and the next form; click it for the full chain. **AWAKEN** (`W`) and **FUSE** (`F`) appear when legal.
- **Quick way to see every transformation:** open with `?unlock=all`, tick **Showcase duel** on the deck screen and pick a deck. You start with champion and familiar in hand, full energy and no awakening conditions. Summon both, awaken until the top form, fuse, then pass until the familiar returns. It uses its own save and is not added to the record.

## What was built

- **80 deckable cards** (per hero 1 champion, 1 familiar, 2 followers, 10 Techniques, 1 relic, 1 fracture; 16 neutral). B44 ids are unchanged. Four 30-card mono-allegiance starter decks.
- **Awakening:** a main action paid with normal energy. Keeps instance, slot, damage, exhaustion, relic, marks and keywords; no heal, no skipped stage; progress restarts each stage and is lost when the champion leaves. Progress is counted from typed events, once per combat, Technique or distinct card, and only if the champion survives that group.
- **Fusion:** highest form, own familiar in play, 2 normal energy, once per champion per duel. The familiar leaves the board and its slot is held; its relic is discarded. The Overdrive ends after the next round: the champion reverts keeping damage (and falls if that is lethal), the familiar returns Exhausted. If the champion falls or leaves while fused, the familiar is discarded once, with no death effect.
- **Marks and prevention:** Ash Brand (cap 3, +1 damage per damage instance while present, some Techniques consume the stacks); Star Trace (cap 3, consumed or exploited, 1 fades each round end); Oath Mark (cap 2, -1 attack per stack, 1 fades each round end); Guard N (prevents the next N damage until the round ends). Marks only ever go on the opposing side.
- **Techniques that grow:** a base effect plus an added effect once your champion of that hero has reached the stated stage. Every form has at least one.
- **Presentation:** each form uses its own sheet and strike clip with that form's effect art; awakening dims the table, whites out the old shape and plays the form's Transform clip under its sigil; fusion spirals the familiar into the champion and raises the Overdrive beast behind it; reversion and re-forming are shown. Familiars are animated from the existing familiar sheets. Selected Techniques have their own spectacle, and Silver Echo shows a silver afterimage labelled with its Guard.
- Rules version 2, content `b45.1`. A B44 duel record cannot be replayed; saves carry over.

## Art and provenance

- 96 images exist: every one of the 80 cards, the 13 champion states, the arena, the card back and the title art. Nothing shows "art pending".
- Made with the Codex ImageGen bridge (`scripts/gen-image.py`); each image's prompt, reference images, model and time are in `art/legends/source/PROVENANCE.md`. Hero images were referenced from the shipped portraits and idle sprites of the same form; familiars and creatures from their sprites.
- Checked on contact sheets for likeness, cropping and lettering. Five were regenerated: Rift Spark, Mending Draught, Null Seal and Fold Back had gained invented characters, and Rift Execution showed a bound human captive.
- Scripts: `art/legends/run_b44.py` and `run_b45.py` (generate only what is missing), then `process_b44.py`.

## Tuning changes and rule readings to confirm

- **Ren's last awakening needs 2 defeated enemies, not the proposed 3.** With 3, Ren never reached the top form in computer duels.
- "Defeat enemies Ren damaged" counts them however they are defeated, if Ren or a Ren Technique damaged them after the stage began and Ren is still on the table.
- Vex counts prevention from any Barrier, Guard or Ward on Vex.
- Breach spill subtracts the blocker's Guard as well as its health.
- Starter decks were adjusted while testing: Fracture Storm moved from Kai to Vex; Ren gained Aether Ward and Shardplate.
- B44 readings still apply (Fracture cards fill the field slot, and so on).

## Balance (computer against itself, weak evidence)

240 seeded duels, every pairing in both seats:

| Deck | Won | Reached first awakening | Reached top form | Fused |
|---|---|---|---|---|
| Kai | 86 of 120 | 40 | 0 | 0 |
| Ren | 62 of 120 | 6 | 0 | 0 |
| Sora | 24 of 120 | 69 | 28 | 6 |
| Vex | 63 of 120 | 48 | 10 | 3 |

First player won 118 of 235 decided duels; mean length 17.7 rounds, above the contract's 8 to 14. **The decks are not balanced:** Kai is strong, Sora weak, and with the ordinary computer opponent Kai and Ren do not reach their top form, mostly because the champion is defeated first (one copy per deck). A player who plays for the awakening can: natural duels with no fixtures were found for all four heroes reaching the top form and fusing (Kai seed 4657 against Ren, Ren 3209 against Sora, Sora 102 against Vex, Vex 152 against Ren; they are pinned in `duel.test.ts` with that test player). Repeat the table with `LG_BALANCE=20 npx vitest run src/tests/legends/duel`.

## Verification

- `tsc` clean; production build succeeded.
- Legends unit tests: all nine awakenings with preservation checks, all four fusions on a full board, slot reservation, relic handling, forced removal, lethal reversion, resummon limit, private views, replay, marks and progress counters, 80-card and four-deck checks, sprite and effect files.
- Full unit suite once: 1172 passed, 4 skipped, 4 older tests (Rush audio and clips, Tactics art coverage) timed out under full load and passed when run alone.
- Browser (headless Chrome, dev server): for each hero, a showcase duel played with on-screen controls from summon through every awakening, fusion and the familiar's return; Legends, Tactics-flow and title tests, 22 of 22, run again after the art went in; 960x540 and 640x360 checks.
- `npm run desktop:smoke` passes Rush, Tactics and Legends.

Evidence (gitignored): `test-results/legends/b45/`, including `kai-duel.webm`, `ren-duel.webm`, `sora-duel.webm`, `vex-duel.webm` (recorded, not reviewed).

## Not verified

- Nobody has watched the motion live; it was judged from captured frames.
- No sound has been heard; awakening and fusion reuse the synthesized cues.
- No physical controller, no real-GPU frame rate, no browser other than headless Chromium.
- No person has played a duel.

## Known gaps

- Overdrive beasts are large and overlap neighbouring slots and the far row.
- The computer opponent is simple: it awakens and fuses as soon as it can, but does not plan around protecting its champion.
- A duel in progress is not saved. The main title's Legends button reuses the quest-scroll emblem.
- Original images stay local in `art/legends/source/` (ignored by git); back them up to keep them.
- Commercial licensing of generated art is **not** cleared (see `LICENSE-NOTICES.md`).

## Owner acceptance checklist

1. Run a showcase duel with each hero at normal speed, with sound: do the transformations and the fusion read as real evolutions?
2. Play one ordinary duel and try to earn an awakening: are the conditions clear on the tracker?
3. Check the new card illustrations for likeness, cropping and stray lettering.
4. Say whether Kai and Ren's conditions or champion durability should be eased.
5. Try the desktop build and a controller.

Do not start B46 until this batch is accepted.

## Added cards (48)

### Kai (8 added)

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Solar Wyrmling (`kai_beast`) | familiar | 3 | 2/3 | When this attacks, your champion gains +2 attack this round. Fuses with Stillfire Apex Kai. |
| Surge Step (`kai_step`) | reactive technique | 1 |  | Give an ally +1 attack and Guard 1 this round. **From stage 1:** draw 1 card. |
| Nova Bloom (`kai_bloom`) | deliberate technique | 3 |  | Deal 1 damage to every enemy unit. **From stage 1:** your champion gains +2 attack this round. |
| Solar Vortex (`kai_vortex`) | deliberate technique | 3 |  | Deal 2 damage to up to 2 enemy units. **From stage 2:** deal 1 more damage to each. |
| Dragonfang Rush (`kai_fang`) | deliberate technique | 3 |  | Signature. Deal 3 damage to an enemy unit. **From stage 2:** the dragon also deals 2 damage to the weakest enemy unit. |
| Cometbreaker Cannon (`kai_cannon`) | deliberate technique | 5 |  | Signature. Deal 5 damage to an enemy unit. **From stage 3:** deal 2 damage to the enemy Core. |
| Silver Echo (`kai_echo`) | reactive technique | 2 |  | A silver afterimage protects an ally: Guard 3 this round. **From stage 3:** it also gains Barrier. |
| Silver Rift (`kai_rift`) | reactive technique | 3 |  | Signature. Deal 3 damage to an attacking or blocking enemy unit. **From stage 3:** your champion gains Barrier. |

### Ren (8 added)

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Ember Kit (`ren_beast`) | familiar | 2 | 2/2 | When this attacks, deal 1 damage to the weakest enemy unit. Fuses with Ashen Eclipse Ren. |
| Hammer Chain (`ren_chain`) | deliberate technique | 2 |  | Deal 1 damage to up to 2 enemy units and brand them. **From stage 1:** your champion gains +1 attack this round. |
| Infernal Cyclone (`ren_cyclone`) | deliberate technique | 3 |  | Deal 1 damage to every enemy unit. **From stage 1:** brand every enemy unit. |
| Scarlet Rampage (`ren_rampage`) | deliberate technique | 2 |  | Give an ally +3 attack and Breach this round. **From stage 1:** heal 2 damage from your champion. |
| Eclipse Maul (`ren_maul`) | deliberate technique | 3 |  | Deal 3 damage to an enemy unit, and 2 more if it is branded. **From stage 2:** deal 1 damage to the enemy Core. |
| Ninefold Rupture (`ren_rupture`) | deliberate technique | 4 |  | Consume every Ash Brand on enemy units: each stack deals 2 damage. **From stage 2:** then brand every enemy unit. |
| Ashen Cataclysm (`ren_cataclysm`) | deliberate technique | 6 |  | Deal 3 damage to every enemy unit. **From stage 2:** deal 2 damage to the enemy Core. |
| Bloodstar Impact (`ren_impact`) | reactive technique | 2 |  | Give an ally +2 attack this round. Deal 1 damage to an enemy unit and brand it. **From stage 1:** draw 1 card. |

### Sora (16 added)

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Sora, Starlit Marksman (`sora_champion`) | champion | 3 | 2/5 | Summon: put 1 Star Trace on an enemy unit. |
| Dawn Fledgling (`sora_beast`) | familiar | 2 | 1/3 | At the end of each round, heal 1 damage from your champion. Fuses with Eventide Seraph Sora. |
| Phase Harrier (`sora_harrier`) | unit | 3 | 3/3 | Summon: put 2 Star Trace on an enemy unit. |
| Choir Voice (`sora_voice`) | unit | 2 | 1/3 | When this attacks, put 1 Star Trace on the strongest enemy unit. |
| Azure Volley (`sora_volley`) | deliberate technique | 2 |  | Deal 1 damage to up to 3 enemy units. **From stage 1:** put 1 Star Trace on each. |
| Celestial Lance (`sora_lance`) | deliberate technique | 3 |  | Consume the Star Trace on an enemy unit for 1 damage each, then deal 3 damage to it. |
| Zero Horizon (`sora_horizon`) | deliberate technique | 5 |  | Consume every Star Trace on enemy units for 2 damage each, then deal 1 damage to every enemy unit. **From stage 2:** heal 2 damage from each of your units. |
| Azure Prison (`sora_prison`) | deliberate technique | 2 |  | Exhaust an enemy unit and put 1 Star Trace on it. **From stage 1:** it also takes 1 damage. |
| Heaven’s Spear (`sora_spear`) | deliberate technique | 4 |  | Deal 3 damage to an enemy unit, and 3 more if it carries Star Trace. **From stage 2:** your champion gains +2 health this round. |
| Celestial Collapse (`sora_collapse`) | deliberate technique | 4 |  | Put 1 Star Trace on every enemy unit and deal 1 damage to each. **From stage 1:** draw 1 card. |
| Constellation Pierce (`sora_pierce`) | reactive technique | 2 |  | Give an ally +1 health this round. Deal 2 damage to an attacking or blocking enemy unit. **From stage 1:** put 1 Star Trace on that enemy. |
| Seraph’s Descent (`sora_descent`) | reactive technique | 1 |  | Give an ally +1 attack and Guard 2 this round. **From stage 2:** heal 3 damage from it. |
| Eventide Judgment (`sora_judgment`) | deliberate technique | 6 |  | Deal 2 damage to every enemy unit, and 2 more to those carrying Star Trace. **From stage 2:** heal 2 damage from each of your units. |
| Astral Rebirth (`sora_rebirth`) | reactive technique | 3 |  | Heal 9 damage from an ally and give it +2 health this round. **From stage 2:** it also gains Ward. |
| Star Compass (`sora_compass`) | relic | 2 |  | The wearer has +1 attack. When it strikes a unit, put 1 Star Trace on it. |
| Eventide Observatory (`sora_observatory`) | fracture | 3 |  | At the start of each round, put 1 Star Trace on the strongest enemy unit. |

### Vex (16 added)

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Vex, Exiled Blade (`vex_champion`) | champion | 3 | 3/4 | Summon: Vex gains Barrier. |
| Abyssal Warden (`vex_beast`) | familiar | 3 | 1/5 | Summon: give another ally Barrier. When this strikes a unit, put 1 Oath Mark on it. Fuses with Voidheart Exile Vex. |
| Singularity Husk (`vex_husk`) | unit | 3 | 3/4 | When this strikes a unit, put 1 Oath Mark on it. |
| Void Anchor (`vex_anchor`) | unit | 2 | 1/4 | At the start of each round, this gains Guard 1. |
| Parry Halo (`vex_halo`) | reactive technique | 1 |  | Give an ally Guard 2 this round. **From stage 1:** your champion gains Guard 1. |
| Rift Reversal (`vex_reversal`) | reactive technique | 2 |  | Deal 2 damage to an attacking or blocking enemy unit and put 1 Oath Mark on it. **From stage 2:** your champion gains Barrier. |
| Mirror Guard (`vex_mirror`) | reactive technique | 2 |  | Give an ally Barrier and Ward this round. **From stage 1:** draw 1 card. |
| Rift Execution (`vex_execution`) | deliberate technique | 3 |  | Consume the Oath Marks on a marked enemy unit: each stack deals 3 damage. **From stage 2:** deal 1 damage to the enemy Core. |
| Oath of Ruin (`vex_ruin`) | deliberate technique | 3 |  | Put 2 Oath Marks on an enemy unit and deal 1 damage to it. **From stage 1:** put 1 Oath Mark on every enemy unit. |
| Abyssal Fang (`vex_fang`) | reactive technique | 3 |  | Deal 3 damage to an attacking or blocking enemy unit. **From stage 2:** heal 2 damage from your champion. |
| Phantom Legion (`vex_legion`) | reactive technique | 3 |  | Give every ally Guard 1 this round. **From stage 1:** your champion gains +2 attack this round. |
| Dimensional Severance (`vex_severance`) | deliberate technique | 4 |  | Return an enemy unit to its owner’s hand. **From stage 2:** draw 1 card. |
| Domain of the Exile (`vex_domain`) | reactive technique | 4 |  | Counter an enemy Technique waiting to resolve. Your champion gains Guard 2 this round. **From stage 2:** draw 1 card. |
| Event Horizon (`vex_horizon`) | deliberate technique | 6 |  | Deal 2 damage to every enemy unit and put 1 Oath Mark on each. **From stage 2:** your champion gains Barrier. |
| Oathbound Edge (`vex_edge`) | relic | 2 |  | The wearer has +1 attack, and gains Guard 1 now and at the start of each round. |
| Exile’s Threshold (`vex_threshold`) | fracture | 3 |  | At the start of each round, your champion gains Guard 2. |

### B44 cards that now grow with a form

| Card | Stage | Added effect |
|---|---|---|
| Comet Fists | 1 | Flarebound: it also gains +1 health this round. |
| Crimson Break | 1 | Crimson Ascendant: brand it. |

## Champion chains

| State | Awaken / fuse cost | Stats | Passive | Conditions for the next stage (counted after entering) |
|---|---|---|---|---|
| Kai, Kinetic Vanguard (`kai_champion`) | 3 | 3/4 | Momentum: when you play a Technique, Kai gains +1 attack this round (up to 2 times). | 2 × Deal damage with Kai’s strikes or Kai Techniques, on separate occasions |
| Flarebound Kai (`kai_f1`) | 1 | 4/5 | Momentum: +1 attack for each Technique you play (up to 2 each round). Your 2nd Technique each round gives 1 reserve energy. | 2 × Resolve different Kai Techniques on enemies; 1 × One of them deals damage |
| Cometheart Kai (`kai_f2`) | 2 | 5/7 | Momentum. Comet Chain: 1 time each round, when your Technique damages an enemy unit, deal 1 damage to the enemy Core. | 2 × Survive combats where Kai strikes or is struck; 1 × Deal damage with a signature Kai Technique |
| Stillfire Apex Kai (`kai_f3`) | 3 | 7/9 | Momentum. Stillness: Kai gains Barrier at the start of each round. | highest form |
| Solar Overdrive Kai (`kai_od`) | 2 | 9/11 | On fusion: deal 2 damage to every enemy unit. Momentum, and Breach while fused. |  |
| Ren, Crimson Fighter (`ren_champion`) | 3 | 4/3 | When Ren strikes a unit, brand it with Ash. | 2 × Ren’s strike deals damage in separate combats |
| Crimson Ascendant Ren (`ren_f1`) | 1 | 5/5 | When Ren strikes a unit, brand it with Ash and heal 1 damage from Ren. | 2 × Defeat enemy units that Ren or Ren Techniques damaged |
| Ashen Eclipse Ren (`ren_f2`) | 3 | 7/8 | When Ren strikes a unit, brand it. 1 time each round, when a branded enemy unit is defeated, deal 1 damage to the enemy Core. | highest form |
| Eclipse Overdrive Ren (`ren_od`) | 2 | 9/10 | On fusion: brand every enemy unit. When Ren strikes a unit, brand it and heal 2 damage from Ren. |  |
| Sora, Starlit Marksman (`sora_champion`) | 3 | 2/5 | Summon: put 1 Star Trace on an enemy unit. | 2 × Resolve Sora Techniques that affect units |
| Azure Sovereign Sora (`sora_f1`) | 1 | 3/6 | 1 time each round, when your Technique affects an enemy unit, put 1 Star Trace on it. | 3 × Resolve different Sora Techniques; 1 × One of them touches an ally; 1 × One of them touches an enemy |
| Eventide Seraph Sora (`sora_f2`) | 3 | 5/9 | Alternation: 1 time each round, once your Techniques have touched both an ally and an enemy that round, draw 1 card. | highest form |
| Eventide Overdrive Sora (`sora_od`) | 2 | 7/11 | On fusion: heal 3 damage from each of your units and put 1 Star Trace on every enemy unit. Keeps Alternation: draw 1 card. |  |
| Vex, Exiled Blade (`vex_champion`) | 3 | 3/4 | Summon: Vex gains Barrier. | 2 × Prevent damage to Vex with Barrier, Guard or Ward, on separate occasions |
| Riftbound Vex (`vex_f1`) | 1 | 4/6 | When Vex strikes a unit, put 1 Oath Mark on it. | 2 × Resolve Vex Reactive Techniques that take effect; 2 × Vex survives separate hostile hits, taken or prevented |
| Voidheart Exile Vex (`vex_f2`) | 3 | 6/9 | When Vex strikes a unit, put 1 Oath Mark on it. 1 time each round, when your Reactive Technique takes effect, Vex gains Guard 2 and the enemy Core takes 1 damage. | highest form |
| Void Overdrive Vex (`vex_od`) | 2 | 8/11 | On fusion: every ally gains Barrier this round. Vex gains Guard 2 at the start of each round, and strikes leave 1 Oath Mark. |  |

Forms and Overdrive states: 13 (not deck cards).

## Starter lists (30 each)

- **Kindled Vanguard:** 1 Kai, Kinetic Vanguard, 1 Solar Wyrmling, 2 Sky Lancer Scout, 2 Citadel Bulwark, 2 Comet Fists, 2 Fracture Lance, 2 Flare Guard, 1 Surge Step, 1 Nova Bloom, 1 Solar Vortex, 2 Dragonfang Rush, 1 Cometbreaker Cannon, 1 Silver Echo, 1 Silver Rift, 1 Relay Gauntlet, 1 Kindled Circuit, 2 Shardwalker, 2 Aegis Shardbearer, 2 Halo Scribe, 2 Mending Draught.
- **Ashen Onslaught:** 1 Ren, Crimson Fighter, 1 Ember Kit, 2 Furnace Hammer, 2 Ember Stalker, 2 Crimson Break, 2 Meteor Rush, 2 Bloodstar Finisher, 1 Hammer Chain, 1 Infernal Cyclone, 1 Scarlet Rampage, 1 Eclipse Maul, 1 Ninefold Rupture, 1 Ashen Cataclysm, 2 Bloodstar Impact, 1 Ashen Knuckles, 1 Scorched Ring, 1 Shard Channeler, 1 Rift Spark, 1 Rift Mimic, 1 Starglass Lens, 1 Fold Back, 2 Aether Ward, 1 Shardplate.
- **Starlit Precision:** 1 Sora, Starlit Marksman, 1 Dawn Fledgling, 2 Phase Harrier, 2 Choir Voice, 2 Azure Volley, 2 Celestial Lance, 1 Zero Horizon, 2 Azure Prison, 1 Heaven’s Spear, 1 Celestial Collapse, 2 Constellation Pierce, 2 Seraph’s Descent, 1 Eventide Judgment, 1 Astral Rebirth, 1 Star Compass, 1 Eventide Observatory, 1 Rift Cantor, 2 Halo Scribe, 2 Null Seal, 1 Archive Insight, 1 Aether Ward.
- **Exile’s Oath:** 1 Vex, Exiled Blade, 1 Abyssal Warden, 2 Singularity Husk, 2 Void Anchor, 2 Parry Halo, 2 Rift Reversal, 2 Mirror Guard, 2 Rift Execution, 1 Oath of Ruin, 2 Abyssal Fang, 1 Phantom Legion, 1 Dimensional Severance, 1 Domain of the Exile, 1 Event Horizon, 1 Oathbound Edge, 1 Exile’s Threshold, 2 Aegis Shardbearer, 2 Aether Ward, 1 Fracture Storm, 1 Shardplate, 1 Sanctuary Ring.
