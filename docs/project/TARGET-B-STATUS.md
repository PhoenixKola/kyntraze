# Targeted Pass B: status

Brief: `prompts/kyntraze-targeted-pass-b-kai-complete-spectacle.md`. Baseline: `5098527` (Pass A complete).
Pushed to `main` through c802e28 (Render auto-deploys); the B-14 / B-15 commit is local. This pass changes rendering only. Kai's Arena E and the effects of Astra, Ren, Sora and Vex are untouched.

## Commits

| Commit | Milestone |
|---|---|
| a86607a | B0–B2: Kai effect toolkit, target projections, Fracture Lance and Nova Bloom |
| a1dae8d | B3: Flarebound Rising Flare, Sunfall Crucible and Scatter Burst |
| ff643d0 | V: Solar Vortex, Thunderstar Breaker and Singularity Palm (`kai/signatureFx.ts`) |
| 3dfaeab | B4: Cometheart (Dragonfang, Cometbreaker Cannon, Meteor Drive) |
| 61e17d4, f8d77f0 | B5: Stillfire Apex, autos and reveal de-duplication; quieter Form II reveal rings |
| 81ac4d4 | B6: Celestial Dragonbreaker and Overdrive |
| a57fbf2 | B7: asset discipline, pooling, Reduced Effects and performance |
| c802e28 | B8: Dragonbreaker geometry test, co-op capture, recordings and status |
| (this commit) | B-14 / B-15: Overdrive fusion and dragon body, flight, dash and afterimages |

## The toolkit (B1, B7)

All of Kai's effects now draw through one small toolkit in `src/game/render/kai/`.

- `kaiStyle.ts`: one palette per form, with core, hot, mid, deep, shadow and accent.
- `kaiTex.ts`: smooth textures generated at runtime with LINEAR filtering. Examples are rims, glows, flow, edges, film, beams, claws, crescents, seams and bolts. The game keeps `pixelArt: true` for actors; only these textures are smooth.
- `ink.ts`: a pooled drawer that redraws every frame. It creates no objects per frame and caps the number of images.
- `projection.ts`: pure geometry built from the simulation's own helpers. It covers the Lance, Rift, Cannon and Dragonfang lanes, the Meteor beats, the Nova and Crucible circles, the Reversal reach and the Dragonbreaker timing. Each is pinned to the real simulation by a test.
- `projView.ts`: draws that geometry. Lanes get an engraved edge, flow, a taper, an end gate and a wall tick. Areas are true-radius circles with a closing ring.
- `kaiDraw.ts`: shared drawing for layered energy beams, filaments, bolts and the shaded sphere.

Effects that this pass replaced are deleted, not hidden: `aimLane.ts` (the arrow-filled lane), the formFx commit rings, the pixel scorches, the screen flashes and the B23 stroked reveal circles for Kai. So the old and new versions of an effect never both fire.

## Owner items

