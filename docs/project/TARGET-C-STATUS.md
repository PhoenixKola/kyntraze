# Targeted Pass C: status

Brief: `prompts/kyntraze-targeted-pass-c-apex-dragon-incarnation-rig-and-premium-ui.md`. Baseline: `7bf0fcd` (Pass A and Pass B complete).
This pass changes presentation and source art only. Nothing under `src/sim`, `src/content` or the server changed (`git diff 7bf0fcd -- src/sim src/content` is empty), and `src/content/handAnchors.ts` is byte-identical. Ren's fox, Sora's phoenix, Vex's spirits, Astra's companion, Kai's Form I and II Overdrive dragons and Kai's Arena E are untouched.

## Commits

| Commit | Milestone |
|---|---|
| b0ce743 | C2 Ascendant Gallery transform picker, C4 Fracture Atlas minimap, C5 Drive-bar tick removed (item 11) |
| fa10114 | C1 rig repairs (kick, rear arm order, joint census and seal) + C7 results + C8 Evolve branch picker |
| 2756cf4, 8eb5abf | C3 Silver Rift full body + C5 living HUD and per-form icons (8eb5abf restores the icon generation log) |
| c5e68af | C6 Stillfire Dragon Incarnation |
| (closeout commit) | Incarnation parts padded for the VFX border rule and catalogued; harness switches for baseline runs (`TC_BASE`, `TB_BASE`, `TC_UNCAP`); perf spec; this report |

## Owner items

| # | Complaint | What changed | Where | Evidence (`test-results/target-c/`, see `INDEX.md`) |
|---|---|---|---|---|
| 01 | The third auto (the kick) was anatomically broken. | The fault was in the source rig, not the compositor. The knee bent backwards during chamber and recovery, the boot was counter-rotated about 115° (a dislocated ankle with a hollow boot top showing) and the shin was stretched 1.3x. Only the kicking leg's thigh scale, shin and boot channels in frames 1-12 changed. Frame count, fps, events and timing are as authored, in every form and facing, then republished. | `scripts/art/fix_kai_kick.py` (idempotent, `--check`), `art/characters/kai/*/<facing>/rig/anim-data.json`, published kick sheets | `c0/kick-*.png` (before, 4x crops), `c0/kick-east-new*.png`, `c0/kick-staged-*.png`; `c0/compare/f0-auto.png` and `f3-auto.png` (before/after strips of the real auto loop) |
| 02 | The idle boot and trouser seam was see-through. | The joint census found slits where a boot meets its cuff, and at knees and cuffs. Publish now seals them. | `scripts/art/joint_gaps.py`, hooked into `clipstage.py` publish and check | `c0/joint-gaps.json` (before: 1,264 slit frames), `c0/joint-gaps-after.json` and a fresh run (15,276 frames checked, 0 slits), `c0/seal-before-after.png` |
| 03 | The rear elbow and forearm overlapped. | In every Kai north rig the forearms and fists now draw under the upper arm and hips, so the elbow reads as the end of the sleeve and no slab lies across the back. | `scripts/art/fix_kai_north_arm_order.py`, `art/characters/kai/*/north/rig/config.json`, republished north sheets | `c0/north-arm-before-after.png`, `c0/north-walk.png` vs `north-walk-after.png` |
| 04 | The transform picker felt like an HTML popup. | It is now the Ascendant Gallery. Each form gets an angled, full-height panel with new key art, real move names read from content, and a timer rail driven by the simulation. Every legal stage works (1, 2 or 3 forms) for all five heroes, with key, click, timeout and cancel. | `src/app/ui/FormSelector.tsx`, `formGallery.ts`, `gallery.css`, `public/ui/gallery/*.webp` (masters in `art/ui/target-c/gallery`) | before `c0/base/picker/<hero>/`, after `final/final/picker/<hero>/` (four viewports, motion frames) |
| 05 | The Silver Rift body was thin. | The Rift now draws a full-bodied incision across its real width: dark shell, lit shoulders, a rolling twin-filament core with a dark split, edge lines, a root gate and an end pressure cap. It reads at tap, medium and full charge. Hit width, reach and timing come from the unchanged projection. | `src/game/render/stillfireFx.ts` `drawBeam`, `kai/kaiTex.ts` (`riftShell/Body/Core/Split`) | `c0/compare/f3-e-rift-tap.png`, `f3-e-rift-mid.png`, `f3-e-rift.png` (before/after); `c3/rift-v3-*.png`; the 11 Pass B projection tests still pass |
| 06 | The minimap was plain. | It is now the Fracture Atlas: cached cartography per arena, outlined foes, pointer markers for off-screen bosses, hazards and partner, and a signal footer. It shows the same signals as before. | `src/app/ui/Minimap.tsx`, `hud.css` | before `c0hud/base/map/`, after `final/final/map/` (every arena) |
| 07 | The ability HUD needed distinct transformed icons. | Kai's transformed tiles get painted per-form medallion icons (Q, E, R, F, V, Overdrive and the Apex evade). The bar's geometry is unchanged. | `public/ui/icons/kai{1,2,3}_*.png` (masters in `art/ui/target-c/icons`), `src/app/ui/Hud.tsx` | before `c0hud/base/slots/`, after `final/final/slots/`; slots spec (no missing icons, keycap moves 0 px on deny) |
| 08 | Stillfire Overdrive: a coiled, floating dragon. | The Dragon Incarnation replaces it, see the section below. | `src/game/render/kai/apexIncarnation.ts` and the files listed there | `c6/final/`, `c6film/`, `c0/compare/f3-od-full.png` (coil before, incarnation after) |
| 09 | The transformed HUD had no form-specific life. | Each form breathes with its own rhythm and gleam. The bar blooms once at ready, recoils on cast, sweeps on form commit and return, and denies with a shake that leaves the keycap still. P2's compact bar follows Reduced Effects. Reduced motion stops all of it. | `src/app/hud-live.css` (imported last), `Hud.tsx` flash timings | `final/final/slots/`, `c5/v2-slots-montage.png` |
| 10 | The victory and results screen clipped its title and arena. | It is now a stage-and-ledger screen with full titles, a compact metric rail and an action bar. It fits at 640x360 through 1920x1080 with real data, and every action works. | `src/app/ui/ResultsScreen.tsx`, `b35.css` | before `c0/base/results/<hero>/` (the new overflow checks fail on the old screen), after `final/final/results/<hero>/` |
| 11 | A white marker stuck out past the full Drive bar. | The 99% tick that hung past the bevel is gone, at every tested fill and width. | `src/app/ui/Hud.tsx`, `hud.css` | before `c0hud/base/drive/`, after `final/final/drive/` |
| 12 | Joint census for every hero, form and facing. | All 16 hero looks were checked. Repairs flow through publish into the derived sheets and packs. | `joint_gaps.py`, `clipstage.py`, `public/art/packs` | `joint_gaps.py` 0 slits; `packs.py check`: 96 packs up to date; `npm run characters:check`: 116 passed |
| 13 | The Ascension branch picker was generic. | It is now an Evolve screen with an illustrated scene for each of the 30 real branches, plus gain, trade-off and transformed behaviour. Choice data and behaviour are unchanged: key 2 and click pick the same paths as before, and the simulation applies them. | `src/app/ui/AscensionPicker.tsx`, `evolve.css`, `src/bridge/ascView.ts`, `public/ui/branches/*.webp` (30) | before `c0br/base/branch/<hero>/`, after `final/final/branch/<hero>/` |

