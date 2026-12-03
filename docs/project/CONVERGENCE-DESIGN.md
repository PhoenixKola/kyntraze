# Fracture Convergence: design (B56 foundation)

Fracture Convergence is a team auto-battler inside KYNTRAZE. You draft units, place them on a hex board, press Ready and watch a deterministic fight. It is an independent mode: its own code (`src/convergence`), its own save, its own menu. Fracture Rush, Tactics, Legends and Odyssey are untouched. The governing contract is `prompts/00-convergence-design-contract.md`.

## What B56 is, and is not

B56 delivers the foundation and the premium battlefield. The mode you can play today is the **Trial**: a 1-vs-1 match, six rounds or until one Integrity bar is empty, against a scripted rival that follows the same economy and placement rules. It is **not** the full game. The eight-seat tournament, the wider roster, traits, awakenings, celestial fusion, the AI academy, progression and online play belong to B57 to B60 and are not present.

## Rules (ruleset `cv-0.1`)

- Board 7 columns by 8 rows of hexes, odd rows shifted half a cell. Your half is the near four rows. The rival's board is the exact 180 degree mirror (`cellId(6-c, 7-r)`), so a formation can be sent across without distortion.
- Roster: eight units, four heroes (Kai, Ren, Sora, Vex) and four non-heroes (Aegis Warden, Sky Lancer, Choir Cantor, Ink Scribe), each with one ability.
- Economy: Aether 10 at the start, 5 shop offers, reroll 2, XP 4 for 4, level thresholds 4/6/10/16/24/36, income base plus interest plus streak. The shop draws from a finite pool (budget by tier 24/20/16/12); every unit is either in the pool, on a bench, on a board or sold back, and a test checks that the total never changes.
- Three copies of a unit merge to the next rank (rank 3 at most). Sell value is `3c-1` (rank 2) and `9c-3` (rank 3).
- Field cap equals your level; one fielded copy per unit definition.
- Integrity 80. A lost round costs `min(20, 2 + floor(round/4) + winner's survivors)`; a draw costs each side 1.

## Battle core

Pure TypeScript, no Phaser, DOM or clock. `simulate(specs, seed)` runs 20 ticks per second to a 600 tick (30 s) cap and returns the event log, a hash and a tally. Rules that matter for fairness: actions resolve in uid order; damage lands immediately and deaths are swept at the end of the tick; a move reserves its destination cell; mitigation is `floor(raw*100/(100+def))` with a minimum of 1; shields soak first and are capped at half of max HP; energy gains 10 per hit dealt and 5 per hit taken and the ability fires at 100 when it has a valid target. Equidistant targets are broken with the seeded RNG. At the cap the side with the higher surviving HP fraction wins, then the higher survivor count, otherwise it is a draw. The same specs and seed always give the same hash.

## Presentation

One `Projection` function (`presentation/project.ts`) maps board coordinates to screen for everything: the Phaser canvas, the DOM cell buttons, drag hit testing and effects. The battlefield is full viewport with no letterbox; the HUD (top strip, left info, right rival panel, bottom dock with bench, shop and Ready) sits in safe insets computed from the viewport. `Playback` consumes the event log once, with pause, single step, skip and 1x, 1.5x, 2x speed. Heroes use the Rush east-facing sheets (idle, run, punch, hurt, death plus a cast clip whose release frame lines up with the effect tick); non-heroes use the Tactics foe strips. Audio is a synthesized bus (master, music, sfx, mute) with a bound on simultaneous effects.

Input: pointer drag, click-select then click-place, keyboard (1 to 5 buy, R reroll, E train, L lock, G ready, arrows move between cells, Esc pause) and gamepad through the existing controller markers.

## Save

Key `kyntraze-convergence-v1` (dev QA adds `-qa`, `?unlock=all` uses `-unlockall`), versioned, sanitised field by field, with a `.bak` of the last good write and a `.quarantine` copy of anything unreadable. Nothing else reads or writes it.

## Verification

Unit tests in `src/tests/convergence` (core, match economy, projection, profile recovery). Browser tests in `e2e/convergence.spec.ts` (viewport matrix 1920x1080, 1366x768, 1280x720, 960x540, 2560x1080, 854x480, portrait rotate prompt, buy/place/swap/keyboard, a full Trial, Practice, options, corrupt profile, repeated enter and leave) and a real-time clip in `e2e/convergence-clip.spec.ts`. Evidence is written to the gitignored `test-results/convergence/b56/`.
