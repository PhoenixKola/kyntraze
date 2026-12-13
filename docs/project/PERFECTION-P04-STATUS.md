# Perfection Phase 04: five-game gameplay and presentation, status

Baseline: `f980e9b` (Phase 03 follow-up, pushed). Phase 04 work is local on `main` in the commits after `f980e9b`, **not pushed**. Pushing `main` redeploys Render, and this phase has no push approval. Every change is presentation-only. Rules, save keys, IDs, content hashes and network protocols are untouched (the Rush protocol is still 6, and the separation check shows the built server still accepts the honest hashes). Deploying would therefore not break clients, but nothing is deployed.

Evidence is local and gitignored. Real-GPU films are in `test-results/p04-<run>/` (`playwright.p04.config.ts`, dev server on port 5191, `e2e/p04-dev-*.spec.ts`). Start with `test-results/p04/INDEX.md`: owner playlist, timestamps, before/after pairs and QA-setup labels.

## Closeout (current status)

**PASS: 15 of 15 engineering gates** after the Phase 04 closeout, recorded in [PERFECTION-P04-CLOSEOUT.md](PERFECTION-P04-CLOSEOUT.md) (gate evidence, the eight known failures, the 50 cuff sheets, comparable performance, final checks). Push status: the original Phase 04 commits through `5552a1f` were pushed by the owner (the note above predates that); the owner fixes `bb6d921` and every closeout commit are local and **not pushed**. Owner visual acceptance, physical controllers/GPUs, audio by ear and real internet sessions remain owner checks.

The sections below are the first delivery's record and are kept unchanged for comparison.

## Verdict (first delivery)

**PARTIAL.** 1 of 15 gates PASS and 14 are PARTIAL; none are BLOCKED.

All five games changed visibly, and each was played at normal speed before and after. The phase is substantial presentation work, but it is not the full scope of the brief:
- The brief's workflow gates were not re-audited: exploration, deck-building, shop and economy, capture and evolution, stadiums, online two-browser sessions, and viewports.
- No comparable performance measurement was made.
- Not every enemy, unit and species was filmed one by one.

Artistic acceptance is the owner's.

Games actually played in P04 films:

| Game | What was played |
|---|---|
| Tactics | Every hero and form, all 75 kit commands, 5 ultimates, 12 Links; patrol and warden foe turns |
| Legends | Every champion's awaken, fuse, Overdrive strike and signature chain; pair Techniques |
| Convergence | All five heroes with their familiars (BASE, and III with Bond) plus a dense sample fight |
| Beasts | Seven wild battles with a six-creature team; 13 of 32 species, all six motion families |
| Arena | A quick match per hero with real keys; first awakening reached for each |

## Gates (first delivery)

