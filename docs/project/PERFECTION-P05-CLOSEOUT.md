# Perfection P05 closeout — a living city and premium interfaces

Brief: `prompts/kyntraze-perfection-phase-05-living-nexus-and-premium-ui-closeout.md`. Reference (first P05 delivery): `6d3f3d2`. Previous accepted foundation: `ba9e6d1`. Earlier documents stay as history: `PERFECTION-P05-STATUS.md` (first delivery, 5 PASS / 10 PARTIAL) and `PERFECTION-P05-COVERAGE.md` (D01-D17, design contract, test reconciliations). This document supersedes their verdicts as the closeout progresses; it does not rewrite them.

Evidence (git-ignored, never committed): `test-results/p05-closeout/<run-id>/`. Earlier evidence is reused, never deleted: `test-results/p05/` (first P05 delivery), `test-results/p04-closeout/` (P04 deep flows at `ba9e6d1`).

Milestones: C0 census and direction · C1 seven districts · C2 avatar, companions, residents, dialogue, Bond Sanctuary · C3 Rush · C4 Tactics · C5 Legends · C6 Convergence and the tournament test · C7 Beasts · C8 Arena · C9 cohesion, accessibility, performance, gates.

---

## C0 — reconciliation, inventory, direction and census

### C0.1 Actual state (2026-12-15)

