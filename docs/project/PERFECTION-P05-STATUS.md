# Perfection P05 — Living Nexus & premium UI/UX: status

Base `ba9e6d1` (P04 closeout). All work is in local commits on `main` (`e2bce64` … the M8 commit); **nothing is pushed or deployed**. Evidence: `test-results/p05/` (git-ignored); start at `test-results/p05/final/INDEX.md`. Census, defects D01-D17, design contract and test reconciliations: `PERFECTION-P05-COVERAGE.md`.

## 1. What changed

| Area | Change | Files |
|---|---|---|
| Shared foundation (M1) | One neutral token set (`--kz-*`: surface, text, accent, status, focus, space, type, depth, timing, z-order) scoped to `.app`, never `:root`; a test fails on any undefined token. Nexus, franchise Settings, the "game stopped" screen and the portrait notice use it | `src/ui/tokens.css`, `src/tests/p05/tokens.test.ts` |
| Shared behaviour (M2/M7) | Cancellable launch transaction (title and city share it; busy tile, plain failure, real retry, reload when the browser cached a broken chunk); `ModeBoundary` around every lazy game; portal `ThemedSelect` with pad and type-ahead; settings focus return; `useEscapeBack` (Escape on every home = its back button, and on Arena's setup/heroes/records/cosmetics screens = back to its home, as the other games' inner menus already did); `PortraitNotice` (narrow portrait: one dismissible landscape notice in every game, focus held until dismissed, never blocks menus); `useScrollMore` (scroll cue on clipped regions); `properName` | `src/app/App.tsx`, `src/nexus/relaunch.ts`, `src/ui/*` |
| Input (M0/M2/M3) | Edge-based pad navigation with a 45° cone (no leaps across the screen); the three Rush arena-picker failures fixed at their cause; unplugged pad stops the avatar; 24 px minimum pointer targets | `src/app/useControllerNav.ts`, `src/app/ui/ArenaSelect.tsx`, `src/app/kit.css` |
| Title / Quick Play / global (M3) | KYNTRAZE branding on splash, tab and desktop window (identity fields untouched); Quick Play usable in ~1 s instead of ~3 s; returning skips the cinematic; Archives is a six-game sheet; Settings in the neutral look with per-option scope chips and a scrolling pane; truthful credits (per `LICENSE-NOTICES.md`); one wording for every back label | `src/nexus/ui/Title.tsx`, `Archives.tsx`, `QuickPlay.tsx`, `src/ui/settingsGlobal.css`, `src/ui/exitLabel.ts` |
| Living Nexus (M4) | World map: cartouche names the selected place, the route from where you stand is lit and listed, "what's inside" list, round focus rings, compact layout; Bond Sanctuary: proper names, scroll cues, per-sheet ground shadow under each creature's feet; travel veil shows the destination plate, accent and crest instead of a blank screen; avatar cards wrap long names (5/8/12 roster harness) | `src/nexus/ui/Panels.tsx`, `CityRoot.tsx`, `nexus63.css`, `src/bonds/ui/*` |
| Rush (M5) | Hero select: loadout and form tiles never cut text, forms in one row sized by count, seed field clear of DEPLOY on short screens; online/co-op hero grids sized by roster; results "Return to hub" (it always went to the hub), single Enter hint, scroll cue; stale roster copy fixed | `src/app/ui/HeroSelect.tsx`, `ResultsScreen.tsx`, `PauseMenu.tsx`, `b29-1-*.css`, `b35.css` |
| Other games (M6) | Convergence home fits at 640x360; compendium no longer squashes 34 names into one row band (rows keep height, list scrolls, header and details whole at 640); Adept blurb no longer contradicts the RECOMMENDED badge; Arena records keep the club card visible on narrow screens; Beasts back is a real button; Legends says five champions | `src/convergence/convergence-b60.css`, `core/ai.ts`, `src/arena/arena-polish.css`, `src/beasts/beasts.css`, `src/legends/ui/*` |

Nothing touched balance, rules, simulation timing, hitboxes, outcomes, rewards, save IDs/formats, protocol 6, server authority or any content hash (`scripts/p02-separation.ts`: forged hashes still rejected, honest accepted, for all four hashed games). `src/content/handAnchors.ts` is byte-identical. No new art assets; no ImageGen used this phase.

## 2. Tests (final run, this machine)

