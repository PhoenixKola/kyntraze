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
| Legends | `BASE` triggers/goals, form + overdrive virtual cards, familiar cards, a legal starter deck (never an automatic card pool) | authored in `legends/content`; **no registration hook yet** (see B64.1-STATUS) |
| Convergence | `HERO_FORMS` stages, `FAM_UNIT`, units (cost, rarity, traits), AI considerations | authored in `convergence/content`; **no registration hook yet** |
| Beasts | echo species + trial, entry in `beasts/content/echoes.ts`, journal text | authored; the echo table is the hook |
| Nexus | `FORM_EARNED` entries, optional `FAM_LOOK`, authored dialogue and a resident post | none needed: avatars, speakers and appearances derive from the active registry |
The runtime art for every mode is resolved by `src/characters/resolve.ts` (`animFolder`, `animManifest`, `portraitPath`, `crestPath`, `companionSheetPath`, `fusionArtPath`) from the descriptors in your package, so folders do not have to match the hero id.

## 4b. Prove it before publishing (test-only, no production edit)
`src/tests/characters/fixtureRuntime.ts` installs a synthetic hero through the public Rush hooks above; `fixture-rush`, `fixture-arena` and `fixture-tactics` run it through the real simulation, match and battle engines. Copy that pattern for your hero: provide an isolated registry with `provideRegistry(createRegistry([...PRODUCTION, yourDef]))`, register your parts, and assert real behaviour. `harness/roster.html?n=12` renders the real Nexus avatar picker with N synthetic identities (dev server only; it is not part of the production build): `e2e/roster-b64.spec.ts`.

## 5. Publish
1. Move the draft to `src/characters/packages/<id>.ts` (export a named const), set `status: 'published'`, add one import and one entry to `PRODUCTION` in `catalog.ts`.
2. Bump `HANDLER_VERSION` for every mode whose rules changed; deploy server and clients together.
3. Run `npm run typecheck`, `npm run characters:check`, `npm test`, `npm run build`, then the browser specs and a visual review at 1920×1080, 1280×720, 960×540 and ultrawide, plus save-compatibility checks. Art quality, balance and playtesting are human-reviewed.

## Worked example
`src/tests/characters/fixtures.ts` defines `fixture-hero` (base, ascent, zenith, a companion and a fusion), a zero-transformation hero, a four-transformation hero and a 14-identity roster. They run through the same `createRegistry`, validator and fingerprint as production; they are never imported by production code.
