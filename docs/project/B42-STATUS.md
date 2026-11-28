# B42 — Fracture Tactics: progression, equipment, team techniques and balance

Prompt: `prompts/b42-fracture-tactics-progression-and-party-synergy.md`. Status: **built and checked on unit tests, seeded simulations and a headless browser; not committed.** Owner review is the gate for B43.

Fracture Rush combat, currency, unlocks, records, saves and co-op combos are unchanged.

## What is playable
The Tactics screen now has four tabs.
- **Contracts:** 21 contracts in order. Only these change the profile.
- **Party:** level and stats per hero, three equipment slots with a before / after comparison, and the path to every form and Ultimate.
- **Camp:** rest, buy supplies and equipment, sell spares.
- **Practice:** the B41 realm screen. Level 1, every form and art open, no rewards, no profile changes.

A won contract shows experience filling, level ups, loot and anything newly awakened.

## Content
| | Count |
|---|---|
| Contracts | 21 (4 patrol, 4 elite, 4 warband, 9 boss) |
| Equipment | 18: weapon focus, armour, talisman, 6 each; 9 common, 6 rare, 3 relic; 11 perks |
| Supplies | 3: Mending Draught, Ether Vial, Phoenix Ember (carry 5 of each) |
| Materials | 4, one per realm, spent on relics |
| Milestones | 11 named (`ms_*`) |
| Ultimates | 4, one per hero |
| Team techniques | 6 pairs (names after Rush's `pairs.ts`) and 2 trios |
| Difficulties | Story, Normal, Challenging (foe HP, attack, speed only; timing windows and rewards unchanged) |

## Rules as built
- Level cap 20, cumulative XP `50*(L-1)*L`. Per level: HP +5%, ATK and POW +4%, DEF +3%, SPD +1% of base, rounded once.
- Fixed XP per contract. Each hero who fought gets all of it, a fallen one 50%, reserves 60%.
- Equipment percentages are capped (HP 40%, ATK / POW 35%, DEF 40%, SPD 12%, crit 15 points); a perk never stacks; one instance is worn by one hero; no changes in battle; gear changes do not heal.
- Wounds and knock-outs carry between contracts. Rest at camp is free and restores everyone. A lost battle leaves the party as it was, but supplies used are gone.
- Rewards are claimed once per battle (receipt of contract and seed). The seed stays the same until the contract is won, so retrying cannot reroll. A repeat clear pays 35% XP and shards, one material and no item.
- **Ultimate:** gauge 0 to 100, +12 per damaging own action, +8 per hostile action that hurts, nothing from itself or from links. Costs the whole gauge. Usable in any form once learned.
- **Link:** shared gauge 0 to 100 for parties of two or three. +15 when a different hero strikes next, +10 once per action for a weakness hit, +10 for a perfect defence. A technique spends the gauge and the acting hero's turn; each partner's next turn moves to at least one normal delay away. No meter, assist or echo comes from it.
- Supplies are an action (delay 0.8) and are saved as spent at the next safe point.

## Progression route
| # | Contract | Level | XP | Shards | Materials | First clear |
|---|---|---|---|---|---|---|
| 1 | Hollow Patrol | 1 | 100 | 70 | 1 Gloam Core | Apprentice Wraps, 1 draught |
| 2 | Shield Line | 2 | 150 | 110 | 2 Gloam Core | Shardplate |
| 3 | Hymn in the Dark | 2 | 160 | 110 | 2 Gloam Core | Drive Band, 1 vial |
| 4 | The Fracture Warden | 3 | 320 | 240 | 3 Gloam Core | Warden's Mantle, 1 ember |
| 5 | Cinder Raiders | 4 | 110 | 90 | 1 Ashen Ember | 2 draughts |
| 6 | The Hammer Gate | 4 | 170 | 130 | 2 Ashen Ember | Ember Knuckles |
| 7 | Furnace Warband | 5 | 180 | 130 | 2 Ashen Ember | Windrunner Coat |
| 8 | The Null Seraph | 5 | 380 | 280 | 3 Ashen Ember | Breaker Gauntlet, 1 ember |
| 9 | The Oathkeeper | 6 | 420 | 300 | 3 Gloam Core | Oathforged Claw |
| 10 | Citadel Watch | 6 | 120 | 100 | 1 Aether Feather | 2 vials |
| 11 | The Bastion | 7 | 200 | 150 | 2 Aether Feather | Starglass Lens |
| 12 | Skyfall Hunt | 7 | 210 | 150 | 2 Aether Feather | Bondknot |
| 13 | The Crownless Castellan | 7 | 470 | 320 | 3 Aether Feather | Kinship Bell, 1 ember |
| 14 | The Mirror Tyrant | 8 | 500 | 340 | 3 Ashen Ember | Prism Edge |
| 15 | The Hollow Choir | 8 | 530 | 360 | 3 Aether Feather | Phoenix Raiment |
| 16 | Reflections | 9 | 120 | 110 | 1 Paradox Glass | 2 draughts |
| 17 | The Weight of It | 9 | 220 | 170 | 2 Paradox Glass | Keen Pendant |
| 18 | Folded Host | 9 | 240 | 170 | 2 Paradox Glass | 1 ember |
| 19 | The Paradox Regent | 10 | 560 | 380 | 3 Paradox Glass | Null Aegis |
| 20 | The Chronophage | 10 | 600 | 400 | 3 Paradox Glass | Chrono Sigil |
| 21 | Sovereign of the Void | 11 | 600 | 600 | 3 Paradox Glass | 2 embers |

"Level" is derived from the XP the route itself pays, so no repeat is needed to reach it.

## Awakenings
| Milestone | Requirement | Opens |
|---|---|---|
| `ms_training` | clear Hollow Patrol | Flarebound |
| `ms_vex_oath1` | clear Hymn in the Dark with Vex | Riftbound |
| `ms_warden` | defeat the Warden | Cometheart, Crimson Ascendant, Azure Sovereign, rare stock |
| `ms_seraph` | defeat the Null Seraph | Stillfire Apex, relic stock |
| `ms_vex_oath2` | defeat the Oathkeeper with Vex | Voidheart Exile |
| `ms_ren_trial` | defeat the Castellan with Ren | Ashen Eclipse |
| `ms_sora_trial` | silence the Hollow Choir with Sora | Eventide Seraph |
| `ms_<hero>_mastery` | defeat three different bosses with that hero | that hero's Ultimate |

These are Tactics progression only; B43's story is meant to grant them as it goes. Contract names from `chronicles.ts` were reused for three milestones; no new lore was written.

## Balance
Harness: `TX_BALANCE=1 npx vitest run src/tests/tactics/balance.report` (`TX_DIFFICULTY`, `TX_SEEDS`). It rebuilds each party's profile along the route (gear from first clears plus common shop pieces), then plays every contract with all 4 solo, 6 pair and 4 trio parties under four policies: attack only; techniques and forms; plus supplies and Ultimate; plus links. Output: `test-results/tx/balance-contracts-<difficulty>.txt` with win rate, decisions per hero, damage per action, healing, form and Overdrive uptime, link, Ultimate and item use, and knock-outs. Bots answer every prompt with the automatic ×0.7 defence. Ten seeds per cell.

**Changes made from it (central data only; no formula changed):**
| Change | Before | After |
|---|---|---|
| Party fights in normal and warband encounters, decisions per hero | 1.3 to 3.5 | 2.8 to 6.5 |
| Field multipliers [HP, attack, speed] for 1 / 2 / 3 heroes | one table, HP ×1 / 1.2 / 1.65 | per tier: normal 1.2 / 2.3 / 3.3, elite 1 / 1.6 / 2.4, warband 1.15 / 2.1 / 2.9, with attack and speed raised for parties |
| Solo HP: Oathkeeper, Seraph, Castellan, Warden | 1.0, 1.1, 1.1, 1.15 | 0.8, 0.9, 0.85, 1.05 |
| Contract bosses | same as practice | attack ×1.14 |

These field and boss changes also change the **practice** encounters from B41.

**Normal difficulty, win% for attack-only / full policy, and decisions per hero for solo / pair / trio:**
| Contracts | Attack only | Full policy | Decisions per hero |
|---|---|---|---|
| Normal fights | 95 to 100 | 100 | 2.8 to 5.8 (target 3 to 6) |
| Elite fights | 90 to 100 | 100 | 5.0 to 8.0 (target 5 to 8) |
| Warbands | 8 to 100 | 100 | 3.2 to 7.6 |
| Bosses | 0 to 88 | 100 | 8.3 to 18.2 (target 8 to 14) |

On **Story** every policy wins 95% or better, except attack-only against the Choir and the Regent. **Challenging** needs supplies: attack plus techniques alone drops to 0 to 20% on several bosses for parties, and the full policy wins 93% or better.

**Carry-over from B39 and B41:** at level 1 solo against the Warden without a form, the bot now wins 94 to 100% with every hero (B39: Kai 0%, Vex 100%); Vex is now the slowest rather than the strongest. Normal fights are no longer trivial in length, but bots still do not lose them on Normal. The Seraph and Mirror Tyrant soft spot for Sora + Vex no longer shows with progression.

**What the report says is still off:**
- On Normal the full policy never loses and almost never has a hero fall: Normal may be too safe for a good player.
- Solo early bosses and the Warden run long (up to 18 decisions).
- Never chosen by any policy: Charge, Surge Step, several Kai form techniques and signatures, both of Ren's area finishers, Sora's second-tier area technique and Vex's first area technique. Part of this is the bot (it takes the highest form and values speed buffs poorly); it is not shown that they are weak.
- Shards pile up late (about 3,800 unspent by the finale on a route with no repeats): the economy has little to sink them into.
- Healing, damage per action and uptime are recorded but were not tuned.

Scripted bots are not players. None of this shows the game is fun or fair.

## Saving
Version 2 of the same key (`kyntraze-tactics-v1`). A version 1 save keeps settings, party and records, and its suspended B41 battle resumes as practice (snapshot v3 is upgraded to v4). The profile is validated field by field. A reward, the cleared battle and the new profile are written together, with the existing backup generation and read-back check. Suspended contract battles remember what the bag held, so camp purchases made meanwhile are kept. Export / import was not built.

## Art and provenance
ImageGen: three equipment sheets, a supplies and materials sheet, a technique sheet, two hub backdrops and two effect textures (`art/tactics/run_b42.py`, prompts beside each file and in `PROVENANCE.md`; cut by `process_b42.py`). Everything else, including all hero, familiar and effect art used in the new sequences, is existing project material. Sounds are existing.

## Verification
- `tsc` clean, production build succeeded, full unit suite 1093 passed and 3 opt-in skipped. New `src/tests/tactics/progression.test.ts` covers XP boundaries, stats and caps, every shop and equipment action, supplies, awakenings along the whole route, once-only claims and seeds, all six pairs and two trios (cost, delay, no extra turn or meter), Ultimates, migration, repair and backup recovery.
- Browser (headless Chrome, dev server):
  - New `e2e/tactics-progression.spec.ts`, 7 of 7: a real contract loop (win, rewards, level, compare and equip, buy, rest, reload, awakened form, supply, link, leave, buy, resume, claim), all 4 Ultimates and 8 team techniques ending with every hero back in place, and the four tabs at three sizes with arrow-key focus. Wins are shortened by setting foes to 1 HP through the QA hook.
  - Battle, flow, feedback and choreography specs 12 of 12; roster specs 10 of 10; familiar, realm screen and Paradox adversary tests 6 of 6. The other three realm sweeps and the long keyboard boss battle were not rerun.
- Rush smoke (boot, menus, Nexus, heroes): 13 pass, the same 6 stale specs as B38 to B41 fail.

## Evidence (gitignored `test-results/tx/`)
`clips/b42/` (progression, arts-a, arts-b, arts-c, foes `.webm`, normal speed), `progression/`, `balance-contracts-*.txt`. The default Playwright config empties `test-results/` on every run, so copy anything you want to keep.

## Frame time (headless software GL, 1280x720; only differences mean anything; two runs)
| Scene | B41 average | B42 average |
|---|---|---|
| Patrol, area techniques | 37.4 ms | 46.1, 42.1 ms |
| Three heroes, four foes | 44.3 ms | 54.8, 54.8 ms |
| Rush control (unchanged code) | 30.7 ms | 36.6, 37.4 ms |

The machine was about 20% slower on the unchanged Rush control, and the Tactics scenes moved by about the same share. Display objects return to 65 at rest, as before.

## Not verified
Nobody has watched it live; motion was judged from stills. No sound has been heard. Gamepad is untested (the new menus rely on the app's existing controller navigation). Electron, the built app, co-op and online were not run. No real-GPU frame rate.

## Limits and not done
- No campaign, exploration or story (B43).
- Team techniques and Ultimates reuse existing poses and effects; no new character frames, cut-in art or sound.
- Pair setups follow the Rush identities in spirit; Rush's own triggers (timing windows, parry set-ups) are not reproduced: a full gauge is the only requirement.
- Party screens show portraits and idle sprites; there are no new character cards.
