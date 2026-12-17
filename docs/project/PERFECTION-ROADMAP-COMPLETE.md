# Perfection roadmap: complete

The seven perfection phases are finished. This page is the handoff: where each phase is recorded, what holds the game together now, and how to check it.

## Phases

| Phase | Focus | Record |
|---|---|---|
| P01 | Engineering foundation: boundaries, lazy game entry, CSS ownership, profile storage | `PERFECTION-P01-STATUS.md`, `-AUDIT.md` |
| P02 | Functional completion: Rush online reconnect, Rival Hunt, Odyssey detour, separation guard | `PERFECTION-P02-STATUS.md`, `-INVENTORY.md` |
| P03 | Rush combat and presentation: flight, transformations, ultimates, fusions, rivals | `PERFECTION-P03-STATUS.md`, `-COVERAGE.md` |
| P04 | The five other games: Tactics, Legends, Convergence, Beasts, Arena | `PERFECTION-P04-STATUS.md`, `-CLOSEOUT.md`, `-COVERAGE.md` |
| P05 | Living Nexus and premium UI: seven districts, walks, residents, Sanctuary | `PERFECTION-P05-STATUS.md`, `-CLOSEOUT.md`, `-COVERAGE.md` |
| P06 | Animation and asset production: clip contract, validator, clipstage, packs | `PERFECTION-P06-STATUS.md` |
| P07 | Immersion, integration, reliability, final quality | `PERFECTION-P07-STATUS.md` (15/15 gates), `-CENSUS.md` |

## What to keep in mind

- **Assets.**
  - Hero art is authored through `scripts/art/clipstage.py`: render, diff, then publish named clips. Packs are rebuilt by `scripts/art/packs.py`.
  - `npm run characters:check` validates every sheet, outfit, effect and pack.
  - Anchors in `src/content/handAnchors.ts` are shared with the simulation; never change them as a side effect of art work.
  - See `ART-PIPELINE.md` (P06 and P07 notes).
- **Separation.**
  - Production ships no QA hook, fixture or harness.
  - `npm run build && npx vite-node scripts/p02-separation.ts <evidence-dir>` proves it, together with the built server's refusal of stale and forged clients.
- **Lifecycle.**
  - Each game must release its scene, sockets and listeners on exit within one document.
  - `e2e/p07-prod-lifecycle.spec.ts` (production preview, `P07_CYCLES`) is the check.
  - Use Playwright locators rather than `waitForSelector` handles in such tests: a handle pins the DOM and reads as a leak.
- **Performance.**
  - `e2e/p06-prod-trace.spec.ts` (production, six Rush cases) gives request counts, bytes, HUD times and frame pacing.
  - Compare against `test-results/p06/m6-final` and the P07 table, repeating any case that moves by more than 10%.
- **Online.**
  - Local test servers run on their own ports, never against the official server.
  - The P02 reconnect and P04 online specs start and stop them; if a run is interrupted, stop leftover servers by process id.
- **Tests.**
  - `npm test` has 12 intentionally skipped tests; keep that count.
  - Browser evidence goes to `test-results/<phase>/<run>/`, which is ignored; never commit screenshots or films.
- **Deploy.** A push to GitHub `main` redeploys Render automatically.

## Measured state at the end (P07)

- Rush cold start to HUD: about 2 s solo and 3.7–3.9 s in two-player cases.
- Frame p95/p99: 16.7–16.8 ms.
- Requests and bytes are the same as P06.
- One-document cycles through all six games level off at about 820 DOM nodes, 885 listeners and 19.5 MB heap, with no leftover canvas, socket or extra audio context.
- Full unit suite: 2,415 passed, 12 skipped.
