# B41 — Fracture Tactics: opponents, bosses, familiars and Overdrive

Prompt: `prompts/b41-fracture-tactics-enemies-bosses-and-familiars.md`. Status: **built and checked on unit tests, seeded simulations and a headless browser; not committed.** It also finishes the two items B40 listed as not done (new character animation, own sequences for the remaining signatures). Owner review is the gate for B42.

Fracture Rush combat, saves and AI are unchanged. Hero rig folders gained an environment-gated branch used only by the Tactics clip build; ordinary builds do not take it.

## What is in
- **21 practice encounters** in four realms (Gloam Circuit, Ashen Expanse, Aetherfall Citadel, Paradox Dimension): a normal, an elite and a mixed fight in each, and nine bosses. Each is authored for one, two and three heroes. The selection screen has realm tabs (arrow keys: up / down realm, left / right battle).
- **12 normal and elite foes** and the Halo Sigil summon.
- **9 bosses**, each with at least two phases (Sovereign three), plus targetable parts.
- **Four familiars** with assists, and **Overdrive for all nine forms**.
- Three new painted backdrops (Gloam keeps its B38 one).

### Foes
| Foe | Role | Moves |
|---|---|---|
| Shardwalker | melee skirmisher | Claw Rake, Rending Lunge |
| Shard Channeler | ranged caster | Crystal Bolt, Shard Volley |
| Rift Stalker | coils, then dashes | Twin Cuts, Coil, Rift Dash |
| Breaker Sentinel | armoured, wound-up slam | Breaker Fist, Raise the Hammer, Ground Slam |
| Aegis Shardbearer | shield bearer | Raise Shield, Shield Bash, Shield Ram |
| Rift Cantor | support | Rallying Hymn, Orb Fan |
| Sky Lancer | marks its dive | Lance Thrust, Lock Vector, Lance Dive |
| Halo Scribe | summoner | Quill Light, Inscribe Sigil (Sigil Pulse) |
| Citadel Bulwark | protector | Bastion, Citadel Shove |
| Rift Mimic | replays the last hero attack | Glass Swipe, Stolen Echo |
| Phase Harrier | slips away, strikes, hangs open | Shard Peck, Phase Out, Blink Strike |
| Singularity Husk | slows and drains | Gravity Well, Crushing Grip |

Queued wind-ups show their intent a turn ahead and are cancelled by a guard break. Summons are capped (two sigils; six foes in all).

### Bosses
| Boss | Tactical answer | Second phase |
|---|---|---|
| Fracture Warden | break the guard, answer telegraphs | adds Fracture Quake and a charge only a parry blunts |
| The Oathkeeper | do not strike the true stance; punish the bluff | Mirror Step and a sworn answer |
| The Null Seraph | do not waste a blow on a vanished body | Spiral Requiem, then spent |
| The Mirror Tyrant | basics pass the mirrors; guard break shatters them | Shatter Slam, left open |
| The Crownless Castellan | armour until a break or an open core | fragments and Core Burst |
| The Hollow Choir | silence three voices to open the core | faster, Final Dirge |
| The Paradox Regent | destroy the illusions that shield it | echoing barrages |
| The Chronophage | break it before the core overload | Wind the Core / Core Overload |
| Sovereign of the Void | anchors, then hands and crown, then the bare core (three phases) | one Collapse per battle |

### Familiars
One assist after the owner's damaging command, then one command of rest. Assists build no meter, never follow a counter or another assist, and stop while merged or knocked out.

| Hero | Familiar | Assist (share of a basic attack) |
|---|---|---|
| Kai | Solar Wyrmling | one breath on the target, 0.45 |
| Ren | Ember Kit | three cuts on the most wounded foe, 0.36 total |
| Sora | Dawn Fledgling | two feathers on the target, 0.34 total, more break |
| Vex | Abyssal Warden | a pulse on a foe aiming at Vex, 0.30, high break |

### Overdrive
Its own gauge, filled only while transformed (20 per own action, 10 per hit taken). Activating merges the familiar for the next two actions: +25% damage and the form's effect. It ends when spent, when the form ends or on knock-out, and the familiar re-forms for a living owner.

| Form | Effect |
|---|---|
| Flarebound | hits set foes Burning |
| Cometheart | 60% more guard damage |
| Stillfire Apex | +25% critical chance, next attack on Kai misses |
| Crimson Ascendant | recovers 12% of damage dealt |
| Ashen Eclipse | every hit lays an Ash Brand |
| Azure Sovereign | hits leave foes Starbound and slowed |
| Eventide Seraph | every hit leaves a Star Trace |
| Riftbound | Parry Halo on activation |
| Voidheart Exile | every hit leaves an Oath Mark |

## The two B40 items
- **New character clips** for all 13 hero forms, built on each form's own Blender rig by `art/tactics/build_hero_clips.py` from `art/characters/_shared/tx_clips.py`: `TxIdle` (more hair and cloth follow-through), `TxGuard` (parry and Guard), `TxWindup` (held before heavy techniques) and `TxRecover` (follow-through before walking back). Every build re-renders Idle and matched the shipped sheet pixel for pixel. Stillfire Apex stays airborne in all four. Vex keeps their own Guard clip for parries. A good parry now holds the guard pose as a perfect one does, where before it flinched. 52 sheets, about 2.6 MB.
- Limits: the hair and cloth motion comes from the existing rig bones, not a new layered rig; poses are shared between heroes (each on their own anatomy), so the four do not have personal parry styles.
- **Own sequences** for the eight signatures and great techniques that shared an act (`presentation/signatures.ts`): Thunderstar Breaker, Instinct Reversal, Crimson Catastrophe, Eclipse Fang, Celestial Collapse, Astral Rebirth, Oath of Ruin, Domain of the Exile. They use existing effect textures.