| Gate | Status | Evidence / what is missing |
|---|---|---|
| P04-01 | PASS | Inventory derived from registries (`p04-inventory.json`, coverage matrix). Baseline films for all five games (`p04-*-base*`). Phase 03 art and core sets reused unchanged. `handAnchors.ts` untouched. |
| P04-02 | PARTIAL | All 16 forms, 75 commands, 5 ultimates and 12 Links filmed after (`p04-tx-v1`). Only 4 of 29 enemies/parts filmed (patrol, warden); the other bosses change only through the shared foe path. |
| P04-03 | PARTIAL | `tactics-battle`, `-choreo`, `-feedback` and `-arts` pass. Exploration, camp, reward loop, mature save and campaign parity were not re-audited. |
| P04-04 | PARTIAL | All champion chains and Astra's card moves filmed. Reactive Techniques were refused outside an answer window by the harness, so they are not filmed. Card frames and readability were not audited. |
| P04-05 | PARTIAL | `legends-cinema`, `-champions` and `-b53` pass. Fast/instant speeds, academy, adventure, collection and two-browser private duel or reconnect were not re-run. |
| P04-06 | PARTIAL | Heroes, familiars and three foe types filmed; the other 24 units appear only in the dense sample. Replay parity holds by construction (hit reaction is a pure function of sim time) but is not proven: the existing `convergence-b58` fusion fixtures fail identically on HEAD. |
| P04-07 | PARTIAL | Planning, economy, tournament and online were unchanged and not re-audited. |
| P04-08 | PARTIAL | Motion families cover all 32 species by family; 13 filmed. Capture, evolution and echo ceremonies were not changed or filmed. |
| P04-09 | PARTIAL | Exploration, party, storage, journal, echo trials and online duel were not re-audited. |
| P04-10 | PARTIAL | All five heroes filmed with abilities, goals and the first awakening. Later forms and stadium variety not reached. |
| P04-11 | PARTIAL | `b62-arena` passes. Cup, shootout, replay, co-op, online and balance were not re-run. |
| P04-12 | PARTIAL | Reduced effects is honoured in code: Arena shake is now also off under reduced effects; Legends and Convergence skip bloom and accents. No viewport pass was made. The existing Convergence 960×540 and 854×480 options checks fail identically on HEAD. |
| P04-13 | PARTIAL | No comparable performance run. Resources stay bounded: Convergence loads accents 1.2 s after create and caps them at 40 sprites; Arena loads per hero on first use; Tactics and Legends reuse already-loaded P03 sets. No new runtime assets; separation and CSS-leak checks pass. |
| P04-14 | PARTIAL | Final checks are green (below), and the separation check covers the built server's protocol, hashes and fixture refusal. No two-browser socket sessions were run. Eight e2e failures are pre-existing (identical on HEAD source; see Tests). |
| P04-15 | PARTIAL | Before and after films exist for every game, and the issues found were iterated (see below). Review was by contact sheets and zoomed stills from the films, not by watching every video end to end. |

## Implementation by game

### Tactics
Files: `src/tactics/presentation/{accents.ts (new), views.ts, BattleScene.ts, moves.ts, choreo.ts, reveals.ts, overdrive.ts, foeMoves.ts}`

- **Accents:** every move style plays per-hero accents from the P03 core sets at its beats (contact, heavy, finish, cast, gather, ground). Floor elements lie flat; pillars rise from the floor.
- **Foe hits:** hit reactions are weighted by damage, with spring knockback and an ADD-tinted glow that keeps sprite detail, replacing the pale fill.
- **Transformation and Overdrive:** the full-screen camera flash is now a local radial bloom, and the white silhouette copy is now a tinted shell.
- **Astra:** Q gained its own `gravity` choreography (a contracting well, orbs spiralling inward, then the crush).
- **Bug fix:** the missing `b32/ks_cut` texture error is fixed (`ECHO_LOOK`).

### Legends
Files: `src/legends/presentation/{Actor.ts, LegendsScene.ts, cinema.ts, kits.ts}`

- **Removed:** the full-table 0.9 white rectangle and the white fill silhouette on awakening.
- **Hit reactions:** ADD glow plus recoil weighted by damage over health. A lethal hit gets a gold glow and a bigger number.
- **Accents:** strikes and techniques play accents. Awakening is two tinted shells, a local bloom, and ground and finish accents, with shake reduced to 0.011.
- **Astra:** her cards now have dedicated scenes, and Crush, Collapse and Worldbreaker use a new `gravity` move.

### Convergence
Files: `src/convergence/presentation/{Actor.ts, ConvScene.ts}`

- **Hit reaction:** push and ADD glow are computed from sim time, so seek and replay draw the same frame. This replaces the pale multiply tint and the sine jitter.
- **Accents:** hero hits, casts and awakenings play per-form accents, skipped under reduced effects or above 40 effect sprites.

### Beasts
Files: `src/beasts/{content/motion.ts (new), ui/Battle.tsx, beasts.css, ui/BeastsRoot.tsx}`

