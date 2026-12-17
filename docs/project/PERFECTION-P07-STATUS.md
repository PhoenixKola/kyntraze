# Perfection Phase 07: immersion, final integration, reliability and quality closeout

Brief: `prompts/kyntraze-perfection-phase-07-immersion-and-final-quality.md`. This is the last phase of the perfection roadmap. The defect register with reproductions is in `PERFECTION-P07-CENSUS.md`. Evidence lives in `test-results/p07/` and the run folders listed in `test-results/p07/INDEX.md` (ignored, never committed).

| Item | Value |
|---|---|
| Baseline | `4bb6aa8` (tag `p07-baseline`): P06 plus its pack-orientation hotfix; clean tree |
| Final code commit | `38e8000` (this report and the guides follow in one documentation commit) |
| Stashes | `stash@{0}` kept untouched |
| Push | `e3d8e64` and `c30c413` (owner fixes) were pushed during the phase on the owner's request; the rest was pushed at the end on the owner's request |

## Fixes by milestone

**M0 census (`7b2695b`).** The defect register has 18 entries (D01–D18) and one deliberate item (X01, Kai's Comet Feint in Arena, kept as is at the owner's request). Earlier in-scope items are reconciled.

**M1 resource and recovery boundaries (`f9728b1`).**
- D01 Beasts creature art: a load publishes only into the cache generation that requested it. Releasing the last lease cancels in-flight loads and queued idle work. Late, stale or failed completions can neither refill nor remove a newer entry.
- D02 Rush packs: pages register nothing after their scene shuts down. A rectangle that doesn't fit, or a refused registration, falls back to its own loose file once. A loader is wrapped once and restored at shutdown.
- D03 pack index: unsafe paths, malformed rectangles and duplicate keys are rejected.
- D04 profile storage: a deletion that can't reach storage stays deleted for the session and counts as unsaved.
- D05 title QA launch: a failed download shows the Quick Play error with Retry.
- Tests cover held, late-firing and failing loads, re-entry, two leases and context loss, plus a browser test with creature art held across exit and re-entry.

**Owner fixes (`e3d8e64`, `c30c413`, `46b505b`).**
- D06/D07 Legends: the full duel log puts your lines on your side again; stray control bytes are removed from the code and a hygiene test now blocks them.
- D08/D09 Tactics: the Silver Echo pickers sit on the heroes, and status chips wrap instead of being clipped.
- D10 Ren: the Eclipse tails are redrawn crisp.
- D11 Kai: the near boot sits under the trouser cuff in the base side view, across Rush, Tactics, outfits and packs.
- D12/D13 Astra: the Idle no longer lifts her feet, and V (Gravity Verdict) has a visible build-up.
- D18 Astra: the Idle no longer shows the chin-up pose that read as looking upward. A new pixel test checks the head and ground line of every frame, and fails on the old sheets.

**M2 feedback and audio (`7b2695b`).**
- D14: the music director's QA log keeps only its latest 64 entries.
- D15: the unused `AudioBus.ts` stub is removed (no references anywhere).
- The P05 district captures (entry, moment, reduced effects) were reviewed for all seven spaces; no environmental defect was found that needed a correction.

**M3 Rush (`7b2695b`, `7c28862`, `3729621`).**
- All ten Bond Arts work in the real Rush scene.
- The earned ultimate can be cast while fused for every hero through the legal path, and the fusion outlasts it.
- Rival Hunt (3 rivals), the Odyssey rival detour, online reconnect (lobby and mid-run drops, Rival Hunt room, a transport that never returns), local co-op and the co-op HUD at four sizes all pass.
- D17 test infrastructure: local game servers started through vite-node never began listening. Vite's file watcher crawled about 376,000 kept evidence files and 140,000 art-staging files, because vite-node's `watch: null` is dropped by Vite's config merge. The watcher now ignores `test-results/`, `.art-stage/` and `dist/`.

