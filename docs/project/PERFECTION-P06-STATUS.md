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

## M3 — hero art (`c805803`)

| Edit | Where |
|---|---|
| Every hero clip re-rendered or grown so nothing touches a frame edge: Kai all forms and facings, Ren/Sora/Vex east, west and north, the south Deaths of Kai F1, Ren F1/F2 and Vex F1 (new `--pad-right`, `KAI_PAD_RIGHT` in the four south rigs). Eight clips whose new render did not contain the shipped frame (Kai F2 east Dash, Ren west Death, Ren F1/F2 and Sora F1/F2 north Takeoff, Ren F2 west Hurt, Vex west Death) are published on the union of both frames, shipped pixels kept. | `public/art/{kai,ren,sora,vex}*`, art-tree twins, `clipstage.py` (`union`, `--pad-right`) |
| Astra: a new in-between pose sheet (sheet 9, ImageGen, three looks x three facings, west mirrored) adds a stagger, knee, tip and settle to Death, a rise and wave to Victory, and two float poses to the hover Fly (was one pose held). Published with `--pixels replace` to all 12 sets; frame counts, fps and events unchanged. | `art/characters/astra/poses/*/*/astra-*-p9.png`, `frames.json` (additions only), `rig/clips.py` |
| Outfits re-derived after each publish; the two Kai Form I outfits' Tactics sheets were stale (164 px vs 173) and are now current. | `public/art/outfits/*` |

Triage (`test-results/p06/triage-final`): `edge-touch` 839 (M0) → 506 (M2) → **0** in every base and outfit folder. The remaining flags (`identical-run>=3` 2,080, `few-unique-frames` 434) are deliberate holds: anticipation and impact holds, Death terminal holds, single-frame Idle/Guard stances. Reviewed as shipped-vs-staged strips at 3x for every published clip (`test-results/p06/m3-review`) and in real scenes at 1x (`final-dev/m2-*`). `parts/` untouched (ren/vex rebuild hazard checked), `handAnchors.ts` and `public/art/*-anchors.json` byte-identical to `p06-baseline`.

## M4 — companions, creatures, rivals, bosses (`c805803`, `c6d4012`)

| Asset | Finding | Remedy |
|---|---|---|
| Companion growth sheets (dragon, fox, phoenix, guardian, Orvath; 32 sheets) | Corners cut where the cutter read outside the magenta source; pivots drifted after re-centring. | `process_b68.py` pads each source with magenta, cuts with a margin, drops components whose centre lies in a neighbouring cell, and pins the pivot to the shipped manifest. |
| Enemy death strips (Aegis, Flanker) and six realm-mob death frames | Flying shards sliced by the canvas top edge. | `b23-death-slice.py` drops detached pieces under 600 px that touch an edge (bodies and floor debris kept); regenerated. |
| Warden, Seraph, six enemy sheets, 32 Beasts species, 26 NPCs, 13 guardians, rival bodies, transformations, fusions | Scanned per frame: no empty frames, no edge cuts. Rival bust portraits touch their sides by design (masked). | none |
| Beasts rigs | `p04-dev-beasts-rig` (skinned creatures in real battles) passes on the final build; lifecycle in M7. | none |

## M5 — cross-mode integration and VFX (`75f689f`)

**VFX contract.** `src/presentation/vfxCatalog.ts` (pure data): 26 groups covering all 1,425 effect images (`art/fx`, enemy and boss effects, companion fusion art). Each group states families (anticipation, aura, projectile, contact, aftermath, travel, transformation, fusion, companion, UI), blend, pivot, end behaviour, variants, owner and actual consumers; per-hero choices stay in the registered character data. `vfxCatalog.test.ts` fails on an uncatalogued image, an empty group, a consumer that does not exist or no longer references its art, an additive group no consumer draws additively, and any soft effect whose border carries a lit run of 6+ px. Exceptions are measured (pixel art: under 12 % partial alpha or under 60 px) or named (beam tiles, layered spectral parts, boss telegraph geometry). Fixture covers the rule both ways.

