# Perfection Phase 03: coverage

One row per hero/form/ability/flight/fusion/rival group. **Status** values:
- **PASS**: changed, filmed at normal speed and inspected.
- **PARTIAL**: improved, but some of the required coverage is missing (named).
- **KEEP-VERIFIED**: unchanged on purpose and inspected in this phase's film.
- **N/A**: does not apply, with the reason.

Evidence paths are under the gitignored `test-results/`. The `p03-*` runs used a real GPU (`playwright.p03.config.ts`); the `p02/p03-*` runs used SwiftShader (`playwright.p02.config.ts`). Frame folders hold stills about 100 ms apart, and `pw-output/*/video.webm` is the raw clip. Baseline captures (8ad35fd behaviour) are in `p03-baseline-3`.

## Ground motion (P03-02)

| Row | Original weakness | Changed | Tested | Evidence | Status |
|---|---|---|---|---|---|
| All 16 states: start, stop, reverse, dash | No push-off or skid; the dash left eight frozen ghost copies; one generic dust puff for every form | `flightFx.ts` ground beats from the measured motion sample (push-off, hard-stop/reversal skid, dash kick, tapered dash smear, dash brake); base-form P03 element sets for all five heroes; ghost trail cut to 3 short copies (`EntityRenderer.ts`) | Kai 0/2, Ren 1, Sora 0, Vex 0, Astra 0: walk, reverse, four dashes | `p03-gr-1`, `p03-gr-2` | PASS (6 of 16 states filmed; the beats are one shared code path) |
| Kai dash in every form | Every Kai form turned into a silver Apex afterimage on each dash | Apex afterimage gated to Apex only | Kai 0/1/2/3 | `p03-gr-1`, `p03-mv-3` | PASS |
| Camera shake | Each renderer shook the camera on its own, with no cap or reduced-motion path | One owned policy (`cameraKick.ts` `installShakePolicy`): none under Reduced Effects or OS reduced motion, calmer in co-op/online, capped, weaker shakes never cut stronger ones, light shakes rate-limited | Unit `src/tests/p03/camera.test.ts`; every film | all runs | PASS |

## Flight (P03-03)

| Form | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Kai Cometheart, Dragonheart (F2), Stillfire (F3) | Hover sprite with jets; no launch, bank or brake; every landing read the same | Shared flight presentation (`flightPresentation`, `FlightFx`): pending lift, launch, rise, hover/cruise/bank/brake, slam vs safe land from the sim's land event; ImageGen Fly clips (FlyRise..FlyCast, three views, west mirrored); per-form wake, launch, shock, slam crack and scorch at the real slam radius | `p03-fl-2` (kai1, kai3), `p03-fl-1` (kai2) | PASS |
| Ren F1, F2 | Never left the ground in flight; shoulder wisps hung above him | Same, plus Ren lift fixed | `p03-fl-2`, `p03-fl-3` | PASS |
| Sora F1, F2 | Never left the ground | Same | `p03-fl-2`, `p03-fl-3` | PASS |
| Vex F1, F2 | Never left the ground | Same | `p03-fl-2` | PASS |
| Astra F1, F2 | Bank and afterimages read `p.vx` (always 0); every Dominion landing drew as a slam (form bits overlapped the slam bit) | Same, with the motion sample and the slam bit fixed | `p03-fl-2` (astra1), `p03-fl-1` (astra2) | PASS |

## Abilities (P03-04)

| Hero | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Kai, all forms | Meteor Drive drawn as thin lines and flat ellipses | Meteor Drive path is a lit lane with chevrons and lit beat rings (`teleDraw.ts`, `b32Fx.ts`); base and form element sets | `p03-mv-3` (kai0/1/3), `p03-tele-2` (kai2) | PARTIAL: most core rows keep their existing authored art |
| Ren, all forms | White-outline Bloodstar landing zone; Meteor Rush hops drawn as thin lines | Crimson rotating arc segments with a tightening inner ring; Meteor Rush hops as lit lanes and landing rings | `p03-mv-3` (ren0/1/2), `p03-tele-2` | PARTIAL: same reason |
| Sora, all forms | Needles read as dots in motion | Tapered light tails on needles, halo on Zero Horizon orbs | `p03-mv-3` (sora0/1/2) | PARTIAL: same reason |
| Vex, all forms | Oathbreaker Seal was a crosshair circle | Ground sigil with three turning rune arcs and a quickening fuse glyph (`realmWorld.ts`) | `p03-mv-3` (vex0/1/2) | PARTIAL: same reason |
| Astra, all forms | — | Element sets and flight; core rows unchanged | `p03-mv-3` (astra0/1/2) | KEEP-VERIFIED |
| Enemy hit flash (all foes, Warden) | Beams held big foes as flat pale silhouettes | An additive lift that keeps the sprite's shading and re-arms at most every 0.1 s | `p03-mv-3` | PASS |

## Earned ultimates (P03-05)

