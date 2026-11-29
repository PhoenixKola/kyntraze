# B48 status: Fracture Legends collection, deck building and progression

A quick pass; heavy checks wait for the end (B51), at the owner's request. **Gate: open.** The battle rules did not change.

## Playable path

Main title → **FRACTURE LEGENDS** → **COLLECTION & DECKS** (Cards, Decks, Milestones). **DUEL** lists your own decks, the starters and the mixed decks; tick **Practice** to use any card without rewards. Export, import and reset are under **OPTIONS**.

## Built

- **Library:** all 120 cards with search, allegiance, type, cost, rarity, keyword and owned filters, sort, reset, pages, lazy art, inspector with large illustration, crafting, and the whole champion chain for champions and familiars.
- **Deck builder:** up to 20 decks; new, edit, duplicate, rename, delete with confirmation; one or two allegiances; count, cost curve, type breakdown, reason a deck is invalid, missing cards, explicit removal of cards outside the chosen allegiances; drafts can be saved but not played. Clicks and keyboard only (no drag).
- **Deck codes:** `KZL1.` text holding card ids and counts, validated; importing always makes a new deck.

## Economy

| Item | Value |
|---|---|
| Owned at start | every copy needed for the four starters (80 different cards), 100 Echo Shards |
| Craft a copy | Common 20, Rare 40, Epic 70, Legendary 100 |
| Win, first time against that deck | 30 |
| Later wins against it | 10 (5 after 20 repeats) |
| No reward | under 3 rounds, defeats, draws, practice, showcase, developer and unlock-all duels |
| Milestones (once) | per hero: first win (4 of its new cards), third win (the other 4), highest form reached (60); win with all four (8 neutral); 10 wins (150) |

Three wins with each hero collect all 120 cards (one copy each of the new ones); second copies are crafted. A copy already owned is paid in shards. Each duel pays once (a ledger of the last 200).

Rarity is now Common (cost 1-2), Rare (3-4), Epic (5+ and pair cards), Legendary (champions). It affects only crafting and the foil sheen.

## Save

Key `kyntraze-legends-v1`, schema version 2: settings, collection, shards, wins, milestones, ledger, decks, record, a reserved adventure field. B44-B47 profiles carry over. Damaged data is copied to `.quarantine` and the backup is used. Imports over 200 KB, unreadable or newer are refused. `?unlock=all` owns everything in its own store. Rush and Tactics keys are never written. A duel in progress is still not saved.

## New creature animations (the gap left in B47)

All 28 creature sprites now have an 8-frame idle loop, 6 casting frames, 3 recoil frames and a 7-frame disintegration. `art/legends/build_creature_anims.py` makes them from each creature's own shipped frames (breathing, hover, wing beat, sway, core glow, dissolve), so they stay exactly in character; they are moved and lit pixels, not newly drawn poses. Heroes and familiars already had animated sheets.

## Art

Library backdrop, five allegiance emblems and the reward chest (`art/legends/run_b48.py`).

## Verification

- Typecheck, production build, desktop smoke.
- 194 Legends unit tests, including starter ownership, crafting limits, rewards once only, milestones, deck codes with malformed input, migration, repair and quarantine.
- Browser (headless Chrome): 15 of 15 Legends tests, including collection → craft → build → duel → reward → reload with Rush and Tactics data unchanged, and 960x540 and 640x360 checks.

## Not verified

- No person has used the library or builder; no physical controller; no sound or motion judged by eye or ear.
- Creature animations were checked as frames, not watched.
- Rush and Tactics tests were not rerun (their code is unchanged).
- Economy pacing is a first estimate. Local ownership is not protection against edited files.

## Owner acceptance checklist

1. Craft a card, copy a starter, change it and play it.
2. Watch creatures idle, cast, get hit and fall.
3. Say whether rewards feel too slow or too fast.

Do not start B49 until this batch is accepted. Balance work belongs to B49.
