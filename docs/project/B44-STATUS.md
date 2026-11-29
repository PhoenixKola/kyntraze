# B44 status: Fracture Legends duel foundation

First Legends batch: a playable one-against-the-computer card duel with holographic battlefield. The code and automated checks pass and the art is now complete; live motion and sound are still unjudged. This page records B44 as it was built; the current game is described in [B45-STATUS.md](B45-STATUS.md).

## Art

All 35 B44 images exist. The first 15 were made with the batch; the other 20 on 2026-11-29 after the image tool's limit reset. Four of those (Rift Spark, Mending Draught, Null Seal, Fold Back) were regenerated because they had gained invented characters.

## Playable path

Main title → **FRACTURE LEGENDS** → **DUEL** → pick a deck → keep or replace the opening hand → play to victory, defeat or draw → Duel again, Change deck or Legends title. Rules and Options are on the Legends title and in the duel menu. The opponent takes the other deck. `?seed=N` fixes the shuffle.

## What was built

- **Rules (`src/legends/core`)**: pure and deterministic. Seeded shuffle and hidden mulligan, draw and burn, energy and reserve, attack token and priority, main and window passes, five slots plus field, relics, attacks and blocks, Reactive stack (newest first, six at most), Barrier, Ward, Breach, Ash Brand, target re-checking and fizzles, simultaneous strikes, deck-out, round 30, concede, a 64-trigger limit, private per-player views, event redaction and replay. A rejected action changes nothing.
- **Opponent (`src/legends/ai`)**: sees only its own view; tries its legal actions on a board where hidden cards are anonymous. Deterministic and simple.
- **Battlefield**: HTML cards lying in perspective, one transparent Phaser layer of holograms above them, HTML controls and numbers on top. Real Kai and Ren sheets (east and west) and ten existing foe sheets, with pedestal, light cone, edge light, scan band, rising summon, approach / strike / impact / return, ranged bolts and beams, barrier / ward / brand marks, deaths, Core hits.
- **Interface**: opening hand, hand fan, slot and target choice with confirm and cancel, attack and block selection, predicted damage and lethal warnings, stack list, inspector with keyword text, opponent card reveal, event log, skip, Normal / Fast / Instant speed, reduced effects, pass-when-forced option, three viewport sizes, keyboard play.
- **Save**: `kyntraze-legends-v1` (settings, deck choice, win record, backup copy). `?unlock=all` uses `kyntraze-legends-v1-unlockall`; B44 locks nothing, so all cards are open either way. A duel in progress is not saved.
- Awakening and fusion are not in the game and are not advertised.

## Card set (32)

**Kai**

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Kai, Kinetic Vanguard (`kai_champion`) | champion | 3 | 3/4 | Momentum: when you play a Technique, Kai gains +1 attack this round (up to 2 times). |
| Sky Lancer Scout (`kai_lancer`) | unit | 2 | 2/2 | When this strikes the enemy Core, draw 1 card. |
| Citadel Bulwark (`kai_bulwark`) | unit | 4 | 3/6 | Summon: give another ally Barrier. |
| Comet Fists (`kai_comet`) | deliberate technique | 2 | | Give an ally +2 attack and Breach this round. |
| Fracture Lance (`kai_lance`) | deliberate technique | 3 | | Deal 3 damage to an enemy unit. If that defeats it, deal 1 damage to the enemy Core. |
| Flare Guard (`kai_guard`) | reactive technique | 1 | | Give an ally Barrier this round. |
| Relay Gauntlet (`kai_gauntlet`) | relic | 2 | | The wearer has +1 attack and +1 health. When it strikes, gain 1 reserve energy. |
| Kindled Circuit (`kai_circuit`) | fracture | 2 | | Your first Technique each round costs 1 less. |

**Ren**

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Ren, Crimson Fighter (`ren_champion`) | champion | 3 | 4/3 | When Ren strikes a unit, brand it with Ash. |
| Furnace Hammer (`ren_hammer`) | unit | 4 | 5/4 | Breach. |
| Ember Stalker (`ren_stalker`) | unit | 2 | 3/2 | Summon: brand an enemy unit. |
| Crimson Break (`ren_break`) | reactive technique | 2 | | Deal 2 damage to an enemy unit that is attacking or blocking. |
| Meteor Rush (`ren_meteor`) | deliberate technique | 3 | | An ally deals damage equal to its attack to an enemy unit. |
| Bloodstar Finisher (`ren_finisher`) | deliberate technique | 3 | | Defeat a damaged or branded enemy unit with 4 or less health. |
| Ashen Knuckles (`ren_knuckles`) | relic | 2 | | The wearer has +3 attack. When it is defeated, deal 1 damage to the enemy Core. |
| Scorched Ring (`ren_ring`) | fracture | 3 | | Your attacking units have +1 attack. |

