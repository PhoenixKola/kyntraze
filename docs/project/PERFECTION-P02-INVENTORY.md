# Perfection Phase 02: functional inventory and gate mapping

This reconciles the P01-14 inventory (`PERFECTION-P01-STATUS.md`) with what Phase 02 did. Status words match Phase 01: **verified** (executable test or real-browser run this phase), **partial**, **excluded** (narrowed by design, owner-visible), **owner** (needs a person, hardware or the live internet).

| Item (P01-14 row) | Now | Gate | Evidence |
|---|---|---|---|
| B64 adapters through the five other engines' UIs | verified | P02-10 | `e2e/p02-dev-fixture.spec.ts` (seven contexts, one run) |
| B64 UC15 scalable picker comparison | verified (functional) | P02-10 | `heroselect-b642`, `roster-b64` at 5/8/12 heroes × four viewports; visual polish stays with the UI phase |
| B64.2 D fixture through seven browser contexts | verified | P02-10 | as above; framework fixes in `CHARACTER-FRAMEWORK.md` "Phase 02" |
| B64.2 E built-server separation | verified | P02-10/13 | `scripts/p02-separation.ts` on `dist/` and a standalone server bundle |
| B65 A65-03 production rendering, all clips | partial | P02-11 | Astra in Boss Rush, Expedition, forms and Overdrive in the real scene; every clip × direction by eye is the pose phase |
| B65 A65-04 balance | verified | P02-12 | `scripts/p02-balance.ts`, six seeds × five heroes × three scenarios × three rule sets |
| B65 A65-05 Overdrive merge review | verified (functional) | P02-11 | merge and reform for all five heroes (`p02-dev-heroes.spec.ts`); look is the owner's |
| B65 A65-07 Boss Rush and Expedition online | partial | P02-11 | Boss Rush and Expedition driven in solo browsers; online play of those modes uses the same room path verified in P02-02 |
| B65 A65-09 responsive captures | partial | — | pickers at four viewports; full responsive pass is the UI phase |
| B66 audio, gamepad, real internet | owner | — | recipes in the status file |
| B67 N03 reform after fusion | verified | P02-04 | `rival-lifecycle-online.test.ts` (both clients), `e2e/p02-dev-rival.spec.ts` |
| B67 N04 ultimate clash | verified | P02-04 | `rival-clash.test.ts`, `e2e/p02-dev-rival.spec.ts` (real R press) |
| B67 N05 online Rival Hunt | verified | P02-03 | `reconnect.test.ts` Rival Hunt cases, `rival-lifecycle-online.test.ts` |
| B67 N06 Odyssey detour in a browser | verified (solo), verified (online, real-socket clients) | P02-05 | `p02-dev-odyssey.spec.ts`, `odyssey-rival-online.test.ts` |
| B67 N08 Nexus shortcut, results news, gamepad | owner / UI phase | — | not in the Phase 02 brief |
| B67 N09 perf and recordings | verified (software GL) | P02-14 | `e2e/p02-prod-perf.spec.ts`, normal-speed videos in every P02 run folder |
| B68 CB05 Stage III merge/reform | verified | P02-08/11 | P01 evidence plus `p02-dev-cosmetics.spec.ts` |
| B68 CB06 adapters in five modes | verified | P02-08 | `p02-dev-cosmetics.spec.ts`; `MODE_CAPS` truthful (`cosmetic.test.ts`) |
| B68 CB07 online Bond Arts | verified | P02-06 | Bond Arts room rule, per-seat validation, labelled online loan |
| B68 Trial F with Nemesis | verified | P02-07 | `bond-progress.test.ts` |
| B69 M06 hero packages | verified (functional) | P02-09 | `mastery-matrix.test.ts`, `p02-dev-mastery.spec.ts`; new pose art is the pose phase |
| B69 M08 per hero/form, rival, Bond fusion | verified | P02-09 | as above, plus Mastery Rival Hunt and Mastery + Bond Arts + fusion |
| B69 M09 co-op over the internet | owner | P02-02 | local real-socket and two-browser relay runs; internet after redeploy |
| B69 M11 frame time, memory | verified (software GL) | P02-14 | `e2e/p02-prod-perf.spec.ts` |

## Intentional restrictions kept

- Online sessions never grant permanent Rival, Mastery or Bond progression; every exhibition room (Rival Hunt, Bond Arts, Mastery, Living Fractures, Odyssey, abandoned, QA, unlock-all) stays unranked.
- Overdrive cancellation is not enabled for Mastery (B69 exclusion).
- Kai's Silver Echo (Stillfire Apex Q) is an autonomous fighter whose blows are slotless, so it is not a chain step; the Comet Line card says so.
- No authentication, no cloud saves, no new heroes, rivals, companions, forms, chapters or games.

## Later and owner work (not Phase 02)

Pose and VFX art review (every clip and direction, clash and fusion choreography), responsive UI polish, audio by ear, controller, physical GPU frame times, the installer, and a real-internet session on the redeployed server.
