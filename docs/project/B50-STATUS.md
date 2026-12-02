# B50 Fracture Legends: The Fractured Paths

Status: built, tested, not committed. Owner review open.

## What it is
A separate route-map roguelite inside Fracture Legends (title button "THE FRACTURED PATHS"). Standard duels, the collection and the Far Side canon are untouched.

## Counts
- Heroes/origins: 4 (Kai, Ren, Sora, Vex), each with a start relic.
- Chapters: 5 (Gloam Circuit, Ashen Reliquary, Aetherfall Citadel, Paradox Expanse, the Seam). 5 map layers each, 2+ choice layers, 3 to 5 fights per path (validated by `mapProblem`).
- Node types: duel, elite, boss, shrine bargain, merchant, rest, reward.
- Encounters: 15 normal (3 per chapter, all distinct decks) + 9 guardians (5 mainline, 4 optional) = 24. Every guardian has its own deck, a public rule, a half-Core phase change (the Sovereign has two), a scripted arrival at round 3 and a distinct finisher cue. No stat-inflated reskins.
- Relics 8, shrine bargains 5, adventure upgrade cards 100+, encounter rule cards 21, badges 12, difficulty levels 4 (unlocked by winning; `?unlock=all` opens all in its own save).
- Art (ImageGen): 5 realm maps, 8 node icons, 9 story scenes, 4 origin portraits, key art, 9 guardian references. Process: `art/legends/run_b50.py` then `process_b44.py`. Source PNGs are gitignored.

## Rules worth knowing
- Core 25, carried between duels. Win a duel: +5 Core (elite +3, "afterglow"). Rest: +8. Guardian down: +6. Merchant and shrines can heal at a price. A tie in an adventure duel goes to you.
- Deck 25 to 40, copies at most 3, champions/beasts singleton, at least one champion; offers never break these.
- Defeat ends the run with a summary. Quitting mid-duel resumes the node from its first turn with the same seed, opponent and shuffle (nothing of the unfinished duel is kept).
- Shards: once per guardian ever, once per run, first win per hero; all through the ledger.
- PvE extension (`PVE_RULES` v1): at most 4 passive triggers, 3 effects each, 2 phases; AI sees only its own view.
- Legends has no online mode today, so "no PvE buffs online" holds by construction. Adventure cards are rejected from standard decks, crafting, deck codes and the collection (`isStandard`), so B51 must keep them out of any online path.

## Tested
- `adventure-run.test.ts` (maps, economy, deck rules, settlement once, save/reload/interrupted write/hostile run, story), `adventure-boss.test.ts` (budgets, all nine arrivals and phases, replay, AI view, 9 guardians x 4 heroes and every encounter at two ascensions with no illegal action). Full Legends suite: 285 pass. Typecheck and `vite build` clean.
- Browser (`e2e/legends-adventure.spec.ts`, Chrome): hub, hero pick, story, map, preview, normal-speed duel, reload and resume, win, spoils; per guardian rule panel, arrival cue, phase cue (all nine) and finisher cue (eight); accelerated fixture to the ending, summary; hub/map/duel at 1280x720, 960x540, 640x360. Screenshots are in gitignored `test-results/legends/b50`.

## Not verified / honest limits
- Balance: normals are about 70 to 90 percent for starter decks at Adept skill. A simple greedy run-bot almost never beats the first guardian (single digits percent) and rarely wins a full run. Guardian Cores were tuned quickly by eye, not to a full target. A human with deckbuilding intent should do better; expect tuning after owner play.
- (B51) The Sovereign finisher cue is now covered in the browser.
- Not browser-tested at normal speed: shrine, merchant, rest and defeat screens (covered by unit tests only); the "accelerated fixture" ending skips the route and uses a concede.
- Audio, controller and Electron for the new screens were not checked.
- (B51) Awakening rarity, the AI tier gap and a measured guardian balance pass were done in B51; see `B51-STATUS.md`.

## Owner test path
Title, Fracture Legends, THE FRACTURED PATHS, Begin a run, pick a hero, walk chapter 1, try a rest, merchant and shrine, lose once, reload mid-duel and resume. `?unlock=all` for every difficulty and codex entry.