**Neutral**

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Shardwalker (`n_walker`) | unit | 1 | 1/2 | When this attacks, it gains +1 attack this round. |
| Shard Channeler (`n_channeler`) | unit | 2 | 2/2 | Summon: deal 1 damage to an enemy unit. |
| Aegis Shardbearer (`n_aegis`) | unit | 3 | 2/4 | Barrier. |
| Rift Cantor (`n_cantor`) | unit | 3 | 2/3 | Your other units have +1 health. |
| Halo Scribe (`n_scribe`) | unit | 3 | 2/3 | Summon: draw 1 card. |
| Rift Mimic (`n_mimic`) | unit | 5 | 4/5 | Summon: raise its attack to match the strongest enemy unit. |
| Rift Spark (`n_spark`) | deliberate technique | 1 | | Deal 1 damage to up to 2 enemy units. |
| Mending Draught (`n_mend`) | reactive technique | 1 | | Heal 3 damage from an ally. |
| Aether Ward (`n_ward`) | reactive technique | 1 | | Give an ally Ward and +1 health this round. |
| Null Seal (`n_null`) | reactive technique | 3 | | Counter an enemy Technique waiting to resolve. |
| Fold Back (`n_recall`) | deliberate technique | 2 | | Return a unit to its owner's hand. |
| Archive Insight (`n_insight`) | deliberate technique | 2 | | Draw 2 cards. |
| Shardplate (`n_plate`) | relic | 2 | | The wearer has +3 health. |
| Starglass Lens (`n_lens`) | relic | 3 | | The wearer has +1 attack, and gains Ward now and at the start of each round. |
| Sanctuary Ring (`n_sanctuary`) | fracture | 3 | | At the end of each round, heal 1 damage from each of your units. |
| Fracture Storm (`n_storm`) | fracture | 3 | | At the start of each round, deal 1 damage to every unit. |

## Starter lists (30 each)

- **Kindled Vanguard:** 1 Kai; 2 each Sky Lancer Scout, Citadel Bulwark, Comet Fists, Fracture Lance, Flare Guard, Relay Gauntlet, Kindled Circuit, Shardwalker, Aegis Shardbearer, Halo Scribe, Mending Draught; 1 each Rift Cantor, Rift Mimic, Aether Ward, Archive Insight, Shardplate, Sanctuary Ring, Fracture Storm.
- **Ashen Onslaught:** 1 Ren; 2 each Furnace Hammer, Ember Stalker, Crimson Break, Meteor Rush, Bloodstar Finisher, Ashen Knuckles, Scorched Ring, Shardwalker, Shard Channeler, Rift Spark, Null Seal, Fold Back; 1 each Aegis Shardbearer, Halo Scribe, Rift Mimic, Mending Draught, Starglass Lens.

## Rule readings to confirm

- **Fracture cards fill the one field slot** (the contract names both but does not tie them together).
- A strike's "when it strikes" effect still happens if the striker is defeated in the same exchange.
- Automatic triggers resolve one at a time, so the first lethal one ends the duel.
- Reactive Techniques cannot be played as a main action.

## Balance (computer against itself)

After adjusting two decks and the Ren stats, 60 seeded duels with swapped seats gave Kai 34, Ren 26, no draws, first player 34 of 60, about 15 rounds. The contract's target is 8 to 14 rounds. This is a weak measure from a simple opponent, not evidence of balance. Repeat with `LG_BALANCE=60`.

## Verification

- `tsc` clean; production build succeeded.
- Full unit suite run once: 1151 passed, 4 skipped, 1 failed by timing out under load (`b22-vex-modes`, Rush); it passed when run again with the Legends tests. Legends adds rules, hidden information, replay, malformed-action, save and asset tests.
- Browser (headless Chrome, dev server): `legends.spec.ts` (keyboard duel, a response that prevents a lethal attack, 960 and 640 screens, unlock-all), `tactics-flow.spec.ts` and `title-layout.spec.ts` all pass (17 of 17).
- A scripted player using only on-screen controls finished a whole duel (defeat, round 18), then rematch, leave and return to the main title, with no errors and no leftover canvas.
- Full five-against-five board at 1920x1080, 960x540 and 640x360: no hand card, unit or button was covered at its centre or off screen. It was built through a test hook.
- `npm run desktop:smoke` passes Rush, Tactics and a new Legends launch.
- Frame rate in headless software rendering with ten holograms: 35 to 44 per second. A glow filter first used here made it crawl and was replaced by a cheaper edge light.

Evidence (gitignored): `test-results/legends/` (stills, motion frames, `video/`).

## Not verified

- Nobody has watched the motion live; it was judged from captured frames. The video was recorded but not reviewed.
- No sound has been heard.
- No physical controller.
- No real-GPU frame rate; no browser other than headless Chromium.
- No person has played a duel.

## Known gaps

- Large foe holograms still overlap their neighbours a little in a full row.
- Duel sounds are synthesized cues; no new music.
- The main title's Legends button reuses the quest-scroll emblem.
- Original images stay local in `art/legends/source/` (ignored by git). Prompts, scripts and provenance are committed; back the originals up if you want to keep them.
- Commercial licensing of generated art is **not** cleared (see `LICENSE-NOTICES.md`).

## Owner acceptance checklist

1. Play one duel with each deck at normal speed, with sound.
2. Is it clear whose turn it is, what a card will do and what an attack will cost?
3. Do the holograms feel like projections of living characters, standing above their cards?
4. Block, answer an attack, and counter a Technique.
5. Try the desktop build and a controller.
6. Check each card for cropping and stray lettering.

B45 was started at the owner’s request.