## Stillfire Dragon Incarnation (item 08)

- **What it is.** During Form III Overdrive, Kai's companion merges into his sternum. A platinum veil and seam then spread over his own contour (the contour filter's skin mode), and painted glass parts unfold from body sockets:
  - a swept crest at the temples;
  - shoulder ridges, which become a back-ridge pair over the spine from behind;
  - one spine streamer (an 8-link spring chain);
  - short talon edges that bloom from the striking fist on a real `kai_auto` contact or a Reversal strike.
- **No coil, no floating head.** Form III no longer draws the coiled dragon or its strike. Form I and II Overdrive dragons are unchanged.
- **Sockets.** `scripts/art/apex_sockets.py` measures head, neck, both shoulders, pelvis and body height on every Form III frame: 120 clips, 1,666 frames, written to `public/art/kai-f3/sockets.json`. The runtime maps them through the sprite's own origin, scale, rotation and outfit padding, so the parts stay attached in every clip, facing, flight pose and split pose. Re-run the script (`--check` verifies) if the Form III sheets change.
- **Lifecycle.** The merge reveal comes from the companion's real `merge` → `gone` state. Activation brings a short contraction, an unfold and one pressure ripple. The parts withdraw over Overdrive's last 0.9 s, then one filament travels to where the companion re-forms. There is a single reform, driven by the companion's own lifecycle.
- **Motion and actions.** Parts lean back with speed and with body tilt in flight, follow hero alpha during a dash, fold during the Rift and V casts, recoil on release, and hide during the Reversal.
- **Reduced Effects** keeps the same silhouette (crest, ridges, streamer) with the glow passes and the spring-back overshoot removed. It never falls back to the coil.
- **Art.** Concept B was chosen (`art/fx/target-c/incarnation/concept-b.webp`). Concept A is a non-shipping reject. The parts sheet `parts.webp` is cut by `cut.py`: magenta key, cool platinum grade, measured roots, a 6 px clear border. Six parts ship in `public/art/fx/kai-inc/` (about 45 kB). They are catalogued as `kai-incarnation` in `src/presentation/vfxCatalog.ts`.
- **Co-op.** The partner renderer carries its own incarnation. In Ren P1 + Kai P2, Kai merges and incarnates without touching Ren's fox.

