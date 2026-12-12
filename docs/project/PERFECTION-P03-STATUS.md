# Perfection Phase 03: Rush combat and presentation, status

Baseline: `8ad35fd` (Phase 02, pushed). Phase 03 work is on `main`, `177a483` to the commit that adds this file; see `git log 8ad35fd..HEAD`. The owner asked for the whole phase on `main` with one push at the end. That push redeploys Render. The protocol is still 6, so there is no client/server break.

Evidence is local and gitignored. Real-GPU films are in `test-results/p03-<run>/` (`playwright.p03.config.ts`, dev server, `e2e/p03-dev-*.spec.ts`). SwiftShader runs are in `test-results/p02/p03-*` and `perf-p03-after*` (`playwright.p02.config.ts`). Start with `test-results/p03-index/INDEX.md` (every run) and `PLAYLIST.md` (seven showcase clips). Per-row detail is in `PERFECTION-P03-COVERAGE.md`.

Labelled QA setup: `?qa=1` on the dev server only. Specs may raise survival, fill Drive, Overdrive or ultimate charge, unlock Form II, and spawn still training foes. All moves are real key presses at normal speed.

## Verdict

PARTIAL: 11 of 15 gates PASS, 4 PARTIAL (P03-04 moved to PASS in the follow-up below). Every primary workstream changed visibly:
- flight
- transformations
- ultimates
- fusions
- Mastery
- rivals and telegraphs
- audio routing
- loading

The partial gates come down to the following:
- One of the ten Bond Arts was filmed.
- Ultimates were not filmed fused or in online co-op.
- Online two-browser Rival Hunt was not re-run.
- The split-screen co-op HUD was not inspected.

Artistic acceptance is the owner's.

## Gates

