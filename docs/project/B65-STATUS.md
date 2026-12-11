# B65 Astra, Gravity Sovereign, and Orvath - status

**Verdict: PARTIAL (built, tested and played in a real browser; owner review and several hardware checks open).** Astra is a complete fifth runner in Fracture Rush and the Nexus, with original art, audio, kit, unlocks, co-op and tests. Tactics, Legends, Convergence, Beasts and Arena are staged for B66 and untouched. Nothing is deployed and nothing is pushed.

Commits (local, unpushed): d0fcf12, be7ad38, 5adf9fd and the closing B65 commit (`git log --oneline | head`). Base: 603c096.

## What was built
- **Hero:** Astra (adult gravity controller) with three looks whose **hair colour changes with each transformation** (obsidian-black + ivory streak, silver-white + deep-teal tips, molten gold + teal glints) and **Orvath** (celestial gravity serpent, three forms, effects, fusion art). Catalog: 5 heroes, 11 transformations, 16 normal form states, 5 companions, 5 fusions.
- **Kit (bounded, deterministic; numbers in `src/content/astraKit.ts`):** Orbital Shards (auto, shard cap 14), Gravity Crush (bounded pull, per-enemy displacement cap, hit cap, bosses never displaced), Orbit Blades (3/5/7, contact interval, form-2 release line), Event Horizon (two wells max, projectile absorb allowlist, collapse + aftershock), Worldbreaker (earned ultimate), Leviathan Coil familiar, Infinite Horizon fusion (Overdrive), six branches, upgrade card overrides for every shared upgrade.
- **Lifecycle:** Dominion after defeating the Fracture Warden with Astra, Empress after the Null Seraph (generic `save.earned`), first and repeat reveal cinematics, Drive drain, `?unlock=all` isolated.
- **Art:** 3 forms x 3 views x 6 pose sheets (ImageGen, 54 sheets), 13 clips per form, four directions (west mirrored), Orvath x3 forms + effects + fusion, 3 portraits, 2 crests, 3 x 7 icons, 10 effect sprites. Pipeline in `art/characters/astra` (`scripts/`, `rig/`), provenance in the `PROVENANCE.md` files next to every generated image. An earlier cutout-rig approach was tried and discarded.
- **Audio:** 27 original sound effects synthesised by `scripts/astra-synth.py` (+ `loudness.json`), mapped by `src/game/audio/astraAudio.ts`, Nexus hero chime.
- **Engineering:** data-driven renderer for registered heroes (`heroProfile.ts`, `registeredHero.ts`, `astraFx.ts`), registered HUD tiles and tooltips (`HeroHud`), selector view, transform picker, records, victory pose, namespaced acts/events, mode-scoped id types, `HeroCombat` cancel/interrupt/clear, shared Overdrive and ultimate registries, snapshot `ax`/`earnedStage`, **PROTOCOL_VERSION 3 -> 4**, Odyssey transfer clears world-bound blades and wells.
- **Nexus:** avatar with Orvath following, appearance follows the earned stage, `gravity` moment (anchor) in the Combat Sanctum with dialogue, Astra speaker lines.

## Commands and results
| Command | Result |
|---|---|
| `npx tsc -b` | clean |
| `npx vitest run` (alone, final) | 142 files passed, 6 skipped; **1,851 passed, 12 skipped, 0 failed** |
| `npm run build` | built (no fixture strings in `dist`; astra assets 4.1 MB + 1.9 MB audio in dist) |
| `npx playwright test e2e/astra-b65.spec.ts` (dev server, port 5199) | hero select (all three tabs), picker with both ascensions, Dominion reveal, Empress run/Q/E/R, Nexus avatar + anchor: passed |
| Regression browser run, sequential (dev server 5199): astra, heroes, fam-heroselect, nexus-b63, heroselect-b642, roster-b64, title-layout | first pass 42 passed / 19 failed: 17 were roster-harness specs that assumed four shipped heroes (harnesses and specs now count the shipped five; rerun 33/33 passed after the one-row assertion was corrected), 2 were 30 s timeouts under load (`heroes` death/Results and the six-portal Nexus city walk; both pass on rerun, the latter with its documented 120 s timeout). Not run: tactics, arena, legends, convergence, beasts, odyssey and co-op browser specs |

New tests: `src/tests/b65-astra.test.ts` (19: registration, staging invariance, namespaced acts, caps and bounds, bosses not displaced, ascension gating, Overdrive spec, snapshot round trip, deterministic co-op, Odyssey transfer, art/manifest/audio contract and no stray files), `b65-online.test.ts` (3: real sockets Astra + Ren, old protocol refused). Updated frozen-count tests (b22-core, b23-advanced-fx, b29-1, b31b, content, characters, legacy-saves incl. a forged earned-stage test, nexus, audio, protocol numbers). A real defect was found by the tests and fixed (auto volley could exceed the shard cap by one).

