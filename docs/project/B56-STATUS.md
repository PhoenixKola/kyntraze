# B56 status: Fracture Convergence foundation and premium battlefield

Built and tested locally. Owner visual review is open. B57 has not been started.

## Delivered

- Title tile (the title grid now holds five secondary tiles) and a lazy-loaded mode shell with menu, Trial, Practice and Options.
- Pure deterministic battle core and match economy with tests (hash determinism, no overlap, single death, pool conservation, bot legality, phase lock, replay).
- Full-viewport battlefield with one projection, premium HUD, inspector, drag, click-select and keyboard placement, tooltips and modals through portals, animation and audio tied to events.
- A real Trial (up to six rounds) and Practice (arrange both sides, run, pause, step, skip, reset, seed; a unit chooser in the dock at compact sizes).
- Versioned separate profile with backup and quarantine recovery.
- ImageGen art: menu key art, arena backdrop, icons, foreground (prompts and pipeline in `art/convergence`, outputs in `public/art/convergence`).

## Checks run

- `npx tsc --noEmit` clean; `npm run build` succeeds.
- `npx vitest run`: all pass except `b22-vex-modes` "Endless extract", a Rush simulation test that exceeds vitest's 5 s default when the machine is busy; it passes with a 30 s timeout and does not touch Convergence code.
- `src/tests/convergence`: 40 tests pass.
- `e2e/convergence.spec.ts` (10 tests) and `e2e/convergence-clip.spec.ts` pass; `boot.spec.ts` and `legends.spec.ts` still pass.
- Screenshots reviewed by eye at 1920x1080, 1280x720, 960x540 and 854x480 (title, menu, planning, placement, combat, result). The other matrix sizes are asserted for no overflow and controls in view but were not all reviewed visually.

## Limits and honest disclosures

- The Trial is a 1-vs-1 slice, not the full tournament game.
- No hit-stop yet.
- Audio is synthesized and was not heard on real hardware; gamepad behaviour is covered by marker checks only, not a physical pad; GPU rendering was checked in headless Chrome only; the Electron build was not run.
- The 1x clip is recorded (`test-results/convergence/b56/clip-1280x720-1x.webm`) but was not watched frame by frame; judgement of motion comes from screenshots.
- Reduced-effects and reduced-motion are implemented and tested as settings, but their visuals were not separately reviewed.
- Port 5173 was held by another project's dev server during the final runs, so Playwright ran against a temporary config on port 5199 (not committed).
- The bot opponent is scripted and tuned lightly; balance across the eight units is untuned.