| Gate | Result | Evidence and code | Residual limitation |
|---|---|---|---|
| P03-01 baseline and inventory | PASS | Before captures `p03-baseline-3` (5 heroes, base and transformed, 1920 and 960, hover and cruise); inventory and findings per row in `PERFECTION-P03-COVERAGE.md` | — |
| P03-02 ground motion | PASS | `flightFx.ts` ground beats, base-form element sets, dash trail cut to 3; `p03-gr-1`, `p03-gr-2` | 6 of 16 states filmed; the beats are one shared path |
| P03-03 flight | PASS | `flightPresentation.ts`, `flightFx.ts`, pose kit `art/p03/tools/posekit.py`, Fly clips for all 11 forms; `p03-fl-1/2/3` (all 11 forms: launch, hover, turns, slam, safe land); unit `src/tests/p03/flight.test.ts` | Software and one GPU only; no controller |
| P03-04 abilities | PASS | All 16 states filmed (`p03-mv-3`, `p03-tele-2`); fixes to Bloodstar zone, needles, Zero Horizon orbs, Oathbreaker Seal, Meteor Drive and Meteor Rush markers, enemy hit flash; follow-up core-ability pass (below): `p03-core-*` films | Ren's Ashen Eclipse and Sora's Seraph keep their own Q/V art; Ren and Sora base E/R unchanged |
| P03-05 earned ultimates | PARTIAL | `ultFx.ts` and five ImageGen element sets; `p03-u-2` (5 heroes, base and transformed), `p03-u-4/5` (after deferred loading), `p03-coop-2` (Astra in local co-op) | Not filmed while fused or in online co-op |
| P03-06 transformations | PASS | `revealFx.ts`; flashes removed; hit flash from real HP loss; `p03-rv-5` (all 11 entries and reverts), `p03-rv-6` | Seraph's thin white rings and Astra's authored pale morph remain |
| P03-07 fusions | PASS | `orvathSpirit.ts` segments, Kai merge, Ren fox back view (`renFox.ts`); `p03-fu-1` (all 11 forms, Stage I/II/III looks, merge, active, flight, expiry, reform), `p03-fu-4`, `p03-fu-5` | Reconnect is covered by the Phase 02 tests only, not re-filmed |
| P03-08 companions, Bond Arts, Mastery | PARTIAL | `masteryFx.ts`; `p02/p03-mastery` (5/5 heroes, real keys), `p02/p03-mastery-ba2` (Bond Arts + Mastery + Overdrive fusion, reform) | One of ten Bond Arts filmed |
| P03-09 rivals, enemies, bosses | PARTIAL | `rivalRenderer.ts` with three ImageGen element sets; `teleDraw.ts` danger zones for rivals, bosses, Living Fractures and arena hazards; `p02/p03-rival3` (3/3: phase, fusion, clash won and lost, reform, defeat) | Online two-browser Rival Hunt not re-run; Warden and Null Seraph art unchanged (authored image telegraphs) |
| P03-10 camera and audio timing | PASS | `cameraKick.ts` shake policy (none under Reduced Effects or OS reduced motion; calmer in co-op/online); `b22Sfx.ts`/`abilityAudio.ts`: each ultimate beat voiced once, rival beats voiced; unit `camera.test.ts`, `audio-cues.test.ts` | Not listened to; ear review is an owner item |
| P03-11 HUD | PARTIAL | Overdrive crest on the ability row, outlined form name; `e2e/p03-dev-hud.spec.ts` at 1920/1280/960/640 (no page scroll, nothing outside the viewport) for Kai, Astra and Ren; local co-op HUD in `p03-coop-2` | Split-screen co-op and online partner HUD not inspected |
| P03-12 determinism, saves, protocol | PASS | Full unit run 2270 passed, 12 skipped, 0 failed (189 files), including replay parity, save fuzz, reconnect and rival tests; no rules, balance or save change. The only sim edits fix the bit layout of Astra's `fly_land` event, read only by renderers and the landing sound (bit 0 is the slam; the form had been OR-ed into it), and add her Fly clips to her render profile (`AstraCombat.ts`, `astraRegister.ts`) | — |
| P03-13 assets and performance | PASS | Production build, three repeats (table below): frames, heap, DOM and listeners at Phase 02 levels, 0 missing textures; load to HUD at or below Phase 02 after deferring transformed/ultimate/Orvath art (`BootScene.ts`, `ArenaScene.ts`); every ImageGen sheet has a prompt and `PROVENANCE.md` under `art/p03/` | SwiftShader only (relative figures). Phase 03 adds 27.7 MB to `public/` (14.7 MB of P03 effect sets); a run loads only its fighters' sets |
| P03-14 evidence | PASS | `test-results/p03-index/INDEX.md` and `PLAYLIST.md` (flight, ultimate, transformation, two fusions, rival, crowded co-op), all inspected frame by frame | Online co-op not filmed this phase |
| P03-15 final checks | PASS | typecheck, typecheck:core, test:smoke (8 groups), characters:check (83), build, separation guard on `dist/` (no leaks; built server refuses the fixture, stale protocol and forged hashes), full Vitest, scoped browser runs | Pushed to `main` once at the end, as the owner asked |

## Performance (production build, SwiftShader, three repeats; median, range)

| Scenario | Build | Load to HUD (ms) | fps | frame p95 (ms) | long frames | heap (MB) | DOM nodes | listeners |
|---|---|---|---|---|---|---|---|---|
| Astra Classic, 40 s | P02 | 5989 (5521–9280) | 38 | 33.4 | 8 | 23.8 (18.6–24.7) | 1550 | 3133 |
| | P03 | 5834 (5820–6005) | 41 | 33.4 | 2 | 24.4 (22.2–32.3) | 1782 | 3536 |
| Vex Rival Hunt, 40 s | P02 | 7329 (7009–8225) | 37 | 33.4 | 7 | 29.6 (20.9–32.2) | 1804 | 3738 |
| | P03 | 6811 (6745–8231) | 39 | 33.4 | 3 | 28.1 (27.4–31.2) | 1989 | 4098 |
| Sora Bond Arts + Mastery, 40 s | P02 | 7015 (6481–7081) | 37 | 33.4 | 7 | 22.5 (19.7–32.0) | 1752 | 3559 |
| | P03 | 6964 (5823–7290) | 38 | 33.4 | 4 | 21.6 (20.1–30.6) | 1895 | 3781 |
| Home after 5 Rush runs | P02 | — | — | — | — | 13.3 → 14.1 | 883 | 223 → 227 |
| | P03 | — | — | — | — | 13.4 → 14.3 | 881–883 | 222 flat |