| # | Complaint | What changed | Where | Proof |
|---|---|---|---|---|
| 8 | The Nova Bloom marker and sphere were crude: a cyan disc with spokes. | The marker is the true detonation circle and now includes Bloom Bulk; the old marker ignored it. It is drawn as a smooth engraved rim with a closing ring. The sphere is shaded, with turning bands, a comet wake and a gather at the hand. The bloom's shock front ends exactly on the blast radius. The duplicate pixel scorch is removed. | `kai/projection.ts` `novaCircle`, `abilityFx.ts`, `kai/kaiDraw.ts` `sphere` | `projection.test.ts` "Nova Bloom…"; `test-results/target-b/b2/*/f0-r-nova`; b8video `f0-r-nova` |
| 9 | The E arrow lanes looked like handmade geometry. | `aimLane.ts` is deleted. The Lance shows the real lane at release: an engraved edge, flow, taper, an end gate and a tick where a wall cuts it. The Rift shows its real tier width (13, 20 or 30, times Wide Lance) at the real charge thresholds. Both rotate rigidly with the aim. | `kai/projection.ts` `lanceLane` / `riftLane`, `kai/projView.ts`, `abilityFx.ts`, `stillfireFx.ts` | 4 projection tests (lane equals the damaged set, wall cut, rotation, Rift tiers); `b2/*/f0-e-lance`, `f0-e-wall`, `b5/*/f3-e-rift` |
| 10 | All of Kai's V techniques were underwhelming. | Each V now has its own choreography in `kai/signatureFx.ts`, driven by the cast state and the real `sig_*` events and radii. The old aliased rings, vortex Graphics, orb sprite and burst pops are removed. The earned R, Celestial Dragonbreaker, is a separate presenter (`kai/ultKai.ts`). | `kai/signatureFx.ts`, `kai/ultKai.ts`, `kaiCombatFx.ts` | `b4`/`b5`/`b6` V and ult strips; b8video `f1-v-vortex`, `f2-v-thunder`, `f3-v-palm`, `f3-ult`, `f0-ult` |
| 12/13 | Flat discs on Rising Flare and Crucible, and the Form II "kamehameha" indicator. | Rising Flare: one seal per pending pillar at its true radius and simulation centre (the old seals sat 20 px low and were squashed into ellipses). Each seal cracks just before its eruption. Crucible: the real zone is marked during the wind-up. Cannon: the true opening lane is shown with the full width dashed, then a textured beam fires at exactly `cannonHalfWidth` to the wall-clipped end. | `kaiKitFx.ts`, `kai/projection.ts` `crucibleCircle` / `cannonLane`, `cometFx.ts` | Crucible, Cannon and Meteor projection tests; `b3/*`, `b4/*` |
| 14 | The Stillfire aura was a pale flat cloud with a small outline, and combat showed a large white cross burst. | `ApexFx` is rewritten. The aura is a void veil with an ink contour. The white cross is replaced by Reversal crescent cuts, and there is no screen flash. The Apex reveal has its own climax, a vertical void slit, and no longer stacks four other reveal layers. | `stillfireFx.ts`, `revealFx.ts` (`rimTint`), `cometFx.ts`, `formFx.ts`, `realmWorld.ts` (`KAI_OWN_REVEAL`), `presentation/rush/edgePalette.ts` | `b5/v9` (reveal), `b5/*/f3-*`; b8video `f3-*`, `f3-reveal` |

## 4×4 ability matrix

| Form | Ability | Treatment |
|---|---|---|
| Base | Comet Fists (auto) | Each real contact gets a form-coloured spark (`signatureFx.auto`); a whiff draws no contact. |
| Base | Surge Step (Q) | The aliased boot ellipse is now a smooth rim, and the kit's duplicate surge puffs are removed. |
| Base | Fracture Lance (E) | Gather threads, a lock snap and the true lane. The beam is layered, with arcs inside its width. Contact effects appear only where foes stand in the lane. |
| Base | Nova Bloom (R) | True-radius marker that includes Bloom Bulk, a shaded sphere with bands and a wake, and a bloom whose front ends on the blast radius. |
| Flarebound | Solar Barrage (auto) | Solar-palette contacts on real hits only. |
| Flarebound | Scatter Burst (Q) | Plasma cores with tails, and each blast bursts at its true radius. |
| Flarebound | Rising Flare (E) | A molten channel to the last legal pillar, and true-radius seals that crack before each eruption. Each eruption is a nested flame column with a dark root, a pressure ring and ash. |
| Flarebound | Sunfall Crucible (R) | Zone marked during the wind-up and an ember from the hand. The furnace has an etch, a collar and convection. Each real pulse sends a wave to the true edge; the final raises a column, flame walls, a shock and cooling fractures. |
| Cometheart | Thunder Fangs (auto) | Electric contact claws on real hits only. |
| Cometheart | Meteor Drive (Q) | Each beat's true strike circle (70, 70, final 104) is projected from the wind-up, replacing the squashed hazard discs. |
| Cometheart | Dragonfang Rush (E) | The swept corridor shows during the wind-up and while biting. Afterburn adds reach. |
| Cometheart | Cometbreaker Cannon (R) | True opening lane with the full width dashed. The beam is exactly `cannonHalfWidth` wide and wall-clipped. The full-screen flash, pixel ring and crack decals are removed. |
| Stillfire Apex | Phantom Strikes (auto) | Ink-and-silver incisions on real contacts. |
| Stillfire Apex | Silver Echo (Q) | A seam at the departure point and a lavender echo copy. |
| Stillfire Apex | Silver Rift (E) | The truthful tiered lane, then a beam incision and a cut at each legal hop. There is no hop or damage effect where the simulation does none. |
| Stillfire Apex | Instinct Reversal (R) | Reach is 280 × Bloom Bulk, and only strikable foes are marked. Departure, arrival and crescent cuts replace the white cross. No flash. |

