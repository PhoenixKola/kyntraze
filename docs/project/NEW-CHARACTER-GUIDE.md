# Adding a character (B64 workflow)

Standard: **base + normal ascension + epic ascension, one signature companion, a distinct Overdrive/fusion.** An exceptional count of forms is allowed when declared deliberately. Adding a hero is creative work in each game plus one registration; it is not a one-file change.

## 1. Reserve and scaffold
```
npm run characters:new -- ember-lynx --name "Ember Lynx" --companion cinder-owl            # dry run
npm run characters:new -- ember-lynx --name "Ember Lynx" --companion cinder-owl --write   # creates:
#   src/characters/drafts/ember-lynx.ts            (status 'draft', invisible)
#   art/characters/ember-lynx/BRIEF.md              (design brief + asset list)
#   art/characters/ember-lynx/release-checklist.json
```
It refuses to overwrite, keeps paths inside the repo, never edits the catalog and creates no art.

## 2. Design and art (genuine, original)
Fill `BRIEF.md`: identity, lore, palette, and a distinct silhouette per form (hair, clothing construction, weapon/power motif, posture, motion; the epic form must stand out with VFX off). Generate concepts, turnarounds, portraits, crest, cards and creature art with `scripts/gen-image.py` and the existing pose pipeline (`art/characters/_shared/`); four-direction Idle/Run per form with a manifest (per-clip frame size and origin), companion sheets per form, fusion layers (`fam/fuse_<companion>_{wrap,crest,flare}.webp`). Record provenance beside the art. Never recolor an existing hero; never ship placeholders.

## 3. Fill the draft
Replace every `TODO` in `src/characters/drafts/<id>.ts` (ids, names, tiers, stages 0..N, animFolder, portrait, accents, companion appearance per form, fusion, namespaced abilities). `npm run characters:check` validates drafts (structure) and the asset verifier (files, manifests) once paths are real.

## 4. Author each game's local content (the creative work)
After B64.1 each of these is a **registration call plus authored data**: no generic type union, selector, path builder, event ladder or save/network parser needs another branch. Every registration validates its input, fails loudly with the hero, mode and missing piece, and never falls back to another hero's kit or art.
| Game | You write | Registration (extension point) |
|---|---|---|
| Rush | combat handlers (auto, Q, E, R, optional per-tick), kit text and `base` stats, form policy, companion behaviour and style, unlock flags | `registerHeroCombat` (`sim/HeroSystem.ts`), `registerHeroKit` (`content/heroKits.ts`), `registerFormPolicy` with `ascensionPolicy(...)` or a full `FormPolicy` (`sim/FormSystem.ts`), `registerFamStyle` + `registerFamiliar` (`sim/Familiar.ts`, `content/familiars.ts`) |
| Tactics | `HeroDef`, abilities per form, signature per transformation, ultimate, milestones that open each form | `registerTacticsHero(bundle, registry)` (`tactics/content`): runs the shipped content self-check and rolls back if anything about the hero is missing |
| Arena | `HeroDef` sports kit (form mods with ascending thresholds, three abilities) and a handler for each new ability id | `registerArenaHero` (`arena/content/kits.ts`), `registerArenaAbility` (`arena/core/abilities.ts`) |
| Legends | champion + companion + deckable cards, one linked form state per transformation (`<hero>_f<n>`) and one Overdrive (`<hero>_od`), opening passive and goals, a legal 30-card starter list | `registerLegendsHero(bundle, registry)` (`legends/content/register.ts`): validated, deck-legality proven, all-or-nothing, returns `undo` |
| Convergence | hero unit, separately recruitable companion unit, ordered forms (Resonance gates, bounded multipliers, signatures), Overdrive | `registerConvergenceHero(bundle, registry)` (`convergence/content/register.ts`): feeds the real pool, shop, board, combat and art tables |
| Beasts | legend echo species, the moves it needs, the trial opponent that awards it | `registerBeastsEcho(bundle, registry)` (`beasts/content/register.ts`): companion link, species, moves, trial; acquisition only through the trial |
| Nexus | `FORM_EARNED` entries, optional `FAM_LOOK`, authored dialogue and a resident post | none needed: avatars, speakers and appearances derive from the active registry |
| Rush hero select | appearance list (idle sheets, frames, unlock wording), ability list per appearance, two copy lines | `registerHeroView(hero, view, formCount)` (`app/heroKitView.ts`); the roster is paged automatically above five heroes |
The runtime art for every mode is resolved by `src/characters/resolve.ts` (`animFolder`, `animManifest`, `portraitPath`, `crestPath`, `companionSheetPath`, `fusionArtPath`) from the descriptors in your package, so folders do not have to match the hero id.