- **Motion families:** six presentation-only families (prowl, heavy, hover, serpent, skitter, graceful), each with its own idle, attack (lunge, pounce, charge, swoop, coil, blink), hurt and faint. They are keyed by family, so a future species works without code.
- **Hurt:** brightness peaks at 1.45 (was 2.2, near-white), and the full-screen flash is removed.
- **Effects:** affinity signature effects on meaningful hits, a soft local bloom on big hits, and a gather effect on signature moves and charges.
- **QA hook:** a dev-only `__BS_QA__` hook (cleaned up on unmount).

### Arena
File: `src/arena/presentation/view.ts`

- **Flashes:** the full-canvas flash is removed.
- **Awakening:**
  - gather accent, then a local bloom (0.3), a smaller burst (300 at 0.7 alpha, was 420 at 0.95), and ground and finish accents
  - shake 5+tier (was 12+2·tier); the back-dim is 0.3 (was 0.5)
- **Abilities and strikes:** cast, heavy and contact accents. The bloom core is softened so additive light no longer whites out the pale pitch.
- **Reduced effects:** shake is now off.

### Iterations made from the films
- Tactics foe glow was too pale; reduced.
- The Legends awakening shell was still near-white; its alphas were lowered.
- The Beasts bloom washed Flintusk pale; its core was lowered to 0.3.
- The Arena awakening was a large white bloom on the pale pitch (`p04-ar-v1/g-kai-aw.jpg`); it was shrunk and softened (`g-kai-aw2.jpg`).

## Bugs fixed
- Tactics: missing `b32/ks_cut` texture warning during echo looks.
- `e2e/tactics-battle.spec.ts` (pre-existing test bug): `open()` clicked `tx-opt-timing-undefined` when no timing was requested, so both full-fight tests timed out. The click now sits inside the `if`; both pass. No assertion was weakened.

## Rule and balance changes
None.

## Tests

| Check | Result |
|---|---|
| `npm run typecheck`, `typecheck:core` | pass |
| `npm run test:smoke` | 8 groups pass |
| `npm run characters:check` | 83 pass |
| `npm run build` | pass |
| separation (`scripts/p02-separation.ts`) | pass, no leaks; forged hashes rejected, honest accepted |
| full `vitest run` | 183 files pass, 6 skipped; 2270 tests pass, 12 skipped |
| e2e Tactics: battle, choreo, arts, feedback | all pass after the test fix (21/21) |
| e2e Legends: cinema, champions, b53 | all pass |
| e2e `b62-arena` | pass |
| e2e `p01-css-leak` (prod) | pass |
| e2e `p02-dev-fixture` | 7/7 pass |
| e2e `convergence-b58`, `lifecycle-b642`, `nexus-b63` | 16 pass, 8 fail; the same 8 fail with all Phase 04 source stashed (`p04-reg-head.log`), so pre-existing |

The pre-existing failures:

| Spec | Test | Observed |
|---|---|---|
| `convergence-b58` | four fusion fixtures | 30 s timeout while screenshotting the fight |
| `convergence-b58` | options arena cards at 960×540 and 854×480 | card bottom at about 619 px, below the viewport |
| `lifecycle-b642` | lazy-startup route cycle | a Quick Play dialog stays open over the button |
| `nexus-b63` | city portals | the Arena launch panel's primary button is never ready |

These are Nexus/common UI items (Phase 05 territory) or test timing, and are recorded for the owner.

## Performance
Not measured comparably in P04. The new work reuses textures already loaded for P03, and Convergence and Arena load their accent images lazily and keep them capped. A production p50/p95 comparison against Phase 03 is still owed.

## Known limitations
- The PARTIAL gates above. In particular, the online and two-browser flows of all four networked games were not exercised in P04.
- Audio was not reviewed by ear.
- Physical gamepad and real GPU checks other than this machine are the owner's.
- The accents reuse P03 core paintings. No new ImageGen art was made for Phase 04, so per-enemy and per-species art is unchanged.