## Asset provenance and runtime size
`public/art/astra`, `astra-f1`, `astra-f2`: 4.2 / 4.2 / 5.0 MB (PNG strips, widest strip <= 4096 px); `public/art/fam` Orvath webp; `public/ui/heroes/astra-*`, `public/ui/icons/astra*`; `public/art/fx/astra`; `public/audio/astra` 1.9 MB. Source art in `art/characters/astra` (poses 105 MB, ui 12 MB): the repository slimming noted in memory still applies.

## A65 gates
| Gate | Status | Evidence / gap |
|---|---|---|
| A65-01 catalog counts, staged invariance | PASS | characters tests (5/11/16/5/5), staged tests, other modes list no Astra |
| A65-02 original art, no placeholders | PASS (owner art review open) | all shipped art ImageGen-generated and assembled; temp Sora aliases deleted; manifest/stray-file tests |
| A65-03 real production rendering, all forms/directions/clips | PARTIAL | real Rush scene shows base, Dominion reveal and Empress in play (south/other facings via movement screenshots); every clip x direction not individually reviewed at normal speed; VFX-off silhouette comparison not captured |
| A65-04 abilities, balance, audio, presentation | PARTIAL | bounded sim proven by tests, audio and VFX present; balance is eyeballed, no paired-seed tournament or bot sweep run |
| A65-05 unlock lifecycle, cinematics, Overdrive | PARTIAL | unit-tested gating, reveal, Overdrive spec; real Overdrive merge/reform not visually reviewed |
| A65-06 saves, records, unlock-all, forged ids | PASS | save round-trip/clamp tests, forged act ids, unlock-all spec |
| A65-07 Odyssey, other eligible modes, co-op, online | PARTIAL | Odyssey transfer, deterministic local co-op and real-socket online tests pass; no two-browser Odyssey/online session was played by a human, Boss Rush / Expedition not individually driven |
| A65-08 Nexus avatar/form/follower/shrine/dialogue | PASS | spec screenshots (picker, plaza, anchor dialogue); launch/return covered by the existing Nexus specs |
| A65-09 premium responsive UI | PARTIAL | hero select, HUD, picker viewed at 1280x720; 1920x1080, 960x540, 640x360 and ultrawide not re-captured |
| A65-10 tests, build, regression | PARTIAL | tsc, 1,851 unit tests, build, characters tests and the browser subset above pass; the other modes' browser suites were not rerun (their code is untouched; unit suites for them pass) |
| A65-11 normal-speed recordings, performance | NOT RUN | no recordings; software rendering only, no frame-time measurement, no GPU/controller/Electron/audio-by-ear checks |
| A65-12 B66 handoff | PASS | below |

## Contour
The transformation stroke, ground ring and glow follow the hair: Dominion teal-silver (`astra1`), Empress molten gold (`astra2`); the base form has no stroke. Unit-tested in `b65-astra.test.ts` and viewed in a real run.

## Known limits
- Empress icons came out violet-tinted; accepted, owner may want a regeneration.
- No recordings and no human play; audio not reviewed by ear; mixed-deck style balance and level-8 tuning unverified.
- Client and server must be deployed together (protocol 4). Staged modes: no hash or handler-version change.

## Owner play checklist
Play base, unlock Dominion (Warden) and Empress (Seraph) normally and with `?unlock=all`; try Q/E/R in a crowd and against a boss; fuse with Orvath (G); Odyssey and local co-op; Nexus avatar and anchor; read the hair colours at each stage.

## B66 handoff
Art bible: ivory / antique gold / graphite / thin teal, hair colour per stage (above), crescent blades, broken halo; reference images in `art/characters/astra/concept`. IDs: hero `astra`, forms `astra.base|dominion|empress`, companion `orvath` (`orvath_f0..2`), fusion `orvath-fusion`, abilities `astra.*`, events `astra:*`. Reuse: sprites `public/art/astra*`, portraits, icons `astra{,1,2}_*`, effects `public/art/fx/astra`, audio `public/audio/astra`. Remove each `staged` reason in `src/characters/packages/astra.ts` as its adapter lands (Tactics bundle, Legends champion + cards, Convergence units, Beasts echo, Arena kit); each bumps that mode's handler version. See `NEW-CHARACTER-GUIDE.md` for the extension notes.

## Perfection Phase 02 addendum (2026-12-11)

A65-04 balance: paired-seed sweep (`scripts/p02-balance.ts`), no tuning needed. Astra in Boss Rush and Expedition, Overdrive merge and reform, and the Warden/Seraph unlocks are driven in real browsers (`e2e/p02-dev-heroes.spec.ts`). See P02-11 and P02-12.