| Ultimate | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Kai Celestial Dragonbreaker | Shared signature bursts and a large icon pop (which showed Kai's icon for Astra too) | `ultFx.ts`: ground sigil at the real target, three escalating strikes with pillars, novas and shards, an aim line, then a full-length cannon | `p03-u-2` (kai0, kai2), `p03-u-4` | PASS (base and transformed); fused and co-op contexts not filmed |
| Ren Scarlet Cataclysm | Same | Gathering charge, a claw on contact (smaller on a miss), crater with geysers and a heavy ring | `p03-u-2` (ren0, ren1) | PASS (same limit) |
| Sora Azure Event Horizon | Same | Orbs arrange around Sora and converge at the lock, an aim line, a thick convergence beam | `p03-u-2` (sora0, sora2) | PASS (same limit) |
| Vex Judgment of the Exile | Same | A rift tear over every marked foe until its cut; timed cuts are bigger and ring the ground | `p03-u-2` (vex0, vex2) | PASS (same limit) |
| Astra Worldbreaker | Same | A flat ground sigil under Astra during the lift | `p03-u-2`, `p03-u-3`, `p03-u-4` (astra0, astra2) | PASS (same limit) |

## Transformations (P03-06)

| Form | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| All 11 entries and reverts | Full-screen white flashes (REVEAL_ACCENT, Astra's break flash, Kai comet/Stillfire rectangles); an impact frame; big pops over the body; the new form painted solid white (the player hit flash fired on any long invulnerability) | `revealFx.ts`: gathered tension (local light dip, converging sparks, contracting rings, rising trails), a commit burst in the new form's art at the body, a short settle; revert drains into the ground. Flashes removed or capped, dims under the hero, hit flash only on real HP loss | `p03-rv-5` (all 11), `p03-rv-6` (Kai II/III, Sora II, Astra I) | PASS. Seraph keeps thin white rings; Astra's ~0.4 s pale morph is authored in her Transform art |

## Fusions (P03-07)

| Fusion | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Astra + Orvath (F1, F2) | Serpent body was 60 translucent discs per frame, a solid gold blob that hid Astra | Chain of ImageGen scale segments along a wider, flatter coil; translucent near half drops to hip height; form tints (`orvathSpirit.ts`) | `p03-fu-1`, `p03-fu-2`, `p03-fu-3`, `p03-fu-4` | PASS |
| Kai + dragon (F1, F2, F3) | A 520 px full-alpha merge pop over the field | Smaller, shorter merge climax behind the body | `p03-fu-1`, `p03-fu-4` | PASS |
| Ren + fox (F1, F2) | North facing showed a mane plus two sideways tail sprites (owner report) | New ImageGen back-view frames: the whole nine-tailed fox from behind, tails fanned round the shoulders, sway, gather on charge, flare on lunge (`renFox.ts`) | `p03-fu-5` (all four facings) | PASS. Ren F2 Ashen beast is side-only by design |
| Sora + Vex fusions (F1, F2 each) | — | Shared merge/expiry/reform path only | `p03-fu-1` | KEEP-VERIFIED |
| Reconnect / ownership | — | No change | Phase 02 `reconnect` tests in the full suite | KEEP-VERIFIED (not re-filmed) |

## Companions, Bond Arts, Mastery (P03-08)

| Row | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Mastery feedback | Generic expanding circles and camera flashes | `masteryFx.ts` in the active form's P03 element set: evade afterimage and slip streak, counter flare, finisher ground crack with shock ring and sparks (small shake, no flash), launch eruption, air sparks, compact ring for chain/link/riposte/precision | `p02/p03-mastery` (5 heroes, real keys, 5/5) | PASS |
| Bond Arts + Mastery + Overdrive fusion | — | No change | `p02/p03-mastery-ba2` (Sora; reform verified) | PARTIAL: one of ten Bond Arts filmed |
| Ordinary companion attacks, growth looks | — | No change | `p03-fu-1` (Stage I/II/III looks) | KEEP-VERIFIED |

## Rivals, enemies, bosses (P03-09)

| Row | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Vaelor, Ilyra, Draeven effects | Phase, fusion, clash and reform drawn as scaled generic halos and core flashes | Own ImageGen element set per rival; beats drawn at the rival in its art, sized to its body; clash at the midpoint (`rivalRenderer.ts`) | `p02/p03-rival3` (3/3: arrive, phase, fusion, clash won and lost, reform, defeat) | PASS. Online two-browser Rival Hunt not re-run |
| Danger zones (rivals, bosses, Living Fractures, arena hazards) | Flat red blocks with a hard outline (owner report) | `teleDraw.ts`: faint body, soft inner edge glow, thin hot rim, a sweep front that reaches the end at the hit, chevrons along lanes, ripples and rim ticks on cones, turning brackets on circles. Hit shapes unchanged | `p02/p03-rival3` | PASS |
| Warden, Null Seraph, classic arena hazards | — | Authored image telegraphs unchanged; hit flash fix applies | `p03-mv-3` | KEEP-VERIFIED |

## Camera and audio (P03-10)

| Row | Original weakness | Changed | Evidence | Status |
|---|---|---|---|---|
| Ultimate audio | Every beat also played a generic 0.9 s release cue, so cannon, collapse, beam and every judgment cut doubled up | Each beat voiced once by its own sim event; strikes, charge, lock and marks get cues | `src/tests/p03/audio-cues.test.ts` | PASS (programmatic; not listened to) |
| Rival audio | Clash, counter, guard, interrupt, fusion, intro, fusion end and reform were silent | Cues from the existing library (`RIVAL_SFX`) | same test | PASS (programmatic; not listened to) |

## HUD (P03-11)

| Row | Changed | Evidence | Status |
|---|---|---|---|
| Overdrive mantle, Drive bar | Compact crest on the ability row instead of a beast across the play area; form name outlined over every fill | `p03-hud-1` | PASS |
| 1920 / 1280 / 960 / 640 | No page scroll, no HUD element outside the viewport (Kai, Astra, Ren transformed) | `p03-hud-1` | PASS. Split-screen co-op HUD not inspected |
