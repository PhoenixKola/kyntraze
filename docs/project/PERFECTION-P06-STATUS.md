# Perfection Phase 06 — animation craftsmanship, asset production, runtime asset performance

Brief: `prompts/kyntraze-perfection-phase-06-animation-and-asset-production.md`. Local only (no push, no Phase 07). Baseline `efda13a` (P05 closeout, local tag `p06-baseline`), clean tree; `stash@{0}` (P05 C2 rebuild side effects) preserved untouched. Evidence: `test-results/p06/<run>/` (ignored).

## M0 — census, baseline, triage

### Tools (new, Node/Python only, never in the game bundle)
| Tool | What it does |
|---|---|
| `scripts/asset-census.ts` | Scans `public/`: per image bytes, format, dimensions, decoded bytes, sha256, group; follows every art JSON's image references (provenance keys excluded); flags case collisions, undecodable headers, extension mismatches, path escapes, exact duplicates, broken references; joins production traces (`--trace`). Writes `census.json/.csv/.md`. |
| `scripts/anim-triage.py` | Cuts every directional hero/outfit clip into frames; flags opaque pixels on a cell edge (cropped extremity), empty frames, runs of identical frames and clips with few unique frames. Triage aid only. |
| `e2e/p06-prod-trace.spec.ts` | Production preview, fresh context per case: title, Rush start to HUD (critical), 20 s of play (deferred), then a warm start. Keeps every request with phase and size, grouped by family. |
| `e2e/p06-dev-outfits.spec.ts` | Starts a run in each of the eight outfits; fails on failed art requests or loader/texture errors. |
| `playwright.p06.config.ts`, `e2e/p06-run.ts` | P06 harness (dev 5191 + local server 2567, prod 5192 with `P06_PROD=1`, `P06_VIDEO=1` films). |

### Asset estate (`m0-census`, baseline)
7,110 public files; 6,674 images, 427.4 MB on disk, 6.5 GB if every image were decoded; 5,292 PNG, 1,379 WebP, 3 JPEG; 1,224 images under 16 KB. 25 exact-duplicate sets (0.3 MB, mostly identical outfit `runlower` sheets; dedup is not the saving). No case collisions, undecodable headers or path escapes. 3,391 distinct files were fetched by the six traced Rush sessions.

### Rush baseline (`m0-trace`, production, RTX 3070 Ti ANGLE D3D11, 1280x720, seed 22)
| Case | critical visual req | MB | deferred req | MB | session req | MB | HUD cold s | HUD warm s | play p95/p99 ms | heap MB |
|---|---|---|---|---|---|---|---|---|---|---|
| astra | 1075 | 71.4 | 70 | 3.8 | 1145 | 75.2 | 16.6 | 7.8 | 16.8 / 16.8 | 48.1 |
| kai | 1242 | 89.2 | 87 | 4.8 | 1329 | 94.1 | 14.6 | 7.8 | 16.7 / 16.8 | 57.5 |
| ren | 1230 | 76.1 | 65 | 4.8 | 1295 | 81.0 | 11.7 | 7.8 | 16.8 / 16.8 | 55.0 |
| vex | 1301 | 77.5 | 66 | 3.8 | 1367 | 81.2 | 12.3 | 7.7 | 16.8 / 16.8 | 56.5 |
| astra + kai | 1588 | 115.4 | 144 | 8.6 | 1732 | 124.0 | 10.7 | 11.3 | 16.7 / 16.8 | 72.8 |
| ren + sora | 1682 | 102.0 | 96 | 7.6 | 1778 | 109.5 | 14.1 | 10.9 | 16.7 / 16.8 | 73.9 |

Largest request families in every run: per-frame enemy/boss art `art/b22` (248 files, 15 MB), effect groups `art/fx/b21` (120, 12.5 MB), one PNG per clip per direction per form for every fighter (≈100-140 per form), Kai base sheets loaded for every fighter (69 files, 4 MB in an Astra run), Kai form effect sets (`fx/kai-o` 120 files, 22 MB). Warm starts still make ≈1,100 cache requests and take 7.8 s. The other five games' entry, frame pacing and same-document lifecycle baselines are the P05 closeout measurements on identical code (`test-results/p04-closeout/perf/p05c-c9`, `test-results/p05/p05c-c9-prod`).

