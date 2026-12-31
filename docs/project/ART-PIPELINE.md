# Art Pipeline · Source truth and approvals

> The sections after the first heading below are the B00 history. The current workflow is **Production workflow (Phase 06)** at the end of this file.

No user-approved final character art was attached to this B00 request. **All included PNGs are synthetic engineering stand-ins drawn with Pillow.** The generator script is under `art-source/create-placeholders.py`. `public/art/placeholders/provenance.json` marks them unapproved.

Next gates: (1) user supplies/approves exact original Kai master; (2) Codex generates original four-direction source views and separate joint-complete parts through an authorized real image tool, not fake SVG/ImageGen claims; (3) Claude Code validates directional rigs in Blender; (4) render frame sheets with pixel-perfect transparency and consistent feet anchors; (5) inspect normal-speed motion *inside* the Phaser arena. The previously discussed side-profile Blender cutout toolkit cannot be assumed to support north/south/east/west without new engineering.

**Kai SOUTH status (2026-11-13):** `art/characters/kai/base/production-south-candidate/` holds a candidate SOUTH set (ImageGen source sheets with provenance, native-scale parts, a packed Blender rig, Idle / Run / BasicPunch sprite sheets and a manifest). It is **not owner-approved** and is **not integrated** into the game; the placeholders above are still what the game renders. See that folder's `STATUS.md`.

The `src/assets/animationManifest.ts` contract is B00's **v1 debug adapter only**. A production frame manifest requires per-animation sheet URI, dimensions, frame count, FPS, origin, collider profile, source and event markers. B03 should version and migrate this schema rather than silently overloading debug texture paths.

## Production workflow (Phase 06)

Everything below runs locally with Python 3.12 + Pillow (WebP), Blender 5.2 for rig renders (`BLENDER` env, default `F:\Blender\blender-5.2.3-windows-x64\blender.exe`) and Node for the checks. No tool is imported by the game. Sources live under `art/`; `public/art/` is what ships; every staging run lands in `.art-stage/` (gitignored) with its own backup.

| Task | Command | Notes |
|---|---|---|
| See which source tree feeds which shipped set | `python scripts/art/clipstage.py list` | hero x form -> source -> `public/art/<set>/<dir>` |
| Re-render a hero clip set | `python scripts/art/clipstage.py render-rig HERO FORM [--dir east] [--pad-left N] [--pad-right N] [--pad-top N]` | Kai, Ren, Sora, Vex (all forms, every facing). Renders the committed pose data; never re-cuts `parts/`. |
| Rebuild Astra's frame-composed clips | `python scripts/art/clipstage.py render-astra [--form base dom emp]` | Clip timing in `art/characters/astra/rig/clips.py`; pose sheets in `art/characters/astra/poses/<look>/<dir>/` (sheet 9 = in-between poses). New pose sheets: `art/characters/astra/scripts/make_poses.py` through `scripts/gen-image.py` (ImageGen; set `CODEX_BIN` if Codex moved). |
| Review a stage | `python scripts/art/clipstage.py diff STAGE` | geometry, pixel, seam and edge report plus review strips |
| Publish | `python scripts/art/clipstage.py publish STAGE --clips edges\|changed\|A,B [--pixels keep\|replace] [--apply]` | Dry run without `--apply`. `keep` preserves every shipped pixel inside the old frame and grows the frame to contain both; `replace` is an intended pose/timing edit. Refuses frame/fps/event changes; asserts gameplay anchors unchanged; re-derives outfits and rebuilds packs. |
| Companion growth sheets | `python scripts/art/clipstage.py render-fam [ID ...]` then `publish-fam STAGE [--apply]` | `art/fam/b68/process_b68.py` cuts magenta sources with a margin and pins each pivot to the shipped manifest. |
| Arena moves (slide, knockout, sky) | `python art/p03/tools/arena_gen.py`, then `python art/p03/tools/posekit.py extract FOLDER VIEW arena\|sky` and `build FOLDER arena\|sky` | Sets `arena` (all 16 looks) and `sky` (the five base heroes), clips `Ar*`. The raw sheets stay on disk only; clips are built from the committed `frames/`. After a `kai-f2` build run `kai_f2_tone.py`, then outfits and packs. |
| Outfits | `python scripts/art/outfits.py [--outfit ID] [--form FOLDER] [--publish]` | Re-colours the current base sheets; dry run lists changed sheets. |
| Effect edges | `python scripts/art/fx_edge_fade.py [--alpha] [--apply] FILE...` | Additive art on black: fades colour to black at the border. `--alpha`: painted glow with alpha, drops pieces of neighbouring grid cells and fades alpha. Never for character sprites. |
| Enemy death strips | `python scripts/b23-death-slice.py` | Detached shards sliced by the canvas edge are dropped whole. |
| Rush load packs | `python scripts/art/packs.py build` / `check` | Run after any change to packed art (clipstage does it for you). `plan TRACE...` re-derives which folders are packed from `e2e/p06-prod-trace.spec.ts` traces. |
| Validate | `npm run characters:check`, `python scripts/anim-triage.py OUT` | The visual validator covers every clip, outfit and companion stage; `vfxCatalog.test.ts` covers every effect image (group, consumers, blend, border); `packs.test.ts` fails on stale packs. |

Rules that bite:
- A clip widened for headroom keeps its ground origin; Rush, Nexus, Tactics, Legends, Convergence, Arena and the results screen read the per-clip frame and origin.
- South rigs take `KAI_PAD_LEFT`, `KAI_PAD_RIGHT` and `KAI_PAD_TOP` (set by `--pad-*`); renders are trimmed, so the pad only stops cuts.
- Tactics `Tx*` clips are built by `art/tactics/build_hero_clips.py`, not clipstage; it verifies Idle re-renders identically.
- New effects: add the image to an existing group in `src/presentation/vfxCatalog.ts` (or a new group with its families, blend, pivot, end, variants, owner and consumers). Painted glows must not touch the image edge; the test tells you which file and side.
- Packs are additive: loose files stay the source of truth and the fallback, and other modes still read them.

## Phase 07 notes

- Base Kai east: the near boot is drawn 7 px forward so it sits under the trouser cuff. The committed `east/rig/config.json` carries the shift (clipstage `render-rig` never regenerates it). Anything that rebuilds the config through `make_config.py` must set `KAI_BOOT_DX="east:boot_n:7"`, as `art/tactics/build_hero_clips.py` does for Kai. After a `Tx*` rebuild, re-derive the outfits (`python scripts/art/outfits.py --form kai --publish`).
- A fresh base Kai east `Walk` export differs from the authored P05 Walk. Publish named clips (`--clips A,B`), not `Walk`.
- Ren's Eclipse tails (`public/art/b33/ef_tails.webp`, `af_tail.webp`) are authored in `art/p07/tails/`. `process_tails.py` keys the ImageGen image, fits it to the shipped canvas box and matches the palette; the previous files are kept as `*.shipped.webp`.
- Astra's Idle is frame-composed in `art/characters/astra/rig/clips.py` from her neutral pose and a breath pose (`p1_1b`, derived in `build_sheets.py`: the neutral pose with everything above the waist raised 1 px). There is no body bob, so her feet stay on the ground, and no chin-up inhale pose, so she doesn't look upward. Tactics falls back to the same Idle sheet. `src/tests/p07/astraIdle.test.ts` checks the ground line and head of every frame.
- `.art-stage/` (clipstage staging) and `test-results/` are kept on disk but ignored by the Vite watcher. Staging folders can be cleared after a publish; evidence is never deleted.