| Check | Result |
|---|---|
| `npm run typecheck`, `typecheck:core` | clean |
| `npm run test:smoke` | 8 groups PASSED |
| `npm run characters:check` | 91 passed |
| `npm run build` | built (chunk-size warning only, as before) |
| `scripts/p02-separation.ts` | no leaks, harness not in dist, fixture rooms refused, stale Rush refused, hashes enforced |
| Full `npx vitest run` | **2357 passed, 0 failed, 12 skipped** (P04 reference 2355 / 12; +2 token tests) |
| P05 browser specs (dev, real GPU, 13 spec files) | **109/109** (final run 108 passed; the one failure was a test race in `p05-dev-backlabels`, Escape pressed before Quick Play reopened, fixed in the spec and rerun 3/3) |
| Production lifecycle (`p05-prod-lifecycle`) | title requests only `index-*.js` (no game, engine, render or scene chunk); 3 same-document cycles through six games + city: 0 canvases, 0 sockets, nodes 191-194, listeners 190, heap 10.3 MB flat from cycle 1 to 3 |
| CSS isolation (`p01-css-leak`, `p01c-dev-css`, `css-ownership`) | pass |
| Legacy suites touched by P05 | pass, except the `convergence-b60` row in §5 and the timing rows documented in COVERAGE §5 |

## 3. Performance (production build, same machine and GPU as the P04 closeout)

`e2e/p04-perf.spec.ts` unchanged, medians of 3, RTX 3070 Ti through ANGLE D3D11, vsync off. Baseline `test-results/p04-closeout/perf/final-closeout3`; P05 `test-results/p05/m8-perf` (`compare.txt`).

| Measure | P04 closeout | P05 |
|---|---|---|
| Title load to interactive | 306 ms | 237 ms |
| Title requests / transfer | 5 / 946 kB | 5 / 954 kB (only `index-*.js` script) |

| Mode | Home ms P04 → P05 | Enter ms | Frame p95 ms | Frame p99 ms | Frames > 50 ms | Heap / nodes after 3 cycles |
|---|---|---|---|---|---|---|
| Tactics | 2531 → 2856 | 3998 → 3130 | 1.2 → 0.9 | 2 → 1.2 | 1 → 1 | 4.4 MB / 170 → same |
| Legends | 2490 → 2543 | 4598 → 4104 | 4.4 → 2.4 | 8.5 → 5.3 | 4 → 2 | 4.4 / 189 → same |
| Convergence | 2765 → 2559 | 2440 → 1818 | 5.7 → 3.6 | 6.4 → 4.9 | 0 → 0 | 4.5 / 189 → 4.0 / 189 |
| Beasts | 2657 → 2563 | 362 → 227 | 2 → 1 | 3.7 → 2 | 21 → 45 | 4.4 / 170 → same |
| Arena | 2658 → 2488 | 904 → 848 | 3 → 2.1 | 81 → 49 | 121 → 122 | 4.2 / 170 → same |

No missing textures on any path. Two numbers looked worse and were checked. **Tactics home +325 ms**: split measurement shows tile-to-home 1.18-1.23 s for Tactics and 1.22-1.32 s for Legends; the extra time sits before the click (Tactics is the first mode measured after a cold browser start in that spec), not in Tactics. **Beasts frames > 50 ms 21 → 45**: Beasts now renders ~1300 fps instead of ~830, so the 40 s window holds ~50 k frames instead of ~33 k; long frames are 0.09 % vs 0.06 %, worst frame unchanged (~500 ms, the P04-known rig warm-up). P05 changed no Beasts runtime (a back-button style and the Escape hook).

**D16** (Rush hub first paint): reproduces in production only on the first, cold-cache entry (one 283 ms frame); warm entries show none (worst 17-33 ms). It is first decode/raster of the hub art, so it moves to Phase 06 asset work; `controller.spec` waits for settled frames before its timed tap.

## 4. Gate verdicts

