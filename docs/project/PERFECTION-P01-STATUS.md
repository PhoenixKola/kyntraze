# KYNTRAZE Perfection Phase 01: status

Branch `perfection-p01`, from `27a5738` (B69). The commits are local only: nothing was pushed, merged, released or deployed, and Render was not redeployed. The ledger with every finding, its evidence and its disposition is in [PERFECTION-P01-AUDIT.md](PERFECTION-P01-AUDIT.md).

## Verdict

**PARTIAL.** The engineering corrections the audit found, at P1 and the P2 items safe within Phase 01, are fixed and verified. Gates P01-04, P01-12, P01-13 and P01-14 stay partial for reasons listed below. None was deferred to make the phase look complete.

## Gates

| Gate | Result | Evidence |
|---|---|---|
| P01-01 baseline and map | PASS | AUDIT §1; baseline at `27a5738`: tsc exit 0 (42 s), vite build exit 0 (132 s, startup chunk 4,279 kB), vitest 2003 passed / 12 skipped; `typecheck:core` and `test:smoke` failing at baseline (A12, A13); perf baseline `test-results/p01/baseline/perf.json` |
| P01-02 ledger | PASS | AUDIT §2: 32 entries with paths, severity and disposition; all three P1 items fixed (A01 style leak, A14 Rush server limits, A20 startup bundle); no P0 found |
| P01-03 state ownership and parity | PASS | A07/A08; `STATE_KEYS_CLASSIFIED` compile check; `src/tests/p01/p01-parity.test.ts` locks 23 Rush cases (solo/Mastery/Bond/Living/Rival/Odyssey/co-op/snapshots) and Tactics, Legends, Convergence, Beasts and Arena digests captured on the pre-refactor build; the moved fields changed no outcome |
| P01-04 registry and roster hardcoding | PARTIAL | Registry, adapters and asset tests intact (full vitest). Four-hero lists reviewed: intentional built-in-kit markers (A26), one roster modulo kept to avoid changing seat defaults (A15). No hardcoding was removed; consolidation is handed off |
| P01-05 mode boundaries | PASS | Modes no longer import Rush `SaveSystem` for profile keys (A11); engines load on demand (A20); CSS ownership guard (A02/A03); no engine merged |
| P01-06 UI preserved, no leaks | PASS | `e2e/p01-css-leak.spec.ts`: 0 computed differences in Rush Archives after each lazy mode (baseline: 349 after Arena); `e2e/p01-mode-styles.spec.ts`: 0 differences on 7 screens (title, Tactics home/options/practice, Legends home/options, Rush hub) before vs after the lazy split, after removing animation noise measured from two identical runs |
| P01-07 performance | PASS | Table below. The startup bottleneck is fixed. Convergence's long tasks were profiled and come from software-GL rasterisation, not JS (A22). Rush per-hero asset scoping is handed off (A21). No gameplay regression |
| P01-08 lifecycle | PASS | `e2e/p01-perf.spec.ts` lifecycle, 5 passes × 6 games through Quick Play (`test-results/p01/lazy-lc/perf.json`): after each pass 188 DOM nodes, 187 listeners, 0 intervals, 0 sockets, 0 canvases, 2 audio contexts, heap 9.4–9.8 MB; no page errors. First open of a lazy game ~0.95 s (chunk download), later opens 0.17–0.44 s |
| P01-09 saves and isolation | PASS | `src/tests/p01/profile-keys.test.ts` (10 stores × normal/unlock-all/QA + no location), `src/tests/p01/save-fuzz.test.ts` (11 parsers × 400 hostile inputs), existing save suites; no key, schema or migration changed |
| P01-10 network | PASS | A14 with `src/tests/p01/rush-server-limits.test.ts` (4 real-socket tests) and the 14 existing server suites (101 tests); protocol version unchanged; no deployment |
| P01-11 assets and eager loads | PASS | No asset deleted; startup now loads no engine, Phaser or hero atlas (`e2e/lifecycle-b642.spec.ts` assertion made real, A24); per-hero Rush asset loading handed off (A21) |
| P01-12 checks and real play | PARTIAL | tsc, build, full vitest, `typecheck:core`, `test:smoke` pass; real play in all six games (Rush 60 s run, Tactics battle, Legends duel, Convergence trial, Beasts journey, Arena 3v3) plus Nexus launch/return in the perf spec. The B69 Mastery browser suite (`npx playwright test -c playwright.b69.config.ts`, dev server, Rush through the lazy `createGame`) passes 9/9. Not done in a browser this phase: Rush local co-op, transformations and Mastery at normal speed (covered by the parity harness and existing sim suites) |
| P01-13 desktop and security | PARTIAL | Electron review (A17–A19), CSP corrected, dependency audit (A25). Not run: packaged installer build, desktop smoke on a real window, physical controller |
| P01-14 incomplete-scope inventory | PARTIAL | Handoff below lists open gates with IDs; B67–B69 items were taken from their status files and not re-verified in a browser |
| P01-15 review and reproducibility | PASS | Scoped commits, commands below, rollback notes |

## Performance (production build, SwiftShader, 1280×720)

