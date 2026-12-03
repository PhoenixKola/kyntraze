# Fracture Convergence: design (B56 foundation, B57 roster and economy)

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

## B57 revision: ruleset `cv-0.2`

B57 widens the Trial to the full strategic layer; the rules above are revised as follows (the Trial is still 1-vs-1 and six rounds, but the core models 2 to 8 seats and a 30-round full match).

- **Roster:** exactly 32 draftable units. Four heroes (base form), four celestial familiars, 24 realm inhabitants. Tiers 1 to 5 cost 1 to 5 Aether with pool budgets 24/20/16/12/9 per unit. Every unit has one ability from 14 typed families (strike, spin, dash, bolt, volley, burst, shield, heal, root, knock, summon, energize, expose, zone); the tooltip text is generated from the same numbers (`content/describe.ts`), and each unit carries a counterplay line.
- **Traits:** four origins (Gloam, Ashen, Aetherfall, Paradox; breakpoints 2/4/6) and six roles (Vanguard, Duelist, Arcanist, Marksman, Warden, Weaver; breakpoints 2/4). Only fielded, distinct unit definitions count. Effects apply to the units that carry the trait; Paradox's mark is team-wide but only marks that Paradox units strike.
- **Modifier policy:** everything (traits, relics, doctrines, neutral scaling) reduces to one numeric `Mods` bundle per unit: additive pools, one floor, then a hard cap per key (`MOD_CAP`). Order cannot matter.
- **Relics:** 16, three slots per unit, 12 in the inventory, atomic equip and unequip, conserved through merges and sales (the surviving copy keeps its relics, the others' relics return to the inventory, and an action whose returned relics would not fit is refused with a reason).
- **Doctrines:** 18, choose one of three after rounds 3, 8 and 14; economy, combat and formation kinds.
- **Neutral rounds:** rounds 1, 5, 9, 13, 17 and 21 are fought against one of six authored encounters built from roster data. A win offers a reward choice (round 1: two relics; later: 2 Aether or a relic); a loss costs 2 Integrity and never touches the rival.
- **Income:** base 5 plus interest (cap 3, doctrines raise it) plus doctrine income, +1 for a win, +1/+2 for win or loss streaks of 3-4 / 5+. Draws and neutral rounds do not change a streak.
- **Battle statuses:** stun and root refresh rather than stack and grant 20 ticks of immunity afterwards; slow and expose take the larger value; mark covers at most two foes per side for 120 ticks; shields are capped at half of max HP and expire after 160 ticks; summons have a lifetime and a cap, never count as survivors or toward the health comparison.
- **Dusk surge:** from tick 300 every blow hits harder (+70% per 100 ticks) so tank-and-healer stalemates always resolve; the 30 s cap and the health-comparison tiebreak remain.
- **Combat core API:** `simulate(specs, seed)` with `BattleSpec.mods`; new events dash, knock, status, zone, summon, expire, energy.

### Presentation additions

Shop gallery (tier materials, rank progress, merge hint, lock state, hover and focus detail card), trait sidebar with a portal popover, relic dock with an equip preview, art-led reward and doctrine cards (keys 1 to 3; the first option is taken when planning time ends), a tabbed inspector with no inner scroller, a unit Compendium (paged grid, origin/role/tier filters, search, art zoom, suggested compositions, keyboard and pad navigation) and a Practice mode that applies traits and relics. At compact viewports the sidebars move into one TRAITS panel.