**Effect corrections (88 files).** Additive art on black whose glow ran into the image edge now fades to black at the border (20, Kai Overdrive, Kai presence, Ren eclipse heads). Painted glows with alpha fade to transparent, and pieces of neighbouring grid paintings are dropped (68: five fusion crest/wrap/flare sets and the Orvath burst, Ren/Vex dust, ground ring, pillar, supernova and impact bursts, core accents, ultimate and rival pillars, meteors, streaks, Astra swirl and shards). The four source slicers apply the same step so a rebuild keeps it. Before/after: `test-results/p06/m5-*.png`.

**Cross-mode matrix (final art, dev server, real consumers).**
| Context | Spec | Result |
|---|---|---|
| Rush | `p05-dev-rushrun` (1280, 640), `p05c-dev-rush-coop` (4 sizes + online two-browser), `p06-dev-m2`, `p06-dev-outfits` (8), `p06-dev-packs` (4) | pass |
| Tactics | `p04-dev-tactics` (Kai film), Tactics district | pass |
| Legends | `p04-dev-legends-actors` (Astra units), Legends district | pass |
| Convergence | `p04-dev-convergence-replay` (same log, same ticks, same picture) | pass |
| Beasts | `p04-dev-beasts-rig`, `p06-dev-lifecycle` | pass |
| Arena | `p04-dev-arena-forms` (all five heroes) | pass |
| Nexus | `p05c-dev-districts` (7), `p05c-dev-residents` (every hero Walk, hosts, Sanctuary, lifecycle) | pass |

31 P04/P05/P05c tests plus 17 P06 tests, all passing; Ren's Form II fox in all facings (`p04-dev-renfox`) included.

## M6 — packaging and load (`fc7ebee`)

`scripts/art/packs.py` packs the folders the production traces show Rush fetching one file at a time (hero sheets per form and facing, outfits, companion sheets, effect families, `b22`, enemy deaths) into lossless WebP pages: 96 packs, 2,764 files, 204.5 MB of PNG → 149 pages, 131.7 MB, max 4096 px, pixel round-trip verified, lock file of source hashes (`packs.test.ts` fails on a stale pack; clipstage rebuilds after a publish). `BootScene` (production builds, or `?packs` in dev) fetches the index, then each page once, cuts every rectangle with `createImageBitmap(..., premultiply)` and registers it under its original key: consumers, frame geometry and anchors are unchanged. A failed or undecodable page falls back to the loose files (test: 42 pages aborted or corrupted, zero texture misses). Kai base sheets load only when a fighter needs them (D06). Grid-uploaded texels equal the loose files (max diff ≤ 1).

Production trace, same machine and seed as M0 (`test-results/p06/m6-final`):
| Case | session visual req M0 → final | visual MB | HUD cold s | HUD warm s |
|---|---|---|---|---|
| astra | 1145 → 224 (−80 %) | 77.0 → 49.9 (−35 %) | 16.6 → 4.3 | 7.8 → 2.2 |
| kai | 1329 → 288 (−78 %) | 96.3 → 70.3 (−27 %) | 14.6 → 3.3 | 7.8 → 3.1 |
| ren | 1295 → 267 (−79 %) | 82.9 → 61.2 (−26 %) | 11.7 → 3.9 | 7.8 → 4.1 |
| vex | 1367 → 255 (−81 %) | 83.2 → 60.9 (−27 %) | 12.3 → 3.1 | 7.7 → 3.0 |
| astra + kai | 1732 → 398 (−77 %) | 126.9 → 87.0 (−31 %) | 10.7 → 3.9 | 11.3 → 3.8 |
| ren + sora | 1778 → 395 (−78 %) | 112.2 → 83.0 (−26 %) | 14.1 → 4.0 | 10.9 → 4.2 |

