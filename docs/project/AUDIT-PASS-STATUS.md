# Audit pass: Rush, UI and code health (after Target Pass E)

Range 93b8772..HEAD on main, one commit per item. This pass works through the twelve findings of the project audit, plus the dash-afterimage fix. Evidence lives in `test-results/target-e/audit*/` and `films2-*/`. Those folders are local and not committed.

| # | Finding | Status | Commit | Evidence |
|---|---------|--------|--------|----------|
| 1 | Enemies blob together in a swarm; elites read only on arrival | Done | bb39464 | `audit2`, `audit3`: crowd-*.png (Gloam, Ashen) |
| 2 | Damage numbers stack (e.g. "153 153 153") | Done | bb39464 | `audit3` crowd frames |
| 3 | HUD readability at 1280x720 | Done, with one part left (see below) | bb39464 | `audit3` hud-start.png |
| 4 | Arena floors feel flat | Done | bb39464 | `audit3` hud-start.png, Gloam vs Ashen |
| 5 | Leg and boot joint gaps can return after a rebuild | Done | 6b33101 | `src/tests/jointGaps.test.ts` |
| 6 | Astra's motion vs the rigged heroes | Done | 989a437 | `audit-anim`, `audit5` idle-pair.png |
| 7 | About 1,400 lines of dead legacy render layers | Done | 90ba7e1 | tsc, suite, `audit-ghost` |
| 8 | Very long source lines | Done | d2b7fc5 | `sourceHygiene.test.ts` |
| 9 | Two unnamed 1.4 MB bundle chunks | Done | 698c9ac | `npm run build` output |
| 10 | Flaky and stale tests | Done | a304413 | the specs listed below |
| 11 | Co-op shared camera kick | Done | 68c0b32 | `audit-coop` shake counts |
| 12 | Repo size | Partly done | df726cb | pack check, suite, browser boots |
| + | Flat-fill dash afterimages | Done | 90ba7e1 | `audit-ghost` dash frames, `films2-*` |

## What changed

### 1. Enemy feel
- Every mob stands on a soft two-layer contact shadow. The shadow shrinks while the mob hovers or is lifted.
- Elites get a quiet pink floor ring that breathes slowly.
- Hit flash, knockback poses and authored death strips already existed, so they are unchanged.

### 2. Damage numbers
- Hits on one enemy within 0.32 s add up into one number, which pops again as it grows.
- Each frame shows at most five new ordinary numbers, nearest to the player first. Heavy hits and kills always show.
- Heavy hits are gold italic with a thicker stroke.

### 3. HUD
- The level, experience and form labels are one size larger.
- Legendary Recipes folds to a one-line chip ("LEGENDARY RECIPES 3") until the first ingredient lands, then opens into the list.
- **Follow-up:** the ability row now sits on the chronometer's plate turned upside down (same glass, same slant, flush with the bottom edge), so the top and bottom of the HUD read as one set.

### 4. Floors
- Gloam and Ashen get slow-breathing light pools in each arena's own colour (teal, ember) on the centre platform, the lane ends and the landmarks.
- Reduced Effects holds the pools still. Procedural realm floors are unchanged.

### 5. Joint gaps
- A vitest test checks about 15,000 hero frames. It uses the same rule as `scripts/art/joint_gaps.py`, with a built-in PNG decoder, so it needs no Python.
- A rebuild that re-cuts parts now fails the suite.

### 6. Astra
- Her pose-sheet idles hold two keys: eleven frames of one pose and five of a slight hand lift. She stood frozen, then twitched.
- Registered heroes now take a slow breath from the feet while idle (about 1.6% of height). It is off under Reduced Effects.
- Her run and walk sheets are full 8-frame cycles with stable ground origins, so they needed no change.

### 7. Dead code
These were removed:
- `heroFxView`, cut to the sigil, reveal and ascension break.
- The non-Kai effects in B32.
- The passive-aura system (`PASSIVE_AURA` and every branch behind it).
- kaiPresence's disabled glows, licks and arm wraps.
- The hidden wisp and shard images.

### 8. Long lines
- The 24 lines over 1,000 characters are split at places where a newline cannot change meaning. Nothing else in those files is reformatted.
- `sourceHygiene` fails on any new line over 1,000 characters, and on any growth in the 1,097 lines over 400.

### 9. Bundle
- Phaser (1.39 MB) and React (193 kB) are now named vendor chunks, so they stay cached across game updates.
- Phaser still loads only with the game.
- **Remaining:** the 1.16 MB main chunk holds the simulation and content, because App imports GameBridge statically and the menus read kit data. Splitting that needs an App restructure, which is out of scope here.

### 10. Tests
- Terrain routing's 35–44 s sweeps now run one case per arena, which fixes the worker-timeout flake.
- `sourceHygiene` has a 30 s budget.
- The Living Fractures and co-op HUD specs follow the current mode screen.
- b22-modes and Nemesis have budgets that fit their runs. All of these pass on :5191.
- Menus' "Esc on hero select" passed 6 of 6 repeats and could not be reproduced, so it is unchanged.

### 11. Co-op camera
Kills no longer kick the shared camera in a party; heavy hits and bosses still do. Pass E co-op shake counts (Astra, Ren, Sora, Vex as P2):

| Run | Astra | Ren | Sora | Vex |
|-----|-------|-----|------|-----|
| Before | 8 | 11 | 12 | 15 |
| After | 6 | 11 | 10 | 14 |

### 12. Repo size
- Removed 55 art files that nothing loads (2.9 MB) and rebuilt the five Rush packs that held them. Those packs went from 31.8 MB to 29.3 MB.
- **Follow-up (with the owner's go):** every `review/` folder and every file already deleted from main was stripped from history with git-filter-repo, then main was force-pushed. The pack went from 3.12 GiB to 2.48 GiB. Commit hashes changed. The pre-rewrite repo is in `kyntraze-backup-2026-12-18.bundle`, and the 1,689 review files are archived in `kyntraze-review-archive/`, both next to the project folder. Review folders are now gitignored. Most of what is left is current source art.

### Afterimages
- Ren, Sora and Vex dash ghosts, Vex's blink trail and the mastery evade echo now use a multiply tint. They keep the sprite's detail instead of a flat colour fill.
- Kai's surge ghost and Kai's approved Pass B ghosts are unchanged.

## Films
- Re-recorded after the fixes: `test-results/target-e/best-of-2/<hero>.webm` (Ren, Sora, Vex, Astra), with every form and the ultimate in real play at 1280x720.
- The per-form clips are `<hero>-f<form>.webm`.
- There are no floating wisps, and dash ghosts keep the sprite detail.
- The earlier `best-of/` films predate both fixes.

## Checks
- `npx tsc --noEmit` is clean.
- Vitest: 213 files and 2,538 tests passed, 12 skipped.
- `npm run build` passed.
- `python scripts/art/packs.py check` reports all 96 packs up to date.
- Browser specs on :5191:
  - te-dev-audit for Kai (Gloam and Ashen) and Astra.
  - te-dev-skin for all four heroes.
  - te-dev-coop: 4 of 4 passed.
  - te-dev-moves: 12 of 12 passed (four heroes, three forms each).
  - living-fractures, b23-coop-hud, b22-modes, nemesis and menus.
