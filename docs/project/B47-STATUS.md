# B47 status: Fracture Legends spectacle and audio

A deliberately quick presentation pass; heavy checks are left for the end (B51), at the owner's request. **Gate: open.** No card, rule or content id changed.

## What was added

- **Showpieces** (19 Techniques): a slanted cut-in with card art and name (long the first time, short after), then their own moves (charge, flare, pillars of light, slicing cuts, converging orbs, erupting ground) on top of the existing effect art. Kai: Dragonfang Rush, Cometbreaker Cannon, Silver Rift, Silver Echo. Ren: Ashen Cataclysm, Eclipse Maul, Crimson Catastrophe. Sora: Celestial Lance, Eventide Judgment, Zero Horizon. Vex: Dimensional Severance, Event Horizon, Domain of the Exile.
- **Six pair attacks:** when both champions stand, both appear in the cut-in and the partner feeds the cast. Without the partner they play as ordinary casts.
- **Nine boss followers:** their own arrival (named, ground effect, shake) and blow, from the Rush boss effect art.
- Ordinary Techniques leave an impact of their hero's family.
- **Table events:** draw and burn, energy spent and reserve gained, block, Barrier and counter/Ward shattering, relic art flying to its wearer, field replacement and unfurling with drifting motes, foil shimmer on revealed rare cards, and a victory/defeat/draw scene before the result panel.
- **Four hero tables** (new art): your deck's first hero chooses the table; rows line up as on the shared one.
- **Sound:** new synthesized cues (charge, awaken, fuse, guard, crack, burn, slam, beam, cut, boss, field, equip), music ducking during showpieces, and a Full / Half / Low duel-effect volume.
- Live particles are capped; cut-ins and banners now sit in front of the attack, health and status badges.

Coverage per card and champion state: [legends-b47-coverage.csv](legends-b47-coverage.csv).

## Verification

- Typecheck, production build, desktop smoke.
- Legends unit tests, including showpiece and boss references to real cards and shipped effect files.
- Browser (headless Chrome): the Legends tests, 12 of 12 before the badge-layering fix, and the cinematic test again after it. That test plays Cometbreaker Cannon, a pair attack, Event Horizon, a boss arrival, the ending and three rematches with no errors and no leftover canvas. The table was laid out by a test hook; the cards were really played.
- Full board of creature holograms: 43 frames per second in headless software rendering (B44 measured 35 to 44).
- Frames inspected: both cut-ins, the boss arrival, the full board and the four tables.

Recording (gitignored, not reviewed): `test-results/legends/b47/showpieces.webm`.

## Not verified or not done

- **Nobody has watched the motion live or heard any sound.** Screenshots are not motion or audio sign-off.
- Most showpieces, pair attacks and boss attacks were not individually inspected.
- No physical controller, real GPU, other browser, tab-suspension or ten-duel soak run; resize was covered only by the earlier layout tests.
- No new sprite frames or optional shader: creatures and heroes use their existing sheets.
- Rush and Tactics tests were not rerun (their code is unchanged).

## Balance

Not touched here. It is recorded for B49 (after the stronger opponent exists), with the final matrix in B51.

## Owner acceptance checklist

1. With sound, play a mixed deck at normal speed: are the cut-ins and pair attacks exciting without slowing play?
2. Check cue loudness and the music ducking.
3. Try Fast, Instant and reduced effects.

Do not start B48 until this batch is accepted.