| Item | Found |
|---|---|
| HEAD | `6d3f3d2` on `main`, equal to `origin/main` (P05 was pushed on 2026-12-13 at the owner's request; the reference archive's "nothing pushed" line is out of date) |
| Working tree | clean; no uncommitted owner changes, no later owner fixes to preserve beyond `6d3f3d2` |
| Sibling folders | the two old performance worktrees (`kz-perf-5552a1f`, `kz-perf-f980e9b`) and an unused 19 November copy (`kfr-base`) were removed at the owner's request on 2026-12-15 (the copy went to the Recycle Bin; its six screenshots kept in `test-results/archive/`) |
| Baseline worktree | `ba9e6d1` checked out outside the project folder (scratch area) for the Convergence reproduction; `node_modules` is a junction that is unlinked before the worktree is removed |
| ImageGen | working: `scripts/gen-image.py` with the installed Codex `26.1201.5006.0` (the script's default path); a 1448x1086 test prop on a flat magenta key came back in 53 s (`art/nexus/p05c/source/rush/c0-check-blade.png`, prompt and provenance beside it) |
| Reused evidence | P05 census stills `test-results/p05/m0-census` (157), P05 inner screens `p05/m6-screens`, P05 run captures `p05/m5-run2`, P04 deep-flow films and stills `p04-closeout/*` (Tactics campaign, Legends duel/online/reactive, Convergence replay/roster/online, Beasts binding/evolution/echo/online, Arena goals/flows/online). P05 changed no deep-flow screen of Tactics, Legends, Beasts or Arena (home/inner-menu CSS and copy only), so the P04 deep stills are valid "before" images for those flows; each milestone re-captures current "before" images where P05 did touch the screen |

### C0.2 Art and animation inventory (actual files)

| Family | What exists | Gap for this closeout |
|---|---|---|
| District plates | `public/art/nexus/{plaza,rush,tactics,legends,convergence,beasts,arena}.webp`, 1672x941, painted, rich and consistent. Landmarks are painted into the plates: Plaza fountain, Sanctum braziers and armillary, Expedition route board and campfire, Observatory armillary, Council holotable, Sanctuary waterfalls and trees, Stadium stands, floodlights and trophies | No separate moving landmark; lower half of every plate is open floor with no foreground depth. Keep the plates; mask baked copies where a landmark becomes a separate animated layer |
| District decor | `decor-<space>-0..5.webp` (six cells per district), `plinth-*`, `shard-*`, `gate`, `portal-<game>` + `-hole`, `swirl`, `rays`, `mid`, `bg`. `DECOR` in `content.ts` places them | Only five motions exist (`sway`, `bob`, `pulse`, `flicker`, `orbit`), all whole-image transforms on the same sinusoid family; no pivots, no parts, no occluders |
| Hosts | `host-<id>.webp` (one full-body still) + `host-<id>-portrait.webp` for Brann, Teodra, Lume, Qell, Maro, Ilsa | No idle/greet/talk poses; drawn with a 1.2 % uniform scale "breath" |
| Heroes (city) | Four-direction manifests per form. Clips per hero: Kai `Idle Run BasicPunch RunLower RunPunchUpper Dash Hurt Death Beam Sphere Lunge Uppercut Slam Kick Glide Dive`; Ren, Sora `Idle Run BasicPunch RunLower RunPunchUpper Dash Hurt Death Beam Sphere`; Vex adds `Guard Riposte Victory`; Astra `Idle Run Strike CastQ CastE CastR Ult Dash Hurt Death Victory RunStrike Fly Fuse Transform` | **No Walk, start, stop, turn or greet clip for any hero.** The city loads only Idle and Run; walking plays Run at 0.82x, residents patrol at 92 units/s on the Run cycle (feet slide). New city clips must be authored with the existing rig pipelines (Kai/Ren/Sora/Vex Blender rigs in `art/characters/<hero>`, Astra pose sheets) |
| Companions | `public/art/fam/manifest.json`: dragon, fox, phoenix, guardian, orvath, each with stage 2 and 3 sheets per form (32 grown sheets) | One shared frame grid (`FAM_FRAMES` idle/move/react) and one shared hover sine; no species-specific motion |
| Creatures (Sanctuary visitors) | `public/art/beasts/sp/*.webp` (32 stills); the P04 articulated rig lives in `src/beasts/rig` | City draws a still that hops and squashes; reuse of the rig must stay lazy and must not import Beasts' game code |
| Bond Sanctuary | `src/bonds/ui/*`, `public/art/bonds/` | Inspector, live preview and ceremony review in C2 |

### C0.3 Nexus code defects found (C1/C2 input)

| ID | Where | Defect |
|---|---|---|
| N01 | `render/runtime.ts burst()` | The `color` argument is discarded (`void color`); `drawSparks` paints every burst the same gold |
| N02 | `runtime.ts enter()` / `recenter()` / `teleport()` | No request ownership: two overlapping enters both publish state, `heroes.clear()` runs mid-flight, and an older call's `prune(keep)` can evict the newer call's images; `onReady` can fire for a stale request |
| N03 | `runtime.ts drawHeroAt` | One global clock drives every clip; walking is Run at 0.82x, sprint Run at 1.18x; no start/stop/turn; no state-local clock |
| N04 | `world/sim.ts Patroller` | Patrol speed 92 units/s drawn with the Run cycle (foot sliding); no settle or turn |
| N05 | `world/sim.ts Avatar.update` | `* (this.path.length && mag <= 0.02 ? 1 : 1)` is a no-op term; walk speed 280 is a run pace (no true walk) |
| N06 | `runtime.ts drawCreature` | Static image hop/squash for earned visitors; no idle or greeting |
| N07 | `runtime.ts drawHost` | Uniform scale breathing only; no look-at, greet or talk |
| N08 | `runtime.ts topFx` | `flags` ambient is a no-op; Stadium has no flag motion beyond decor sway |
| N09 | `runtime.ts draw` | Vignette and exit-marker gradients recreated every frame (measure before caching) |
| N10 | `runtime.ts placePrompt` | Prompt position not clamped to the viewport (can leave the screen at 640x360 or ultrawide crops) |
| N11 | `world/sim.ts Follower` | Every companion shares one hover sine; catch-up is a teleport with a ring (allowed, but needs a species transition) |
| N12 | `runtime.ts momentFx 'cards'` | The card projection draws `decor[0]` (whatever the first decor cell is) as a "card" |
| N13 | `app/ui/TitleScreen.tsx` | Not imported anywhere: unreachable legacy Rush title (labelled, not deleted, per brief) |

### C0.4 Artistic direction per mode

Reviewed from contact sheets of each mode's primary menu, selection/detail screen, densest gameplay screen and modal/result (`test-results/p05-closeout/c0/direction/*.png`). The neutral shell contract (COVERAGE §4: night blue, franchise gold, interactive cyan; display caps for short labels only; 4 px spacing; motion families) stays. Each game keeps its own identity inside its root.

| Mode | Palette / ornament | Composition and type | Motion | Focus and states | Information priority | Weakest observed (targets) |
|---|---|---|---|---|---|---|
| Nexus city | Plate colours rule; UI glass stays neutral night-blue with the district accent on the kicker and focus ring | World first: the avatar, the nearest interaction and the way out must read in one glance; HUD chips stay in the top band, hints in the bottom band | Each district has one signature mechanism on its own rhythm, two or three secondary local motions, slow sky drift; nothing synchronised across the scene | Nearest-target prompt anchored above the target, clamped on screen, readable over bright art | Where am I, what can I do here, how do I leave | Open foreground floor, painted (non-moving) landmarks, static hosts and creatures, Run-as-walk |
| Rush | Forged dark steel, ember orange, cyan energy; riveted frames and corner brackets | Cinematic character focal point (hub plinths, select portrait); condensed caps titles | Fast, weighty: 90-140 ms presses, 200-240 ms panels; VFX belongs to combat | Gold edge for selected, cyan ring for focus, lock glyph + path for locked | HP, Drive/XP, cooldowns, objective, enemy telegraphs | Results screen is a flat box with an empty band and a cut BUILD row; co-op P2 panel is heavy over the arena corner; split/online HUD never reviewed |
| Tactics | Warm parchment gold on deep navy; filigree frames; JRPG portrait cards | Party portraits and the battlefield carry the screen; command bar along the bottom | Measured JRPG cadence; cut-ins and stamps already strong | Acting unit glow, target reticle, queued badges | Turn order, HP/Link, legal action, target preview | Victory and plate dialogs are good; review camp/shop/teach and world prompts in context; defeat/retry not seen since P04 |
| Legends | Holographic violet and gold; card frames are the ornament | Board in the middle, hands at the edges, log/coach at the side; card art as focal, rules text legible | Cards travel with ownership (who played what), answer windows announce themselves | Selected/targeted/disabled/face-down clearly distinct | Cost, attack/health, rules, priority/pass state | Result dialog is a plain box; hand/board card rules text is tiny at 1280; full catalog fit never audited |
| Convergence | Strategist indigo with teal holo light and brass trim | Board centre stage; economy left, standings right; inspector on demand | Restrained scans; combat motion stays the P04 role locomotion | Purchase/place targets clear; preview vs committed distinct | Gold, round/phase/timer, board, traits | Empty records/end states are bare; tournament end/receipt not reached online (open test) |
| Beasts | Storybook painting, cream parchment UI, ink-brown type | Creatures are the focal art; UI sits in parchment cards at the edges | Gentle and organic; ceremonies are the big moments | Move cards with type colour; legal actions clear | HP/status, move choice, bind/swap/item/run | The bind menu blurs the whole battle behind it; the evolve prompt is a plain cream box; world-map prompts small |
| Arena | Broadcast white/gold with team cyan vs pink, pale pitch | Pitch dominates; scoreboard top, player cards bottom | Broadcast cuts: banners, replays, short transitions | Team by colour plus symbol/shape; possession and aim clear | Score, clock, core position, boost/abilities | End screen and Cup table are flat dashboard tables with no stadium identity; GOAL banner covers the pitch centre during replay |

### C0.5 Seven district briefs (adapted to the actual plates)

All new art: ImageGen on a flat magenta key, consistent with each plate's painted style and light; source in `art/nexus/p05c/source/<space>/`, runtime in `public/art/nexus/p05c/`; each family gets a manifest (origin, size, crop/pivot, alpha, runtime reference, provenance). Contact sheet at game scale before integration.

| Space | Keep | Author (layers) | Signature mechanism | Secondary motion |
|---|---|---|---|---|
| Nexus Plaza | Plate, fountain, statues, compass, six gates | Fountain water/light layer over the baked fountain (masked), drifting sky isles layer, foreground column bases/planters at the lower corners, compass ground reflection | Luminous compass mechanism: rings turning at different rates, the six colour paths lighting outward | Suspended banners, isle drift, water shimmer |
| Combat Sanctum | Plate, braziers, portal, Brann, Ren | Gravity anchor (pedestal + crescent blades as separate parts), brazier flame layers, rift altar energy layer, foreground weapon rack occluder | Crescent blades orbiting the anchor on tilted elliptical paths with depth sorting (blades pass behind and in front of the pedestal) | Brazier flames, rising cinders (local, not full-screen), form-shrine lights tied to real progress |
| Expedition Gate | Plate, gate, Teodra, route board, campfire | Route-map board light layer (masked over the baked board), campfire flame/smoke, lantern parts with pivots, awning cloth, foreground crates/ropes occluder, valley mist band | Route map: routes trace across the board in light when studied | Lantern swing on pivots, awning flutter, campfire, mist |
| Dueling Observatory | Plate, portal, Lume, Vex | Orrery as separate rings (masked over the baked armillary), card-projection frames as real card silhouettes, foreground banner occluder, star glints | Orrery rings rotating independently with depth | Card projections articulate (flip, settle), slow star drift |
| Council Chamber | Plate, portal, Qell, holotable | Holotable hologram layer with phases (terrain, units, scan), mechanism rings on the table rim, foreground throne/banner occluder | Holographic miniature table cycling distinct phases | Rim mechanisms, restrained scan, data glints |
| Celestial Sanctuary | Plate, waterfalls, trees, Maro, Sora, visitors, Bond spot | Waterfall/pool light layers, foliage occluders at the corners, shrine perches for earned visitors, petal fall local to the trees | Earned visitors alive on their perches (articulated idle, greeting toward the avatar) | Water shimmer, petals, foliage sway on pivots |
| Grand Stadium | Plate, stands, floodlights, trophies, Ilsa | Flag/pennant parts with cloth motion, scoreboard layer showing only true existing achievements (no fake scores), crowd silhouette band, floodlight beams, foreground barrier occluder | Practice rally ring that actually responds when used | Flags, crowd shimmer, floodlight sweep |

### C0.6 Expanded screen census

Columns follow the brief. Before: `c` = `test-results/p05/m0-census/census/before/<vp>/`, `s6` = `p05/m6-screens/screens/`, `r5` = `p05/m5-run2/rushrun/`, `p4:<run>` = `p04-closeout/<run>/`, `P04` = covered by P04 deep-flow evidence (unchanged by P05). Profile: F fresh, M mature, U `?unlock=all` (labelled preview), X labelled QA fixture. Input: m mouse, k keyboard, p pad (mocked), t touch. Viewports: std = 1920, 1280, 960, 854, 640 plus 125/150 % zoom; c = 1280 + 640. Implemented change, after and clip are filled by the milestone named in the verdict column; "open (Cx)" means not yet reviewed or changed in this closeout.

#### Shared shell and Living Nexus

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-boot | `index.html` | load | F / – | std | Fixed in P05 (D01); keep | – | c | – | p05 m8-film | kept (P05 PASS gate 04) |
| NX-title | `nexus/ui/Title.tsx` | `/` | F M / mkpt | std | Fast start (D02) must not regress; art/motion review only if touched | – | c | – | p05 m8-film | kept, re-review C9 |
| NX-quick-title / NX-quick-city | `QuickPlay.tsx` | title / city | F / mkp | std | Busy/retry fixed (D12) | – | c | – | – | kept, re-review C9 |
| NX-credits | `Title.tsx` | title | F / mk | c | Truthful credits fixed; new art families must be credited | credits text C9 | c | – | – | open (C9) |
| SH-settings | `SettingsPanel.tsx` | title / city / Rush pause | F / mkp | std | Scope chips (D04) | – | c | – | – | kept, re-review C9 |
| SH-archives | `nexus/ui/Archives.tsx` | title | F M / mkp | std | Six-game sheet (D03) | – | c | – | – | kept |
| SH-boundary | `ModeBoundary` | failed lazy import | F / mk | c | Plain failure + real retry (D12) | – | p05 m2-launch | – | – | kept |
| SH-portrait | `ui/PortraitNotice.tsx` | narrow portrait | F / mkt | 390x844 | Dismissible notice (P05 M7) | – | p05 m7-a11y | – | – | kept |
| SH-horizons | `app/ui/ArchivesScreen.tsx` | QA strip only | X | – | Compatibility surface, reachable only via QA | – | – | – | – | labelled (compat) |
| SH-legacy-title | `app/ui/TitleScreen.tsx` | none | – | – | N13: not imported anywhere | – | – | – | – | labelled (unreachable) |
| NX-welcome | `Panels.tsx` DialogueBox | first city entry | F / mkp | std | Small portrait strip, plain composition; no advance/back/fast-text preference | dialogue C2 | c | – | – | open (C2) |
| NX-talk-host | `Panels.tsx`, `dialogue.ts` | E on a host | F M / mkp | std | Host is a still; first/revisit/earned lines exist; tone review | C2 | – | – | – | open (C2) |
| NX-talk-hero | `Panels.tsx`, `dialogue.ts` | E on a patrolling hero | F M / mkp | std | Generic fallback lines; patrol foot sliding (N04) | C2 | – | – | – | open (C2) |
| NX-prompt | `CityRoot` + `runtime.placePrompt` | near a target | F / mkp | std + ultrawide | N10 unclamped | C1 | c | – | – | open (C1) |
| NX-plaza | `content.ts`, `runtime.ts` | city start | F M U / mkp | std + ultrawide | Open foreground, painted fountain, compass procedural only | C1 | c | – | p05 m8-film city-walk | open (C1) |
| NX-rush | same | gate | F M U | std | Painted braziers, no gravity-anchor prop at its spot, static Brann | C1/C2 | c | – | – | open (C1) |
| NX-tactics | same | gate | F M U | std | Painted route board/campfire, static Teodra | C1/C2 | c | – | – | open (C1) |
| NX-legends | same | gate | F M U | std | Painted armillary; card moment uses a decor cell (N12) | C1 | c | – | – | open (C1) |
| NX-convergence | same | gate | F M U | std | Painted holotable; scan ring only | C1 | c | – | – | open (C1) |
| NX-beasts | same | gate | F M U | std | Visitors hop/squash (N06) | C1/C2 | c | – | – | open (C1) |
| NX-arena | same | gate | F M U | std | Flags ambient no-op (N08) | C1 | c | – | – | open (C1) |
| NX-moment-compass / altar / gravity / routemap / cards / holotable / creature / rally | `runtime.momentFx`, `playMoment` | E on the spot | F / mkp | c | Procedural strokes only; burst colour lost (N01) | C1 | – | – | – | open (C1) |
| NX-map | `Panels.tsx` WorldMap | M | F M / mkp | std | Fixed D09; keep | – | c | – | – | kept, re-review C1 (new art must not break pins) |
| NX-avatar | `Panels.tsx` AvatarPicker | C | F M U / mkp | std + 5/8/12 roster | Wrap fixed; previews are stills | live preview C2 | c | – | – | open (C2) |
| NX-pause | `HubPause` | Esc | F / mkp | std | – | – | c | – | – | kept |
| NX-launch | `Panels.tsx` LaunchPanel | portal / map Play | F / mkp | std | Busy/error/retry fixed (D12) | – | c | – | – | kept |
| NX-travel | `CityRoot` veil | gate / map travel | F / mkp | c | Veil fixed (P05 M4); must survive N02 fix | C1 | p05 m4-travel | – | – | open (C1 lifecycle) |
| NX-enter-race | `runtime.enter` | fast switch / re-entry | F / mkp | c | N02 | C1 | – | – | – | open (C1) |
| NX-bonds | `bonds/ui/BondSanctuary.tsx` | Bond spot | F M U / mkp | std | D10 fixed; inspector/live preview/trial truth to review | C2 | c | – | – | open (C2) |
| NX-bonds-ceremony | `bonds/ui/Ceremony.tsx` | earned growth | X M / mkp | c | Review moment and skip/back | C2 | – | – | – | open (C2) |

Avatar / companion / resident matrix (C2): AV-kai, AV-ren, AV-sora, AV-vex, AV-astra × states {idle, idle-secondary, start, walk, brisk, sprint, turn, stop/settle, greet, interact, talk-listen, blocked (wall), click-walk, follow-path end, travel arrive, hidden-input stop} × facings {south, west, north, east} × appearance {base, each earned form, preview}. COMP-dragon, COMP-fox, COMP-phoenix, COMP-guardian, COMP-orvath × stages {I, II, III} × {idle, follow, catch-up, react, hidden}. RES-brann, RES-teodra, RES-lume, RES-qell, RES-maro, RES-ilsa × {idle, look-at, greet, talk, return}; patrol heroes kai (plaza), ren (sanctum), vex (observatory), sora (sanctuary) × {walk, stop, turn, look-at}. All rows open (C2).

#### Fracture Rush

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| RU-home | `NexusHub.tsx` | Quick Play / portal | F M / mkp | std | Strong composition; D16 cold paint is P06 | – | c | – | – | kept, re-review C3 |
| RU-heroselect | `HeroSelect.tsx`, `FormSelector.tsx` | hub Heroes | F M U / mkp | std + 5/8/12 | D07 fixed; transformation previews, companion focal, switch responsiveness to review | C3 | p05 m5-hero5 | – | – | open (C3) |
| RU-arenaselect | `ArenaSelect.tsx` | hero select | F / mkp | std | Three picker tests fixed; four selectable by design | – | c | – | – | kept (protect) |
| RU-modes | `ModeSelect.tsx` | hub Modes | F M / mkp | std | Rival pick, codex, mastery toggle, tier notes | C3 | c | – | – | open (C3) |
| RU-online | `OnlineLobby.tsx` | hub Online | F / mkp | std | Room, reconnecting, failed, fresh states | C3 | c | – | – | open (C3) |
| RU-archives / RU-armory / RU-chronicles | `ArchivesScreen`, `ProgressionScreen`, `ChroniclesScreen` | hub | F M / mkp | std | Reviewed P05 M5 | C3 | c | – | – | open (C3) |
| RU-story | `StoryPanel.tsx` | chronicle begin | F / mkp | c | – | C3 | P04 | – | – | open (C3) |
| RU-loading | `LoadingScreen.tsx` | deploy | F / – | c | 6-9 s in dev; objective line | C3 | clip | – | – | open (C3) |
| RU-hud-classic | `Hud`, `BuildStrip`, `Minimap` | deploy | F M / mkp | std | Solo reviewed at 1280/640 only | C3 | r5 | – | – | open (C3) |
| RU-hud-odyssey | `OdysseyUi.tsx` | Odyssey | M / mkp | c | Branch/sanctuary/depart/stay not traversed in P05 | C3 | P04 | – | – | open (C3) |
| RU-hud-rival | `Hud` rival plate/cue | Rival Hunt | M / mkp | c | – | C3 | P04 | – | – | open (C3) |
| RU-hud-mastery | `MasteryUi.tsx` | Dojo / mastery | M / mkp | c | – | C3 | P04 | – | – | open (C3) |
| RU-hud-living | `LivingHud.tsx` | living fractures | M / mkp | c | – | C3 | P04 | – | – | open (C3) |
| RU-hud-bondarts | `Hud` | Bond Arts with evolved companion | M / mkp | c | – | C3 | P04 | – | – | open (C3) |
| RU-hud-split | `Hud` per player | couch split-screen | F / two pads | std | Never reviewed visually (P05-08 blocker) | C3 | p03-coop | – | – | open (C3) |
| RU-hud-couch | `Hud` shared | couch shared | F / two inputs | std | P2 panel heavy over the arena corner | C3 | p03-coop-2 | – | – | open (C3) |
| RU-hud-online | `Hud`, `OnlineLobby` | two clients, local server | F / two browsers | c | Remote state, reconnect, result/rematch/return never reviewed | C3 | P04 b22-online | – | – | open (C3) |
| RU-levelup / RU-ascension / RU-extract | `LevelUpScreen`, `AscensionPicker` | in run | F M / mkp | std | Level-up strong; ascension/extract to traverse | C3 | r5 | – | – | open (C3) |
| RU-pause | `PauseMenu.tsx` | Esc | F / mkp | std | – | C3 | r5 | – | – | open (C3) |
| RU-results-solo / -chronicle / -online | `ResultsScreen.tsx` | run end | F M / mkp | std | Flat box, empty band, cut BUILD row at 1280 | C3 | r5 | – | – | open (C3) |
| RU-boss / RU-rival overlays | `Hud` boss-warning, rival-caption | in run | M / – | c | – | C3 | P04 | – | – | open (C3) |

#### Fracture Tactics

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| TA-title | `TacticsTitle.tsx` | portal / Quick Play | F M U / mkp | std | Strong; keep | – | c | – | – | kept, re-review C4 |
| TA-options | `Options.tsx` | title / camp | F / mkp | c | – | C4 | s6 | – | – | open (C4) |
| TA-practice | `Practice.tsx` | title | F / mkp | c | Practice is not campaign coverage | C4 | s6 | – | – | open (C4) |
| TA-story | `Story.tsx` | new game / chapter | F / mkp | std | Chapter card, lines, skip | C4 | P04 | – | – | open (C4) |
| TA-world | `WorldScreen.tsx` | campaign | F M / mkp | std | Area, objective, prompt, toast legibility | C4 | p4:m3-flows11 | – | p4:m3-world | open (C4) |
| TA-worldmap | `WorldMap.tsx` | world | F M / mkp | std | – | C4 | P04 | – | – | open (C4) |
| TA-plate | `Plate.tsx` | encounter | F M / mkp | std | Strong boss plate; keep | – | p4:m3-flows11 | – | – | kept, re-review C4 |
| TA-party | `PartySelect.tsx` | plate Choose party | F M / mkp | std | Good columns; form tiles to check at compact | C4 | p4:m3-flows11 | – | – | open (C4) |
| TA-battle | `BattleHud.tsx`, `BattleFx.tsx`, `Coach.tsx` | battle | F M X / mkp | std | Command bar, queue, link, target preview; boss body coverage | C4 | p4:m3-flows11 | – | p4:m3-bosses3 | open (C4) |
| TA-rewards | `Rewards.tsx` | victory | F M / mkp | std | Strong gold frame; keep | – | p4:m3-flows11 | – | – | kept, re-review C4 |
| TA-defeat | `TacticsRoot` defeat/retry | defeat | X / mkp | c | Not seen since P04 | C4 | P04 | – | – | open (C4) |
| TA-camp / party / quests / codex / archive / options / teach | `CampMenu.tsx`, `Camp.tsx`, `Roster.tsx`, `Quests.tsx`, `Codex.tsx`, `Archive.tsx` | camp | F M / mkp | std | Inventory language, costs, confirmations, empty states | C4 | P04 | – | – | open (C4) |

#### Fracture Legends

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| LG-home | `Home.tsx` | portal | F M U / mkp | std | Reviewed P05 M6 | – | c | – | – | kept, re-review C5 |
| LG-panels | `LegendsRoot` panels: duel, champions, rules, options; `Panels.tsx` profile | home | F / mkp | std | Champions card copy dense | C5 | s6 | – | – | open (C5) |
| LG-library | `Library.tsx` (cards, decks, milestones, filters, search) | home | F M / mkp | std | Card rules text tiny in the grid | C5 | s6 | – | – | open (C5) |
| LG-deck | `Library.tsx` deck edit, `DeckChooser.tsx` | library / duel | F M / mkp | std | Legality errors, accidental edits | C5 | – | – | – | open (C5) |
| LG-lab | `Lab.tsx` | home | F / mkp | c | – | C5 | – | – | – | open (C5) |
| LG-academy | `Academy.tsx` | home | F / mkp | c | Lesson summary, mistakes, rewards | C5 | P04 | – | – | open (C5) |
| LG-adventure | `Adventure.tsx`, `AdventureHud.tsx` | home | F M / mkp | std | Story, path, card pick, boss panel, result | C5 | P04 | – | – | open (C5) |
| LG-mulligan | `DuelScreen.tsx` | duel start | F / mkp | std | – | C5 | p4:m4-online3 | – | – | open (C5) |
| LG-duel | `DuelScreen.tsx`, `Coach.tsx` | duel | F M X / mkp | std | Priority/pass/response window; hand rules legibility; coach clear (P04 checked) | C5 | p4:m4-hud4 | – | p4:m4-actors3 | open (C5) |
| LG-reactive | `DuelScreen.tsx` stack | answer window | X / mkp | c | P04 reactive answers; protect | C5 | P04 | – | p4:m4-reactive3 | open (C5) |
| LG-result | `DuelScreen.tsx` / `AdventureHud` result | duel end | F / mkp | std | Plain box | C5 | p4:m4-online3 | – | – | open (C5) |
| LG-online | `Online.tsx`, `OnlineHud.tsx` | home | F / two browsers | std | Clock, strikes, dropped, rematch; privacy | C5 | p4:m4-online3 | – | p4:m4-online3 | open (C5) |
| LG-cardfit | `Card.tsx` across hand/board/collection/inspector | catalog | U / – | std | P04 checked 325 cards x 4 sizes; new layouts need a full catalog audit | C5 | p4:m4-cards8 | – | – | open (C5) |

#### Fracture Convergence

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| CV-menu | `ConvergenceRoot.tsx` | portal | F M U / mkp | std | Fixed D17 | – | c | – | – | kept, re-review C6 |
| CV-setup | `Setup.tsx` | menu | F / mkp | std | Reviewed M6 | C6 | s6 | – | – | open (C6) |
| CV-academy | `Academy.tsx` | menu | F / mkp | c | – | C6 | – | – | – | open (C6) |
| CV-practice | `Practice.tsx` | menu | F / mkp | std | Palette, traits, fixtures | C6 | p4:m5-replay3 | – | – | open (C6) |
| CV-compendium | `Compendium.tsx` | menu | F / mkp | std | Fixed M6 | – | s6 | – | – | kept, re-review C6 |
| CV-records | `Records.tsx` | menu | F M / mkp | std | Empty state bare | C6 | s6 | – | – | open (C6) |
| CV-options | `Options.tsx` | menu | F / mkp | c | – | C6 | – | – | – | open (C6) |
| CV-trial | `Trial.tsx` | menu | M / mkp | c | – | C6 | – | – | – | open (C6) |
| CV-prep | `MatchScreen.tsx`, `Shop`, `Traits`, `Items`, `Inspector`, `Forms`, `Standings` | tournament | F / mkp | std | Economy/board/bench/traits/items visible; preview vs committed | C6 | convergence/b60 | – | – | open (C6) |
| CV-choice | `Choice.tsx` | prep | F / mkp | c | – | C6 | – | – | – | open (C6) |
| CV-combat / CV-replay / CV-report | `MatchScreen`, `Stage`, `Report.tsx` | round | F / mkp | std | Deterministic replay protected | C6 | p4:m5-replay3 | – | p4:m5-roster3 | open (C6) |
| CV-out / CV-over | `MatchScreen` out, `EndScreen.tsx` | elimination / end | F / mkp | std | Online end/receipt/rematch not reached (open test) | C6 | – | – | – | open (C6) |
| CV-online | `Online.tsx` | menu | F / two browsers | std | Lobby fits; tournament end open | C6 | convergence/b60 | – | – | open (C6) |
| CV-lore / CV-milestone / CV-leave | `Lore.tsx`, toast, leave confirm | various | F / mkp | c | – | C6 | – | – | – | open (C6) |

#### Fracture Beasts

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| BS-home | `Home.tsx` | portal | F M U / mkp | std | Back button fixed M6 | – | c | – | – | kept, re-review C7 |
| BS-new | `BeastsRoot` new, `Misc.tsx` dialogue | Begin journey | F / mkp | std | Starter/mentor presentation | C7 | P04 | – | – | open (C7) |
| BS-world | `World.tsx` | journey | F M / mkp | std | Small prompts on the painted map; route vs locked | C7 | p4:m6-flows7 | – | – | open (C7) |
| BS-battle | `Battle.tsx` | encounter | F M X / mkp | std | Legibility of HP/status/move/target | C7 | p4:m6-flows7 | – | p4:m6-guard2 | open (C7) |
| BS-bind | `Battle.tsx` bind menu | battle | F / mkp | std | Blurs the whole battle behind it | C7 | p4:m6-flows7 | – | p4:m6-final | open (C7) |
| BS-evolve | `Misc.tsx` evo ask/charge/reveal | party / battle | F X / mkp | std | Plain cream prompt | C7 | p4:m6-flows7 | – | p4:m6-final | open (C7) |
| BS-echo | trial reveal/result | echo trial | M X / mkp | std | – | C7 | p4:m6-flows7 | – | p4:m6-final | open (C7) |
| BS-party / BS-storage | `Party.tsx` | HUD Party | F M / mkp | std | Live preview, reorder, storage | C7 | P04 | – | – | open (C7) |
| BS-journal / BS-records / BS-atlas / BS-credits | `Journal.tsx`, `Home.tsx` | HUD / home | F M / mkp | std | – | C7 | s6 | – | – | open (C7) |
| BS-duel | `Duel.tsx` | home | F / two browsers | std | Selection, relink, replace, result | C7 | p4:m6-online8 | – | – | open (C7) |

#### Fracture Arena

| Screen ID | Source | Entry | Profile / input | VP | Observed defect or preserved reason | Change | Before | After | Clip | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| AR-home | `Home.tsx` | portal | F M U / mkp | std | Reviewed M6 | – | c | – | – | kept, re-review C8 |
| AR-setup | `Home.tsx` setup | Quick / setup | F / mkp | std | – | C8 | s6 | – | – | open (C8) |
| AR-heroes | `Screens.tsx` | home | F M / mkp | std | Strong portrait; keep | – | s6 | – | – | kept, re-review C8 |
| AR-records / AR-cosmetics / AR-options | `Screens.tsx` | home | F M / mkp | std | Records fixed M6 | C8 | s6 | – | – | open (C8) |
| AR-train | `TrainScreen.tsx` | home | F / mkp | c | Drill progress/retry/exit truthfulness | C8 | p4:m7-flows4 | – | p4:m7-flows4 | open (C8) |
| AR-match | `MatchScreen.tsx` | match | F M / mkp | std | Broadcast HUD; pale pitch readability | C8 | p4:m7-goals1 | – | p4:m7-goals1 | open (C8) |
| AR-goal / AR-replay | `MatchScreen.tsx` | goal | F / mkp | std | Banner covers the pitch centre during replay | C8 | p4:m7-goals1 | – | – | open (C8) |
| AR-coop | `MatchScreen.tsx` | local co-op | F / two inputs | std | Player cards bottom | C8 | p4:m7-flows4 | – | – | open (C8) |
| AR-end | `ArenaRoot` end | full time | F / mkp | std | Flat dashboard, no stadium identity | C8 | p4:m7-flows4 | – | – | open (C8) |
| AR-cup | `CupScreen.tsx` | home | F M / mkp | std | Flat table | C8 | p4:m7-flows4 | – | – | open (C8) |
| AR-online | `OnlineScreen.tsx` | home | F / two browsers | std | Rooms, dropped socket, result | C8 | p4:m7-online3 | – | p4:m7-online3 | open (C8) |

### C0.7 Convergence SHORT TOURNAMENT — reproduction status

Logs: `test-results/p05-closeout/c0/tourney/`. Same machine, real GPU (ANGLE D3D11), local game server on 2567, dev server on 5191, spec unchanged, run alone (`-g "SHORT TOURNAMENT" --workers=1`).

| Build | Result | Where it stops |
|---|---|---|
| `ba9e6d1` (P04 closeout, before any P05 change), separate worktree | **fails**, 8.4 min | Both humans reach round 5 and stop as scripted (`['stopped','stopped']` passes); `cv-over` is not visible on either client within 400 s |
| `6d3f3d2` (current) | **fails**, 8.6 min | Identical: both stop at round 5, `cv-over` not visible on either client within 400 s |

**Finding:** reproduced identically on both builds, so the failure predates Phase 05; it is not caused by P05's Convergence CSS/copy changes. The last recorded green run is B60 (`8db9140`); between B60 and `ba9e6d1`, B64/B64.2 registered the full hero roster into Convergence. Server rule read from `src/server/convergence/game.ts` and `net/protocol.ts`: an idle human gets a strike per unready prep, a bot takes the seat after `afkStrikes: 2`, and with no live human left prep shortens to 4 s and results to 0.6 s, so the table should end well inside 400 s. The online client switches to the end screen from the server's `over` message regardless of the eliminated overlay (`MatchScreen.finishOnline`). Root cause is C6 work: instrument phase/round/seat control/deadlines on the server and both clients, and bisect `8db9140..ba9e6d1` with the baseline worktree.

## C1 — seven Nexus spaces (2026-12-16)

Every space keeps its plate and gets authored layers (`src/nexus/layers.ts`, data only) that the city renderer sorts and draws (`src/nexus/render/layers.ts`). Layer classes: `back` (after the plate), `ground` (floor decals), `sort` (depth-sorted with actors), `front` (foreground occluders that fade to 35 % while the avatar or its target is behind them) and `glow` (additive light). Motions are deterministic functions of time with a per-layer seed (three incommensurate sines), so nothing in a scene moves in sync. Reduced effects freeze every motion at its rest pose (`calm: 'still'`) or drop purely decorative light (`calm: 'hide'`). Moments boost only the layers tied to them (`moment`, `boost`).

New art: 19 ImageGen originals (flat magenta key for props, black for light, a new `luma` key for light elements that must read on bright floors), prompts and PROVENANCE beside them in `art/nexus/p05c/source/<space>/`. Runtime files are cut by `art/nexus/p05c/process.py`. Derived layers (lava cracks, plaza inlay, fountain and waterfall highlights, Legends card faces, Convergence holograms) come from existing art via `art/nexus/p05c/derive.py`. Both scripts write `public/art/nexus/p05c/manifest.json` (size, key, crop or world box, source). One rejected original is kept (`beasts-fern-try1.png`: magenta bled into the upper fronds).

| Space | Signature mechanism | Secondary motion and layers |
|---|---|---|
| Plaza | Two rune rings turning in opposite directions on the compass (luma key, clipped off the raised dais); the compass moment speeds them up and lights the six gate paths | Floor-inlay glow, fountain water streaks and pool glints taken from the plate, lightfall column, planter occluders, hanging banners |
| Combat Sanctum | Gravity anchor: five crescent blades orbiting on a tilted ellipse, depth-sorted so they pass behind and in front of the pedestal; the gravity moment spins them faster | Three lava-crack bands pulsing on their own rhythms, brazier flames, rift-altar energy, weapon-rack occluder |
| Expedition Gate | Route map: the routes trace island to island across the board's parchment in gold when studied (clipped to the map) | Lamp post with the lantern on a pivot (its light swings with it), eight lantern blooms, campfire flame, glow and smoke, valley mist, crates occluder |
| Dueling Observatory | Orrery: two rings around the globe, each split so its far half passes behind the globe | Card projection uses the real Legends card back and Kai, Sora and Vex champion art, rising, fanning and turning face up (fixes N12); lamp blooms, sky-orrery sun pulse, book-stack occluder |
| Council Chamber | Holotable cycles three holograms built from real Convergence badges; the moment sweeps the board and lifts a light column | Two rim rings turning in opposite directions, sky-table ring, crystal blooms, pylon occluder |
| Celestial Sanctuary | (C2: earned visitors alive on their perches) | Waterfall streaks scrolling down the painted falls, pond glints, lantern blooms, petals falling only from the two blossom canopies, fern occluders swaying |
| Grand Stadium | Practice-rally ring with a glowing core; the rally moment boosts it | Hanging scoreboard that shows only the district's real save status (the launch panel's label and detail, e.g. "Not started / Fresh save"), floodlight blooms and beams from the real floodlights, crowd glints in the stands, barrier occluders, flag and banner cloth |