## Tuning (seeded bots, `src/tests/tactics/balance.report.test.ts`, set `TX_BALANCE=1`)
Bots are not players: they answer prompts with fixed odds. Columns: attack-only / first form from a normal start / second form with full resources.

| Boss | Kai | Sora + Vex | Kai + Sora + Vex |
|---|---|---|---|
| Warden | 0 / 92 / 100 | 0 / 98 / 100 | 0 / 98 / 100 |
| Oathkeeper | 0 / 80 / 100 | 13 / 93 / 98 | 0 / 63 / 100 |
| Seraph | 47 / 100 / 100 | 0 / 38 / 63 | 15 / 97 / 100 |
| Mirror Tyrant | 100 / 87 / 100 | 0 / 62 / 67 | 70 / 93 / 98 |
| Castellan | 20 / 88 / 97 | 0 / 97 / 88 | 0 / 93 / 100 |
| Hollow Choir | 0 / 100 / 100 | 0 / 100 / 100 | 0 / 100 / 100 |
| Paradox Regent | 2 / 83 / 98 | 2 / 100 / 100 | 0 / 100 / 100 |
| Chronophage | 13 / 98 / 100 | 0 / 97 / 100 | 0 / 98 / 100 |
| Sovereign | 0 / 100 / 100 | 2 / 100 / 100 | 0 / 100 / 100 |

All 36 normal, elite and mixed rows won 100% for every column: they teach behaviours and are not yet a threat to a bot. Known soft spots for B42: Seraph and Mirror Tyrant are much harder for Sora + Vex (they lean on the weaknesses those two lack), and the Mirror Tyrant falls to basics by design. All 63 encounter and party-size setups settle without a stalemate.

## Assets and provenance
- ImageGen: `ashen_bg`, `aetherfall_bg`, `paradox_bg`, `halo_sigil` (prompts in `art/tactics/PROVENANCE.md`).
- `art/tactics/pack_foes.py` cuts every foe into one aligned state strip (28 strips, spill removed, about 12.8 MB) plus portrait chips, reusing existing Rush enemy and boss art and the B38 cleaned Pursuer and Warden sheets.
- Familiar and beast-mantle art, effects and sounds are existing project material. Nothing was downloaded.

## Verification
- `tsc` clean, production build succeeded, full unit suite 1058 passed and 2 opt-in skipped. `src/tests/tactics/adversaries.test.ts` covers targeting and intents, parts, summon caps, assists, Overdrive and every setup settling.
- Browser (headless Chrome, dev server):
  - Adversary sweep, 10 of 10: all 21 encounters with every foe move and boss phase, all nine Overdrives with their familiars, one Hollow Choir battle by keyboard with no hooks, and the realm screen at three sizes. It ran before the new hero clips and sequences; afterwards its familiar and Overdrive, realm screen and Aetherfall tests were rerun, 6 of 6.
  - Battle, flow, choreography, feedback and roster specs, 22 of 22, with the new clips and sequences.
  - A temporary spec (not kept) showed each of the eight new sequences plays the wind-up and leaves its hero at rest, and all four heroes show a guard pose on a parry.
  - Three layout fixes made after those runs (intent labels kept on screen and without self-arrows, a wider four-foe line-up, a smaller Voidheart mantle) were checked on stills.
- Rush smoke (boot, menus, Nexus, heroes): 13 pass, the same 6 stale specs as B38 to B40 fail.

## Evidence (gitignored `test-results/tx/`)
`clips/b41/` (kai, ren, sora, vex, foes `.webm`, normal speed), `adv/`, `roster/`, `party/`, `choreo/`, `feedback/`. The default Playwright config empties `test-results/` on every run, so copy anything you want to keep.

## Frame time (headless software GL, 1280x720; only differences mean anything; one run each)
| Scene | B40 average / p95 | B41 average / p95 |
|---|---|---|
| Patrol, area techniques | 41.6 / 50.1 ms | 37.4 / 50.1 ms |
| Three heroes, four foes | 47.3 / 66.7 ms | 44.3 / 66.6 ms |
| Rush control (unchanged code) | 33.6 / 50.1 ms | 30.7 / 50.1 ms |

The Rush control moved by about as much as the Tactics scenes, so read this as no measurable change.

## Not verified
- Nobody has watched it live; motion was judged from stills. No sound has been heard. Gamepad is untested. Electron, the built app, co-op and online are untested for this batch.
- The one boss played start to finish by keyboard without hooks (Hollow Choir) ended in a loss after 60 hero turns; it proves the fight runs and finishes, not that it is fair for a player.
- No real-GPU frame rate.

## Not done
- No economy, unlocks or campaign (B42, B43).
- Foes have one frame for each of wind-up, strike and hurt; richer articulated attacks were not made.
