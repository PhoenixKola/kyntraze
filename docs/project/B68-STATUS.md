# B68 Celestial Bonds: status

Verdicts are honest: PASS = built and verified here; PARTIAL = built, part unverified or deliberately narrowed; FAIL = not done.

| Gate | Verdict | Evidence / gap |
|---|---|---|
| CB01 five companions x three stages, ten designs | PASS | ImageGen sheets in `art/fam/b68/` (provenance in `PROVENANCE.md`), magenta-keyed so no dark stroke; reviewed at 2-4x on a mid-tone background. Fox, dragon, phoenix, guardian, Orvath Stage II/III regenerated after owner review (cut-off wings/eyes, black halo). |
| CB02 earned progression, migration, isolation, import/export | PASS | `src/bonds/{model,profile,ingest}.ts`; 19 tests in `src/tests/bonds/bonds.test.ts` (parse/clamp, corrupt+backup, three stores, merge-by-max import, ledger idempotency, co-op slot isolation, forged ids, save import). |
| CB03 walkable sanctuary, ceremony, previews | PASS | Bond Shrine in the Celestial Sanctuary, `BondSanctuary` overlay; screenshots at 1280x720, 960x540, 640x360 (`?unlock=all`). Ceremony has a reduced-effects path; full playthrough was not recorded. |
| CB04 ten bounded Bond Arts, opt-in, unranked | PASS | `src/sim/BondArts.ts`; tests: caps, no meter/ultimate credit, determinism, forged art ignored without the plan flag. Balance is tuned by test budgets, not by human play. |
| CB05 real-browser familiar lifecycle, fusion, reform | PARTIAL | Sim and sprites verified by tests and the sanctuary; an interactive Rush run through merge/reform with a Stage III body (spirit armour in play, frame time) is NOT yet recorded. |
| CB06 per-mode adapters + capability map | PASS | Closed in Perfection Phase 02: the chosen growth body is drawn in Rush, Tactics, Legends, Convergence, Beasts, Arena and the Nexus, and `MODE_CAPS` is checked against the code in `src/tests/p02/cosmetic.test.ts`. |
| CB07 co-op, online, Odyssey, records, protocol | PARTIAL | Per-fighter bond stats in local co-op; Odyssey realm trial; Bond Arts runs are unranked with a separate plan id. Online rooms never set Bond Arts and the online partner shows Stage I; no real-internet test. |
| CB08 scalable premium UI + evidence | PASS | Screenshots in gitignored `test-results/b68/` at three sizes; stacked layout under 860x600; ultrawide and 1920x1080 not separately captured. |
| CB09 tests + standard parity | PASS | `tsc` clean; full vitest 1927 passed (three timeouts under full-suite load passed in isolation). Playwright: sanctuary shots only; broader e2e not re-run. |
| CB10 future-hero docs + deploy/owner checklist | PASS | `NEW-CHARACTER-GUIDE.md`, `CHARACTER-FRAMEWORK.md`, `CHANGELOG.md`. |

## Known gaps / owner checklist
- Play one Rush run per companion at Stage III and one Bond Art run each; watch merge/reform, frame time and telegraph readability.
- Trial F uses the fallback (two distinct bosses other than Warden/Seraph) because B67 (Nemesis) is not installed.
- Audio, gamepad, Electron and real-internet play were not exercised.
- Progress is local to the browser profile; export/import is the only transfer.
- B69 not started.

## Perfection Phase 02 addendum (2026-12-11)

CB06: the chosen growth body is drawn in real Tactics, Legends, Convergence, Beasts and Arena scenes, and `MODE_CAPS` matches. CB07: online Bond Arts rooms on Classic, Expedition and Odyssey, unranked, with per-seat validated looks and arts labelled as temporary online loans. Trial F counts rival kills. See P02-06, P02-07 and P02-08.