### Defect matrix (M0 triage; remedies land in the named milestone)
| ID | Severity | Asset | Problem (verified) | Remedy |
|---|---|---|---|---|
| D01 | critical | all 8 outfits | Stale B22 recolours. Kai outfits: Lunge/Uppercut/Slam sheets never exported (54 loader errors per run). Ren outfits: manifests re-copied with new frame sizes over old sheets, so Idle/Run/Dash/… get zero frames (≈245 errors per run). Vex: 54 zero-frame textures. Sora: west Dash zero frames. Outfit sets also lack every flight clip, Walk, Vex Strike1-4/Guard/Riposte and predate the P04 forearm/waist repairs. | M3: regenerate all outfit sets from the current base sheets through the staged pipeline; outfit manifests validated against sheets (M1). |
| D02 | important | Vex all forms, south | Dagger tip cut by the left cell edge (Walk, Run, RunPunchUpper 38 frames, Riposte, Dash, Death, Victory, Strike1/2, CastQ/R). | M2/M3: re-render with a wider canvas, origin preserved. |
| D03 | important | transformed forms + Death | Render canvas too small: hair/arms cut at the top (Kai F1 Transform/Victory, Ren F2 Sphere/Takeoff, Sora F2 Takeoff, Vex F1 Sphere/Glide) and sideways Death falls cut at east/west edges for every hero (Sora F2 long hair cut straight). 116 clips with ≥12 px of cut silhouette. | M3: selective re-render of the affected clips with padded canvas. |
| D04 | review | Astra all forms | Frame-based clips with few unique frames (CastE, CastR, Ult, Dash, Hurt, Death, Victory, Fly, Fuse: ≈4 unique). Holds may be intentional. | M3: review at 1x; add intermediate poses where it reads as stutter. |
| D05 | critical (engineering) | Beasts `RigCreature.tsx` | Module-global image/decoded/built maps never evicted; UV and index buffers not retained or deleted; failed image promise cached forever; prewarm not cancellable; context loss poisons the shared context permanently; stale `ready` image on URL change. | M7. |
| D06 | important (load) | Rush body | Every fighter's renderer is created on Kai base textures, so Kai base sheets/manifests load in every run. | M6/M7. |
| D07 | important (load) | Rush families | Per-frame and per-clip files (b22, b21, hero clips, fx sets) dominate request count. | M6 atlas packing. |
| D08 | engineering | `RegisteredHeroView` | Generic registered-hero view still reads `ASTRA.fly.lift`. | M1. |
| D09 | engineering | `verifyAssets` | Checks Idle/Run of base manifests only; outfit manifests, all clips, events and sheet geometry unchecked (D01 shipped undetected). | M1. |

## M1 — one visual asset contract, complete validation

| Change | Where |
|---|---|
| Shared clip contract: per-clip geometry resolution, facing/clip rules, event bounds, terminal/loop rules, sheet cell layout, foot slack. Pure (no DOM/engine/fs). Both Rush readers (`parseKaiManifest`, `parseProfileManifest`, `clipFrame`, `profileClipFrame`) and both validators now use it; the readers keep their authored clip lists, act maps and errors. | `src/presentation/clipContract.ts` |
| Whole-graph validator: every form x facing manifest of the published roster, every clip in it (exact-case sheet, PNG/WebP header, cells inside the sheet, events inside the clip, Death holds, per-clip frame complete), required body clips (Idle, Run, Walk, Hurt, Death, Dash, + Transform on transformed stages), non-empty body frames (PNG decode), every outfit set against the base set it re-colours (same clips, geometry, timing, sheet size), safe paths (no `..`, absolute or link escape). Companions: 5 families x 3 growth stages (4x3 / 4x4 grids, pivots, one sheet per hero form, spirit-armour pairs) and registry appearance names agreeing with the bonds naming. | `src/characters/visualAssets.node.ts`, `png.node.ts` (dependency-free PNG decoder) |
| `verifyAssets` (UC11) geometry now goes through the contract instead of its own copy. | `src/characters/verify.node.ts` |
| Outfit coverage is one rule (`OUTFIT_STAGES`/`outfitCovers`) read by the Rush resolvers and the validator, instead of a `form === 'f2'` special case. | `src/assets/skin.ts` |
| Registered-hero presentation (stage hover, bob, afterimage colour, flight lift) is optional typed profile data with neutral defaults; the generic view no longer imports Astra's kit or caps stages at 2. | `heroProfile.ts`, `registeredHero.ts`, `astraRegister.ts` |
| **D01 fixed**: all eight outfit sets re-derived from the current base sheets with the staged tool `scripts/art/outfits.py` (dry run by default; `--publish` swaps folders atomically with backup/rollback; deterministic: 35 of 48 untouched Ren sheets came out byte-identical to the shipped ones). Outfits now carry Walk, every flight clip, Vex's strikes/guard/riposte, Kai's kit, and the P04 forearm/waist repairs; 40-44 stale `ren_*` files in the Vex outfit folders are gone. | `public/art/outfits/*` |

