# Perfection Phase 04 closeout

Linked from `PERFECTION-P04-STATUS.md` (canonical status). This closes the Phase 04 gates the first delivery left PARTIAL, with the original gate meanings unchanged. Baseline: `5552a1f` (P03 follow-up `f980e9b` before it), then owner fixes `bb6d921`. All closeout work is in local commits on `main` (`dc70a6a` .. HEAD); nothing has been pushed or deployed. Evidence lives in the ignored `test-results/p04-closeout/<run>/` folders, indexed by `test-results/p04-closeout/INDEX.md`.

## Verdict

All 15 engineering gates PASS on locally executable evidence. Owner visual acceptance, physical controllers and GPUs across devices, audio by ear and real internet sessions remain owner/Phase 07 checks (listed at the end); none of them stands in for unfinished implementation.

| Gate | Result | Closeout evidence |
|---|---|---|
| P04-01 | PASS | Inventory regenerated from the registries; production baselines of `5552a1f` and `f980e9b` built in isolated worktrees with their own assets (`perf/base-*`); P03/P04 art and the owner's later fixes preserved. |
| P04-02 | PASS | All seven bosses gained authored attack/recover/roar/defeat poses and boss falls (`4217f9b`); foe/boss choreography test pins 29 foes / 81 moves; boss and campaign films (`m3-*`). |
| P04-03 | PASS | World/camp/party/reward presentation (`fe54899`), victory no longer hangs, downed-hero note, fresh and mature campaigns filmed through reward, camp, rest, shop, reload, defeat, Try again and Wake (`35100e3`). |
| P04-04 | PASS | All 325 card definitions render with every word inside their frame at hand, inspector, library and zoom sizes (pixel-checked against the frame art); the nine Astra units have authored pose sheets; Reactive Techniques proven in real answer windows (`08d22b2`, `2a4a908`). |
| P04-05 | PASS | Legacy Legends suite 54/54 (deck, collection, academy, adventure, online); Normal/Fast/Instant/Skip give identical outcomes; private two-browser duel with a dropped link, rematch and payload privacy (`m4-online*`). |
| P04-06 | PASS | Every one of 34 units fights in its role's motion family in real fights (`m5-roster*`, measured reach per role); replay parity: straight play, seek, 2x and pause/resume draw identical actors at three checkpoints (`m5-replay3`). |
| P04-07 | PASS | Legacy Convergence suite green, including all B60 online specs against a local server; two browsers to round 4 with no other seat's shop/bench/pieces/pool/RNG in any frame (`m5-online1`). |
| P04-08 | PASS | 45 articulated, skinned creatures; 17 composed signatures; 46 technique families; binding/evolution/echo ceremonies; animation-state precedence (`af2fcdf` .. `785d4ab`). |
| P04-09 | PASS | Exploration, party/storage/journal, evolution committed on confirm, echo trial, binding, two-browser duel with reconnect (`bf9e66e`, `785d4ab`). |
| P04-10 | PASS | All 16 Arena form kits reached and played; four stadiums with a measured core-contrast check; light-floor white-out removed; goal broadcast beat truthful (`9e72531`). |
| P04-11 | PASS | Drills, couch co-op (two keyboards), pause, overtime, draw, result and rematch, Cup shootout, goals/replays checked against the true score, private online room with reconnect (`m7-*`); the match-end screen bug fixed. |
| P04-12 | PASS | HUD checks at 1280x720, 960x540, 854x480 (Legends coach line measured clear; Convergence options fixed; Tactics/Beasts at 854x480 and 640x360 in M3/M6); reduced motion/effects honoured; no white-out returns. |
| P04-13 | PASS | Comparable production measurements below; Beasts start-up regression diagnosed and cut; title lazy loading restored (three Rush helpers no longer load at startup). |
| P04-14 | PASS | Final checks below; the eight known failures resolved at their cause; `handAnchors.ts` byte-identical to `5552a1f`; rules/save/protocol unchanged. |
| P04-15 | PASS | Before/after films per game, iterated; curated playlist in `INDEX.md`; all 50 remaining cuff sheets repaired; no push. |

## The two reviewer-found source issues

- **Cross-mode VFX dependency:** hero accent descriptors moved to the neutral `src/presentation/accents.ts`, fed by the character registry; Arena, Convergence and Legends no longer import Tactics or Rush render code (`dc70a6a`).
- **Beasts idle/cast/faint precedence:** battle animation keys on one `data-action` state per stage; down beats everything, each family has its own strike/recoil/fall, reduced motion keeps light-only cues (`dc70a6a`).

## The eight known browser failures

