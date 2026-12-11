# Perfection Phase 02: functional completion, status

Baseline: `76afe58` (Phase 01 closeout, pushed). Phase 02 work is on `main` from `3b8e882`; see `git log 76afe58..HEAD`. The owner asked for the whole phase on `main` with one push at the end. That push redeploys the Render server (protocol 6, see "Rollout").

Evidence is local and git-ignored: `test-results/p02/<run-id>/` (screenshots, normal-speed videos, JSON reports, `pw-output/`). Browser checks ran in Chrome with SwiftShader software GL at 1280×720, on the dev server (`playwright.p02.config.ts`, project `dev`, port 5197) or the production build (project `prod`, port 5194). Local real WebSocket servers only; the official server was never contacted. Automation is not human, GPU, controller, audio or real-internet certification.

Labelled QA setup: `?qa=1` on the dev server only. Tests may raise survival, fill Drive or the Overdrive meter, spawn training foes, skip a warm-up, or finish a guardian through the real boss-defeat path. Each setup line is labelled in the spec. Success events are never synthesised.

## Verdict

PARTIAL: 14 of 15 gates PASS. P02-05 is partial: the online detour is proven with two real clients on a real server, not with two browsers. The owner's next steps are a real-internet session after the redeploy, plus the artistic, hardware and audio checks below.

## Gates