## V signatures, ultimate, fusion and transformation

| Row | Treatment |
|---|---|
| V: Solar Vortex | Charge, lunge, contact, vortex and decay beats, each tied to a real `sig_*` event and radius. |
| V: Thunderstar Breaker | Multiple thunder beats at the real strike points; a miss draws no impact. |
| V: Singularity Palm | Controlled compression toward the palm, then the release at the real radius. This is the most restrained and refined of the three. |
| Ultimate: Celestial Dragonbreaker | `kai/ultKai.ts` (`UltFx` delegates for Kai). Three strikes at 0.5, 0.9 and 1.3 s with radii 110, 150 and 190 on the locked point, then a 720 × 120 cannon from Kai at 1.7 s. The next strike is projected and closing. The cannon lane is shown from 1.2 s, and the beam retracts after firing. The palette follows the form at cast. The old code drew the 190 blast on every strike; that bug is fixed. Geometry is pinned by a test. |
| Overdrive (G) / fusion | The companion corkscrews from where it really is into Kai's chest. For Kai, the landing is a dragon-shaped wrap in the form colour that contracts onto him, with no flare or burst blob (`familiarFx.ts`, Kai only). Entry adds a large and a medium rim and a dragon strike. The Overdrive dragon body (`kaiDragon.ts`) was aliased Graphics triangles and hairlines; it is now smooth pooled `Ink` segments: a film tube, engraved edges, soft spines, smooth whiskers and Cometheart bolts. The near half of the coil stays faint so Kai's face and hands remain visible. The smeared claw stamps behind Kai while moving are removed. The exit is a faint contracting rim while the dragon unwinds, then one companion reforms over a faint sigil. |
| Flight, dash and evasion | The shared Phase 03 flight layer (`flightFx.ts`) keeps its authored launch, wake, slam at the true radius, and touchdown for Base to Form II. Stillfire Apex no longer lifts off or lands on a pale dust cloud: the white ring and shock hoops are faint silver-violet ripples, and the scorch and crack are softer. `kaiPresence.ts` no longer stamps up to 9 white copies of Kai while Forms II and III move. Form II keeps a short afterimage on a dash or sharp turn (at most 4). Form III's single dash ghost and its evasion sidestep (ghost, rim, streak) belong to `stillfireFx.ts`. The run ripples and dash rings that doubled the flight layer's ground beats are removed, and their ring and wisp art (24 images) is no longer loaded. |
| Transformations (F) | Each reveal has one owner. Form I and II use the shared reveal with Kai's `rimTint`: a faint ring and no shock. Form II's rings are faint gold pulses. Form III has its own void-slit climax in `stillfireFx.ts`. Removed from Kai's reveals: the comet cinema camera push-in on Form III, the FormFx pixel rings and arcs, the B23 stroked implode circles and the form-shift sigil pop. |

## Assets (B7)