No page or console errors in any case. Title still loads only its entry script. Cost: the pages ship next to the loose files (other modes and the fallback read those), so the repository and the installer grow by ≈ 132 MB.

## M7 — resource lifecycle (`04fe629`)

Beasts rig ownership (D05) as committed: leases, LRU of 12 built meshes with full GL disposal, retryable failed loads, cancellable prewarm, context-loss replacement, no stale creature on URL change; fake-WebGL2 unit test counts every live object. Same document, four Beasts enter/battle/exit cycles: in battle `{leases 3, context, built 2, decoded 2}`, after every exit all 0, heap 30.8 → 31.3 MB. Production, three same-document cycles through all six games and the Nexus (`p05-prod-lifecycle`, final build): heap after the city 10.3 / 10.5 / 10.5 MB, 0 canvases, 0 sockets, 187 listeners each cycle. Nexus switches, leaving mid-load and missing art: `p05c-dev-residents` lifecycle passes.

## M8 — final checks

| Check | Result |
|---|---|
| `npm run typecheck`, `typecheck:core` | clean |
| `npm run test:smoke` | 8 groups passed |
| `npm test` | 2,387 passed, 12 skipped, 0 failed |
| `npm run characters:check` | passed (visual validator 0 issues; vfxCatalog, packs) |
| P06 browser specs (dev) | 17/17 |
| Cross-mode P04/P05/P05c | 31/31 |
| Production trace / lifecycle | 6/6, 1/1 |

## Gate matrix

| Gate | Status | Evidence |
|---|---|---|
| P06-01 Baseline and census | PASS | M0: census, triage, traces, defect matrix D01–D09 |
| P06-02 Metadata and validation | PASS | M1 contract and validator, fixture failures; vfxCatalog test |
| P06-03 Reusable authoring | PASS | clipstage on legacy rigs (Vex, Ren, Kai, Sora) and Astra's frame-composed sets; familiar grid edit; documented in ART-PIPELINE.md |
| P06-04 Hero body quality | PASS | D01–D03 fixed; every frame of every clip, outfit and facing triaged (edge-touch 0); every published change reviewed at 3x and in scene at 1x |
| P06-05 Motion quality | PASS | D04 (Astra): Dash, Hurt re-timed; Death, Victory, Fly given in-between poses; other clips' holds reviewed as deliberate, not regenerated |
| P06-06 Flight and fusion preservation | PASS | flight clips kept (Takeoff north grown, not redrawn); fusion art cleaned; Ren fox all facings, Arena forms, co-op and Nexus walks pass |
| P06-07 Non-player art | PASS | Bond Art icons checked clean; companion growth re-cut, enemy death shards fixed, bosses, creatures, guardians, NPCs, rivals scanned; Beasts rigs in battle pass |
| P06-08 Cross-mode integration | PASS | seven-context matrix above; anchors byte-identical |
| P06-09 VFX asset quality | PASS | catalogue + test; 88 effects corrected |
| P06-10 Packaging efficiency | PASS | −77 to −81 % visual requests, −26 to −35 % visual bytes, HUD 3–4 s |
| P06-11 Readiness | PASS | identical texture-miss sets with and without packs, page failure fallback, no prod errors |
| P06-12 Resource lifecycle | PASS | M7 |
| P06-13 Compatibility | PASS | `handAnchors.ts` and anchor JSON unchanged; no sim, save or registry change; release-rule test (no fixture in production source) passes |
| P06-14 Final quality and performance | PASS | final build traces, captures reviewed, full regression green |
| P06-15 Delivery | PASS | local commits per milestone, guides updated, `stash@{0}` kept, no review folders committed, no push |

Remaining in scope: none known. The ten Bond Art icons were scanned and viewed (framed medallions, no edge or alpha defect) and left unchanged; the ≈ 132 MB of pack pages is the accepted cost of keeping loose files as the source of truth.