| Gate | Result | Evidence and code | Residual limitation |
|---|---|---|---|
| P02-01 inventory | PASS | `PERFECTION-P02-INVENTORY.md`: every P01-14 row reconciled; executable items resolved or mapped to a gate | Artistic, hardware and internet items listed for the owner |
| P02-02 reconnect | PASS | Server: held lobby seats, explicit `resumed` / `resume_refused`, bounded grace, ready cleared on drop, ghost seats impossible, both-gone abandon, restart refusal, FIN and silent-peer detection (`src/server/room.ts`, `index.ts`, `ws.ts`; `src/tests/p02/reconnect.test.ts`, 20+ real-socket cases). Client: reconnect state machine with generation guard, bounded backoff, frozen prediction and epoch reset (`src/net/RemoteSimulation.ts`; `src/tests/p02/client.test.ts`). Browser: two Chrome contexts through TCP relays that cut real sockets, lobby and mid-run drops while both keep casting (`e2e/p02-dev-reconnect.spec.ts`, `p02-dev-lobby.spec.ts`) | Real internet after redeploy is an owner check |
| P02-03 online Rival Hunt | PASS | Server-built `roomPlan` for all three rivals and both tiers, home arenas only, Mastery allowed, Bond Arts and Living Fractures refused, illegal options `bad_options`, always unranked, rematch with fresh run id and seed (`src/net/roomRules.ts`, `src/server/room.ts`; reconnect.test.ts). Full lifecycle reaching both clients for every rival (`src/tests/p02/rival-lifecycle-online.test.ts`). HUD counts down to the named rival instead of the Warden clock (`src/bridge/GameBridge.ts`) | Veteran online is an explicitly labelled exhibition, never an unlock |
| P02-04 rival lifecycle and clash | PASS | Sim: one clash per ultimate with the exact `clash:<move>` event, failure outside the zone or window, co-op double press resolved once, client receives the count (`src/tests/p02/rival-clash.test.ts`). Online: phase → fusion → reform → defeat on both clients (rival-lifecycle-online). Browser at normal speed, all three rivals: phase, companion fusion and reform, a clash won by a real R press inside the advertised zone and one lost outside it, defeat and an unranked result, 0 errors and 0 missing assets (`e2e/p02-dev-rival.spec.ts`; labelled: the fighter cannot die and its auto-attack is parked so the rival's own attacks build the fusion) | Clash choreography polish is Phase 03 |
| P02-05 Odyssey rival detour | PARTIAL (solo in a browser; online with real-socket clients, not two browsers) | Browser solo: offered on the real road, voted, fought once, settles, the road resumes with the options it left (`e2e/p02-dev-odyssey.spec.ts`); fixed the duel card mislabelled "Hidden Archive" (`src/odyssey/view.ts`). Online: two real clients vote, the guest drops mid-duel and resumes, one defeat, one reward, a forged re-vote has no effect (`src/tests/p02/odyssey-rival-online.test.ts`); route vote during a drop (reconnect.test.ts) | A two-browser online detour was not driven: reaching it needs a natural fragment pickup across a full stage against an out-of-process server, and the brief forbids a server test hook. The same server path is covered by real-socket clients |
| P02-06 online Bond Arts | PASS | Opt-in `ba` room rule on Classic, Expedition and Odyssey only, always unranked; per-seat look and art validated against the seat's hero and companion, a foreign art dropped, labelled as a temporary online loan, no persistent grant (`roomRules.ts`, `room.ts`, `OnlineLobby.tsx`; reconnect.test.ts). Browser: lobby choice, drop and resume with Bond Arts (`p02-dev-reconnect.spec.ts`) | — |
| P02-07 earned progression | PASS | Rival kills count through the real damage path; Trial F granted after two different rivals for all five families; training and ineligible runs write nothing; co-op slot credit; a downed partner gets nothing; A+B → Stage II and D+F → Stage III (`src/tests/p02/bond-progress.test.ts`); Trial F text names rivals | Ceremony art is the owner's review |
| P02-08 cosmetic adapters | PASS | One shared growth-sheet adapter (`src/bonds/cosmetic.ts`) read once per match. Real scenes draw the chosen Stage III body: Tactics battle, Legends familiar hologram, Convergence board, Beasts echo-trial mentor, Arena match (`e2e/p02-dev-cosmetics.spec.ts`). `MODE_CAPS` states where growth shows and that it is viewer-local (`src/tests/p02/cosmetic.test.ts`) | Convergence preloads every companion's chosen-look sheets because any companion unit can appear |
| P02-09 Mastery | PASS | Sim: all 16 ordinary hero states × Q/E/R and all five Overdrive fusions (`src/tests/p02/mastery-matrix.test.ts`), plus the B69 suite. Browser at normal speed: every hero finishes a chain from real keys and lands moves in its transformation; Mastery + Bond Arts + Overdrive fusion; Mastery Rival Hunt where a real Astra Q never lifts the rival (`e2e/p02-dev-mastery.spec.ts`). Finding: Kai's Comet Line card promised Q/E/R in Stillfire Apex, where Q is the autonomous Silver Echo (slotless by B69 design); the card now says so (`src/sim/mastery/rules.ts`) | Overdrive cancellation stays excluded (B69) |
| P02-10 synthetic hero | PASS | Fixture through seven real contexts (`e2e/p02-dev-fixture.spec.ts`, all pass in one run); framework fixes listed in `CHARACTER-FRAMEWORK.md` "Phase 02". Built artifacts: no fixture or harness string in client or server bundle; the built server refuses the fixture hero and fixture-carrying hashes for Legends, Convergence, Beasts and Arena, and a protocol 5 client (`scripts/p02-separation.ts`). Pickers at 5, 8 and 12 heroes, four viewports, keyboard and paging (`heroselect-b642`, `roster-b64`, 33/33) | In the final 19-test pass the Arena fixture fired its abilities but did not build enough resonance to transform inside its play loop. It passed 2/2 in isolation (`final-arena`), so this is run-to-run variance in resonance gain from bot play |
| P02-11 production flows | PASS | Five heroes: Boss Rush from the real mode select, transform, Overdrive merge and reform; Warden then Seraph in Classic with each unlock; Astra in Expedition (`e2e/p02-dev-heroes.spec.ts`). Representative original-mode suites: see P02-15 | One run hit a 30 s stall on the title screen before play began; it passed 4/4 on repeat |
| P02-12 Astra balance | PASS, no tuning | `scripts/p02-balance.ts` (`npx vite-node scripts/p02-balance.ts <dir>`): five heroes × seeds 11/22/33/44/55/66 × early (240 s, base form), boss (Warden, first form open) and Overdrive (180 s) scenarios, under Standard, Mastery and Bond Arts, one competent policy for all. Medians (range) are in "Balance" below. Astra sits inside the roster band and was left alone | The uniform bot does not parry, so Vex's counter style reads low; final human balance approval is the owner's |
| P02-13 protocol and authority | PASS | Protocol 6, one intentional bump: parsers, snapshots, lobbies and tests updated; a v5 client gets `error:version` on the built server; malformed, oversized, wrong-seat and mismatched hero/companion/art inputs refused (reconnect.test.ts, `online-b641.test.ts`, separation script) | See "Rollout" |
| P02-14 performance | PASS | Production builds of `76afe58` and Phase 02, the same spec, three repeats each (`e2e/p02-prod-perf.spec.ts`; numbers in "Performance" below): no frame, load or memory regression, 0 missing assets in every scenario. The P01 listener growth was reproduced (+1 per Rush run, identical before and after) and fixed: Phaser 4.2 never removes its document `visibilitychange` listener on destroy, so `src/game/phaserGame.ts` removes it with each game (Rush, Tactics, Legends, Convergence); five run/return cycles now hold listeners flat | Software GL only; heap after each return still rises about 0.2 MB per cycle in both builds (cache and GC timing; nodes and listeners are flat) |
| P02-15 checks | PASS | `npm run typecheck`, `typecheck:core`, `test:smoke` (8 groups), `build`, server bundle plus `scripts/p02-separation.ts`, `characters:check` (83), one final `npx vitest run`: 2252 passed, 12 skipped (baseline 2180 / 12; +72 new P02 tests, same 12 skips). Focused Playwright: every P02 spec above, plus `heroselect-b642` and `roster-b64` | Owner-asked deviation from the brief: committed and pushed to `main` at the end, which redeploys Render |

## Balance (medians, range over six seeds)

| Scenario | Kai | Ren | Sora | Vex | Astra |
|---|---|---|---|---|---|
| Early kills / DPS | 103.5 (99–109) / 12.5 | 86 (78–97) / 11 | 103 (87–108) / 14.5 | 87 (76–93) / 7.5 | 100 (83–109) / 15.5 |
| Warden kill time (s), survived | 28, 5/6 | 26, 5/6 | 21, 6/6 | 24, 6/6 | 28.5, 6/6 |
| Overdrive scenario kills / DPS / Overdrive uptime | 95 / 12 / 0.13 | 90 / 10.5 / 0.18 | 109 / 15.5 / 0.29 | 88.5 / 6 / 0.21 | 110 / 17 / 0.29 |
| Mastery early / Overdrive kills | 101 / 104 | 87.5 / 88.5 | 102 / 104 | 83.5 / 88 | 98.5 / 99 |
| Bond Arts early / Overdrive kills | 109.5 / 105 | 88 / 86 | 97 / 111 | 84.5 / 89.5 | 99.5 / 103 |

Astra's damage per second is the highest, about 7–10% above Sora's, which fits a controller whose well clumps foes. Her kills match Kai's and Sora's, her Warden time is mid-pack, and her damage taken is in range. No exploit, dead ability or runaway meter was found, so no tuning was made. Kai's early form uptime comes from his legacy first transformation, which is always open. Raw rows: `test-results/p02/balance-2/`.

## Performance (production build, SwiftShader, three repeats; median, range)

| Scenario | Build | Load to HUD (ms) | fps | frame p95 (ms) | long frames | heap (MB) | DOM nodes | listeners |
|---|---|---|---|---|---|---|---|---|
| Astra Classic, 40 s | P01 | 5925 (5888–6994) | 38 | 33.4 | 4 | 23.3 (20.1–29.8) | 1576 | 3139 |
| | P02 | 5989 (5521–9280) | 38 | 33.4 | 8 | 23.8 (18.6–24.7) | 1550 | 3133 |
| Vex Rival Hunt, 40 s | P01 | 7132 (7018–7544) | 38 | 33.4 | 8 | 23.1 (21.7–24.1) | 2092 | 3942 |
| | P02 | 7329 (7009–8225) | 37 | 33.4 | 7 | 29.6 (20.9–32.2) | 1804 | 3738 |
| Sora Bond Arts + Mastery, 40 s | P01 | 6933 (6380–7219) | 38 | 33.4 | 8 | 24.2 (19.8–29.1) | 1703 | 3459 |
| | P02 | 7015 (6481–7081) | 37 | 33.4 | 7 | 22.5 (19.7–32.0) | 1752 | 3559 |
| Home after 5 Rush runs | P01 | — | — | — | — | 13.3 → 14.1 | 883 | 223 → 227 |
| | P02 (after the fix) | — | — | — | — | 13.3 → 14.2 | 883 | 222 flat |

Software GL holds about 30 fps in every case for both builds, so frame figures are relative only. All ranges overlap. Evidence: `test-results/p02/perf-before`, `perf-after`, `perf-after-fix`.

## Rollout (protocol 6)

1. Push `main`. Render rebuilds and restarts the server from `src/server/main.ts`. Keep `KYNT_TRUST_PROXY=1`.
2. The web client built from the same commit speaks protocol 6. A browser holding an old tab or an old Electron build (protocol 5) is refused at `hello` with "Update required". It never joins a room with different rules.
3. Rooms do not survive the restart. Players in a room at that moment see the lost-connection card. Their tokens are refused as unknown, and a fresh room works.
4. Legends, Convergence, Beasts and Arena handler versions and content hashes are unchanged by Phase 02 (no roster or wire change), so those clients keep working.
5. Rollback: redeploy the previous commit (`76afe58`). Protocol 6 clients are then refused by the v5 server with "Update required" until they reload the matching build.

## Owner checks (not automatable)

Real internet two-player session after the redeploy (Rival Hunt, Bond Arts, a drop and resume); controller; audio by ear; physical GPU frame times; subjective look of the clash, rival fusion and grown companions; Astra balance feel.