Kept painted (by judgement): tactics awnings (a diagonal awning animated by strips reads as cloth sliding sideways), plaza sky isles (no clean cut-outs).

Defects: N01 (burst colour), N02 (enter ownership), N08 (no-op flags ambient removed; arena gets glints), N09 (vignette cached), N10 (prompt clamped; checked at 640x360 and 2560x1080), N12 (card art) fixed. N03 to N07 and N11 (motion, patrol, creatures, hosts, companions) are C2. Rush district status now counts a form only when the save says `true`, like the Rush loader (a malformed string no longer lights a shrine).

Collision: the lamp post, campfire, orrery, battle table and rally ring now block like the anchor and altar. The Legends card spot moved to (330, 640) and the rally spot to (436, 700) so both stay outside the props; the unit test still proves every anchor, spot, host and portal walkable and reachable.

Checks: `src/tests/nexus` 30 tests, including every layer and moment image shipped, unique ids, paired ring halves and the strict Rush status; full unit suite 2359 passed, 12 skipped; typecheck clean. Browser evidence:
- `p05c-dev-districts`: entry, moment and reduced effects for all seven spaces;
- `p05c-dev-film`: seven normal-speed walk-throughs driven by keyboard (walk to the signature piece, press E, walk to the portal, walk out; every leg reached its goal, with no page errors);
- nearest-target prompt on screen in every space at 640x360 and 2560x1080.


