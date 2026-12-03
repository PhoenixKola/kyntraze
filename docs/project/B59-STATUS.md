# B59 status: Fracture Convergence full tournament, AI, Academy and progression

Status: built and tested; **owner review open**. Nothing here claims human acceptance. B60 (online multiplayer and release hardening) has not been started and needs owner approval.

Versions: rules `cv-0.3`, `TOURNAMENT_VERSION t-1.0`, `AI_VERSION ai-1.0`, profile `v2` (key `kyntraze-convergence-v1`, v1 profiles migrate on load).

## What shipped

- **Tournament**: 1 human + 7 bots in one finite shared pool. Real per-seat shop, roster, relics, doctrines, income, level, Integrity and placement. Neutral rounds 1/5/9/13/17/21, doctrines after rounds 3/8/14, pairings, odd-seat echo (no reward, no damage to the echoed original), simultaneous resolution, elimination, 30-round cap. Seeded identities, portraits and arena. Match id `cvm-<seed>-<d>-t-1.0-ai-1.0`; the result is awarded once per id.
- **Loss damage rule (new)**: `min(28, 4 + floor(round / 2) + enemy survivors)`. Tuned so a median match is 23 rounds (about 27 min with 45 s planning), inside the 20 to 30 min target.
- **HUD**: top round/phase/clock/next opponent, right standings with scouting (click a rival to view their public board, "Viewing" banner, back to my board), left traits and unit panel, bottom economy/bench/shop. The prep clock stops on pause and on a hidden tab, and a background tab cannot skip a round. Leave and pause confirmations. Eliminated players can watch (round by round), skip to the end, or leave. Any pairing can be replayed from its stored specs and seed (round board, WATCH).
- **No reload resume**: a tournament is not saved mid-match; leaving or reloading abandons it (stated in the leave confirmation). There is no fake save button.
- **AI**: three difficulties (Initiate, Adept, Ascendant) and six personalities (bond, flex, ranged, saver, tempo, vertical). Legal (uses the same engine actions as the human), deterministic per seed, bounded (op budget plus time). Default difficulty: Initiate for a first tournament, Adept after the Academy or two games, Ascendant suggested after top-two finishes against Adept. The reason is shown in Setup.
- **Academy**: six lessons (Recruit, Formation, Economy, Traits and relics, Awakening and bond, Full round loop) with state-checked goals on the real game logic, back/retry/skip, progress and chapter crests. Lesson 5 uses a labelled fixture (heroes awaken in a practice fight); lesson 6 is a real tournament against Initiate bots. Never forced.
- **Home / Setup / Practice / Compendium / Options**: art-led Play Tournament tile; Setup with difficulty (recommendation and reason), arena and a seed under Advanced; Practice Lab with search and role filter, presets, side/rank/relic picker and an awakening fixture clearly labelled "not a record" (practice never touches Records); Compendium with Units plus Traits, Relics, Doctrines, Mechanics and Neutrals tabs, paging and an illustration viewer; Options tabs (existing).
- **End screen**: highlighted placement, full eight-seat board, best unit, damage, fight history, record progress and new milestones, Play again / Change setup / Back to the menu.
- **Cosmetic progression**: separate versioned profile. Exactly 12 milestones; rewards are cosmetic only (4 arena skins incl. the free Aetherfall, 4 banners, 5 crests). Idempotent awards. Export/import with validation, reset clears only the Convergence namespace. `?unlock=all` uses its own key (`kyntraze-convergence-v1-unlockall`). Records are derived from stored results (paginated history, empty states, dismissible milestone toasts).

## Simulated evidence (not human)

Source data: [B59-sim-data.json](B59-sim-data.json). Harness: `src/tests/convergence/sim.test.ts` (`CV_SIM=1 CV_SIM_N=54 CV_SIM_M=27`). 54 uniform eight-bot matches and 27 mixed-difficulty matches.

| Metric | Uniform (54) | Mixed (27) |
|---|---|---|
| Rounds (min / median / p90 / max) | 19 / 23 / 25 / 25 | 19 / 23 / 25 / 26 |
| Estimated minutes (p10 / median / p90) | 24.7 / 27.5 / 29.7 | 22.9 / 27.2 / 30.5 |
| Timeouts at cap | 0.7% of fights | 0.9% |
| Invalid bot actions | 0 | 0 |
| Budget exhausted | 0 | 0 |
| Neutral rounds lost | 9.2% | 9.7% |
| Awakenings / fusions per match | 185 / 4.2 | 161 / 3.3 |
| Bot planning per match (worst round) | 551 ms (163 ms) | 548 ms (49 ms) |
| Worst fight | 31 ms, 1168 events | 18 ms |

Mixed difficulty (72 seats each): Initiate averages 5.51th place and wins 1.4%; Adept 4.15 and 13.9%; Ascendant 3.83 and 22.2%. The ordering is correct, but **Ascendant over Adept is a modest edge** (about 0.3 places).