- **New runtime textures:** about 30 `KX` keys generated in `kaiTex.ts` at boot. They add no files.
- **No new image files.**
- **Loads trimmed:** `KO_NAMES` is now `['claw', 'head']` (24 of 120 frames), and `KK_FX` is now `['glyph']`. Only the Form III FX in `F3_FX_USED` are loaded (`shadow_soft`, `rock_a/b/c`), filtered in `BootScene.ts`.
- **Pooling:** `kaiCombatFx` pop images and the cometFx / stillfireFx ghost sprites are pooled. The dead `orbs` map is removed.

## Checks (B8)

| Check | Result |
|---|---|
| `tsc --noEmit` | Clean. |
| Targeted Vitest (target-b, p01, p03, b22, b23-advanced-fx, stillfire) | 30 files, 400 tests pass. |
| `src/tests/target-b/projection.test.ts` | 11 tests. Each Kai indicator equals the simulation's footprint: Lance lane and wall cut, aim rotation, Rift tiers, Cannon opening width, Dragonfang reach, Nova with Bloom Bulk, Crucible target, Reversal reach and targets, Meteor beats, and the Dragonbreaker 3+1 timeline. The Dragonbreaker test runs a real ultimate in Base and Apex and checks each strike's time, radius and locked point, plus the 720 × 120 cannon. |
| Full `npm test` (after B7) | 207 files and 2448 tests pass. One unhandled Vitest worker timeout ("Timeout calling onTaskUpdate") comes from Pass A's 81 s `terrain-routing.test.ts`, which passes 11/11 when run alone. This flake predates Pass B. |
| `npm run build` | OK. |
| `characters:check` | 16 files, 116 tests pass. |
| Parity | `git diff 5098527` is empty for `src/sim`, `src/content`, `src/b22`, `src/core`, `src/server` and `src/net`. `src/content/handAnchors.ts` is byte-identical. No protocol change. Outside rendering, the only changes are `BootScene.ts` (load filters) and the e2e harness. |

Logs are in `test-results/target-b/b8/` (`npm-test.txt`, `build.txt`, `characters.txt`, `video-run.txt`).

## Browser evidence

- **Every move at normal speed:** `e2e/tb-dev-kai.spec.ts` with `TA_VIDEO=1` drives a real Rush run (Gloam, seed 22) with real key input through all 31 moves. That covers every 4×4 entry, the Lance against a wall, a Rift tap, three reveals, the ultimate in Base and Apex, and Overdrive. Output: `test-results/target-b/b8video/` (timed frames in `final/`, the film in `pw-output/`, 2 fps contact sheets in `sheets/`). I inspected every sheet. The grey blocks in a few film frames are Playwright's clipped screenshots, not game rendering. The red chevron band in some frames is the Gloam arena's own laser hazard.
- **Before:** `test-results/target-b/b0/before` (the baseline build, same harness).
- **Reduced Effects:** `b7/reduced` and `kai-reduced.json`. Every footprint, contact and beam stays visible; shake and decorative layers drop.
- **Local co-op:** `e2e/tb-dev-coop.spec.ts` runs Kai P1 + Ren P2, and Ren P1 + Kai P2 (the partner renderer). Kai casts E, R and V in Cometheart and Stillfire Apex through real keys, with P2 using `.` `/` `'`. Both pass with no console errors. Each renderer keeps its own art, and the partner Kai's effects use its own form palette. Evidence: `test-results/target-b/b8coop/`. The partner is a separate `EntityRenderer` with its own Kai effect instances, and `UltFx` shake only applies to the local player.

## Performance

`e2e/tb-dev-perf.spec.ts`: a 40-foe crowd, and per form Q, E (held), R, V (held) and the ultimate, recording requestAnimationFrame deltas. The baseline (5098527) and Pass B were measured back to back on the same machine (local GPU through ANGLE D3D11, 60 Hz).