Evidence:
- Stills in `c6/final/normal` and `c6/final/reduced`: entry, idle, four facings, moving turns, dash, auto strikes, flight, natural expiry.
- Contact sheets at 1x and 3x: `c6/final-normal-1x.png`, `-3x.png`, `final-reduced-*.png`.
- Co-op captures in `c6/final/coop/`.
- Films: `c6film/incarnation-take-a.webm` (25.7 s: merge, quiet idle, four facings, turns, strikes, dash, natural expiry, reform) and `c6film/incarnation-take-b.webm` (24.7 s: merge, flight in four directions, landing, strikes, natural expiry, reform). Overdrive is never extended in a film; both report Overdrive lasting 10.0 s.
- Before/after against the coil: `c0/base/normal/` (7bf0fcd) vs `c6/final/normal/`, plus `c0/compare/f3-od-full.png`.

## Checks

- `tsc --noEmit`: clean.
- Unit tests: 2,449 passed, 12 skipped (207 files passed, 6 skipped). The run logs one vitest worker RPC timeout ("Timeout calling onTaskUpdate"); this is the known slow Pass A terrain worker timeout, not a failing test. The 11 Pass B projection tests pass and the asset-plan test passes.
- `npm run characters:check`: 116 passed.
- `python scripts/art/packs.py check`: 96 packs up to date.
- `apex_sockets.py --check`, `fix_kai_kick.py --check` and `fix_kai_north_arm_order.py --check`: up to date. `joint_gaps.py`: 15,276 frames, 0 slits.
- `npm run build`: passes (the usual large-chunk warning only).
- Pass C browser specs (`playwright.targetc.config.ts`, dev server): 24 of 24 passed in the final run. That is branch ×5, HUD ×3 (map, drive, slots), picker ×5, results ×10 (win and loss for each hero at four viewports) and the incarnation main capture. The incarnation co-op test and both film takes also pass (no console or page errors), as does the perf spec.
- Pass B regression: `tb-dev-coop` 2 of 2. The `tb-dev-kai` subset (autos, Rift tap/medium/full, Overdrive, flight) passes on both the baseline and this build.
- Couch and online co-op: `p05c-dev-rush-coop` 5 of 5.
- Legacy UI specs (results, victory, B22 UI, Ren, Sora, Astra, Stillfire, bosses, Living Fractures): 45 of 47 pass.
  - `b22-ui` "Vex transforms" failed on letter case: the Gallery writes "Riftbound" and uppercases it in CSS. Its assertion is now case-insensitive and it passes.
  - Two failures predate this pass, and Pass C touches neither screen:
    - `b22-ui` "runners records panel" expects 4 runner cards, but there are 5 since Astra (B65).
    - `living-fractures` "opt-in" expects the toggle text "off", but Pass A (0a905a7) relabelled it "Off · ranked".

## Performance (matched 44-foe scene)

`e2e/tc-dev-perf.spec.ts` runs the same scene on the 7bf0fcd baseline and on this build: Kai with 44 foes, Base autos, Apex autos and Rift, then three natural Overdrive cycles with expiry and reform. The QA hooks exist only in dev builds, so the matched scene runs on the dev servers; the production build was checked separately. Reports are in `perf/`.

| Phase | Vsync on: p50 / p95 / p99 ms, baseline → now | Uncapped p50 / p95 / p99 ms, baseline → now | Peak visible objects, baseline → now |
|---|---|---|---|
| Base | 16.7 / 16.7 / 16.8 → 16.7 / 16.7 / 16.8 | 0.8 / 1.4 / 7.0 → 0.6 / 1.2 / 2.5 | 171 → 171-181 |
| Apex + Rift | 16.7 / 16.8 / 16.8 → same | 1.1 / 2.2 / 10.6 → 1.8 / 3.8 / 12.2 | 175 → 177-179 |
| Overdrive cycles 1-3 | 16.7 / 16.8 / 16.8 → same | about 1.4 / 2.5 / 10.4 → about 2.1 / 3.8 / 12.0 | 290-326 → 195-205 |

- No frame over 33 ms in any phase, except one 33.3 ms first-use frame in the Base phase of a vsync-on run of this build (texture warm-up).
- Uncapped, the fuller Rift and the incarnation's skin filter cost about 0.6-0.7 ms more at p50 and about 1.3 ms more at p95. That is a real, measured increase, still far inside the 16.7 ms budget.
- The Overdrive display-object peak is about 100 lower, because the coil is gone.
- Texture count after each Overdrive cycle is flat: 1,194 on the baseline, 1,204 now (the ten new images). The JS heap varies run to run between 102 and 132 MB on both builds, with no upward trend.
- New startup data: `sockets.json` (112 kB) and the incarnation parts (about 45 kB), loaded only when Kai's combat set is planned.

## Notes for later

- If anyone regenerates Kai's anim-data from the dancer source, re-run `fix_kai_kick.py`. If the Form III sheets change, re-run `apex_sockets.py`. Publish seals joint gaps automatically.
- The eight `kai-o/still_*` claw and head images stay in the load set. Form III Overdrive no longer draws them, but the shared `sig_hit` path still picks frames by the form encoded on the hit, so they are not provably unused. The brief allows removal only when truly unused.