| Workload | Baseline `27a5738` | After P01 |
|---|---|---|
| Startup: time to usable title (cold, median of 3) | 342 ms | 201 ms |
| Startup: warm | 364 ms | 157 ms |
| Startup: requests / transferred | 8 / 1,788 kB | 6 / 941 kB |
| Startup: JS / CSS (gzip) | 1,195 / 140 kB | 405 / 83 kB |
| Startup: longest task | 146 ms | 66 ms |
| Build: startup chunk (raw) | 4,279 kB JS, 733 kB CSS | 1,217 kB JS, 442 kB CSS |
| Rush: start-run to HUD | 16.2 s | 12.9 s |
| Rush: fps / p99 frame (late window) | 37 / 49.9 ms | 37 / 33.5 ms |
| Tactics battle: fps / p95 | 30 / 49.9 ms | 31 / 49.9 ms |
| Legends duel: fps / p95 | 24 / 66.7 ms | 23 / 66.7 ms |
| Convergence trial: fps / long tasks in 30 s | 22 / 133 (6.9 s) | 22 / 141 (7.3 s) |
| Beasts world: fps | 61 | 61 |
| Arena 3v3: fps / load | 59 / 1.0 s | 59 / 1.0 s |
| Lifecycle (5 passes × 6 games): nodes / listeners / heap after pass 5 | 178 / 181 / 10.2 MB (menus only, baseline run) | 188 / 187 / 9.7 MB |

Gameplay frame rates are unchanged, as expected, since the split moves code without changing it. Run-to-run variance on this host is about ±1 fps and ±10% in long-task totals.

## Commands

```
npx tsc --noEmit -p .                     # app typecheck
npm run typecheck:core                    # core typecheck
npm run test:smoke                        # core smoke
npx vitest run                            # all unit/integration tests
npx vitest run src/tests/p01              # parity, CSS ownership, profile keys, save fuzz, Rush server limits
npx vite build
P01_LABEL=after npx playwright test -c playwright.p01.config.ts   # perf, lifecycle, CSS leak, mode styles, profile (production preview on :5197)
P01_TRACE_OUT=<file> npx vitest run src/tests/p01                  # re-capture parity digests (documented corrections only)
```

## Compatibility

- Save keys, schemas, IDs, content hashes, storage origin and the desktop `appId`/userData are unchanged.
- The Rush wire protocol is unchanged apart from two new error codes, `server_full` and `locked`. Older clients show them as plain text.
- The Rush server limits apply only once the server is redeployed. Render must keep `KYNT_TRUST_PROXY=1`, which Legends, Convergence, Beasts and Arena already require. Without it every player shares one address, and the per-address cap of 10 would apply to all of them together.
- The co-op digests for kai-ren and kai-kai were re-captured once. Each fighter now keeps its own reveal counters and hold latches, and every other field matched across all cases.

## Rollback

Each change is a separate commit on `perfection-p01`; `git revert <sha>` undoes one without touching the others. The lazy split is one commit: reverting it restores eager loading. The cross-mode CSS fixes, which are separate commits, still apply.

## Phase 02 handoff

### From this audit
| Item | Source | Notes |
|---|---|---|
| Load only the chosen heroes' Rush effect sheets | A21 | Biggest remaining load cost; renderers assume textures exist, so needs guarded lookups |
| Convergence long tasks | A22 | Re-measure on a real GPU; 92% of the time is software rasterisation here |
| Render-time sim mutation in `ArenaScene` | A09 | Move the co-op view projection out of render |
| `lastHazardOwner` never cleared | A10 | Confirm whether ownerless damage is mis-attributed |
| Built-in roster constant; arena seat modulo; uniform shuffles | A26, A15, A16 | Seed-sensitive; needs parity re-capture |
| Dead `.arc-*` CSS; Rush `.slot`/`.portrait` reaching Legends | A05, A06 | Delete after visual review |
| Quick Play button clipped at 1280×720 | A27 | UI phase |
| `backgroundThrottling: false` idle cost | A18 | Study on a real desktop |
| Dev-tool advisories | A25 | vite 7.3.8, vitest 3.2.7 (in range) with owner OK |
| Odyssey parity case reaching a stage transition | A31 | Test coverage |
| Rush in-play listeners / second document | A23 | Probably Phaser's parser document; confirm |

### Open gates from earlier batches (from their status files, not re-verified here)
| Gate | Status | Open part |
|---|---|---|
| B67 N03 | PARTIAL | Fusion lifecycle not confirmed in a browser |
| B67 N04 | PARTIAL | Ultimate clash UX never exercised in a browser |
| B67 N05 | PARTIAL | Rival Hunt local co-op and online (two clients, forged-reward check) not validated |
| B67 N08 | PARTIAL | Nexus shortcut, results news, gamepad navigation |
| B67 N09 | PARTIAL | No frame-time/memory measurement or recordings |
| B67 N10 | PARTIAL | No security review of online reward validation |
| B68 CB05 | PARTIAL | Interactive Rush run through merge/reform with a Stage III body |
| B68 CB06 | PARTIAL | Tactics, Legends, Convergence, Beasts, Arena adapters are gallery-only |
| B68 CB07 | PARTIAL | Online rooms never set Bond Arts |
| B69 M06 | PARTIAL | Ren/Sora/Vex/Astra sequences proven in sim only; no new pose art |
| B69 M08 | PARTIAL | Other heroes, epic forms, Rival Hunt in a browser |
| B69 M09 | PARTIAL | Co-op Mastery beyond socket tests |
| B69 M11 | PARTIAL | No clips, frame-time or memory figures |
| B65 A65-03/04/05/07/09/10 | PARTIAL | Production rendering of all clips, balance sweep, Overdrive merge review, two-browser online, responsive captures, other modes' browser suites |