**M4 five other games.**
- The P04 mode-journey suite passes 44/44 on the final code, covering Tactics, Legends, Convergence, Beasts and Arena (flows, forms, online two-browser rooms, rematch).
- The four online specs failed only while D17 stopped their servers.

**M5 Nexus and UI.**
- The P05 Nexus/UI suite passes 115/115: title, city, launch and failed-download retry, homes, screens, select, accessibility, back labels and overlays.
- The P05 closeout suite passes 23/23: districts, residents, Legends fit and result, Convergence records and probe, Rush co-op.
- The CSS isolation specs pass 4/4.

**M6 lifecycle and performance (`877b756`).**
- D16: every finished Rush run kept its scene and Phaser game alive, because the run's GameBridge (kept by App until the next run) held the scene's injector closure. The cost was about 380 DOM nodes, 21 listeners and 1.4 MB per Rush visit. `dispose()` now clears the injector.
- The new production lifecycle test enters and leaves all six games through their own exits, cycle after cycle, in one document.

## Lifecycle (production build, one document, all six games per cycle)

| After cycle | Canvases | Sockets | AudioContexts | DOM nodes | Listeners | Heap MB |
|---|---|---|---|---|---|---|
| title | 0 | 0 | 1 | 169 | 172 | 3.8 |
| 1 | 0 | 0 | 2 | 768 | 807 | 17.5 |
| 2 | 0 | 0 | 2 | 814 | 883 | 18.8 |
| 3 | 0 | 0 | 2 | 806 | 879 | 19.1 |
| 4 | 0 | 0 | 2 | 819 | 885 | 19.3 |
| 5 | 0 | 0 | 2 | 820 | 885 | 19.5 |

- The counts level off after a one-time step on the second Arena visit (a cache filled on first use).
- Before D16, the growth was linear at about +585 nodes, +138 listeners and +0.4 MB per six-game cycle.
- Tolerances are the same as P05's.
- No page errors.

## Performance (production preview, RTX 3070 Ti ANGLE D3D11, 1280x720, seed 22; P06 final → P07 final)

| Case | Visual requests | Visual MB | HUD cold s | HUD warm s | Play p95/p99 ms | Frames > 50 ms (of 1200) | Heap MB |
|---|---|---|---|---|---|---|---|
| astra | 224 → 224 | 48.8 → 48.7 | 4.3 → 2.1 | 2.2 → 2.1 | 16.8/16.8 → 16.7/16.8 | 1 → 0 | 46.6 → 47.8 |
| kai | 288 → 288 | 68.6 → 68.6 | 3.3 → 2.1 | 3.1 → 2.0 | 16.7/16.8 → 16.7/16.8 | 0 → 1 | 70.0 → 61.9 |
| ren | 267 → 267 | 59.7 → 59.7 | 3.9 → 2.0 | 4.1 → 2.0 | 16.7/16.8 → 16.7/16.8 | 0 → 0 | 58.5 → 57.2 |
| vex | 255 → 255 | 59.4 → 59.4 | 3.1 → 2.4* | 3.0 → 2.1* | 16.7/16.8 → 16.8/16.8* | 0 → 0* | 62.7 → 62.1 |
| astra + kai | 398 → 403 | 85.0 → 84.9 | 3.9 → 3.7 | 3.8 → 3.7 | 16.7/16.8 → 16.7/16.8 | 1 → 1 | 70.6 → 74.5 |
| ren + sora | 395 → 395 | 81.0 → 81.0 | 4.0 → 3.9* | 4.2 → 3.7* | 16.7/16.8 → 16.8/16.8* | 0 → 1* | 69.0 → 67.3 |

\* Median of three runs. The first run showed Vex p99 at 33.3 ms (2 slow frames) and a Ren + Sora cold start at 4.6 s; neither repeated.

- The P06 loading gains are kept and no art is missing.
- The trace runs had no errors.

