# B43 status: Fracture Tactics campaign, exploration and final quality

Final Tactics batch. Fracture Tactics is now a complete story game, *The Far Side*, beside Fracture Rush. Code and automated browser checks pass; **human acceptance is still open** (see "Not verified" and the checklist).

## Story and route

An aftermath of Fracture Chronicles that undoes none of it: the Line was knotted, the seam stayed open, and something on the far side with no shape of its own wears what the hollow offices left behind.

| Chapter | Area | Joins | Story fights, in order | Optional |
|---|---|---|---|---|
| 1 The Light Left On | Gloam Circuit | Kai, then Ren and Sora | patrol (tutorial), shield line, hymn, **Warden** | |
| 2 The Gate Held Open | Ashen Expanse | Vex | raiders, hammer gate, furnace warband (needs Vex), **Null Seraph** | Mirror Tyrant trial (needs Ren), opens after chapter 2 |
| 3 Names Without Singers | Aetherfall Citadel | | watch, bastion, hunt, **Castellan** (needs Kai), **Hollow Choir** (needs Sora) | Oathkeeper trial in the Gloam (needs Vex), opens after chapter 3 |
| 4 What the Oath Is For | Paradox Dimension | | reflections, weight, folded host, **Paradox Regent** | |
| 5 The Far Side | The seam | | **Chronophage**, **the Empty Seat** (Void Sovereign) | |

Then two ending scenes, credits and the postgame (archive rematches, unfinished quests, trials).

Side content (two per realm): The Relay Logs, The Light Left On, The Last Banner, The Order in the Vault, Three Pipes, The Observatory, Three Reflections, A Stitch Out of Time. Each pays shards and one keepsake that cannot be bought or sold.

## Inventory (counted from the live registry)

4 heroes, 13 kits (9 transformations), 4 familiars with form Overdrives, 4 Ultimates, 6 pair and 2 trio Link techniques, 12 normal and elite foe identities, 9 bosses, 21 encounters (19 story fights and 2 trials), 5 chapters, 6 maps (sanctuary, four realms, the seam), 6 keepers, 28 story scenes, 8 side quests and discoveries, 26 equipment pieces (18 from B42, 8 keepsakes), 3 supplies, 12 awakening milestones, 13 lessons, 3 difficulties.

## What changed

- **Title and flow:** Continue, New Game (confirms before replacing), Practice, Options. Chapter cards, illustrated scenes (typed, skippable, replayable in the codex), world map, credits.
- **Exploration:** authored walkable polygons over six painted maps; keyboard, click-to-move and gamepad; leader and one companion; keepers, finds, rest crystals, gate, visible encounter markers (no random fights), an off-screen objective arrow, depth scaling.
- **Camp menu:** party and equipment (with leader choice and **tempering** +1 to +3 as the late shard sink), shop and rest (rest only at a camp fire or rest crystal), encounter archive, quest log, codex (lessons, keepers, bestiary, story replay, controls), options with save export and import.
- **Teaching:** a coach card the first time each of 13 topics matters; dismissable, can be turned off and taught again.
- **Saving:** Tactics save version 3 (profile plus campaign). Versions 1 and 2 migrate; a profile with B42 contract progress can start the story keeping its levels and gear, and fights already won are not repeated. Story advances in the same write as the reward. Practice never overwrites a suspended story battle.
- **Defeat:** try again, or wake at the last rest point (healed; levels, gear and shards kept; supplies used stay used). Retreat from the pause menu abandons a battle.
- **Interface pass (B38 carry-over):** framed HUD, queue, command row, technique list, prompts, pause and results; targets are chosen on the fighters themselves; practice, party and camp panels share the frames; the main title's four buttons are one crested family with room for more.
- **Milestones:** Stillfire moved to the Castellan (saves that earned it at the Seraph keep it); Ren's second form moved to the Mirror Tyrant; Vex's first to Furnace Warband.
- **Controller fix:** party selection no longer reads the pad twice.

## Balance (simulated bots, not players)

Normal bosses hit harder (boss attack edge 1.14 to 1.28, boss HP 1.05, Normal attack 1.05). 20 seeds per cell, recommended level, mean win rate:

| Boss fights | Attack only | Techniques and forms | With supplies and Ultimates |
|---|---|---|---|
| Story | 76% | 100% | 100% |
| Normal | 16% | 76% (worst cell 18%) | about 100% |
| Challenging | 1% | 39% | 95 to 96% (worst cell 23%) |

