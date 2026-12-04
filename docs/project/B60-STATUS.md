# B60 status: Fracture Convergence online tables and release hardening

Status: built, tested and pushed (commit `8db9140`); **owner review open**. Nothing here claims human acceptance, a production deployment or legal clearance. B61 has not been started.

Versions: online protocol `1`, content hash `ae6002da` (rules `cv-0.3`, tournament `t-1.0`, AI `ai-1.0`, whole content pool), match id `cvo-<10 hex>-t-1.0`, receipt = HMAC-SHA256 truncated to 24 hex characters over `matchId|seat|place|version`.

## Content inventory (asserted by `online-client.test.ts`)

32 units, 9 transformations (13 forms with the base forms), 4 Overdrive fusions (one familiar per hero), 4 arenas, 16 relics, 18 doctrines, 6 neutral encounters, 6 Academy lessons, 3 AI strengths. Art files exist for every relic, doctrine, encounter and arena, and for the new lobby, home card and eight seat tokens.

## What shipped

- **Server** (`src/server/convergence/`): an independent `/convergence` WebSocket module multiplexed beside Rush `/` and Legends `/legends` in one process. `KYNT_CONVERGENCE=0` keeps the path but answers "switched off". Separate caps, aggregate-only health (`/convergence/health`), versioned protocol with a content-hash handshake. The server owns the seed, the shared unit pool, every shop, the clocks, the bots and the results.
- **Lobby**: six-character codes, eight visible chairs, AI conductors fill empty chairs, deterministic host transfer, ready-up (host starts when at least two humans are connected and every guest is ready), no late join, rematch with a fresh seed.
- **Clocks**: 45 s first planning, 30 s afterwards, fights capped at 33 s, results 6 s. Two empty planning phases hand a seat to a bot; a connection gone longer than 90 s does the same; a returning player resumes at the next planning phase; leaving gives the seat to a bot for good; a table with no humans for two minutes is abandoned.
- **Sync**: the client estimates the server clock offset from every timestamped frame and shows a monotonic countdown; a reconnect sends the state plus the battle in progress (or the last result / final standings) and the client fast-forwards the replay.
- **Fairness and privacy**: per-seat views (nobody receives another seat's shop, bench, Aether or the seed), public boards are snapshots taken at the last lock, fights are seeded by a separate key so fight seeds reveal nothing about the shop seed, battles replay on each client and are checked against the server's hash (a mismatch shows a plain "this build and the server disagree" banner).
- **Friend results**: a private, unranked note on the device (match id, receipt, place, players, AI strength). No leaderboard, badge, power unlock or cloud save. `?unlock=all` uses its own save (`kyntraze-convergence-v1-unlockall`), shows an "UNLOCK-ALL TEST SAVE · cosmetics only · no online advantage" marker on the connect screen, and the server never receives any unlock information.
- **UI**: an illustrated home card, a connect screen (host / join / name / advanced server field, plain-word errors, cold-start message with Cancel), an ImageGen eight-chair lobby that fits 1920x1080, 1280x720, 960x540, ultrawide 2560x1080 and compact 800x600 without scrolling, an online planning screen (presence dots, READY x/y, live countdown, reconnect banner that never covers the board, no pause), and an end screen with the online result card, REMATCH and LEAVE TABLE.
- **Polish found by this batch**: standings names no longer clip to one or two letters (health is now a hairline under each row, presence is a dot), the end screen shows the real round count, the bot banner hides once the table is over, the connect screen is vertically centred.
- **Pre-existing Tactics regression fixed**: the Fracture Tactics world scene read the old top-level frame size from the hero manifests instead of each clip's own size (B54 rebuilt the sheets at 106x155), so the walkers had zero frames and threw `Cannot read properties of undefined (reading 'duration')` on entering the world. The same four `tactics-campaign` specs failed on the committed B59 HEAD before this fix (see Gates).

## Architecture

`OnlineGame` (one match: prep, combat, results, next prep or over; deadlines come from an injected `now()`; bots plan at prep start and are flushed before combat) lives behind `createConvergence` (rooms, tokens, caps, origins, health). `src/convergence/net/` holds the protocol (strict parser, shared constants), the client (`ConvergenceNet`: cold-start retry, in-memory token, backoff reconnect, address check), the clock helpers and the replica builder that turns the server's per-seat view into the same read-only match the offline screens already render. `ui/Online.tsx` is the connect/lobby shell; `MatchScreen` gained an online mode instead of a second match screen.

## Measured performance (`docs/project/B60-metrics.json`, `CV_METRICS=1`)

Four tables (14 humans, 23 rounds each, bots filling the rest) on one Node process: 13.8 s wall, CPU about 42% of one core, tick p50 0 ms / p95 1 ms / p99 11.6 ms / max 61 ms, peak RSS 153 MB, heap growth 52 MB. Per client about 730 KB for a whole tournament (31.7 KB per round), largest frame 15 KB, so no chunking is needed. Browser-side load was not profiled beyond the normal-speed play-throughs.

## Security tests (`src/tests/convergence/online-security.test.ts`, `online.test.ts`, `online-scale.test.ts`, 25 tests over real sockets)

Routes and coexistence with Rush and Legends; aggregate-only health with no codes or names; disabled flag; version and content-hash rejection; hello timeout; parser fuzz (unknown types, extra keys, `__proto__`, oversize, bad codes, forged seat or price); ninth player; code-guess lockout; room and connection caps; per-address cap and `X-Forwarded-For` honoured only with `KYNT_TRUST_PROXY`; origin checks; forged, repeated, duplicate-request-id, stale-revision and out-of-phase intents; frame flood; token rotation, duplicate connection and reconnect races; expired tokens; mid-battle reconnect; grace takeover and resume; idle takeover; early Ready; host powers and leaving; abandon and cleanup; lobby cleanup and shutdown; eight humans with pool and relic conservation checked continuously; privacy scan of every raw frame (no seed, no fight key, no other seat's token or private fields).

Known residual risks: the 32-bit match seed is never sent but could be brute-forced offline by a determined player who captured several full fights (friendly tables, not ranked play); choices share the planning clock instead of a separate 20 s window; rooms are memory only and vanish on a server restart; no spectators, chat or matchmaking.

## Gates (this machine was shared with a running game and other projects' test runs, so timing-sensitive checks were repeated)

- `tsc --noEmit`: clean. `npm run build`: succeeds (chunk-size warning is the existing one).
- Targeted: server security/scale tests, client clock/save/address/inventory tests, two-browser e2e (`e2e/convergence-b60.spec.ts`): lobby at five viewports with no scrolling, host-starts-only-when-ready, two humans through three rounds, a dropped connection (banner, board stays, reconnect) and a player leaving (a bot takes over), keyboard-only lobby, a short tournament (five played rounds then bot takeover to the end screen, receipt, rematch), `?unlock=all` isolation, and a visual matrix at 1920, 1280, 960, ultrawide and compact. All pass. The very long full-tournament browser run was replaced by the short one at the owner's request.
- Full vitest: 1628 passed, 6 failed on the first run under heavy machine load; the failures were timeouts in `b22-vex-modes` (three Endless tests that take 5-10 s), `b31b-living`, `convergence/tournament` and `tactics/roster`, none of which B60 touched. On rerun the last three files pass; two Endless tests still hit their 5 s default timeout when the machine is busy (they are unchanged Rush tests). No baseline suite run at the parent commit was made; the comparison is by touched files.
- Older Convergence browser specs (`convergence`, `-b57`, `-b58`, `-b59`, excluding the very long full-tournament tests): 28 passed, 1 stale (the six-round Trial test) which is rewritten for the tournament and passes.
- Tactics and Legends browser specs: `legends.spec` keyboard duel passes (an earlier failure was load). `tactics-campaign.spec` failed four tests on the committed B59 HEAD (checked in a separate baseline worktree) and on this tree before the fix; after the world-scene fix all four pass.
- Electron smoke (`npm run desktop:smoke`, now four launches including a Convergence online-connect launch): all four launches pass (Rush, Tactics, Legends, Convergence connect screen) and the profile persists across launches. Two pre-existing smoke steps were stale and updated: the Legends launch lacked the `lg-start` step added after B49, and the Tactics launch was blocked by the world-scene regression above. The smoke does not connect to a server, so it proves the packaged app opens the online screen, not that it can play online.

## Evidence

Screenshots (gitignored, local): `test-results/convergence/b60/` (`m-<size>-home|connect|lobby|lobby-guest|prep|prep-guest.png`, `short-over-a|b.png`, `reconnect-banner.png`, `unlock-connect.png`). Server metrics: `docs/project/B60-metrics.json`. Server notes: `docs/b22/SERVER.md` (Convergence section). Art prompts: `art/legends/source/b60_*-prompt.txt`; pipeline: `art/convergence/run_b60.py`, `process_b60.py`.

## Owner checklist

1. Play a real table with a friend over the internet (the one thing not tested here): create, share the code, join from another computer, ready, play a few rounds, drop one connection, leave.
2. Look at the lobby and the online planning screen at your usual window size and at fullscreen.
3. Try `?unlock=all` online and confirm the marker, the isolated save and the unchanged normal profile.
4. Redeploy Render (below) and check the health route.

## Render redeploy (production is NOT verified by this batch)

Push is the trigger only if auto-deploy is on; otherwise Manual Deploy -> Deploy latest commit. Wait for the free instance to wake (about 50-60 s), then open `https://kyntraze.onrender.com/convergence/health`: expect `"ok":true,"enabled":true` and the same `hash` as a local `curl http://127.0.0.1:2567/convergence/health` (`ae6002da` at this commit). Set `KYNT_TRUST_PROXY=1` on Render so per-address limits use the real client address. Never set the `KYNT_CV_*_MS` clock overrides in production.

## Build and package

`npm run build` (web, `dist/`), `npm run desktop:pack` (unpacked Windows app) or `npm run desktop:dist:win` (installer into `release/`). No installer was rebuilt for B60; the last committed installers are older.