## Final checks (final tree)

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run typecheck:core` | clean |
| `npm run test:smoke` | 8 groups passed |
| `npm run characters:check` | 116/116 |
| `npm run build` | built |
| `npm test` | 2,415 passed, 12 skipped (the same 12 as at the baseline), 0 failed |
| Separation guard (`npx vite-node scripts/p02-separation.ts`) | 257 client files, no leaks, no harness in `dist/`; built server refuses fixture rooms, stale and forged clients |
| CSS isolation (`css-ownership` unit, `p01-css-leak`, `p01c-dev-css`) | pass (1 + 3 browser) |
| P07 browser specs | Tactics pickers and chips; Astra V and plinth (2); Bond Arts 10/10; fused ultimate 5/5 |
| P02 Rush specs (odyssey, rival, reconnect) | 7/7 |
| P03 crowded co-op, P05c Rush co-op | 1/1, 5/5 |
| P04 mode journeys | 44/44 |
| P05 Nexus/UI, P05c closeout UI | 115/115, 23/23 |
| Production trace, production lifecycle | 6/6 (plus 2×2 repeats), 1/1 (5 cycles) |

## Compatibility

- No save ID, profile key, registry entry, protocol message or simulation rule changed.
- The anchors (`src/content/handAnchors.ts`, `public/art/*-anchors.json`) are byte-identical to the baseline.
- The art changes are presentation only: Kai's boot position, Ren's tails, Astra's Idle and V effect. Hit areas, timings and results are unchanged.
- The server and protocol are untouched. The only engine-side code change is D16 (dispose clears an injector). The Vite change affects only the dev file watcher.
- No dev fixture or QA hook ships in the production build (separation guard).

## Gate matrix

| Gate | Status | Evidence |
|---|---|---|
| P07-01 Baseline and closure inventory | PASS | Census: baseline tag, stash kept, D01–D18 with reproduction, earlier items reconciled |
| P07-02 Beasts resource ownership | PASS | D01 unit tests (held, late, failing loads, re-entry, two leases, context loss) and the browser re-entry test |
| P07-03 Rush pack reliability | PASS | D02/D03 unit tests; traces show unchanged pack requests and no missing art |
| P07-04 Recovery and persistence | PASS | D04/D05 tests; failed-download retry specs in the P05 suite |
| P07-05 Immersive feedback | PASS | D10–D14, D18 fixed; Astra V build-up captured; district review |
| P07-06 Rush integration | PASS | Bond Arts 10/10, fused ultimate 5/5, rivals, Odyssey, reconnect, co-op |
| P07-07 Tactics | PASS | D08/D09; P04 Tactics journeys |
| P07-08 Legends | PASS | D06/D07; P04 Legends journeys and online duel; P05c Legends fit and result |
| P07-09 Convergence | PASS | P04 Convergence journeys and online table; P05c records |
| P07-10 Beasts | PASS | D01; P04 Beasts journeys and online duel |
| P07-11 Arena | PASS | P04 Arena flows (drill, co-op, overtime, rematch, Cup), forms, online room |
| P07-12 Nexus and franchise UI | PASS | P05 115/115, P05c 23/23, CSS isolation, seven districts reviewed, Astra plinth |
| P07-13 Performance and lifecycle | PASS | D16; lifecycle table; trace comparison |
| P07-14 Compatibility and regression | PASS | Final checks above; compatibility section |
| P07-15 Final delivery | PASS | This report, `PERFECTION-ROADMAP-COMPLETE.md`, CHANGELOG, ART-PIPELINE notes, evidence index, scoped commits |

## Commits

`f9728b1` M1 · `e3d8e64` owner fixes (Legends, Tactics) · `c30c413` owner fixes (hero art, Astra V) · `7b2695b` M0 census, audio, Bond Arts · `7c28862` fused ultimate · `877b756` M6 lifecycle · `3729621` dev watcher · `46b505b` Astra Idle · `38e8000` hygiene test · documentation commit.
