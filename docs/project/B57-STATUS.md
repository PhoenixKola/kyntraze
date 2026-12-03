# B57 status: Fracture Convergence roster, economy, traits and buildcraft

Built and tested locally. Owner visual review is open. B58 has not been started.

## Delivered

- **32 draftable units** (4 heroes in base form, 4 celestial familiars, 24 realm units), tiers 1 to 5, 14 typed ability families, counterplay text per unit; tooltips are generated from the same numbers the core runs (`content/describe.ts`).
- **Economy:** 2 to 8 seats modelled in the core (the Trial uses 2), shared finite pool with conservation checks, atomic buy / merge / sell including gear, interest, streak and doctrine income.
- **Traits:** 4 origins (2/4/6) and 6 roles (2/4), one capped modifier bundle per unit.
- **16 relics** (3 slots per unit, 12-slot inventory), **18 doctrines** (choose 1 of 3 after rounds 3, 8, 14), **6 neutral encounters** (rounds 1, 5, 9, 13, 17, 21) with reward choices.
- **UI:** shop gallery (tier materials, rank progress, merge hint, lock, hover and focus detail), trait sidebar with portal popover, relic dock with equip preview and drag, reward / doctrine cards (keys 1 to 3, first option taken when time runs out), tabbed inspector, income breakdown, doctrine strip, neutral encounter card, Unit Compendium (paged grid, origin / role / tier filters, search, art zoom, suggested compositions, keyboard and pad navigation), Practice with traits and relics. Compact viewports get a TRAITS panel.
- **Battle presentation:** new events (dash, knock, status, zone, summon, expire, energy, shield expiry), per-family effects, status pips, translucent summons, familiar sheets, hover lift.
- Rules revision and design are in `docs/project/CONVERGENCE-DESIGN.md` (ruleset `cv-0.2`, including the dusk surge).

## Asset inventory (ImageGen, no placeholders)

Sheets cut by `art/convergence/process_b57.py` into `public/art/convergence/`: 16 relic icons, 18 doctrine emblems, 10 trait crests, 32 ability icons, 8 stat icons (cut, not yet shown in the UI), 6 neutral emblems. Prompts and runner: `art/convergence/run_b57.py`; originals in `art/legends/source` (not committed). Unit sprites reuse approved art (hero idle, foe strips, familiar sheets); there is no separate cast clip per unit.

## Balance results (`src/tests/convergence/balance.test.ts`, 300 battles = 150 mirrored pairs)

- Timeouts 3.3% (11% before the dusk surge), draws 0%, average 20 s, max 30 s; side 0 wins 49.7%; a swapped-side rerun disagrees on 6% of pairs.
- Rank 2 beat rank 1 in 60 of 60 fights.
- Unit win share in random teams stays between 0.28 and 0.76. Highest: Oathkeeper 0.76, Castellan 0.72 (tier 5, acceptable); lowest: Halo Sigil 0.28 (a pure support, tuned up once). Balance is **not final**; B59 owns the tuning pass.
- Bot against neutrals: Stray Patrol 17/24, Choir Remnant 20/24; neutrals from round 9 on are not yet exercised by the 6-round Trial.

## Checks run

- `npx tsc --noEmit` clean, `npm run build` succeeds.
- `npx vitest run`: all pass except the `b22-vex-modes` Endless test, a Rush simulation that exceeds the 5 s default when the machine is busy (passes alone; untouched by this batch). The Convergence invariants test got a 60 s timeout for the same reason.
- `src/tests/convergence`: 77 tests (roster, one valid and one edge case per ability family, economy, 8-seat conservation, balance).
- `e2e/convergence.spec.ts` (11 tests; the full-trial test now resolves reward choices), `e2e/convergence-b57.spec.ts` (shop, compendium, merge, trait popover, relic equip and unequip, doctrine and reward choice, combat) and `e2e/convergence-b57-clip.spec.ts` pass.
- Screenshots reviewed by eye at 1920x1080 (planning, shop hover, relic preview, doctrine choice, combat, compendium). The 1x clip is recorded at `test-results/convergence/b57/clip-1280x720-1x.webm` but was not watched frame by frame.

## Limits and honest disclosures

- The Trial is still 1-vs-1 over six rounds; eight seats exist in the core and tests but have no UI.
- Audio is synthesized and unheard on real hardware; gamepad is covered by focus markers only; GPU checks were headless Chrome; Electron was not run; p95 frame time with many units was not separately measured.
- Compact (below 980 px wide or 640 px tall) layouts were exercised by the B56 matrix tests but not all B57 panels were reviewed by eye there.
- Port 5173 was held by another project, so Playwright used a temporary config on port 5199 (not committed).
- Unit art is reused; abilities have effects but no per-unit cast animation.

## Owner visual checklist

1. Shop cards: readable name, tier colour, trait icons and rank progress at 1080p and 720p; the merge glow on the third copy.
2. Hover and focus cards: text matches what the unit does in combat.
3. Trait popover, relic preview and the inspector tabs: nothing clipped or scrolling.
4. Doctrine and reward cards: art quality, keys 1 to 3, timeout behaviour.
5. Compendium: paging, filters, search, zoom, suggested compositions.
6. Combat: status pips, zones, summons and knockback read clearly; the dusk surge after 15 s feels fair.
7. Icon art across relics, doctrines, traits and abilities.