## 4b. Prove it before publishing (test-only, no production edit)
`src/tests/characters/fixtureRuntime.ts` installs a synthetic hero through the public Rush hooks above; `fixture-rush`, `fixture-arena` and `fixture-tactics` run it through the real simulation, match and battle engines. Copy that pattern for your hero: provide an isolated registry with `provideRegistry(createRegistry([...PRODUCTION, yourDef]))`, register your parts, and assert real behaviour. `harness/roster.html?n=12` renders the real Nexus avatar picker with N synthetic identities (dev server only; it is not part of the production build): `e2e/roster-b64.spec.ts`.

## 4c. Staged release (B65 Rush + Nexus first, B66 the rest)
A published character normally declares all seven modes. To publish earlier in fewer modes, list each omitted mode under `staged` with a reason (`staged: { tactics: 'authored bundle arrives in B66', ... }`): the validator then accepts it, the hero appears only in the declared modes' rosters and content hashes, and the other modes refuse to register content for it until the mode is moved from `staged` to `modes` together with its authored bundle. A published character with an omitted mode and no reason is rejected (`src/tests/characters/staged.test.ts`).

## 5. Publish
1. Move the draft to `src/characters/packages/<id>.ts` (export a named const), set `status: 'published'`, add one import and one entry to `PRODUCTION` in `catalog.ts`.
2. Bump `HANDLER_VERSION` for every mode whose rules changed; deploy server and clients together.
3. Run `npm run typecheck`, `npm run characters:check`, `npm test`, `npm run build`, then the browser specs and a visual review at 1920×1080, 1280×720, 960×540 and ultrawide, plus save-compatibility checks. Art quality, balance and playtesting are human-reviewed.

## Worked example
`src/tests/characters/fixtures.ts` defines `fixture-hero` (base, ascent, zenith, a companion and a fusion), a zero-transformation hero, a four-transformation hero and a 14-identity roster. They run through the same `createRegistry`, validator and fingerprint as production; they are never imported by production code.

## Exact checklist for a new hero (after B64.2)
1. `npm run characters:new -- <id>` (dry run) then `--write`: package draft, brief, release checklist.
2. Fill `src/characters/packages/<id>.ts` (identity, forms, companion, fusion, descriptors) and add it to `PRODUCTION` in `catalog.ts`.
3. Rush: `registerHeroKit`, `registerHeroCombat`, `registerFormPolicy(ascensionPolicy(..))` (or a full policy), `registerFamStyle` + `registerFamiliar`, `registerHeroView` for the selector.
4. Tactics `registerTacticsHero`; Legends `registerLegendsHero`; Convergence `registerConvergenceHero`; Beasts `registerBeastsEcho`; Arena `registerArenaHero` + `registerArenaAbility`; Nexus `FORM_EARNED` / `FAM_LOOK` (or list the mode under `staged`).
5. Real art and audio (ImageGen reference, B54-quality sprites, companion, VFX): the creative work.
   Shared pictures: give the hero an entry in `ULT_ICONS` (`src/b22/artIcons.ts`; the type check asks for it), and add the id to `PAINTED_HEROES` (`src/characters/painted.ts`) once the standing figure, Legends table, Tactics impact and ultimate effects exist. Until then every screen uses stand-ins; `roster-art.test.ts` checks the files.
6. Copy the fixture tests in `src/tests/characters/fixture-*.test.ts`, run `npm run characters:check`, `npx tsc -b`, `npm run build`, the browser specs, bump `HANDLER_VERSION` for modes whose rules changed, deploy client and server together.
No generic roster list, selector layout, path builder, event ladder, save or network parser needs editing.