| Gate | Verdict | Basis |
|---|---|---|
| P05-01 census & direction | PARTIAL | Census (157 shots, `m0-census`), design contract and D01-D17 recorded; 15 of 17 defects fixed (D08 reclassified: its count was true; D16 moved to Phase 06, §3). Inner screens of all six games captured at 1280 and 640 and reviewed (`m6-screens`), but deep flows (Tactics campaign/battle, Legends duel/adventure, Beasts journal/battle, Arena match) were not each re-reviewed with before/after pairs |
| P05-02 primitives, tokens, isolation | PASS | `src/ui/*`, token test, CSS isolation suites, select/overlay specs |
| P05-03 input ownership & arena picker | PASS (pad hardware: OWNER_VERIFICATION_PENDING) | Three `arenas.spec` failures fixed at cause; 45° cone; Escape consistency; `p05-dev-select/overlay/a11y`, `controller.spec` with mocked pad |
| P05-04 title & global utilities | PASS | `p05-dev-title`, `p05-dev-launch` (cancel, retry, double activation, exact return), `p05-dev-backlabels`, settings shots |
| P05-05 seven spaces in motion | PARTIAL | Map, travel veil and district arrival improved and filmed; per-district atmosphere/depth authoring was not done (no new environment art this phase) |
| P05-06 avatars, companions, residents, dialogue | PARTIAL | Roster 5/8/12 wrap, Bond Sanctuary fixes; the 16 avatar states, gait, companion growth and resident/dialogue pass were not reworked |
| P05-07 travel, portals, lifecycle | PASS | `nexus-b63` (portals, returns, save isolation, recovery), `p05-dev-city` travel, `p05-prod-lifecycle` |
| P05-08 Rush UI | PARTIAL | Hero select, HUD, level-up, pause, results, co-op partner row checked at 1280/640; split-screen and online HUD were not re-reviewed visually |
| P05-09 Tactics | PARTIAL | Home, options, practice reviewed; full campaign/battle workflow not re-reviewed |
| P05-10 Legends | PARTIAL | Home, champions, collection, deck select reviewed; no full card text-fit audit or duel/online pass |
| P05-11 Convergence | PARTIAL | Home, setup, compendium, records fixed/reviewed; `convergence-b60` SHORT TOURNAMENT failure open (§5) |
| P05-12 Beasts | PARTIAL | Home, records, atlas, duel reviewed; exploration/battle/evolution UI not re-reviewed |
| P05-13 Arena | PARTIAL | Home, heroes, quick setup, records reviewed and fixed; match/broadcast/replay not re-reviewed |
| P05-14 responsive, a11y, perf, lifecycle | PASS (other GPUs: OWNER_VERIFICATION_PENDING) | Layout scan 1280/640/125%/150% (no overflow, no cut text, 24 px targets), keyboard focus rings, reduced motion, touch, portrait, lazy title, same-document lifecycle; performance in §3 |
| P05-15 automated gates, compatibility, evidence | PARTIAL | Required automated gates pass; save/protocol/hash compatibility proven; one legacy online spec open; normal-speed clips cover title, city and a six-game tour, not every journey the brief lists |

Owner's subjective art acceptance is still required for every gate.

## 5. Remaining work

| Class | Item |
|---|---|
| (a) Real P05 work not done | Per-district atmosphere and depth in the seven Nexus spaces; avatar 16-state/gait/companion-growth/resident/dialogue pass; deep-flow review with before/after pairs for Tactics, Legends, Beasts, Arena and Rush split/online HUD; full Legends card text-fit audit; `convergence-b60` SHORT TOURNAMENT (`cv-over` not reached in 400 s; P05 changed no Convergence logic; last green at B60 `8db9140`; confirm at `ba9e6d1` in a separate worktree, then fix or reconcile); clips for every journey the brief lists (game home-to-result, compact per game, pad navigation, online rooms) |
| (b) Phase 06 | D16 cold first-paint decode of the Rush hub art (283 ms once); asset compression/atlases; Beasts texture/cache lifetime; general art loading cost (Tactics/Legends entry pulls 30-44 MB of images) |
| (c) Phase 07 / owner hardware | Physical controllers, audio devices, other GPUs, installer/desktop smoke, real-internet online play against Render (protocol 6), Phase 03 hardware items still open |
| (d) Owner decisions | Visual approval of all P05 changes; Rush has four selectable arenas, not six (Seam's Heart and Silent Archive are Odyssey-only by design); whether portrait play should stay "continue anyway" or be blocked per game |

## Closeout (2026-12-16)

The (a) items above were done in the local closeout `0e66e3b`..HEAD; see `PERFECTION-P05-CLOSEOUT.md` (C0-C9 and the final gate matrix: 15/15 implementation gates PASS, owner hardware/approval items still pending). The SHORT TOURNAMENT root cause and fix are in its C6 section. The table above is kept as the state at `6d3f3d2`.
