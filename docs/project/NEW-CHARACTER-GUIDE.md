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
| Game | You write |
|---|---|
| Rush | kit in `heroKits.ts`; combat module; `BEHAVIOUR` entry in `content/familiars.ts` (+ `registerFamStyle` for a new style); `registerFormPolicy` in `sim/FormSystem.ts`; unlock flags in the save adapter; cinematic events for the new forms |
| Tactics | hero module under `tactics/content/`, `BUNDLES` entry, techniques, familiar, recruit gate, optional authored link arts |
| Legends | `BASE` triggers/goals, form + overdrive virtual cards, familiar cards, a legal starter deck (never an automatic card pool), local handlers |
| Convergence | `HERO_FORMS` stages, `FAM_UNIT`, units (cost, rarity, traits), AI considerations |
| Beasts | echo species + trial in the campaign, entry in `beasts/content/echoes.ts`, journal text |
| Arena | `HEROES` kit with form mods and three sporting abilities, AI hints |
| Nexus | `FORM_EARNED` entries, optional `FAM_LOOK`, authored dialogue and a resident post |
Most of these are `Record<HeroId, …>` tables: the compiler lists what is missing once the id is in the catalog.

## 5. Publish
1. Move the draft to `src/characters/packages/<id>.ts` (export a named const), set `status: 'published'`, add one import and one entry to `PRODUCTION` in `catalog.ts`.
2. Bump `HANDLER_VERSION` for every mode whose rules changed; deploy server and clients together.
3. Run `npm run typecheck`, `npm run characters:check`, `npm test`, `npm run build`, then the browser specs and a visual review at 1920×1080, 1280×720, 960×540 and ultrawide, plus save-compatibility checks. Art quality, balance and playtesting are human-reviewed.

## Worked example
`src/tests/characters/fixtures.ts` defines `fixture-hero` (base, ascent, zenith, a companion and a fusion), a zero-transformation hero, a four-transformation hero and a 14-identity roster. They run through the same `createRegistry`, validator and fingerprint as production; they are never imported by production code.
