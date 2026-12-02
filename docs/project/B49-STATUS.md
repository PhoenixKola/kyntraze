# B49 status: Fracture Legends AI and tutorials

**Gate: open for owner review.** Rules version 2 → 3 (Fracture Surge) and content version `b46.1` → `b49.1` (three Sora cards). Nothing here claims human-skill levels; the tiers are measured only against each other and against the B44 baseline.

## Playable path

Main title → **FRACTURE LEGENDS** → **ACADEMY** (eight lessons and the graduation duel), **PRACTICE LAB**, or **DUEL** with a **Difficulty** choice (also in Options). Hints can be turned off in the Academy or in Options.

## The computer opponent

`src/legends/ai/brain.ts` (the B44 player stays in `baseline.ts` for comparison). It receives only its own `View` (no opponent hand, no deck order) plus its own deck list, uses its own seeded stream, counts simulated actions as a node budget (never time), and falls back to a legal pass if anything it proposes is refused.

| Tier | Budget | Behaviour |
|---|---|---|
| Initiate | 90 nodes | Greedy, no look at your next attack, 55% of the time takes its second-best option, undervalues its champion |
| Adept | 900 nodes | One move ahead, checks attacks by simulating them, blocks by simulation, 30% second-best |
| Ascendant | 5000 nodes | Plans sequences of up to three plays, counts your next attack, answers Reactive windows, never plays second-best |

All tiers: mulligan by tier, awaken and fuse whenever offered, a hero profile (Kai chains Techniques, Ren attacks, Sora pressures, Vex holds energy for answers), a late-duel race bias because of the Surge. In practice search is shallow (mean 6-16 nodes per main decision, worst seen 326) so strength comes from evaluation and handicap rather than depth. A UI thinking line shows what it is weighing, with a natural pause.

### Benchmark (swapped starts, 8 deck pairs, 48 games per row, last run)

| Match | A wins - B wins (draws) | Mean rounds | Illegal actions |
|---|---|---|---|
| Initiate v baseline | 17-29 (2) | 12.8 | 0 |
| Adept v baseline | 13-28 (7) | 12.9 | 0 |
| Ascendant v baseline | 19-25 (4) | 12.4 | 0 |
| Adept v Initiate | 22-17 (9) | 13.1 | 0 |
| Ascendant v Adept | 25-21 (2) | 13.0 | 0 |
| Ascendant v Initiate | 31-17 (0) | 12.9 | 0 |

Direction is correct (Ascendant > Adept > Initiate) but the Adept/Ascendant gap is small (about 54%), and the B44 baseline, an aggressive racer, still beats all tiers. Earlier in tuning Ascendant reached 15-15 against the baseline over 32 games; sample sizes here are small (±10 points). Tried and found to change nothing measurable: evaluation weights, search depth, exposure, reaction modelling. The honest reading: the tiers are distinguishable mostly by deliberate imperfection. Decision time on the UI thread: mean about 1-5 ms, worst 130 ms at Ascendant.

## Fracture Surge and balance (rules v3, content b49.1)

B46 baseline: mean 17.7 rounds, 17 of 40 duels ended by empty deck (stalling). New rule: from round 10 both Cores take damage at the start of each round, 1 in round 10 and 1 more each round after. Shown in the HUD (`SURGE n`) and the rules text.

| | B46 / B48 | B49 |
|---|---|---|
| Mean rounds (Adept mirror) | 17.7-19 | 13.5 |
| Ended by deck-out | 17 of 40 | 0 |
| Draws | rare | about 13% (simultaneous Surge deaths) |
| Wins (Adept, 90 games each) | Kai 86/120, Ren 62, Sora 24, Vex 63 | Kai 45, Ren 41, Sora 33, Vex 36 (of 90) |

Content changes: Sora champion attack 2 → 3, Phase Harrier health 3 → 4, Choir Voice attack 1 → 2, Heaven's Spear cost 4 → 3. Core size alone barely changed length (25 → 16 shortened duels by only 3 rounds). Open item for the owner: Kai and Ren still seldom reach their top forms in computer-versus-computer play (awakening is taken whenever offered, but champions often die first). The natural-fusion test seeds were re-found for every hero.

## Academy

Eight real mini-duels from authored positions (isolated state, own record never touched): opening hand; taking turns; summon and attack; blockers and damage; answers and the stack; relics, fields and keywords; awakening; fusion and Overdrive. Each has steps (do, try, ask, read, wait), a goal, a hint, SHOW ME, quiz questions with correction and recovery, wrong-move counting, skip and replay, a completion card with art, and a one-time 10 Echo Shard reward through the B48 ledger. Graduation: a normal unassisted duel (coach forced off) against an Initiate that counts as a real duel; finishing it, win or lose, graduates once (60 shards); conceding does not. An optional one-line coach in ordinary duels can be dismissed or turned off.

## Practice lab

Choose your deck (including your own), the opponent deck, difficulty, a starting position (full duel, ready to awaken, fusion window, under pressure, crowded board) and speed. Any card is allowed. No rewards, no record, its own saved choices; PREVIEW EVERY CARD opens the library.

## Save

Version 3: `tier`, `coach`, `academy` (done, best mistakes, graduated), `lab`. v1 and v2 profiles migrate. Hostile values are repaired.

## Other changes

When your only legal answer is "no blocks" (no ready blockers) and auto-pass is on, it answers itself. Art by ImageGen: tutor, eight lesson panels, graduation card, academy and lab backdrops (`art/legends/run_b49.py`, `PROVENANCE.md`).

## Verification

- Unit: AI perspective isolation (identical decision for different hidden worlds, three tiers, mixed decks), legal answers in every phase, budget starvation (0, 1, 3 nodes), determinism, own random stream, replay, whole duels at each tier with 0 illegal actions; lessons (all eight completable, wrong moves refused and recoverable, skip, replay), rewards once, save v3 migration, scenarios, coach hints. Full suite: 1354 passed; one older Rush clip test timed out once under heavy parallel load and passes alone.
- Browser (Chromium, Playwright, instant animation setting): skip then play a lesson, one-time reward, replay, wrong answer recovery, all eight lessons plus graduation (coach hidden, concede does not graduate), a whole duel against each tier ending legally with the thinking line shown, the lab (reward-free, record untouched), options, Rush and Tactics keys untouched.

## Not verified

Normal-speed human feel against Adept and Ascendant (browser runs used instant speed and a passing player, so they test legality and flow, not skill); controller and screen-reader use; audio; real GPU; whether the lessons teach well to a new player. All need the owner's eyes.

## Known limits

Tiers are close at the top (see benchmark). The AI searches on the UI thread; worst observed 130 ms. Awakening is rare for Kai and Ren in AI play. 13% of duels draw by simultaneous Surge. Balance is measured with the AI, not with people. The academy teaches the rules, not strategy beyond the basics.
