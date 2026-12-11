# B64 Universal Character & Companion Framework - status

> Historical B64 report, kept as written. The follow-up that closes part of its gaps is `B64.1-STATUS.md` (Rush form lifecycle registry, hero hooks, resolver, parity, fixtures; several gates remain partial).

Built and locally verified. Owner acceptance is open. The framework, the migration of all four heroes and four companions, the validators, the authoring kit and the docs are real and consumed by production code. **Not everything the brief lists is done**: see "Not done / partial". No new production hero or content; B65 not started.

## Baseline
HEAD `3beee31` (B63 polish) on `main`, clean tree. B63 reported 6 failing unit tests; at the start of B64 the same area showed 3 (Endless tests that take 4-7 s against a 5 s default timeout, plus load effects). They are Rush Endless simulations and pass with a longer timeout; they were not compared against a clean checkout.

## What shipped
- `src/characters/` (see `CHARACTER-FRAMEWORK.md`): model, four packages, the single catalog, registry factory, validator, frozen compatibility maps, asset descriptors, fingerprint, node-only filesystem verifier, drafts folder.
- **Derived, not duplicated**: `HeroId` in Rush, Arena, Legends, Convergence and the Nexus is now `CharacterId` derived from the catalog; every literal roster array and union outside authored story/fixtures was replaced (hero lists, Nexus avatars, speakers, forms/companion art folders, Convergence companion ids and art loop, Legends allegiance filters and economy, Tactics hero ids, Rush `HEROES`, form counts, Beasts echo links).
- **Metadata corrected**: Rush `HeroDef.forms` and `isHeroDef` were stale (Ren and Sora's second forms missing); forms now come from the catalog: Kai 4 states, the other three 3 (13 states, 9 transformations).
- **Local extension points**: Rush `registerFormPolicy` (form choices and reveal ids moved out of the hero ladder in `sim/FormSystem.ts`, logic verbatim), companion `registerFamStyle` (the four styles are now handlers in `sim/Familiar.ts`, arithmetic unchanged; familiar tests pass), Tactics `BUNDLES` composition that fails for a published recruit without a bundle, Beasts `echoes.ts`, Nexus-local `FORM_EARNED` and `FAM_LOOK`. A registered hero without authored city lines gets generic ones; the hub audio gives it a neutral chime instead of Vex's.
- **Online**: `characterFingerprint(mode)` is folded into the Legends, Convergence, Arena and Beasts content hashes. Same build on both ends is unchanged; a changed roster identity or `HANDLER_VERSION` is rejected at the handshake as before. **Deployment**: clients and servers built from B64 agree with each other; a B63 client against a B64 server for those four modes will be rejected by the hash (deploy together). Rush co-op protocol was not changed.
- **Authoring kit**: `npm run characters:new` (dry run by default, `--write`, refuses overwrite, path-confined, deterministic), `npm run characters:check`, `docs/project/NEW-CHARACTER-GUIDE.md`, `CHARACTER-FRAMEWORK.md`, draft validation, a machine-readable release checklist per scaffolded draft.
- **Test-only fixtures** (`src/tests/characters/fixtures.ts`): a three-form hero, a zero-transformation hero, a four-transformation hero, a 14-identity roster. Verified absent from production sources and from `dist/`.

## Inventory (unchanged production content)
4 heroes, 9 transformations, 13 form states, 4 companions, 4 fusions; Legends 13 virtual states; Convergence stage tables; Arena kits with 4+3+3+3 forms; Beasts 4 echo species and trials. No card, unit, species or ability was added or changed.

## Legacy ids and saves
No storage key, save version or wire format changed. `compatibility.ts` maps Legends card ids (`kai_f3`), Convergence form ids and numeric stages to canonical forms, per mode, frozen, `undefined` for unknown or colliding input. The Nexus `appearance` bound was widened (4 to 16) and its earned-appearance read now counts consecutive earned forms (Kai Stillfire without Cometheart no longer reports a mislabelled appearance).

## Extensibility evidence
| Surface | Evidence | State |
|---|---|---|
| Shared registry | fixture registry: identity, ordered forms, companion, fusion, ability ids, queries, validation | pass |
| Unusual counts | zero-, three-, four-transformation heroes validate; stage lookup never clamps | pass |
| Large roster | 14 mock identities with long names register and order stably | pass (registry only; UI not rendered with them) |
| Rush | custom form policy registered for the fixture and used by `formChoices`; custom companion style registers | partial: no fixture run, assist, Overdrive or co-op played |
| Tactics / Legends / Convergence / Beasts / Arena / Nexus | production coverage tests (every published hero has its adapter, form counts and art folders agree) | partial: the fixture was not run through these engines or UIs |
| Security | production registry excludes fixtures; `has()` rejects fixture, `__proto__`, `constructor`, case variants | pass |

**Files a future hero touches after B64**: the new package + one `PRODUCTION` entry; Rush `heroKits.ts`, `content/familiars.ts` `BEHAVIOUR`, `registerFormPolicy`, the hero combat module and the cinematic event ladder; Tactics `BUNDLES` + hero module; Legends `champions.ts` + deck; Convergence `forms.ts`, `FAM_UNIT`, `units.ts`; Beasts `echoes.ts` + species + trial; Arena `kits.ts`; Nexus `FORM_EARNED`. No shared type union, generic selector or save/network parser.

## Residual hardcoded points (honest list)
- Rush: 269 `hero === 'kai'|'ren'|'sora'|'vex'` comparisons remain, 24 files in `src/sim`, 18 in `src/game/render`. Most are genuine hero mechanics (Kai's cast rules, Vex's guard); the **cinematic and event-name ladders** in `FormSystem.activateForm / stepCinema / endAscend` and `GameState` fields (`renF2`, `soraF2`, `vexSeen`, `FormId 0..3`) are still per-hero and are the largest remaining extension cost.
- Legends `decks.ts` starter decks and the Convergence practice/academy fixtures stay authored on the four heroes; story arcs (`b31/chronicles`, `b22/pairs`, Tactics link arts and `Story.tsx`) are authored narrative.
- `HeroKit` in `heroKits.ts` is typed to `'ren' | 'sora' | 'vex'`.
- Asset loaders: the Nexus loads through the catalog; Rush, Tactics, Legends, Convergence and Arena still build their own paths from folder names that now equal the canonical `animFolder` (verified by tests, not by a shared loader).

## Not done / partial
- No fixture hero was run through a real Rush run, Tactics battle, Legends duel, Convergence match, Beasts battle, Arena match or the Nexus (only contract and registration level).
- UI scalability for a 5-, 8- or 12-hero roster was **not** exercised in the pickers; four-hero screens were checked only through the existing browser specs. No before/after screenshots or recordings were captured for this batch.
- Deterministic gameplay-parity fingerprints (same seed/actions before and after) were not captured; parity rests on the existing unit tests and the verbatim moves of code.
- Local WebSocket suites ran inside the unit run; no new two-client socket test was written for registry negotiation or forged ids.
- Pre-existing saves were not replayed from captured pre-B64 files; no key or shape changed, so none was needed to be rewritten.
- Asset verifier tolerance: Kai Stillfire Apex anchors sit 2 px below the frame (accepted art); `FOOT_SLACK = 4` documents it.
- Electron, physical controller, audio listening, real-GPU timing not run.

## Validation run
- `tsc -b` clean; `npm run build` passes (main chunk 4,022 kB; no new request at startup beyond the catalog, which is in the main bundle).
- `src/tests/characters`: 29 tests passing. Full vitest: 1,770 passed, 2 failed (Endless timeouts above, pass with `--testTimeout=90000`).
- Browser (port 5199): `nexus-b63`, `nexus`, `fam-heroselect`, `heroes` (Ren, Sora, death/retry), `b62-arena`, `convergence`, `legends`: all passing. Tactics `campaign`, `flow`, `roster` (all four heroes, every form and command, party and three-hero battles): passing; the Warden full-battle spec timed out once while other runs competed for the CPU and passed alone (4.0 min). `tactics-flow` 'title entry' failed for a B63 reason (launching a game writes `lastQuick` to the Nexus profile and the test snapshotted every `kyntraze-*` key); the helper now ignores the Nexus key.

## Acceptance (UC01-UC18)
| ID | Result |
|---|---|
| UC01 | pass (inventory test) |
| UC02 | partial: roster lists and unions are catalog-derived; residuals listed above |
| UC03 | pass for the model and validator; Rush cinematic ladder still fixed-length |
| UC04 | partial: form policy and companion styles registered; parity by existing tests |
| UC05-UC09 | partial: production adapters consume the catalog and are coverage-tested; no fixture playthrough |
| UC10 | partial: avatars, appearances, followers, speakers derive from the catalog; fixture avatar not rendered |
| UC11 | partial: descriptors and a real filesystem verifier pass for production; no shared runtime loader |
| UC12 | pass by construction (no key or shape change); no captured-profile migration test |
| UC13 | partial: fingerprint in four hashes and tested; no two-process mismatch test |
| UC14 | partial: registry-level and extension-point proof only |
| UC15 | not run (no scalable-picker work or visual comparison) |
| UC16 | pass |
| UC17 | pass for typecheck, build and the browser/unit runs above; two Endless tests need a longer timeout |
| UC18 | not measured beyond the build; no new startup network requests |

## Perfection Phase 02 addendum (2026-12-11)

See `B64.2-STATUS.md` addendum and `PERFECTION-P02-STATUS.md` (P02-10).