Before deferring, Astra's load to HUD had risen to 7021 ms (`perf-p03-after`). Starting the deferred load in the arena's first frame didn't help (`perf-p03-after2`); starting it 1.5 s in did (`perf-p03-after3`). DOM nodes and listeners are about 10–15% higher in runs because of the HUD crest and the added effect layers; they stay flat across repeated runs.

## Follow-up: core-ability art pass and rig fixes

Requested by the owner after the phase. Effect art is ImageGen element sheets (one per hero, `art/p03/fx/core-<hero>/`, `fxkit.py` set `core`), recoloured per form with `art/p03/tools/recolor_set.py`, registered in `src/game/render/coreFx.ts` and loaded with the deferred arena set. Every painting is drawn by the renderers only and falls back to the earlier art until it arrives.

- **Astra** (`astraFx.ts`): Crush sigil and inflow, Orbit and shard trails, Horizon event-horizon ring over the well, Verdict sigil, implosion and burst, gold base and silver Form I.
- **Kai** (`abilityFx.ts`, `kaiCombatFx.ts`): the beam is a painted rippling lance with a star muzzle and splash head, the charge has an orb and spiral; Nova Bloom is a plasma sphere with a gather spiral and a ground nova on burst. Signature release and hit paintings for all three forms (gold, silver for Form III), and auto hits leave a splash and spark.
- **Ren** (`heroFxView.ts`, `renFox.ts`): Crimson Break jabs are flame cones with hooked trails and the finisher is a starburst over a molten ground shock with a geyser; Infernal Cyclone has a spinning flame ring and fire funnel, tick pulses and a release shock; Crimson Nova Fist has release and hit paintings.
- **Vex** (`vexFx.ts`, `heroFxView.ts`): Parry Halo now shows a blade-notched ring and a glass aegis, bright while the perfect window is open; Mirror Guard's aegis, the perfect-parry star and shards, echo and clone cuts; Phantom Legion's sigil and rising wisps; V release and hit paintings; auto cuts in every form.
- **Sora** (`soraPhoenix.ts`): crystal hexagram under each Azure Prison, a light pillar as it forms and a shard burst as it shatters; Celestial Collapse has a ground vortex that tightens and a starburst, shock and shards; Astral V release feathers and hit burst.
- **Rigs, back view (W):** Kai, Ren, Vex and Sora have new ImageGen thigh and shin parts (`*-legs-slim`, cut with `art/p03/tools/slimlegs.py`), and the back-view knee no longer bows sideways (`back_knee` in each `danim.py`). Ren's and Vex's back hip piece was pinched from 51 to 42 px so it no longer flares past the torso.
- **Rigs, front view (S):** a fist's fingers now always curl toward the body: Kai's guard fist switches between two mirrored images by forearm direction; Ren, Vex and Sora get a hanging near fist and a mirrored far fist (Vex's blade hand keeps its rotation).
- **Sim anchors unchanged:** the north rebuild moved Kai's back-view fist anchors by under 3 px; `src/content/handAnchors.ts` was kept at its committed values so replays and parity digests do not change (the renderer uses the live sheet anchors).
- Checks: typecheck, typecheck:core, test:smoke, build, separation guard and full Vitest after the pass (see the CHANGELOG entry for counts).

## Art and approach

- **ImageGen (`scripts/gen-image.py`):** flight pose sheets, effect element sheets and Ren's fox back view. Each source sheet sits under `art/p03/` with its prompt and `PROVENANCE.md`.
- **Processing:** `art/p03/tools/posekit.py` turns pose sheets into native-scale, palette-mapped clips merged into the live manifests. `art/p03/tools/fxkit.py` extracts the glow, mat, ult and body element sets into `public/art/fx/p03/`.
- **Drawn in code:** telegraphs and rings only (Phaser Graphics in `teleDraw.ts`).
- No third-party art, no paid services, no 3D.

## Owner checklist

- Play Rush with each hero: fly, transform, fuse, fire the ultimate. Watch the showcase playlist.
- Ear review of the ultimate and rival cues.
- A real-GPU, controller and real-internet session after the Render redeploy.
- Review the core-ability paintings and the back-view legs and front-view fists in play; film the remaining Bond Arts (P03-08) next.