Ordinary, elite and warband fights are safe on Normal for anyone using techniques; on Challenging, attack-only play loses some of them. Timed defence, which the bots do not use, makes real play easier.

Still open: the bots never pick Charge or nine techniques and signatures; the strongest bot almost never loses on Normal; surplus shards remain unless gear is tempered.

## Verification

- `tsc` clean, production build succeeded, full unit suite 1113 passed and 3 opt-in skipped. New `campaign.test.ts` plays the route from a new game to the credits (with and without the trials), checks recruitment, awakenings, rematches, once-only claims and quest rewards, migration and repair; `campaign-map.test.ts` proves every point on every map is reachable and walking never leaves the floor.
- Browser (headless Chrome, dev server):
  - `tactics-campaign.spec.ts`: title, new game, walking, keepers, first fight with lessons, reload and Continue, a side quest, equip and temper, defeat and wake, **the whole route to the credits**, a postgame rematch; and the campaign screens at 1920x1080, 960x540 and 640x360. All pass with no console errors.
  - `tactics-controller.spec.ts` (new, **mocked** pad): title, new game, story, walking, camp, travel, an encounter, party, targeting, pause.
  - Practice-side specs pass: battle, flow, feedback, choreography, every Ultimate and team technique, roster (every form), adversaries (every foe move and boss phase, Overdrive, a full keyboard boss), look and performance.
- Production build (`vite preview`): story, map, camp, save export and import, reload and a practice battle with no errors, no failed requests and no QA hooks.
- Desktop (`npm run desktop:smoke`): **passes** for a Rush arena (launch 1) and a Tactics story map (launch 2), profile persisted. The script had been stale since the Nexus was added.
- Rush smoke (boot, controller, heroes, menus, Nexus, title layout): the six specs that have failed since B38 still fail (four menu checks, two death-results checks). Two controller-only runs also fail because they expect hero select directly after the title, which the Nexus replaced; an adapted copy passed movement, abilities and pause, then failed at a pause menu step, and failed at the same step with the previous controller code, so that is also older than this batch. The title layout spec looked for a removed element; its selector is updated and it passes at seven sizes with the new buttons.

Frame time (headless software GL, 1280x720, one run; only differences mean anything): patrol 43.9 ms, three heroes against four foes 48.9 ms, Rush control 34.9 ms. Relative to the control this is in line with B41 and B42.

Evidence (gitignored `test-results/tx/`): `campaign/` stills, `clips/b43/story.webm`, `balance-contracts-*.txt`.

## Art and provenance

`art/tactics/run_b43.py` (ImageGen prompts, appended to `PROVENANCE.md`), `process_b43.py` (cuts and keys), `check_areas.py` (draws walkable areas over the maps). New: 6 area maps, world map, 8 story panels, 6 keepers (map sprite and portrait), 14 map props, 8 keepsake and 8 menu emblems. Music and sound are Rush's existing assets. Commercial licensing of generated art is **not** cleared (see `LICENSE-NOTICES.md`).

## Not verified

- Nobody has watched it live; motion was judged from stills.
- No sound has been heard.
- No physical controller.
- Online or co-op: Tactics has none, and Rush's were not run.
- No real-GPU frame rate; no browser other than headless Chromium.
- The full story has not been played at normal speed by a person: the automated run walks the whole route but shortens every fight by leaving foes at 1 HP.

## Limits

- Story fights are the 21 practice compositions; no campaign-only encounters.
- Keepers are single standing sprites; heroes use their Rush walk and idle sheets (base form) on the maps.
- Team techniques and Ultimates reuse existing character poses; no new cut-in art.
- No character cards, no branching story, no voice.
- Walkable areas are traced by hand, so a few edges are a little tighter or looser than the painting.

## Owner acceptance checklist

1. New game to chapter 1's boss at normal speed, with sound: scenes, walking, lessons, timing prompts.
2. Defeat once; use both "Try again" and "Wake at the last rest point".
3. Equip, temper, buy; finish one side quest; replay a scene from the codex.
4. Close and reopen mid-battle, then Continue.
5. Controller: title, walking, menus, a battle.
6. Desktop build.
7. Play to the credits; check the postgame archive.
8. Confirm Fracture Rush plays as before.
