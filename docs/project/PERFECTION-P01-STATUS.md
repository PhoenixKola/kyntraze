# KYNTRAZE Perfection Phase 01: status

Phase 01 was merged to `main` at `07c586f` (from baseline `27a5738`, B69). The engineering closeout is on `main` from `fe6f25f` to the commit that adds this file, and it is pushed to `origin/main`. Nothing was released or deployed, and Render was not redeployed. Every finding, with its evidence and disposition, is in [PERFECTION-P01-AUDIT.md](PERFECTION-P01-AUDIT.md) (A01–A45).

## Verdict

**PARTIAL. Engineering is complete and ready for owner acceptance.** Every engineering obligation of the closeout (A–F) is done and verified, and 14 of the 15 gates pass. P01-13 stays qualified because its remaining checks need hardware or decisions that only the owner has:
- an NSIS installer install/uninstall
- a physical controller
- a real GPU
- audio by ear
- idle CPU while minimised
- whether to take the major dev-tool upgrades that would clear the last advisories

The Rush server fixes (A14, A33) take effect only after a Render redeploy. Exclusions are listed for the owner to decide; none is self-approved.

## Closeout A–F

| Part | Result | Code | Evidence |
|---|---|---|---|
| A Rush reconnect authority | Done | `src/server/index.ts` (hello binds only a live member's token, per-message liveness, `rebind` closes the old socket), `room.ts` (leave and removal revoke the token) — `fe6f25f` | `src/tests/p01/rush-reconnect.test.ts`, 9 real-socket tests with a raw RFC 6455 client (5 fail on the old code); `mode-reconnect.test.ts` (8) finds no comparable defect in Legends, Convergence, Beasts or Arena; online two-client browser play (below) |
| B Read-only render view | Done | `src/sim/fighterView.ts` `FighterProjection`; `ArenaScene`, `GameBridge`; `eachTarget` and the party step restore slot 0 in `finally` — `1b59c4d` | `fighter-view.test.ts` (8): the state digest is unchanged by rendering, views equal slot reads, events are split, restore after a throw; parity unchanged |
| C Per-hero Rush assets | Done | `src/game/assetPlan.ts` (`HERO_FX_GROUPS` owner + consumer, `SHARED_RUSH_ASSETS`, `rushAssetPlan`), `BootScene`, `hitFx` in the render profile — `c6b2b7d` | `asset-plan.test.ts` (34); dev texture trace of every hero through every form: 0 missing keys (`e2e/p01c-dev-texuse.spec.ts`); production network table below |
| D Roster hazards | Done | A10 hazard owner (`021b1d8`), A15/A16 arena seat default and seeded shuffles (`6cb7c1d`), A26 `LEGACY_RUSH_KITS` (`d5c1295`), A31 Odyssey transit parity (`7b8c036`), A37 `GameState.castSeq` (`7b8c036`), A41 Living Fractures echo (`1fe3391`), A40 Astra reload blank screen (`a138fc7`) | `hazard-owner`, `arena-roster-shuffle`, `roster-scaling` (synthetic fixture heroes), `odyssey-transit`, `cast-seq`, `e2e/p01c-dev-astra-reload.spec.ts`; each fails on the old code |
| E CSS, lifecycle, recipes | Done | CSS guard rewrite, `:where()` scoping of global `kbd`/`button:focus-visible`, dead `.arc-*` removed, `lg-ad-portrait`, shell `mode-boot` for Convergence — `a412f02`; A23 and A27 investigated | `css-ownership.test.ts` (33, with synthetic violation cases); `e2e/p01c-dev-css.spec.ts`; `e2e/p01c-dev-listeners.spec.ts`; `e2e/p01c-dev-title.spec.ts`; owner recipes below; evidence in per-run folders `test-results/p01-closeout/<run>/` |
| F Saves, dependencies, desktop | Done (owner checks remain) | `browserKV` overlay (`3555b64`), mature saves and the Stillfire fix (`bb901dc`), vite 7.3.8 / vitest 3.2.7 (`43e3623`), desktop smoke repaired (`7df3e5a`) | `storage-fallback.test.ts`, `save-mature.test.ts` (29: 250 single-field damages × 11 stores); packaged app built and smoked 4/4 |

## Gates

| Gate | Result | Evidence |
|---|---|---|
| P01-01 baseline and map | PASS | Carried forward: baseline at `27a5738` (AUDIT §1). Closeout reference: `07c586f` |
| P01-02 ledger | PASS | AUDIT §2: 45 entries. P0 A40 fixed. P1 A01, A14, A20, A33, A35 fixed. Every row has a reproducer and a disposition |
| P01-03 state ownership and parity | PASS | `STATE_KEYS_CLASSIFIED`; read-only projection (A09); the parity harness locks 25 Rush cases, now including two Odyssey stage transitions, plus Tactics, Legends, Convergence, Beasts and Arena digests. Re-captures are documented one by one: A07 co-op, A10 hazard owner, A37 cast counter. Each equals the old code once the corrected field is excluded |
| P01-04 roster assumptions | PASS | Removed: four copied hero lists (A26), the arena seat modulo (A15), the Living Fractures echo assumption (A41) and the Nexus familiar lookup (A40). Synthetic fixture heroes run through Overdrive, unlocks, ultimates, saves, Living Fractures and arena seats. Named-hero code that stays is authored content (register below) |
| P01-05 mode boundaries | PASS | Global `kbd` and focus rules scoped (A38); the shell owns the fallbacks (A39); the Legends portrait owns its style (A06); the strengthened guard runs over every stylesheet |
| P01-06 UI preserved, no leaks | PASS | `p01c-dev-css`: shell `kbd`/focus unchanged after each mode loads, and the modes keep their own look inside. The portrait's computed style, including `::before`, is identical at three viewports. Quick Play is visible and clickable at six viewports (A27) |
| P01-07 performance | PASS | Startup figures carried forward. Rush load: Astra solo 870 → 0 legacy-exclusive files, 154 → 84 MB; every case fewer requests and bytes (table below). Software GL only: GPU frame time is an owner check (A22) |
| P01-08 lifecycle | PASS | Carried: 5 passes × 6 games. New in-play run (A23): listeners flat during play, about 240 after each return home, no document growth, heap 25–27 MB at home |
| P01-09 saves and isolation | PASS | Storage-refused overlay (A35); mature saves in all 11 stores with exact round trip, untouched sections kept, backups recovered; Stillfire grant fixed (A36); no key, schema or migration changed |
| P01-10 network | PASS (local) | A33 reconnect authority and A14 limits under real-socket tests; 4 other endpoints checked; protocol 5 unchanged; online two-client browser play. Takes effect after a Render redeploy with `KYNT_TRUST_PROXY=1` |
| P01-11 assets and eager loads | PASS | The asset plan loads exclusive libraries for the run's heroes only; the texture trace shows 0 missing keys for each hero in every form; Astra no longer reads a Sora spark (A34) |
| P01-12 checks and real play | PASS | Normal speed (60 Hz sim, keyboard input, no time scaling), recorded on video: every form of all five heroes; local co-op Kai+Sora with the complete Overdrive merge → gone → reform → follow; Mastery runs for Ren, Sora, Vex and Astra (with Form II) and in couch co-op; online two-client Rush (Kai host, Astra guest) through the changed transport, with the host clean after the guest drops. Automation drove the input; this is not a claim of human play. Labelled QA setup is listed in each spec |
| P01-13 desktop and security | PARTIAL (owner checks) | Executable checks done: `npm run desktop:pack` built `release/win-unpacked`; `desktop:smoke` on the packaged exe passed 4/4 (Rush arena HUD, Tactics map, Legends duel, Convergence online lobby; `app://kyntraze`; profile persisted; no Node or QA hook in the page; 0 failed requests or errors). CSP and preload unchanged. Production `npm audit` 0. Owner-only: installer install/uninstall, controller, GPU, audio, idle CPU (A18), and the 16 dev-tool advisories that need major upgrades (A25) |
| P01-14 incomplete-scope inventory | PASS | Reconciled inventory below, from the batch status files, current source and new browser scenarios (`e2e/p01c-dev-scope.spec.ts`). Unverified items stay marked unverified |
| P01-15 review and reproducibility | PASS | 18 scoped closeout commits; commands, rollback and evidence paths below |

## Performance

Production build (`vite preview`), Chromium with SwiftShader software GL at 1280×720, same host and settings for both builds. "Before" is the `07c586f` build (kept in `test-results/p01-closeout/dist-before`); "after" is the closeout build.

### Rush run start (`e2e/p01c-prod-load.spec.ts`)

Requests and bytes are for one cold run start. They match across the three repeats to within 70 requests.

| Case | Requests before → after | MB before → after | Legacy-exclusive files before → after |
|---|---|---|---|
| Astra | 3,881 → 2,118 | 154 → 84 | 870 → 0 |
| Kai | 3,366 → 2,427 | 129 → 102 | 870 → 412 (own) |
| Ren | 3,866 → 2,437 | 147 → 93 | 870 → 127 (own) |
| Sora | 3,736 → 2,349 | 140 → 88 | 870 → 147 (own) |
| Vex | 3,987 → 2,612 | 154 → 96 | 870 → 184 (own) |
| Astra + Kai | 3,895 → 2,955 | 150 → 126 | 870 → 412 |
| Ren + Sora | 4,303 → 3,111 | 163 → 112 | 870 → 274 |

Run start to the arena (click Deploy until the run is live), n = 3 per build, median with the range. The first sample of each build had outliers of 28–56 s on the old build, so the median is the figure to compare.

| Case | Cold before | Cold after | Warm before | Warm after |
|---|---|---|---|---|
| Astra | 15.6 s (11.3–22.1) | 9.8 s (5.7–12.3) | 11.3 s (10.9–16.0) | 6.3 s (5.3–7.0) |
| Kai | 9.8 s (8.9–14.9) | 9.3 s (7.3–17.9) | 9.3 s (8.6–14.8) | 7.1 s (6.6–10.2) |
| Ren | 11.4 s (11.3–38.0) | 8.6 s (6.2–12.3) | 12.3 s (10.1–53.7) | 7.0 s (5.8–12.7) |
| Sora | 10.0 s (9.0–28.3) | 7.1 s (6.2–10.3) | 10.3 s (10.0–55.8) | 6.8 s (6.2–17.9) |
| Vex | 12.1 s (10.1–17.4) | 7.4 s (6.7–15.5) | 11.3 s (10.5–13.7) | 6.9 s (6.4–13.6) |
| Astra + Kai | 11.2 s (9.3–14.0) | 9.4 s (8.0–23.8) | 11.4 s (9.5–15.4) | 9.5 s (9.2–22.3) |
| Ren + Sora | 13.6 s (11.4–17.0) | 9.6 s (9.2–16.5) | 12.4 s (11.5–22.3) | 9.1 s (8.2–15.0) |

The median is lower after the change in every case, by about 0.5 s for Kai solo (which still loads its own 412 files) and 4–6 s for Astra, Vex and Sora. The ranges overlap, so single runs can still go either way on this host. Warm starts use as many requests as cold ones because `vite preview` sends no cache headers.

0 page errors in every case. Heap after 10 s of play was 48–82 MB in both builds, within run-to-run noise. Frame pacing under software GL is a 33.3 ms median (30 fps cap of this backend) in both builds.

### In-play lifecycle (A23, dev build, `e2e/p01c-dev-listeners.spec.ts`)

| Moment | Listeners | Notes |
|---|---|---|
| Menu | 203 | |
| During a solo run (40 s) | 3,526–3,531 | Flat, across three runs |
| Home after runs 1–4 | 239, 240, 241, 245 | +1–2 per session, residual noted |
| Co-op run / home after it | 4,602 / 252 | |
| Documents | 2 | The second appears with the first run and never grows |
| Heap at home | 25–27 MB | |

Earlier figures (startup, other modes, lifecycle through Quick Play) are carried forward from the Phase 01 table: the closeout did not change those paths, apart from removing dead startup CSS.

| Workload | Baseline `27a5738` | After P01 |
|---|---|---|
| Startup: time to usable title (cold, median of 3) | 342 ms | 201 ms |
| Startup: requests / transferred | 8 / 1,788 kB | 6 / 941 kB |
| Startup: JS / CSS (gzip) | 1,195 / 140 kB | 405 / 83 kB |
| Rush: start-run to HUD (Kai, P01 perf spec) | 16.2 s | 12.9 s |
| Tactics / Legends / Convergence / Beasts / Arena fps | 30 / 24 / 22 / 61 / 59 | 31 / 23 / 22 / 61 / 59 |

## Browser and desktop evidence

All evidence is outside git, in per-run folders under `test-results/p01-closeout/<run>/` (reports, videos, failure screenshots).

| Run | Spec | Result |
|---|---|---|
| `play-final`, `scope2` | `e2e/p01c-dev-play.spec.ts` | 8/8: forms Kai [1,2,3], Ren/Sora/Vex/Astra [1,2], each on the first key press; co-op merge cycle; Ren Mastery (9 events); online room CPMBZ, both HUDs, 0 errors on host and guest |
| `scope1`, `scope2` | `e2e/p01c-dev-scope.spec.ts` | 6/6 (below) |
| `listeners` | `e2e/p01c-dev-listeners.spec.ts` | pass (table above) |
| `css-after2` | `e2e/p01c-dev-css.spec.ts` | pass; fails on the old CSS |
| `title2` | `e2e/p01c-dev-title.spec.ts` | pass at 6 viewports |
| `texuse-after` | `e2e/p01c-dev-texuse.spec.ts` | 0 missing keys, 5 heroes |
| — | `e2e/p01c-dev-astra-reload.spec.ts` | pass; blank screen on the old code |
| `load-before2`–`4`, `load-after2`–`4` | `e2e/p01c-prod-load.spec.ts` | tables above |
| packaged app | `npm run desktop:smoke` with `KYNT_EXE=release/win-unpacked/KYNTRAZE FRACTURE RUSH.exe` | 4/4 pass, log `test-results/p01-closeout/desktop-smoke.log` |

Hardware limits: no GPU (SwiftShader), no controller, no audio output checked, unsigned directory build only (no installer run).

## P01-14 inventory

Status words: **verified** (checked this phase, in a browser or by executable test), **partial**, **unverified** (not checked), **missing** (not built), **excluded** (narrowed by design and documented, so the owner must confirm). Destination: Phase 02 (engineering/gameplay), the later art/pose, UI or audio phases, or an owner check.

| Item | Status | Current evidence | Impact | Destination |
|---|---|---|---|---|
| B54 form art (Ren Ashen Eclipse rebuild, per-form owner checklist) | unverified | No art review this phase; texture trace shows every form's sheets load and draw | Visual quality only | Owner / pose phase |
| B55 Odyssey human acceptance | partial | Engineering verified: stage transitions under parity, carried build, forms and companion, co-op snapshot rebuild (A31). Art and feel not reviewed | Feel | Owner |
| B63 N12 Electron | verified | Packaged smoke 4/4 (repaired, A44) | — | — |
| B63 N14 normal-speed recordings | partial | Videos cover title → Quick Play → Nexus → run for every play test; no dedicated walk through the Nexus city | Evidence | UI phase |
| B64 adapters through the five other engines' UIs | partial | Production coverage tests; fixture heroes at engine level only | A future hero could look wrong in a mode UI | Phase 02 |
| B64 UC15 scalable picker visual comparison | missing | — | Picker layout with many heroes | UI phase |
| B64.2 D fixture through seven browser contexts | missing | Engine-level for six engines; picker harnesses for Rush and Nexus | As above | Phase 02 |
| B64.2 E per-mode parity, Electron | partial | Per-engine digests for all six engines in the P01 parity harness; packaged Electron smoke; built-server separation test not run | — | Phase 02 |
| B65 A65-03 production rendering, all clips | partial | Astra base, Form I and Form II at normal speed in the real scene; texture trace 0 missing; every clip × direction not reviewed by eye | Visual | Pose/VFX phase |
| B65 A65-04 balance | unverified | No paired-seed tournament or bot sweep for Astra | Fairness | Phase 02 (balance) |
| B65 A65-05 Overdrive merge review | partial | Merge/reform lifecycle verified for Kai+Sora and Stage III companions; Astra's Overdrive merge not reviewed by eye | Visual | Owner |
| B65 A65-07 two-browser online | verified (automated) | Online two-client Rush with an Astra guest; 0 errors, clean host after the drop. Boss Rush and Expedition not driven | — | Real internet after redeploy: owner |
| B65 A65-09 responsive captures | unverified | 1280×720 only | UI | UI phase |
| B65 A65-10 other modes' browser suites | partial | All six games played in the P01 perf spec (carried); desktop smoke enters four modes | — | — |
| B66 audio, gamepad, real internet | unverified | Electron launch verified; audio, pad and internet not | — | Owner |
| B67 N03 fusion lifecycle in a browser | verified (fusion), unverified (reform after fusion) | Rival Hunt co-op run reached rival stages 0/1/2 and the fusion at normal speed (phases reached with labelled health) | — | Reform: Phase 02 test |
| B67 N04 ultimate clash UX | unverified | 0 clashes in the browser run; sim tests only | Clash readability | Phase 02 test |
| B67 N05 Rival Hunt local co-op | verified | Two fighters (Kai+Ren), 7 rival moves, all phases, fusion, 0 errors | — | — |
| B67 N05 online Rival Hunt | missing (confirmed) | Mode select offers SOLO and LOCAL CO-OP only; the server has no rival room | Feature gap | Phase 02 (gameplay) |
| B67 N05/N10 forged rewards | verified | Code review A43: local cosmetic records only; online, unlock-all, QA and training never count; one count per run id | — | — |
| B67 N06 Odyssey detour in a browser | unverified | Sim tests (3) only | — | Phase 02 test |
| B67 N08 Nexus shortcut, results news, gamepad | unverified | — | UI | UI phase / owner pad |
| B67 N09 perf and recordings | partial | Normal-speed co-op duel video; no frame-time or memory figures | — | Phase 02 (perf) |
| B68 CB05 Stage III merge/reform in play | verified | Stage III dragon and phoenix bodies drawn (`fam-body-*-s3-*`, 0 missing), full merge → gone → reform → follow in co-op; frame time software-GL only | — | — |
| B68 CB06 adapters in five modes | excluded | `MODE_CAPS` documents gallery-only for Legends, Convergence, Beasts and Arena; Tactics body swap not wired | Cosmetic | Owner decision |
| B68 CB07 online Bond Arts | excluded (by design) | Rooms carry Living Fractures and Mastery flags but no bond flag (`src/server/room.ts`); `MODE_CAPS`: solo or couch; online partner shows Stage I | Feature scope | Owner decision; Phase 02 if wanted |
| B69 M06 hero packages | partial | Mastery at normal speed for Ren (base), Sora/Vex/Astra (Form II) with live events; per-hero finisher sequences not confirmed by eye; no new pose art | Visual | Pose phase |
| B69 M08 per hero/form, rival, Bond fusion | partial | Other heroes and evolved forms now in a browser; Mastery Rival Hunt duel and Bond Art + fusion together not run | — | Phase 02 test |
| B69 M09 co-op | verified (local), unverified (internet) | Couch co-op: both fighters on the Mastery plan with events, 0 errors; socket suites | — | Internet: owner after redeploy |
| B69 M11 clips, frame time, memory | partial | Videos of Mastery runs; no frame-time or memory figures beyond software GL | — | Phase 02 (perf) |

### Intentional named-hero code (register)

These branches are authored content, not roster assumptions. A new hero gets the registry defaults and does not need to edit any of them:
- Kai's legacy kit (`KaiCombat`, the Cometheart and Apex unlock bosses in `CombatSystem`)
- Vex's parry (`CombatSystem`)
- per-hero Warden unlocks
- the non-Kai `updateHero` path
- Ren and Sora Form II flags (`RunConfig`)
- per-hero art in `EntityRenderer` and `heroFxView`
- `abilityAudio`
- `abilityTips`, `Hud` and `heroKitView` authored kits
- Living Fractures echo trials (`BLESSINGS`, now guarded, A41)
- `victoryPose`
- Tactics allies
- Chronicles `ARC_HEROES`
- `LEGACY_RUSH_KITS`, frozen

## Commands

```
npx tsc --noEmit -p .                     # app typecheck (exit 0)
npm run typecheck && npm run typecheck:core
npm run test:smoke
npx vitest run                            # 171 files, 2180 passed, 12 skipped (env-gated balance/calibration reports), 0 errors
npx vitest run src/tests/p01              # 16 files, 177 tests
npm run build                             # inside desktop:pack
npx playwright test -c playwright.p01c.config.ts --project=dev    # P01C_RUN=<run> names the evidence folder
P01C_LABEL=after npx playwright test -c playwright.p01c.config.ts --project=prod   # production load (preview on :5195)
npm run desktop:pack && KYNT_EXE="release/win-unpacked/KYNTRAZE FRACTURE RUSH.exe" npm run desktop:smoke
P01_TRACE_OUT=<file> npx vitest run src/tests/p01/p01-parity.test.ts   # re-capture parity digests (documented corrections only)
```

## Compatibility and deployment

- Save keys, schemas, IDs, content hashes, `app://kyntraze`, appId `com.kyntraze.fracturerush` and userData are unchanged. The storage overlay (A35) only holds writes the browser refused, and it never migrates anything.
- Rush protocol 5 is unchanged. `castSeq` lives in the sim state and is not on the wire. The reconnect fixes are server-side; old clients behave as before.
- The Render server must be redeployed for A14 and A33, with `KYNT_TRUST_PROXY=1` kept. Without it every player shares one address, and the per-address cap applies to all of them together.
- Dependencies: vite 7.3.8 and vitest 3.2.7 (exact pins). The 16 remaining advisories are dev or build tooling only: the vitest major (tinypool, mocker) and the electron-builder chain. The production audit shows 0.

## Rollback

Each change is its own commit on `main`; `git revert <sha>` undoes one without touching the others. The parity re-captures travel with their corrections (A10 in `021b1d8`, A37 in `7b8c036`), so a revert restores the matching digest.

## Owner recipes

- **GPU frame time (A22):** run the production build in Chrome with hardware acceleration on. Play a Convergence trial for 30 s with the Performance panel recording. Compare long tasks against the software-GL figure (141 in 30 s). Repeat a Rush run with five heroes.
- **Idle CPU (A18):** in the packaged app, watch Task Manager CPU while the app is minimised: on the title, in a paused run, and during online play. If the title or a paused run costs noticeably, toggle `webContents.setBackgroundThrottling(true)` outside online play. Online play needs throttling off for the 3 s heartbeat.
- **Installer:** `npx electron-builder --win nsis --x64 --publish never`. Install, launch, play, quit, relaunch: progress must persist under the same userData. Then uninstall.
- **Controller:** in the packaged app, navigate title → Quick Play → Rush → Nexus → run and one other mode with a pad only.
- **Online over the internet:** after the Render redeploy, run two machines through create, join, ready and a run. Close one client and rejoin from the lobby.

## Phase 02 backlog

| Item | Source |
|---|---|
| Rush client reconnect with its token after a drop (the server side exists) | A42 |
| Online Rival Hunt, if wanted | B67 N05 |
| Online Bond Arts, adapters in other modes, if the owner wants them | B68 CB06/CB07 |
| Browser tests: clash UX, reform after a rival fusion, Odyssey detour, Mastery Rival Hunt, Bond Art + fusion together | B67 N03/N04/N06, B69 M08 |
| Future-hero fixture through every mode UI; scalable picker | B64, B64.2 |
| Astra balance sweep | B65 A65-04 |
| Frame-time and memory figures on a GPU for duels, Mastery and Astra | A22, B67 N09, B69 M11 |
| +1–2 listeners per Rush session | A23 |
| Major dev-tool upgrades for the remaining advisories (owner approval) | A25 |