Validation: the validator reports 0 issues on the shipped roster (all base sets were already clean; the 2,618 issues were all outfits, including the exact runtime failures). `e2e/p06-dev-outfits.spec.ts` 8/8 (was 0/8). `npm run characters:check` 97 passed (was 91): new fixture tests for wrong facing, out-of-range event, incomplete per-clip frame, sheet too small, missing and wrong-case sheet, unsafe path, malformed JSON, missing Walk, looping Death, transparent body frame, outfit missing clip / drifted geometry / drifted timing / missing folder, drifted companion appearance and missing stage sheet.

## M2 — reusable authoring and selective publishing

One CLI, `scripts/art/clipstage.py` (`list`, `render-rig`, `render-astra`, `render-fam`, `diff`, `publish`, `publish-fam`, `check`). A render or rebuild always lands in `.art-stage/<kind>-<stamp>/` (gitignored); `publish` is a dry run until `--apply`, refuses any clip whose frames, fps, loop, events, `hold_last_frame` or terminal would change, touches only the named clips (clips added by other tools, such as Tx* and Fly*, stay as shipped), backs up every replaced file into the stage, restores it on failure, asserts the gameplay anchor files (`handAnchors.ts`, `public/art/*-anchors.json`) are byte-identical, and re-derives the outfit sets that re-skin a published folder. Same sources give byte-identical stages (checked by re-rendering Vex base twice).

| Finding / edit | Where |
|---|---|
| Root cause of "a rebuild changes the art": `anim.export` regenerates the pre-B54 poses (no `POSE_STYLE`) and the P04 Death lives only in the committed `anim-data.json`. The rig path now renders the committed pose data; clips missing from it (Walk) are exported with the family's `POSE_STYLE` and appended. The `*_fit.py` part re-cut never runs; renders work on a staged copy of `parts/` and `rig/`. | `clipstage.py render-rig` |
| `--pixels keep`: the shipped frame is pasted back over the widened render, so every pixel inside the old frame stays shipped (the P04 waist patch, later strike repaints) and only the uncovered margin is new; a seam check bounds the join (max 24 px per frame; observed 0-20). | `clipstage.py publish` |
| **Legacy rig (Vex, Ren)**: south re-rendered with 48 px left headroom; 54 clips published across Vex base/I/II and Ren base/I/II (locomotion Run/Walk, attack and recovery Riposte, Strike1-3, CastQ/R, BasicPunch, RunPunchUpper, Dash, Hurt, Death, Victory, Transform). Vex's dagger, fist and blade arcs are no longer cut. Base-folder edge-cut frames 839 → 506 (Vex 389 → 101, Ren 168 → 123); clips cut by ≥ 12 px 112 → 97. Remaining: Kai and Sora families and the flight clips' top headroom (M3). | `public/art/{vex,ren}{,-f1,-f2}/south`, art-tree twins, Vex/Ren outfits |
| **Astra (frame-composed)**: Dash and Hurt re-timed in the clip library (same frame counts and events): Dash lifts, floats and lands with a squash instead of holding one pose for 5 frames; Hurt shakes on impact, sinks and eases up through the inhale pose instead of snapping to Idle. Published for 3 forms x 4 facings; every other Astra clip and the Tx*/Fly* clips untouched. | `art/characters/astra/rig/clips.py`, `public/art/astra*` |
| **Companions (cell grids)**: the growth-sheet cutter recentred each pose into a fixed cell and clipped what crossed it; it now clamps the shift for poses that fit (poses already cut in the source keep theirs). Only cells whose drawing moved are published (20 sheets; e.g. dragon Stage II move frame, Orvath Stage III halo); grid geometry unchanged. Cut px: dragon II 43 → 8, Orvath III 85 → 17, guardian III 19 → 13. Dragon II strike cell 9 is cut in the generated source (M4). | `art/fam/b68/process_b68.py`, `public/art/fam/*_s[23]_*` |
| Variable clip geometry: fixture test (a clip with its own wider frame and origin validates, draws its body on the same world point, and a widened sheet missing cells is rejected). | `src/tests/characters/visualAssets.test.ts` |
| Results screen victory/defeat pose now centres on the clip's ground origin, so a widened clip no longer shifts the hero. Every other reader already resolves per-clip frame and origin (audited: Rush, Nexus, Tactics, Legends, Convergence, Arena, loading, party select; every published clip carries its own frame and origin). | `src/app/ui/ResultsScreen.tsx` |

In use (`test-results/p06/m2-inuse`, `e2e/p06-dev-m2.spec.ts` 3/3): Rush Vex runs south on the 170 px Run (dagger whole), Rush Astra dashes on the re-timed Dash, Nexus Vex avatar walks on the widened Walk; no errors or failed requests. `npm run characters:check` 99 passed, typecheck clean.
