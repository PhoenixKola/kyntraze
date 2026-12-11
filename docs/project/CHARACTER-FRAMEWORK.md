# Character framework (B64)

One canonical identity per character, many independent mechanics. `src/characters/` holds pure, immutable data; every game keeps its own rules and consumes the catalog through a narrow local adapter.

## Layout
| Path | Purpose |
|---|---|
| `src/characters/model.ts` | Types (`CharacterDef`, `FormDef`, `CompanionDef`, `FusionDef`), mode roles, `defineCharacter` |
| `src/characters/packages/{kai,ren,sora,vex}.ts` | Canonical data of the four shipped heroes |
| `src/characters/catalog.ts` | **The one composition point**: `PRODUCTION`, `characters` registry, derived `CharacterId` union |
| `src/characters/registry.ts` | `createRegistry(defs)` (isolated, frozen) and the query API |
| `src/characters/validate.ts` | Structural and cross-reference rules, actionable issues |
| `src/characters/compatibility.ts` | Frozen legacy maps (Legends card ids, Convergence form ids, numeric stages), per mode |
| `src/characters/assets.ts` | Logical descriptors resolved to the real public paths (metadata only) |
| `src/characters/fingerprint.ts` | Deterministic identity fingerprint + per-mode handler versions for online negotiation |
| `src/characters/verify.node.ts` | Node-only filesystem verifier (never bundled) |
| `src/characters/drafts/` | Draft packages, not imported by the catalog |
| `src/tests/characters/` | Tests and the test-only fixtures |

Dependency rule (tested): `src/characters` imports only itself. No Simulation, Phaser, DOM, React, saves or servers.

