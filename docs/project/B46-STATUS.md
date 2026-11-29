# B46 status: Fracture Legends 120-card core set

The set is complete at 120 deckable cards with art and working effects. **Gate: open for owner review.** Checks were kept deliberately light at the owner's request.

## Inventory

Full table for all 120 (cost, stats, text, art, actor, decks): [legends-cards.csv](legends-cards.csv). Nine forms and four Overdrive states are additional. No card generates tokens.

| Allegiance | Champion | Familiar | Followers | Techniques | Relics | Fractures | Total |
|---|---|---|---|---|---|---|---|
| Kai, Ren, Sora, Vex (each) | 1 | 1 | 5 | 12 | 3 | 2 | 24 |
| Neutral | 0 | 0 | 8 | 8 | 4 | 4 | 24 |
| All | 4 | 4 | 28 | 56 | 16 | 12 | 120 |

New in B46 (40): 14 followers using the creature and boss sprites not yet used, six pair Techniques, four other Techniques, ten relics and six fractures. B44 and B45 ids are unchanged. Content `b46.1`; saves carry over.

## Pair Techniques

Each has a printed effect that always works and a second one only with both champions on the table.

| Card | Belongs to | Pair |
|---|---|---|
| Crimson Dragonfall | Kai | Kai + Ren |
| Oath of Fracture | Kai | Kai + Vex |
| Fracture Convergence | Sora | Kai + Sora |
| Scarlet Singularity | Ren | Ren + Sora |
| Eclipse Horizon | Sora | Sora + Vex |
| Ruinbreaker | Vex | Ren + Vex |

## Decks

Four starters (unchanged from B45) and four mixed decks, under **Mixed decks** on the deck screen: Solar Ash (Kai, Ren), Star and Oath (Sora, Vex), Dawn Pursuit (Kai, Sora), Ruinbreakers (Ren, Vex). Solar Ash and Star and Oath hold all 40 new cards between them.

| Deck | 1 | 2 | 3 | 4 | 5+ | Mean cost |
|---|---|---|---|---|---|---|
| Kindled Vanguard | 7 | 7 | 13 | 2 | 1 | 2.43 |
| Ashen Onslaught | 3 | 13 | 9 | 3 | 2 | 2.63 |
| Starlit Precision | 3 | 11 | 12 | 2 | 2 | 2.67 |
| Exile's Oath | 4 | 8 | 15 | 2 | 1 | 2.63 |
| Solar Ash | 4 | 10 | 8 | 3 | 5 | 2.97 |
| Star and Oath | 3 | 8 | 10 | 4 | 5 | 3.20 |
| Dawn Pursuit | 6 | 11 | 13 | 0 | 0 | 2.23 |
| Ruinbreakers | 4 | 9 | 15 | 2 | 0 | 2.50 |

## Rules changes

- A mixed deck may have both champions on the table. "Your champion" on a card means the champion of that card's hero (a neutral card takes the first). Each champion awakens and fuses separately; only one fusion can be active at a time. Both get a tracker.
- Rare and champion cards have a foil sheen.

## Balance (computer against itself, weak evidence)

Starters, 20 seeds per pairing and seat order (240 duels), same result as B45: Kai 86, Ren 62, Sora 24, Vex 63 of 120 each; first player 118 of 235; mean 17.7 rounds. **Still unbalanced.** The mixed decks were only checked to play complete duels; their strength was not measured. New cards were priced by rule of thumb and not tuned.

## Verification

- Typecheck, production build, desktop smoke.
- Legends unit tests: the 120-card registry validator (count, distribution, art, unique effects, costs, keywords, actors), every card played once legally and refused without energy, relic and field replacement, pair linking, deck legality, whole duels with all eight decks and replay.
- Browser (headless Chrome): the Legends tests, 11 of 11, including all four champion showcase duels and a mixed-deck duel start.
- Art: 40 new images (136 in total, `art/legends/run_b46.py`, provenance in `art/legends/source/PROVENANCE.md`), checked on contact sheets at thumbnail size; none redone.

## Not verified

- No person has played with the new cards; motion, sound, controller and real GPU unjudged.
- The older Rush and Tactics test suites were not rerun (their code is unchanged).
- Browser play of each archetype through a whole duel was not done; duels were run in the rules engine.
- Commercial licensing of generated art is **not** cleared (see `LICENSE-NOTICES.md`).

## Owner acceptance checklist

1. Open the deck screen and play one mixed deck; try a pair Technique with both champions out.
2. Look through the new card art and the new creature holograms.
3. Say whether balance should be worked on before B47.

Do not start B47 until this batch is accepted.