## Lessons from the first real registered hero (Astra, B65)
Astra is the reference implementation of this workflow; copy her files.
- **Rush parts:** light display data lives in `src/content/astraHud.ts` (kit text, per-form tiles and icons, cooldown maxima, tooltip numbers, upgrade card overrides; registered by the selector and the simulation alike). Everything else is in `src/sim/astraRegister.ts` (called once from `Simulation.ts`): combat (`HeroCombat`, bounded and deterministic), `ascensionPolicy`, `registerOverdrive`, `registerUltimateTimeline`, `registerRenderProfile`, familiar style. Tuning numbers: `src/content/astraKit.ts`.
- **Acts and events are namespaced** (`astra:crush`, `astra:volley`): `isRegisteredAct` and the `RegisteredEventKind` template type refuse anything else, so a forged id cannot reach a legacy handler.
- **Earned stages** are generic save data (`save.earned[hero]`, clamped to the form count, written by the Warden / Null Seraph rewards); the selector, Records, the Nexus (`FORM_EARNED`) and `RunConfig.heroStage` all read it.
- **Sprites:** a registered hero ships `public/art/<folder>/<dir>/manifest.json` + one horizontal sheet per clip, four directions (west may be a mirror of east), clips Idle Run Strike CastQ CastE CastR Ult Dash Hurt Death Victory Transform Fuse; the manifest contract is enforced by `parseProfileManifest` and `src/tests/b65-astra.test.ts` (sheet width <= 4096, no stray files). Act clips need a `release` event; Transform needs `form_commit` (its frames before the commit show the previous costume).
- **Art pipeline that worked** (`art/characters/astra/`): ImageGen full-body POSE SHEETS (8 poses per sheet, `scripts/make_poses.py`, `gen_poses.sh`), `extract_poses.py` (mode-per-cell reduction onto the form's palette), `rig/clips.py` (a clip is a list of key poses with holds, offsets and events) and `rig/build_sheets.py` (sheets, per-clip tight frames, mirrored west). A cutout/paper-doll rig built from ImageGen part sheets was tried first and abandoned: generated part sheets do not keep their ordering or proportions.
- **Companion art:** `art/fam/orvath_run.py` + `orvath_process.py` (three form sheets, effects, fusion); register the manifest entry `public/art/fam/manifest.json`.
- **UI art:** `scripts/gen_ui.py` + `process_ui.py` (portraits, crests, icons per form, FX sprites). HUD icons whose names match `astraN_` render in colour (`.slot.art`), everything else is a white mask.
- **Audio:** `scripts/astra-synth.py` (original numpy synthesis) + `src/game/audio/astraAudio.ts` (event map registered through `registerHeroAudio`).
- **Network:** adding a roster hero or snapshot fields bumps `PROTOCOL_VERSION` (an old client is refused with "Update required"); `net/snapshot.ts` carries `hx.ax` and `earnedStage`.
- **Staging:** `staged` omits the other five modes with a reason; `ModeCharacterId<M>` keeps their id unions free of the hero. B66 removes each reason when the content exists.

## Lessons from publishing Astra everywhere (B66)
- **Publishing a mode:** remove it from `staged`, add it to `modes`, bump `HANDLER_VERSION` in `fingerprint.ts`, and add it to the `ASTRA_LIVE` list in `src/tests/characters/characters.test.ts`. Tests that asserted the staged state must be flipped.
- **Tactics:** register a `HeroDef` bundle plus ultimate, links and milestones; contract bands are enforced by tests (basic coefficients sum to 1.0, technique cost <= 45). Finishers, signatures and art moves must match `FINISHERS`/`ARTS` in `timeline.ts`.
- **Legends:** 24 deckable cards shape (champion, familiar, 9 units, 9 techniques, relics, one Fracture engine); a deck must include a new relic and neutrals to pass the legality tests.
- **Rush forms:** give each form different mechanics, not bigger numbers (chains, anchored rings, carried areas, zones, ranged blade fire).

## Optional companion growth (B68 Celestial Bonds)

A hero's companion stays Stage I with no Bond Arts unless the hero opts in. To opt in: call `registerBond({ companion, hero, stages:[I,II,III], arts:[stageIIId, stageIIIid], voice })` from `src/bonds/model.ts` (it throws for a companion that does not belong to the hero), add the two `BondArtDef` rows in `src/bonds/arts.ts` with a registered style (`registerArtStyle` in `src/sim/BondArts.ts`), and ship `public/art/fam/<id>_s2|s3_f<form>.webp` (4x4 sheets, frames 0-11 as Stage I plus 12 greeting, 13 happy, 14 rest, 15 turn), manifest entries `<id>_s2|s3`, spirit armour/wrap images and `public/art/bonds/art_<artid>.webp`. Generate on a flat MAGENTA key and never paint near-black fur (a black key cannot be separated from dark fur; see `art/fam/b68/process_b68.py`). The asset test in `src/tests/bonds/bonds.test.ts` covers the files.

## Optional Mastery package (B69 Fracture Mastery)

A new hero works under Mastery Rules with no extra code: `profileOf(hero)` falls back to a generic profile (momentum opening, no launches, no combo cards), perfect evades and chains apply to its real Q / E / R hits, and nothing ever links early. To give the hero a real package, edit `src/sim/mastery/rules.ts`:

- `MASTERY_PROFILES[hero]`: title, mechanic line, opening kind (`rip`) and its bonus (keep it at or below 0.25; the per-hit cap is 0.30), launch slots (ordinary foes only), two combo cards (steps, condition, payoff). These drive the codex, hero select and Dojo copy.
- `LINKABLE[actKey]`: only acts whose last owned hit lands before the final recovery stretch. Measure it: add the hero to the M02 sweep in `src/tests/mastery/mastery.test.ts` (link damage and hit count must never exceed the uncancelled cast). Never list ultimates, V signatures, guards or hold-release moves.
- `DEFERRED`: act keys whose payload lands after the act (blasts, fields, seals, orbiting objects), so the later hits still count for that slot.
- `STANCES`: `hero:form:slot` for casts that never strike (buffs, guards, summons); they count as a chain step in reach of a foe.
- Tag the hero's auto strikes so they never feed Mastery: run them inside the auto dispatcher (already wrapped by `asAuto`) or pass `slot: 'none'`.
- `src/tests/mastery/mastery-coverage.test.ts` must still report every Q / E / R in every form as able to feed a chain; add an optional Dojo lesson in `src/sim/mastery/dojo.ts` if the hero has a signature sequence.

## Phase 02 additions to the checklist

The P02 fixture run (see CHARACTER-FRAMEWORK.md, "Phase 02") added these per-mode items. Each is optional data with a safe default unless marked required.

- **Rush:** register an Overdrive (`registerOverdrive`) if the hero fuses; the shared countdown now ends every hero's fusion. A render profile may set `fxRoot` to reuse an effect folder.
- **Tactics:** `registerTacticsView(hero, { choreo, hit })` for battle staging (one entry per ability id) and the impact sheet. Without it, abilities fall back to no staging and log an error.
- **Legends:** set `bundle.deck = { name, blurb }` for the starter deck's title. `registerLegendsView(hero, { kits, tint, family })` gives the champion's states their attack clips and colours.
- **Convergence:** set `UnitDef.icon` to an existing icon under `art/convergence/abilities` when the unit has no icon of its own.
- **Beasts (required):** `bundle.spot = { at, label, portrait? }`. Place it on the trial zone's walkable ground, at least 90 px from other spots and exits; registration refuses it otherwise. Point `SpeciesDef.art` at the echo's frame art.
- **Arena:** set `AbilityDef.art` to the icon file; without it the slot's neutral base icon is used. The kit `accent` is the athlete's colour on the pitch.
- **Before publishing:** run `e2e/p02-dev-fixture.spec.ts` with your hero composed the same way, then run `scripts/p02-separation.ts` against a production build.

## Phase 06 additions to the checklist

Tools and commands: ART-PIPELINE.md, "Production workflow (Phase 06)".

- **Clips:** author and re-render through `scripts/art/clipstage.py` (stage, `diff`, dry-run `publish`, `--apply`). Never hand-copy sheets into several `public/art` folders; publishing re-derives outfits and rebuilds the Rush packs.
- **Contract:** every clip resolves its own frame and ground origin through `src/presentation/clipContract.ts`; the visual validator (`npm run characters:check`) must report 0 issues for every form, facing, clip, outfit and companion stage.
- **Headroom:** no body part may touch a frame edge (`python scripts/anim-triage.py OUT` reports `edge-touch`); widen the render with `--pad-*` rather than cropping.
- **Effects:** register each new effect image in a `src/presentation/vfxCatalog.ts` group (families, blend, pivot, end, variants, owner, consumers). Painted glows fade before the image edge (`scripts/art/fx_edge_fade.py`); `vfxCatalog.test.ts` must pass.
- **Load:** if the hero is Rush-critical, add its folders with `python scripts/art/packs.py plan` from a production trace, then `build`; `packs.test.ts` fails on a stale pack.
- **Lifecycle:** a renderer that allocates GPU or decoded resources takes a lease and frees them on the last release (pattern: `src/beasts/rig/RigCreature.tsx`).