## Owner checklist
1. Watch the playlist in `test-results/p04/INDEX.md` (two or more clips per game) and compare against the `-base` runs.
2. Judge Tactics transformation and Overdrive light, Legends awakening (no white flash), Convergence hit push and awaken rings, Beasts motion families, and the Arena awakening on the pale pitch.
3. Decide whether the PARTIAL workflow gates (online, exploration, economy, viewports, performance) must be done inside Phase 04 or may be accepted as documented exclusions.
4. Approve or withhold a push. Pushing `main` redeploys Render; no protocol or hash change.

## Owner-requested fixes (during Phase 04)

### 1. Ren Form II (Ashen Eclipse) Overdrive fox
**Problem.** The B33 beast was four loose paintings that only mirrored left and right, with the tails floating in front. A first P04 fix (four opaque whole-fox paintings) was rejected by the owner: it read as a separate beast following Ren, not an aura.

**Fix.** Form II now uses Form I's construction exactly (`renFox.ts`): a translucent pixel-art fox contour drawn with ADD blend that wraps Ren (chest behind him, head above his shoulders, nine tails fanned round him), cross-faded by facing (side at rest / moving, front, back), with Form I's placement, size, breathing and strike flare. It is unique to Form II through its Eclipse palette: ivory ash rim light, burnt-orange ember cracks, a charcoal core.
- **Sources:** `art/p04/eclipse-aura/` (prompts with Form I's sheet as style reference, PROVENANCE, `cut.py`). The rejected paintings (`art/p04/eclipse-fox`, `public/art/b33/ef_{side,run,front,back}.webp`) are removed.
- **Runtime:** `public/art/fx/ren-eclipse/{rest,stream,flare,back,head}{0..3}.png`, loaded only when Ren Form II is in the run (`renEclipse` plan group).
- **Tactics:** the Form II Overdrive mantle is the front aura plus the face above Ren's head, like Form I's `tails_flare` + `head_front`.

**Evidence.** `test-results/p04-renfox-v4/` (Rush, all facings, strikes) and `test-results/p04-renaura-tx3/` (Tactics Overdrive).

### 2. Ren and Vex forearms
**Problem.** Every Ren and Vex forearm part (48 parts: every form, every direction, near and far arm) was painted with an open, hollow cuff at the elbow end: a dark interior inside a light rim. From the side, the forearm read as a cut tube detached from the upper arm.

**Fix.** `art/p04/forearm-cap/cap.py` fills that interior with the cuff colour below it and keeps the rim colour as a highlight, closing the cap into a rounded elbow.

**How the sheets were rebuilt.** The pose generators no longer reproduce the shipped poses (B54 restyled them through `_shared/pose_style.py`), so the ordinary build scripts cannot be used as they are. Instead:
- Every regular clip was re-rendered from its **committed** `anim-data.json` with the same Blender and post steps (`render_keep.py`, `render_all.sh`).
- The Tactics `Tx*` clips (which predate B54) were rebuilt by `art/tactics/build_hero_clips.py` into a staging folder.

**Publishing.** `publish.py` copies a rebuilt sheet only when the shipped public sheet is byte-identical to the committed art sheet. That covers 450 of 500 clips. The other 50 are form-ability clips facing north and south (Ren F1/F2 Jab, Hook, Cyclone, Rampage, Pound, Nova Fist, Takeoff; Vex F1/F2 Strike1-4, CastQ/E/R, VCharge, VRelease, Takeoff, Hover, Blink); they were shipped from a different source than the art sheets, so they keep their old cuffs rather than risk replacing approved art. No manifest changed.

**Verification.** Every rebuilt sheet keeps its exact size and manifest entry, and the only changed pixels are at the forearm caps (checked per hero, form and direction, plus visual diffs). The base-form south parts were missed by the first pass (reverted during a cleanup) and were fixed in a follow-up after the owner spotted the gap on base-form idle facing south; all 48 parts are now capped. `src/content/handAnchors.ts` is unchanged. Checks: typecheck, `characters:check` 83, vitest 2270, smoke. Evidence: `test-results/p04-forearm-tx/` (Tactics, Ren and Vex), `test-results/p04-ren/` (diff images).