| Failure | Root cause | Resolution |
|---|---|---|
| `convergence-b58` fusion x4 (30 s timeout while screenshotting) | Not a stall. On Chromium's default software GL (~80 ms a frame) the placements take ~16 s and the 1x fight with frame captures ~17 s; ~21 s with a real GPU. | Capture loop kept, the fight must now reach its result (new assertion), measured budget. |
| `convergence-b58` options at 960x540 / 854x480 | The wide modal shrank with the height unit to ~360 px, so arena cards overflowed. | Modal keeps a usable width; four arenas in one compact row on short screens. |
| `lifecycle-b642` Quick Play blocks route cycling | Harness race: since B63 a return reopens Quick Play; Escape was pressed before it was back. Behind it, a real regression: three Phaser-free Rush helpers under `game/render` loaded at startup. | Harness waits for the reopened dialog and closes it like a player; the helpers moved to `src/presentation/rush` (startup game-module requests 3 -> 0). |
| `nexus-b63` Arena portal never ready | Not stuck: each portal launches and returns in 3.5-6.8 s (Arena 4.3 s); the six-game tour is ~31 s even with a real GPU. | Measured budget; all assertions kept. |

Also fixed while running the suites: stale Legends/Convergence counts after Astra (B66), the owner's removal of the Convergence reference pager, B60's need for the local game server (now started by the P04 legacy config), Rush arena-selection text expectations. Three Rush hero-select arena-picker checks (layout at 960x540/640x360 and d-pad focus order) still fail; Rush is outside the five Phase 04 games and these are listed for Phase 05.

## Ren/Vex rig defect and hero rigs

- **Cuffs:** exactly 50 north/south form-ability sheets (20 Ren, 30 Vex) were shipped from their own solve; they are repaired frame-locally (`art/p04/forearm-cap/cuff_frames.py`). Zero known hollow-cuff sheets remain.
- **Waist:** Ren/Vex waist filler in the rigs (2,998 frames) plus frame-local bridges for the 54 frames and 38 Kai/Sora sheets the rig could not reach. The split audit finds only the RunPunchUpper layer, Sora II hair feathers and Astra's energy shards.
- **Death:** every hero rig's Death falls in one piece and settles (52 rigs).
- Ren Form II: the owner's later contour aura (`bb6d921`) is preserved as is; `handAnchors.ts` is untouched.

## Performance (production builds, RTX 3070 Ti / ANGLE D3D11, 1280x720, uncapped rAF, medians of 3)

Two comparisons, each between builds measured back to back with the same spec (`e2e/p04-perf.spec.ts`, real UI, 40 s busy window, three enter/exit cycles): the morning baselines against the first closeout build, and, because the machine's load later drifted (the identical title page went from ~230 ms to ~310 ms), a same-session re-run of `5552a1f` against the final build. Raw files: `test-results/p04-closeout/perf/{base-5552a1f,base-f980e9b,final-closeout,base-5552a1f-now,final-closeout3}`.

Same session, `5552a1f` vs final (medians of 3):

| mode | build | enter ms | p50 | p95 | p99 | long frames (>50 ms) | heap in game MB | heap after exits MB | kB loaded | missing |
|---|---|---|---|---|---|---|---|---|---|---|
| Tactics | 5552a1f | 4897 | 0.7 | 1.3 | 2.0 | 1 | 20.6 | 4.4 | 43878 | 0 |
| Tactics | final | 3998 | 0.6 | 1.2 | 2.0 | 1 | 23.9 | 4.4 | 43895 | 0 |
| Legends | 5552a1f | 4434 | 2.8 | 4.4 | 8.4 | 4 | 22.3 | 4.4 | 29870 | 0 |
| Legends | final | 4598 | 2.8 | 4.4 | 8.5 | 4 | 15.4 | 4.4 | 29887 | 0 |
| Convergence | 5552a1f | 2033 | 4.3 | 5.5 | 6.6 | 0 | 44.1 | 4.5 | 42950 | 0 |
| Convergence | final | 2440 | 4.4 | 5.7 | 6.4 | 0 | 38.8 | 4.5 | 46559 | 0 |
| Beasts | 5552a1f | 277 | 0.7 | 1.7 | 2.4 | 0 | 6.0 | 4.3 | 15329 | 0 |
| Beasts | final | 362 | 1.0 | 2.0 | 3.7 | 21 | 9.5 | 4.4 | 15478 | 0 |
| Arena | 5552a1f | 909 | 0.8 | 3.1 | 83 | 165 | 9.4 | 4.1 | 37955 | 0 |
| Arena | final | 904 | 0.9 | 3.0 | 81 | 121 | 9.9 | 4.2 | 36777 | 0 |

