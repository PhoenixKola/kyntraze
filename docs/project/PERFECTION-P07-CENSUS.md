# Perfection Phase 07: census and defect register

Working checklist for Phase 07 (immersion, final integration, reliability and quality closeout). The results are in `PERFECTION-P07-STATUS.md`.

## Baseline

| Item | Value |
|---|---|
| Baseline | `4bb6aa8` on `main` (tag `p07-baseline`): P06 `71bf12c` plus the pack-orientation hotfix |
| Worktree at start | clean (P06 and its hotfix pushed) |
| Stashes | `stash@{0}` "p05c-c2 rebuild side effects under art/characters" (kept, untouched) |
| Asset consistency at start | `packs.py check` up to date; P06 visual validator green; `handAnchors.ts` and `public/art/*-anchors.json` equal to `p06-baseline` |
| Owner fixes pushed during the phase | `e3d8e64`, `c30c413` (pushed on the owner's request together with M1 `f9728b1`) |

## Defect register

Severity follows the brief: Critical, Important, Polish or Deliberate. "Owner" means the owner reported it during the phase.

| ID | Sev. | Location | Reproduction | Expected | Fix |
|---|---|---|---|---|---|
| D01 | Important | `src/beasts/rig/RigCreature.tsx` | Leave Beasts while creature pictures are still loading, then re-enter: the late `onload` writes into the new cache generation, and a late failure can delete a newer entry | A load publishes only into the generation that requested it; releasing the last lease cancels pending loads and idle jobs | Generation-captured loads, cancel set, idle-job set, `prewarm` no-op without a host (M1, `f9728b1`) |
| D02 | Important | `src/game/packLoader.ts` | A pack page that finishes decoding after its scene shut down still registers textures; a rectangle outside the decoded page or a refused registration leaves a missing texture; a loader can be wrapped twice | Nothing registers after shutdown; each bad slice falls back to its own loose file once; one wrapper, removed at shutdown | Stale check, bounds check, per-slice loose fallback, wrap guard (M1) |
| D03 | Important | `src/assets/packIndex.ts` | A malformed index (unsafe page/folder path, non-integer rectangle, duplicate key) is accepted | Rejected entries; shipped index validated by a test | Validation plus a test of the shipped index (M1) |
| D04 | Important | `src/core/profileStore.ts` | Delete a key while storage is unreachable, then storage returns: the old value reappears | Deletion stays in force for the session and counts as unsaved | `gone` marker kept until a real removal succeeds (M1) |
| D05 | Important | `src/app/App.tsx` | The title's QA shortcut launch whose chunk fails to download does nothing | Quick Play error with Retry | `titleLaunchFailed` (M1) |
| D06 | Important (owner) | `src/legends/ui/DuelScreen.tsx` | Open the full duel log: "You pass" and other own lines sit centred on the middle spine | Own lines on your side | The side test held a literal backspace byte instead of `\b` (`e3d8e64`) |
| D07 | Polish | `src/legends/ui/Card.tsx`, `scripts/vex-f2-heads-gen.py` | Same stray control bytes in a card keyword pattern and a script | Plain `\b` | Fixed; `src/tests/p07/sourceHygiene.test.ts` rejects C0 control characters in src, e2e, scripts and server |
| D08 | Important (owner) | `src/tactics/campaign.css`, `BattleScene.ts` | Silver Echo (any ally-target technique): the hero pickers appear ~330 px away from the heroes | Pickers on the heroes | An older `.tx-hud .tx-targets` offset is cancelled; spots follow the focus camera (`e3d8e64`) |
| D09 | Polish (owner) | `src/tactics/tactics.css`, `BattleHud.tsx` | Party card with Echo Guard and Silver Echo: the chips are clipped | All statuses readable | Chips wrap to a second row; the form chip yields while statuses show (`e3d8e64`) |
| D10 | Polish (owner) | `public/art/b33/ef_tails.webp`, `af_tail.webp` | Ren's Eclipse tails (Rush telegraph, Tactics) look smeared | Crisp tails | Redrawn (ImageGen), keyed, fitted to the shipped canvas, palette-matched (`c30c413`, `art/p07/tails`) |
| D11 | Important (owner) | Kai base east rig | Kai's side view (Rush east/west, Tactics): the near boot sits behind its cuff, with a dark gap ("black hole") | Boot under the leg | Boot attachment moved 7 px forward in the committed rig; east clips, Tactics clips, outfits and pack re-rendered (`c30c413`). All other heroes and Kai's forms checked: not affected |
| D12 | Polish (owner) | `art/characters/astra/rig/clips.py` | Astra's Idle lifts her feet off the ground near the end of the loop | Feet planted | Whole-body bob removed; the inhale key pose carries the breath (`c30c413`) |
| D13 | Polish (owner) | `src/game/render/astraFx.ts` | Astra's V (Gravity Verdict) has no build-up: only her frames change until the snap | Readable onset | Aura, halo, reach ring and sigil through the windup; closing ring, inflow and lens through the pull (`c30c413`) |
| D14 | Polish | `src/game/audio/music.ts` | The page-lifetime music director's QA log grows with every cue and stinger | Bounded | Last 64 entries kept, with a test |
| D15 | Polish | `src/game/audio/AudioBus.ts` | Silent B00 stub with no importer anywhere in the repo | Removed | Deleted |
| D16 | Lifecycle (M6) | `src/game/scenes/ArenaScene.ts` | Found by the M6 production lifecycle run: each Rush visit kept its scene and Phaser game alive (about +380 nodes, +21 listeners and +1.4 MB per visit), because the run's GameBridge, which App keeps until the next run, still held the scene's injector closure | Same-document lifecycle stable | `dispose()` clears the injector; `e2e/p07-prod-lifecycle.spec.ts` plays all six games for 5 cycles on the production build, with the same tolerances as P05 |
| D17 | Test infrastructure | `vite.config.ts` | Local game servers started through vite-node (online and reconnect specs) never began listening: vite-node's `watch: null` is dropped by Vite's config merge, so the watcher crawled every file under the root, including about 376,000 kept evidence files in `test-results/` and 140,000 in `.art-stage/` (startup used over 1.8 GB and did not finish in minutes) | Server starts in seconds | The dev watcher ignores `test-results/`, `.art-stage/` and `dist/`; the P02 reconnect specs and the four P04 online specs pass again |
| D18 | Polish (owner) | Astra Idle (`art/characters/astra/rig/clips.py`) | Hero plinth or any idle stance: part of every loop shows her with her chin up and eyes closed (the inhale key pose), reading as looking upward | Head level and eyes forward all loop, feet down | The inhale pose is replaced by a breath pose derived from the neutral pose (upper body raised 1 px); 12 Idle sets and their packs republished; `src/tests/p07/astraIdle.test.ts` (fails on the previous sheets) and a plinth capture in `e2e/p07-dev-astra.spec.ts` |
| X01 | Deliberate (owner) | Arena, Kai's E (Comet Feint) | E steps sideways first, then strikes toward the mouse | As designed | Owner: leave as is |

## Earlier in-scope items reconciled

| Earlier item | Current state |
|---|---|
| Vex dagger cut by the frame edge (P06 D02) | Fixed in P06: edge-touch 0 in every folder, validator green |
| Broken outfits (P06) | Fixed in P06; the Kai outfits were re-derived after D11 and the validator is green |
| Split-screen co-op HUD overlap (P03) | Fixed in P05 closeout; checked again in M3 |
| Short Convergence tournament result arriving before final placings (P05) | Fixed in P05 closeout; its regression is in the M4 suite |
| Bond Arts coverage (P03 filmed 1 of 10) | Verified in M3: all ten arts in the real Rush scene (`e2e/p07-dev-bondarts.spec.ts`, 10/10) |
| Earned ultimate while fused (P03) | Verified in M3 for every hero through the legal path (`e2e/p07-dev-fusedult.spec.ts`, 5/5) |
| Astra looping victory freeze in Tactics (P04) | Fixed in P04; regression kept in the Tactics suite |

## Test infrastructure, not product defects

- The pack staleness unit test once timed out on a cold disk cache (10.5 s); it passes warm.
- The Beasts fresh-journey and Arena Cup overtime browser specs have timed out under machine load. In M4 the P04 suite passed 44/44 once the online specs could start their servers again (D17).

## Baseline scenarios

Title, city travel and Quick Play into each game; Rush solo (level-up, form, flight, victory/defeat), couch co-op, a local-server match with reconnect; a Tactics battle with a technique, Link Art and KO; a Legends duel with a reactive window; a Convergence shop, combat and replay; a Beasts encounter and binding; an Arena match with goal, replay and rematch; return to the city from each.