| Form | Base p50 / p95 / p99 / max (ms) | Pass B p50 / p95 / p99 / max (ms) | Peak objects base → Pass B |
|---|---|---|---|
| 0 | 16.7 / 16.7 / 33.3 / 66.7 | 16.7 / 16.8 / 16.8 / 50 | 181 → 184 |
| I | 16.7 / 16.7 / 16.8 / 50 | 16.7 / 16.7 / 16.8 / 50 | 219 → 213 |
| II | 16.7 / 16.8 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 / 16.8 | 230 → 204 |
| III | 16.7 / 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 / 16.8 | 219 → 261 |
| Reduced 0–III max | 33.4 / 33.4 / 33.3 / 16.8 | 66.7 / 50 / 16.8 / 16.8 | 172–182 → 168–182 |

Frame time is pinned to vsync in both builds. The isolated 33–67 ms frames appear in both builds on first use of a texture or shader, about 1–4 frames per form. Form III has about 40 more peak display objects, from the void veil and incisions; they are pooled images, not Graphics. Results: `test-results/target-b/b8base/` and `b8perf/`. Not measured: GPU memory and low-end hardware.

## Gates

| Gate | Status | Note |
|---|---|---|
| B-01 inventory | PASS | All 16 entries, three V, the ultimate, Overdrive and the reveals reviewed (matrix above). |
| B-02 targeting family | PASS | `aimLane.ts` deleted. Every indicator is the true footprint (11 projection tests). |
| B-03 Lance | PASS | Gather, lock, layered beam, contact only in the lane, wall tick. |
| B-04 Nova | PASS | Shaded sphere, wake, bloom ending on the true radius, and a marker that includes Bloom Bulk. |
| B-05 Flare/Crucible | PASS | True seals and pillars, pulses to the true edge, a final column. |
| B-06 Vortex | PASS | Charge, lunge, contact, vortex and decay on real events. Upgrade tiers are not filmed one by one. |
| B-07 Dragonfang/Cannon | PASS | Swept corridor; the beam is exactly `cannonHalfWidth` and wall-clipped. |
| B-08 Thunderstar | PASS | Beats at the real strike points; no impact on a miss. |
| B-09 Apex contour/aura/transition | PASS | Void veil with an ink contour, its own reveal and no stacked layers. Filmed facing east and south (co-op partner); other facings were not filmed separately. |
| B-10 Silver Rift | PASS | Truthful tier lane, beam incision, a cut only at legal hops. |
| B-11 Instinct Reversal | PASS | Read, departure, arrival and crescent cuts; no white cross or flash. |
| B-12 Singularity Palm | PASS | Compression to the palm, then the release at the real radius. |
| B-13 Dragonbreaker 3+1 | PASS | `kai/ultKai.ts`, pinned by a test. The palette follows the form at cast. |
| B-14 fusion/companion | PASS | Filmed in Forms I, II and III (`b9/after2/f*-od-full`), covering entry, sustained movement, a fused Q and exit: companion convergence, form-coloured wrap, the smooth coil, unwinding, and one companion reforming. Bond Arts mechanics and other heroes' companions are unchanged; Kai-specific fusion art is limited to the wrap. |
| B-15 autos/Q/flight/transitions | PASS | Autos, all four Q and the transitions as above. Flight was filmed in Forms I–III (Base cannot fly), dash in Base and Apex, and a real Apex evasion (`b9/after2`). Phase 03 flight control, poses and collision are unchanged. |
| B-16 no regressions/parity | PASS | Checks above. The only full-suite issue is the pre-existing Pass A worker timeout. |
| B-17 assets/frame time | PASS | Trimmed loads, pooling and measured frame time. GPU memory not measured. |
| B-18 normal-speed recordings | PASS | Every move filmed and inspected at normal speed. Before frames come from the same harness (`b0/before`). Not filmed: boss fights, a second Kai in online co-op, and the Rift landing beside an obstacle. |

## Open for the owner

- Review on real hardware, including how the Stillfire Apex feels in play.
- Online co-op against a real server was not tested; the protocol is unchanged.