By personality (mixed): ranged 4.30, tempo 4.11, flex 4.14, vertical 4.23, saver 4.97, bond 5.22. In the uniform run bond is strongest (23.6% wins) and flex weakest at top-four rate, so personalities are **not balanced against each other**.

By seat (uniform): average place 3.94 to 5.02. Seats 4 and 5 are best, seats 1 and 7 worst. That spread is within noise for 54 matches, but a first-seat advantage was not found.

By hero (uniform): Sora 3.86, Kai 3.90, Vex 4.13, Ren 4.26 average place. Fielding no hero wins 3.1% (98 seats), so heroes are a clear advantage in the bot economy.

By trait: second breakpoints beat first: Paradox 2 averages 3.65, Gloam 2 4.15, Ashen 2 26% wins; Arcanist 1 is weak (5.52).

### Open balance, stated honestly

- **Level dominates placement.** Seats ending at level 8 average 2.3 (uniform) or 2.1 (mixed) place with 93 to 98% top four; level 6 averages 6.3 to 6.5. Reaching level 8 is close to deciding the match. This is the main balance problem and was not fixed in B59.
- Rank 3 units almost never happen (0.01 per seat); the third-copy economy is probably too tight for a 22 round match.
- Heroes outperform the no-hero field; the personalities are uneven (saver and bond lag in mixed play).
- Ascendant is only slightly stronger than Adept.
- Bots are processed Initiate, then Adept, then Ascendant each round, so Ascendant scouts boards already finished that round. A human can do the same by scouting.
- Bot tuning is untested against skilled humans; all numbers are bot versus bot.

## Browser evidence (Playwright, headless Chrome, software GL, real UI)

- Three complete real tournaments (Initiate, Adept, Ascendant) played through the match screen by an automated driver: buy, place, Ready, result, next, scout and return, end screen with Records, exit to menu (played counter = 1). Each took 8 to 10 minutes of wall time at SKIP speed under software GL.
- Home, Setup, Academy hub, Records (all five tabs), Compendium reference tabs with paging and viewer, Practice preset/search, lesson 1 completed by real goals, lessons 2 to 6 opened, retry and skip.
- Older convergence specs updated to enter through Setup. Regression run: the portrait rotate-prompt spec and the compact-practice spec pass (the portrait spec caught a real regression, fixed: the new screens had lost the rotate prompt). **Still failing or unverified**: `convergence.spec.ts` trial-era tests (buy/place/sell, field cap, "a complete trial") and `convergence-b57.spec.ts` merge/equip test were written for the removed six-round Trial and its test hooks and need rewriting for the tournament; the title-tile viewport matrix and the practice-run spec timed out because the machine was saturated by unrelated processes (page loads took 70 s), so they are unverified rather than known-good. `boot.spec.ts` (Fracture Rush) also timed out waiting for its HUD under the same load; no Rush file was changed in B59.
- Evidence stays in the gitignored `test-results/convergence/b59/`.

## Not done / not verified

- Human acceptance, a physical gamepad, real GPU frame timing, audio listening and the 20 to 30 min target with a person playing: **not verified**. The estimate comes from simulated fight length plus the 45 s planning clock.
- Lessons 2 to 6 were checked as opening and navigating; their goals are unit-tested logic but only lesson 1 was completed through the real UI.
- Viewports 1280, 960 and ultrawide were not given a dedicated pass beyond the shared responsive CSS; 1600x900 was reviewed screenshot by screenshot.
- A rare bot case (wanted field larger than the field cap) is now treated as a no-op instead of an "invalid action". It never produces an illegal action.
- No mid-match resume; the Legends online origin fix, organic transform/fusion capture and audio carry-overs from B58 remain open.

## Owner playtest route

1. `npm run dev`, open the game, choose Fracture Convergence.
2. Academy: play lesson 1 and 6 (about 3 and 8 minutes). Check the coach text and goal ticks.
3. Play Tournament, Initiate (recommended). Play a full match at normal speed. Scout a rival, pause, press Leave and cancel.
4. Lose or win; check the end screen and the milestone toast. Open Records: Overview, History, Badges, Cosmetics, Data (export, import, reset).
5. Play one Adept and one Ascendant match. Judge whether Ascendant is meaningfully harder and whether level 8 feels decisive.
6. Open `?unlock=all` and confirm it has a separate save and every cosmetic.
7. Check Practice Lab (preset, awakening fixture) and the Compendium tabs.

## Art (ImageGen, all original)

`public/art/convergence/`: `conductors/c0-c7.webp`, `badges/b0-b11.webp`, `cosmetics/{dawn,gilded,ashen_wolf,ascendant,scholar,ember,verdant,bastion,veteran}.webp`, `academy/{chapter1-6,lesson1-6,hall}.webp`, `home/{play,practice}.webp`, `outcome/{win,loss}.webp`, `records/hall.webp`. Prompts: `art/legends/source/b59_*-prompt.txt`; pipeline `art/convergence/run_b59.py` and `process_b59.py`.