## Identity model
- Ids are durable and namespaced: hero `kai`, form `kai.stillfire`, companion `dragon`, fusion `dragon-fusion`, ability `kai.lance`. Never labels, indices or folder names.
- A form carries its historical numeric `stage` (0 = base, strictly increasing). Stages are frozen once shipped; saves and wire formats keep using them, validated against that hero (never clamped into another form).
- Tiers: `base`, `normal`, `epic` (the default authoring template), `special` (an authored exception such as Kai's Cometheart). The number of forms is data; the validator enforces base → normal → epic only for the two-transformation template.
- Overdrive/fusion is its own `FusionDef`, not a form or a rank.
- Status: `draft` / `test-only` / `published`. Only `published` appears in `registry.published`, `ids`, `has()` and `forMode()`.

## Query API (`characters.*`)
`all`, `published`, `ids`, `has(id)`, `get(id)`, `require(id)`, `forms(id)`, `form(id, formId)`, `formAtStage(id, n)`, `stageOf(formId)`, `companion(id)`, `fusion(id)`, `heroOfCompanion(cid)`, `forMode(mode)`, `roleIn(id, mode)`. Order is the explicit `order` field. Lists are frozen.

## Roles by mode
| Mode | Role | Local adapter that must exist for every published character |
|---|---|---|
| rush | action-hero | `content/heroKits.ts` kit, `content/familiars.ts` `BEHAVIOUR`, `registerFormPolicy` in `sim/FormSystem.ts`, hero combat module |
| tactics | party-recruit | `tactics/content/index.ts` `BUNDLES` entry (kit, forms, familiar) |
| legends | champion | `legends/content/champions.ts` `BASE`, form and overdrive cards, `TOP` |
| convergence | recruit-unit | `convergence/content/forms.ts` `HERO_FORMS`, `FAM_UNIT`, `content/units.ts` |
| beasts | echo-link | `beasts/content/echoes.ts` link + species + trial in the Beasts campaign |
| arena | athlete | `arena/content/kits.ts` `HEROES` |
| nexus | avatar | `nexus/status.ts` `FORM_EARNED`, `nexus/render/sprites.ts` `FAM_LOOK` (optional), authored dialogue/residents (optional) |
Missing adapters fail loudly: most are `Record<HeroId, …>` tables (compile error until added) and `src/tests/characters` checks coverage and form counts across modes.

## Local extension points
- `registerFormPolicy(hero, { choices, revealKey })` (Rush forms).
- `registerFamStyle(id, { approach, strike, len, beats?, score? })` (Rush companion behaviour; the four shipped styles are registered the same way).
- Mode tables above. Nothing is discovered by scanning the filesystem at runtime.

## Compatibility and online
Storage keys and save shapes are unchanged. `compatibility.ts` is the only place that maps historical ids; unknown input yields `undefined`. `characterFingerprint(mode)` is folded into the Legends, Convergence, Arena and Beasts content hashes: it changes when roster identity (ids, order, forms, companion, fusion, abilities, roles) or the mode's `HANDLER_VERSION` changes, never for art or colour edits. Bump `HANDLER_VERSION[mode]` whenever a mode's hero mechanics change; server and client must then be deployed together (a mismatch is rejected at the handshake as before).

## Validation commands
- `npm run characters:check` — registry, validation negatives, cross-mode coverage, compatibility, fingerprint, asset files and manifests, drafts, scaffold script, dependency rules.
- `npm run typecheck`, `npm run build`, `npm test` as usual.
- `npm run characters:new -- <id> --name NAME --companion <id> [--forms N]` — dry run; add `--write` to create a draft.

## B64.1 additions
- **Shared runtime resolver** `src/characters/resolve.ts`: art paths by canonical id, form stage and role, against the *active* registry (the production catalog unless an isolated composition calls `provideRegistry`). Rush hero sheets (`assets/heroAnimation.ts heroRoot`) and the Nexus sprites use it; unknown or draft heroes and missing stages throw `AssetResolveError` naming hero, role and stage. `optionalAsset` is the explicit neutral-fallback path for cosmetic roles.
- **Ordered forms in Rush**: `FormPolicy` now owns choices, reveal ids, cinematic timing, presentation events, knock-back, Drive drain, end handling and reveal progress; `ascensionPolicy(...)` is the default for new heroes (progress in `GameState.formSeen['hero:form']`, no per-hero field). `FormId` is a plain ordered stage number; an explicit stage that is not offered is refused, never substituted. `formRecordId` keeps the historical run-statistics ids for the four shipped heroes and gives later heroes collision-free ids.
- **Registrations**: Rush combat/kit/familiar, Tactics bundle (self-checked, all-or-nothing), Arena kit + ability handlers. Legends, Convergence and Beasts remain authored tables (see status).
- **Fingerprints** use the active registry, so an isolated roster produces a genuinely different content hash (tested through real sockets against all four online modes).

## Companion growth is optional (B68)

`src/bonds/` is a shared, additive namespace keyed by the companion's stable id. A hero registered without `registerBond` keeps a Stage I companion, no Bond Arts and no sanctuary entry beyond its Stage I preview. See the optional-growth section of `NEW-CHARACTER-GUIDE.md`.

## Phase 02: proven through the real UI (P02 E)

A synthetic test-only hero (`src/tests/characters/fixtures.ts`, composed by the dev-only `harness/fixture.html`) now plays all seven contexts in real browsers through public hooks only: Rush, Nexus, Tactics, Legends, Convergence, Beasts and Arena (`e2e/p02-dev-fixture.spec.ts`). Running it exposed id-built paths and shipped-only tables that silently broke a registered hero; they now read the active registry or a registration hook:

| Area | What changed |
|---|---|
| Selection, saves | `isHeroId`, Rush meta records, the Nexus avatar check read `activeRegistry()` (a registered hero or avatar used to revert to Kai) |
| Rush | the shared Overdrive countdown runs for every hero; companion effect, fusion and body sheets, HUD portrait/crest and the selector familiar come from `companionFxPath` / `fusionArtPath` / `companionBody` / `portraitPath` / `crestPath`; a render profile may name its effect folder (`fxRoot`) and the base form needs no Transform clip |
| Tactics | party card reads an unlisted recruit's Idle sheet from its manifest; the battle draws a recruit's companion from the registry; neutral reveal tint and Overdrive voice; new hook `registerTacticsView(hero, { choreo, hit })` for its staging and impact sheet |
| Legends | a registered champion's starter list is offered as its starter deck (`bundle.deck` names it); hologram folders come from `animFolder`; new hook `registerLegendsView(hero, { kits, tint, family })` |
| Convergence | a recruit without shipped colours wears its registry companion palette; a unit may name its ability icon (`UnitDef.icon`) |
| Beasts | an echo trial must declare its world spot (`bundle.spot`, validated walkable and clear of other spots, removed on undo); creature art follows `SpeciesDef.art`; a companion without growth still watches its echo as a Stage I mentor |
| Bonds | `registerBond`, `bondDefs` and `companionIds` read the active registry |
| Arena | ability icons are numbered over the shipped catalog; an ability may name its icon (`AbilityDef.art`); a registered athlete's colour is its kit accent |

Production separation is checked on built artifacts by `npx vite-node scripts/p02-separation.ts <dir>` after `npm run build`: no fixture or harness string in the client or a standalone server bundle, the built server refuses the fixture hero in Rush and a fixture-carrying roster hash in Legends, Convergence, Beasts and Arena, refuses a protocol 5 client, and still serves shipped heroes.