## C2 — avatar, companions, residents, dialogue, Bond Sanctuary (2026-12-16)

**Walk clips (new art from the existing rigs).** No hero had a walk. `art/characters/_shared/walk.py` derives a city Walk from each pose table's own Run in the same Blender pipeline, so costume, hair, sash, direction and form style carry over. The walk:
- damps toward the run cycle's mean pose, not the combat stance;
- keeps 90 % of the stride and 30 % of the foot lift, with feet planted most of the cycle;
- uses 8 frames at 9 fps, with the same contact events as Run.

Profile views (feet travel more across the screen than up it) also swing the arms loose from the shoulder (forearm bend at 20 % of the run's). Front and back views keep the run's carried fists, because relaxing them there splayed the hands sideways (rejected after review, rebuilt).

The hook is three lines in each of the 8 pose-table files. `art/characters/_shared/run_walk.sh <hero>` rebuilds a hero's forms and directions and merges **only** Walk into `public/art/<hero>[-fN]/<dir>/` (`merge_clips.py` now accepts `+Walk` to append a clip the public set lacks). No other shipped sheet, manifest entry or anchor file is replaced. Strips: `test-results/p05-closeout/c2/*-walk.png`. Astra uses a separate pose-sheet pipeline and has no rig Walk; the city steps her Run at the walking stride (documented gap).

**Locomotion** (`src/nexus/world/locomotion.ts`, 11 unit tests). States are idle, start, walk, run (Shift), settle, turn and greet, each on its own clock.
- The step cycle advances with distance walked (Walk stride 200, Run 236 world units), so feet do not slide at any speed.
- Stopping settles on a contact frame.
- Greet plays the form's Victory clip once from rest and never interrupts walking.
- A hero set without Walk steps with Run at the walking stride.
- Speeds: walk 190, sprint 400.
- The contact shadow narrows when a foot is planted.

The resident patrol hero uses the same machine (it stops, settles and turns at waypoints and when greeted).

**Hosts** are single painted stills, posed as a two-piece puppet split at the neck (`HOST_NECK`; the seam does not show at game scale). Each host:
- breathes and shifts weight at rest;
- bows its head when the player steps up;
- leans and looks toward the avatar while near;
- nods in speech rhythm while its conversation is open;
- returns to rest when the conversation closes.

The prompt hides while any overlay holds the avatar (it used to stay over the dialogue).

**Companion** motion is per species (`famMotion`):
- the dragon bobs on a wingbeat and banks into turns;
- the fox trots, two hops per 90 units walked, with no hover bob;
- the phoenix glides slowly and trails embers while moving;
- the guardian floats heavily with little tilt.

The hover shadow shrinks with height. Long-distance catch-up now shows a fading wisp where the companion was and a bloom where it lands, instead of a bare jump.

**Sanctuary visitors** are posed by the P04 creature rig. `posedInto` is exported from `src/beasts/rig/RigCreature.tsx` and shares the battle's WebGL2 context. It loads as its own chunk, only when there is a visitor to pose and effects are not reduced. This is a neutral renderer, not the Beasts engine. Each visitor:
- idles with tail, wing and head motion and sniffs the air every few seconds;
- notices the avatar arriving (one hop) and leans toward it;
- plays a flourish when greeted.

The still picture remains the fallback. One slot sat behind the Bond shrine and moved.

**Dialogue:** Back (button, Left arrow or Backspace), a line-progress indicator, Skip until the last line, typed text hidden from assistive technology with the full line in a polite live region.

**Bond Sanctuary:** the fusion preview now says it is a temporary battle look, not a growth stage. A fresh profile shows Stage II and III as Locked (asserted), and `?unlock=all` previews are labelled "Preview · not yet earned".

**Lifecycle:** travel requests while one is under way are ignored. Overlapping runtime loads resolve to the newest only. A missing district layer and a missing visitor picture degrade cleanly. Leaving the city during a load leaves no hook, callback or error, and re-entry is clean (`p05c-dev-residents`, lifecycle test).

## C5 — Legends: exhaustive card fit (2026-12-16)

`e2e/p05c-dev-legends-fit.spec.ts` measures every `.lg-card` with the P04 rules (rules clipped, name overflow or more than two visible lines, type line wrapping, text outside the frame window, text under an attack/health gem, text over the frame art's opaque alpha, missing art/frame) plus three new ones: rules below 10 px at inspector size, a card off screen in the hand or inspector, and the full-rule views (library inspector, duel inspector) never allowed to end in an ellipsis.

- **Catalog:** all 325 definitions (collectible, champion forms, Overdrive, familiars, encounter and adventure cards) as the real `CardFace` at 96, 110, 128, 150, 180, 208, 260 and 320 px. Allowed and counted: 120 sigil-only type lines and 6 ellipses, all at thumbnail sizes below 208 px.
- **Live screens at 1280x720 and 640x360:** every library page (144 cards), the library inspector on the eight longest library cards, all five champions pages (26 cards), the mulligan, a duel hand dealt the eight longest cards, and every one of those through the duel inspector.

Found and fixed:
- **12 long cards printed their rules at 9.7 px at inspector size.** The fitter shrank type to 85 % before trying a shorter art window. `fitCard` now walks one ordered list: the rules stay at 92 % or more while the art window can make room, and 85 % comes only as a last resort. All 325 cards are now at 10.5 px or more at 208 px.
- **At 640 the library inspector showed no rules at all.** Its card is 93 px wide, so the rules were hidden, and the panel printed only the keyword notes. Below 760 px the inspector now prints the full rules beside the card (`lg-rules-full`), and the audit asserts that one of the two always carries every word.
- **Astra's champion type line touched the frame base on the Champions page.** The art window there is 64 % (was 68 %).
- **"Astral Dominion Astra" took three lines on a 58 px hand thumbnail.** Hand names keep two lines; the inspector shows the whole name.

The fanned hand is measured flat (transforms off while measuring, then restored), because rotated glyph boxes otherwise read as extra lines. Final run `c5-f`: three tests green, no page errors.

## C3 — Rush: couch and online co-op HUD (2026-12-16)

`e2e/p05c-dev-rush-coop.spec.ts` plays couch co-op (Kai + Sora) at 1280x720, 960x540, 854x480 and 640x360 through mode pick, setup, live HUD after both players move, a level-up, pause and the run's end. It also runs online co-op on the local server (`ws://127.0.0.1:2567`) with two browsers at different sizes (A 1280 Kai, B 640 Vex), from room creation to both HUDs. It measures every HUD element inside the viewport, the partner panel against the minimap, and the results header's score and title against the close button. The run ends by the game's own rule: both slots are marked downed, so `CoopSystem` sets the defeat phase. Earlier passes set health only, which leaves heroes lying at 0 HP with the run still going.

Found and fixed:
- **At 854x480 the results close button covered the score.** The close button keeps a 28 px floor while the score's reserved room scaled down with `--u` (23 px at 854). `.rx-head` now reserves `--rx-xroom`, which is the button's real width minus the panel padding plus a 14 px gap, for the score.
- **At 640 and below, the title column ran under the close button.** Short titles cleared it by luck, but "THE SEAM IS WHOLE" or "CHAPTER COMPLETE" would not. `.rx-titles` reserves the same room below 760 px.

Checked, no change: both partner panels are on screen and clear of the minimap at all four couch sizes and both online sizes; no HUD element is off screen; level-up and pause are whole at 640; no page errors. At 1280x720 the results Build row sits below the scroll fold with the existing "more" fade, as in solo runs. Final run `c3-f`: 5/5 green.

## C6 — Convergence SHORT TOURNAMENT: root cause and fix (2026-12-16)

**Instrumentation.** A server-only reproduction drove `OnlineGame` with an injected clock: two humans stop after round 5, as in the spec. Seeds 1–5 reached `over` at 187–219 simulated seconds with both seats handed to bots, so the server lifecycle is correct. A two-browser probe (`e2e/p05c-dev-cv-probe.spec.ts`) logs every WebSocket message on both clients plus phase and round every 10 s. Its first run (`c6-probe1`) gave this sequence:
- both humans stop at round 5;
- bots take over by round 8;
- A is eliminated around round 16 and B around round 21;
- the server sends `result` and then `over` (rev 167, round 23) about 190 s after the stop, and both clients receive both.

Both clients then threw `TypeError: Cannot read properties of undefined (reading 'id')` in `EndScreen`. The mode's error boundary replaced the screen, so `cv-over` never appeared and the spec waited out its 400 s.

**Root cause (client).** The server sends `result` and `over` back to back. `result` already carries a view whose phase is `over` but has no placements. React renders that frame, and before its effect runs, the client processes `over`. `ConvergenceNet` is a live object, so the effect saw `net.over` set and called `finishOnline`. But its `t` was still the replica built from the `result` frame, with phase `over` and `placements: []`. `standings(t)` therefore returned no rows, and `EndScreen` read `me.id` from an undefined seat-0 row. A diagnostic run (`c6-probe2`) logged `rows: []` with the correct placements already on the live tournament, which confirms it.

**Fix.** `MatchScreen` finishes an online match only on a frame whose placements cover every seat. The stale frame is skipped without marking the `over` revision as handled, and the next render, which carries the placements, finishes it (`src/convergence/ui/MatchScreen.tsx`). Nothing changed on the server, in the clocks, the protocol, the receipt or the assertions.

**Proof.** The original `e2e/convergence-b60.spec.ts -g "SHORT TOURNAMENT"` passes unchanged, in 5.7 min (`test-results/p05-closeout/c6-b60/`), with end screen, receipt, unranked note and rematch. Convergence and Legends unit suites: 542 passed, 9 skipped. Bisecting `8db9140..ba9e6d1` was not needed once the probe pinned it. The race depends on message timing, which explains why B60's original green run did not hit it. B60's earlier evidence was copied to `test-results/convergence/b60-before-p05c-c6/` before the rerun.