Morning baselines (`5552a1f` / `f980e9b`) against the first closeout build: Arena p95 3.1 / 2.8 -> 2.2 ms and long frames 153 / 135 -> 120; Legends, Tactics frame times unchanged; Beasts entry 195 -> 836 ms with 41 long frames, which led to the fix below.

- Frame times are unchanged within 0.3 ms p95 in every mode. Heap returns to ~4.4 MB and listeners to the same count after every exit in every mode (no growth over three cycles); no missing or failed textures in any run. Title startup requests no game render, scene or engine module (lifecycle check).
- **Beasts (diagnosed and reduced):** the skinned creatures' shared WebGL2 context, shader and first mesh build all ran when the first battle mounted, the first build of a session took ~290 ms (cold code and the first image read), and each new species built its mesh and uploaded its texture on first sight. The context now warms when Beasts opens, the build path is warmed with the team (or one rigged species) on the home screen, every battling species is meshed in idle time when a battle starts, and the 1400x1024 work canvas no longer multisamples: entry 836 -> ~330 ms and long frames 41 -> 15-21. The remaining long frames come with motion on (none with reduced motion) and the worst rig build is now 36 ms; they are the cost of the articulated creatures and composed technique effects that P04-08 asked for. **Owner approval requested.**
- **Convergence:** +3.6 MB and ~+0.4 s to enter come from loading the accent art for every beat the heroes in the fight will actually use (M2), so effects appear on first use instead of sometimes not at all. **Owner approval requested.**
- Arena's ~50-80 ms p99 hitch exists in both baselines; it fell from 165 to 121 long frames in the same session.
- Physical-GPU certification across devices remains Phase 07; these runs used one desktop GPU through ANGLE D3D11.

## Final checks

Run on the final tree (local servers only; dev 5191, production preview 5192, local game server 127.0.0.1:2567).

| check | result |
|---|---|
| `npx vitest run` | 2355 passed, 12 skipped (195 files) |
| `npm run characters:check` | 91 passed |
| `npm run typecheck`, `npm run typecheck:core` | 0 errors |
| `npm run test:smoke` | B00 core smoke: 8 groups PASSED |
| `npx vite-node scripts/p02-separation.ts` | no leaks, no harness in dist; forged hashes refused and honest ones accepted for Legends, Convergence, Beasts and Arena; stale Rush save reports `version` |
| `npm run build` | OK (chunk-size warnings only) |
| `src/content/handAnchors.ts` | byte-identical to `5552a1f` |
| Tactics, Beasts and P01 browser pack (45 tests, 2 workers) | 43 passed; then 2 re-run alone: both pass (see below) |
| Legends legacy | 54/54 |
| Convergence legacy (B57-B60, local server) | green; B60 online 10/10 |
| Arena legacy (B62) | 7/7 |
| `lifecycle-b642`, `nexus-b63` | 12/12 |
| Rush `arenas.spec` | 3 failures, out of scope (below) |

- `p01-css-leak` failed once on a 1-2 px box difference of the Archives backdrop `.b29-bg`, whose authored 10 s `b29-breathe` scale loop moves its box between samples (the Legends visit even returned the total to 0). The spec now measures with reduced motion, which stops only that loop through the game's own rule; every computed-style comparison is unchanged. Passes.
- `tactics-campaign` (the full story, 18 fights) ran out of its 15-minute budget in the last fight while sharing the dev server with a second worker; alone it passes in 11.5 minutes.
- Rush `arenas.spec`: the hero-select arena picker layout at 960x540 and 640x360, and d-pad focus in that picker, fail. They are Rush hero-select layout, outside this closeout's five games, and are listed for Phase 05.
- Removed my own untracked probe specs (`e2e/p04-dev-zz-*.spec.ts`); nothing of the owner's was touched.

## Rules, saves and protocols

No damage, turn order, RNG, card/economy, creature progression, Arena physics, unlock thresholds, match outcomes or companion rules changed. Every behaviour correction is presentation-side or a harness correction, each listed in its commit: the Tactics victory-pose hang, the Legends reload/reconnect picture stall, the Convergence travel track, the Arena end-screen timer and replay score, Beasts evolution commit-on-confirm and the keeper's return point. Save keys, protocol versions and content hashes are unchanged; the separation guard and fixture tests pass.

## Owner-only checks

- Watch the curated playlist (`test-results/p04-closeout/INDEX.md`) and accept the art: Astra unit poses, Death falls, cuff and waist repairs, Beasts creatures, Arena light-stadium glows.
- Physical gamepads in Arena co-op and the other modes; audio by ear.
- Real internet sessions after an approved push and Render redeploy (all online checks here ran against local servers).
- Approve the Convergence accent load (+3.6 MB, entry ~+0.4 s) and the Beasts creature cost (entry ~+85 ms, occasional long frames with motion on) noted under Performance.
