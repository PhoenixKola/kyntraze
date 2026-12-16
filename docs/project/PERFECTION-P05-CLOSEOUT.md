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

The hook is three lines in each of the 8 pose-table files. `art/characters/_shared/run_walk.sh <hero>` rebuilds a hero's forms and directions and merges **only** Walk into `public/art/<hero>[-fN]/<dir>/` (`merge_clips.py` now accepts `+Walk` to append a clip the public set lacks). No other shipped sheet, manifest entry or anchor file is replaced. Strips: `test-results/p05-closeout/c2/*-walk.png`. **Astra** has no Blender rig; her clips are composed from ImageGen key-pose sheets. Her pipeline gains an eighth sheet, a calm upright stroll (`make_poses.py <form> <view> 8`), generated for all three forms in south, east and north. The sheets are cut by `extract_poses.py` and composed by `build_sheets.py` into a temp root (`ASTRA_OUT_ROOT`), and only Walk is merged into the twelve public sets (8 frames, 9 fps, same contact events as Run). A script check confirms that every other manifest entry and every existing frame anchor is unchanged. All 16 hero appearances (Kai 4, Ren 3, Sora 3, Vex 3, Astra 3) now walk with authored Walk art in all four facings.

**Rebuild regression caught and fixed.** The owner spotted elbow gaps on Ren south after the first Walk frame. Running each hero's full `build_all.sh` re-cut the south forearm parts with `ren_fit.py` / `vex_fit.py`, which silently reverts the P04 forearm caps (`bb6d921`). Separately, `rig_dirs/build_dir.py` regenerates `config.json` without the P04 `waist_fill` part. The fix rendered Walk only from the committed parts and config, without the fit and config steps: Ren and Vex south were re-rendered with HEAD's forearm parts, and all 18 Ren/Vex directional sets (base, Form I, Form II × east, north, west) were re-rendered with HEAD's `config.json`. Every Walk strip was then re-inspected at zoom: solid gauntlets, continuous waist, head and boots matching Idle. The 484 incidental rebuild outputs under `art/characters` (other sheets, manifests, rig data, `.blend` files) were stashed, not committed (`git stash list`: "p05c-c2 rebuild side effects…"). Only the 52 new `*_walk.png` sheets, the hook scripts and the public Walk files are committed, and each of the 52 public manifests differs from HEAD only by the added Walk clip (checked by script).

**Known issue (pre-existing):** on Vex south the dagger tip is clipped at the left frame edge on a few Walk frames, exactly as on the shipped Run sheet; the frame box is P04's, unchanged here.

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

**Visual pass — the duel result face-off** (`DuelScreen.tsx`, `legends.css`). The result card used to be a title, three numbers and buttons. It now shows the two champions that actually reached the board, flanking the verdict: the winner's card lifts in gold light, the loser's tilts grey with crack lines, and a draw leaves both level. A side whose champion never came out keeps an empty column so the verdict stays centred. On screens 560 px tall or less the cards step aside and the card is as before. Captured by a real duel driven through the shipped AI and the QA hook until both champions were on board, then conceded (`e2e/p05c-dev-legends-result.spec.ts`, run `c5-result5`, 1280 and 960). Legends unit tests: 385 passed, 8 skipped.

The fanned hand is measured flat (transforms off while measuring, then restored), because rotated glyph boxes otherwise read as extra lines. Final run `c5-f`: three tests green, no page errors.

## C3 — Rush: couch and online co-op HUD (2026-12-16)

`e2e/p05c-dev-rush-coop.spec.ts` plays couch co-op (Kai + Sora) at 1280x720, 960x540, 854x480 and 640x360 through mode pick, setup, live HUD after both players move, a level-up, pause and the run's end. It also runs online co-op on the local server (`ws://127.0.0.1:2567`) with two browsers at different sizes (A 1280 Kai, B 640 Vex), from room creation to both HUDs. It measures every HUD element inside the viewport, the partner panel against the minimap, and the results header's score and title against the close button. The run ends by the game's own rule: both slots are marked downed, so `CoopSystem` sets the defeat phase. Earlier passes set health only, which leaves heroes lying at 0 HP with the run still going.

Found and fixed:
- **At 854x480 the results close button covered the score.** The close button keeps a 28 px floor while the score's reserved room scaled down with `--u` (23 px at 854). `.rx-head` now reserves `--rx-xroom`, which is the button's real width minus the panel padding plus a 14 px gap, for the score.
- **At 640 and below, the title column ran under the close button.** Short titles cleared it by luck, but "THE SEAM IS WHOLE" or "CHAPTER COMPLETE" would not. `.rx-titles` reserves the same room below 760 px.

**Visual pass.**
- **Results stage** (`ResultsScreen.tsx`, `b35.css`). Where there is room (900x520 and up), the results become a ledger on the right and a lit stage on the left. The stage shows the hero's real sprite on a plinth: the victory pose for the form reached, in gold light, or the idle stance in cold light after a loss. A co-op partner stands beside them. The title stays on one line, all three actions share one row, and below 900x520 the ledger is full width as before (`c3-stage5`, 5/5; `b23-victory` passes).
- **P2 card** (`b35.css`). The second player's card is a slim twin of the first's. Keys are corner badges inside each slot (they used to be a row that overlapped the icons and the ENTER label spilled over), cooldown digits fit the small slot, per-slot tags stay with P1's full bar, and the frame is lighter over the arena (`c3-p2a`, couch at four sizes, 4/4).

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

**Visual pass — records empty states** (`Records.tsx`, `convergence-b66.css`). A fresh Hall of Conductors showed one small box above an empty panel. Overview now shows an unlit trophy dais: the first three milestones (Into the Final Four, Convergence Reached, First Conduction) on stepped plinths as dark badges, the winner's breathing faintly, and zeroed stat plates below. History shows a fading ghost ledger above "No matches recorded". Both fill the panel. On short screens the dais drops its captions and the ledger keeps two rows so the message stays in view. Checked at 1280, 854 and 640 with no spill and no sideways scroll (`e2e/p05c-dev-cv-records.spec.ts`, `c6-rec4`, 3/3); `convergence-b59` records test passes. The tournament end screen (B59 design) was reviewed and kept: it already carries placements, the build, fights and records. Note: rerunning the legacy B59 test rewrote seven of its own stills in `test-results/convergence/b59/` (home, setup, academy, records tabs); those files were already reruns from 2026-12-13, not the original B59 captures.

## C4 — Tactics: journey (2026-12-16)

The P04 Tactics flows were rerun unchanged on the current build (`test-results/p04-p05c-c4/`, 3/3 green, 14.1 min). The fresh profile goes through camp, shop (buy, gear, sell), rest, quests, party, a battle won and one lost, retry and continue. The mature save goes through two campaign fights (`aether_mixed`, `castellan`) won with links, transforms and Overdrive, Astra joining, and the Aetherfall Citadel world. Inspected at 1280: objective, party rail, prompt and banner placement on the world; tab bar, currency strip, rest bars and supply cards in camp; victory and defeat panels. No overflow, clipping or overlap was found.

**Visual pass — camp supplies** (`Camp.tsx`, `b52.css`). Supplies were three small cards filling three quarters of one row above an empty floor. They are now an apothecary shelf across the whole counter: each flask large and lit in its own colour (green draught, blue vial, ember), with its stock meter and a full-width price tab, and a gentle float that stops under reduced motion. The fresh flow was rerun with it and passed (`p04-p05c-c4-shelf`, 2.1 min, buy/gear/sell asserted). The Rush results-header fix (C3) does not touch Tactics, which has its own result panel.

## C7 — Beasts (2026-12-16)

The P04 Beasts flows and online spec were rerun unchanged (`test-results/p04-p05c-c7/`). Five of six passed in the first run. The sixth, the fresh journey, failed once while Blender renders and a second browser run were loading the machine: during repeated bind attempts the starter fainted ("You blacked out") before a bind resolved. Alone it passed in 58.8 s (`p04-p05c-c7b`). The only Beasts change this phase is an added export (`posedInto`) in `src/beasts/rig/RigCreature.tsx` for the Nexus visitors, and battle code is untouched, so this is a timing-sensitive branch of the test flow, not a regression. Inspected: the wild battle at 1280, 854 and 640 (reduced motion), the binding menu, the evolution prompt and result, and the world and sanctuary. Layouts match the approved P04 design; the 854 battle frame was captured mid-iris, which is a capture-timing artefact.

**Visual pass — binding and evolution** (`Battle.tsx`, `Misc.tsx`, `beasts.css`). The binding sheet docks over your own side instead of blurring the whole battle, so the wild creature, its health and state stay in view, and each seal's real chance reads as a ring gauge. The evolution question becomes a ceremony card in the new form's affinity colour, with your creature beside the unlit silhouette of what it becomes; on short screens the pair is hidden so the creature stays whole (`c7-vis`, `c7-vis2`).

## C8 — Arena (2026-12-16)

The P04 Arena flows (drill, couch co-op, pause, overtime, draw, rematch, Cup shootout) and the two-browser private room were rerun (`test-results/p04-p05c-c8/`, `p04-p05c-c8b/`). Under the same load the Cup step timed out waiting for overtime, because the match clock runs in real time. Rerun with the machine idle, the flows passed in 2.0 min (3.9 min under load), and the online room passed in the first run. Captures were inspected at 1280; no overflow or overlap was found.

**Visual pass.**
- **Broadcast end screen** (`Home.tsx` EndScreen, `arena-screens.css`). The stadium painting now shows behind the verdict; a later rule had collapsed its backdrop to zero height, a pre-existing bug. The score sits on a lit plate between cyan and pink team slabs, with your side edged in gold. The real top performer gets a player-of-the-match bar in the stats card's empty corner, and the empty goals line no longer wraps word by word (`p04-p05c-c8-vis`, `-vis2`).
- **Replay lower third** (`arena-polish.css`). During a goal replay, the full-width GOAL banner covered the pitch centre, exactly where the replayed play happens. While the match phase is `replay`, the banner now docks as a compact team-coloured lower third above the replay strip; the live GOAL moment keeps the full banner (`p04-p05c-c8-goal3`, `goals.webm`, 4 goals).
- **Own-goal text** (`MatchScreen.tsx`). The banner spells its word letter by letter and rendered the space as a no-break space, so an own goal read `OWN\u00a0GOAL`. Screen readers and the P04 goals spec's `/OWN GOAL/` check therefore missed it; the failure appeared only in a run that happened to include an own goal (`p04-p05c-c8-goal2`). The gap is now a real space held open with `white-space: pre`.

## C9 — cohesion, accessibility, performance and gates (2026-12-16)

### Executable checks (final tree)

| Check | Result |
|---|---|
| `npm run typecheck`, `typecheck:core` | clean |
| `npm run test:smoke` | 8 groups PASSED |
| `npm run characters:check` | 91 passed (reference 91) |
| Full `npx vitest run` | **2369 passed, 0 failed, 12 skipped** (197 files; P05 2357 + locomotion and token additions) |
| `npm run build` | built (chunk-size warning only, as before) |
| `scripts/p02-separation.ts` | 256 client files, no leaks, harness not in dist, fixture rooms refused, stale Rush refused, forged content hashes refused for Legends/Convergence/Beasts/Arena (`p05-closeout/c9-separation`) |
| P05 browser suite (`playwright.p05.config.ts`, dev, 15 files) | **117/117** in 24.0 min (`test-results/p05/p05c-c9-suite`) |
| Production lifecycle (`p05-prod-lifecycle`) | title requests only `index-*.js`; three same-document cycles through six games + city: 0 canvases, 0 sockets, listeners 190 flat, nodes 192-195, heap 10.2-10.5 MB flat (`test-results/p05/p05c-c9-prod`) |
| CSS isolation (`p01-css-leak`, `p01c-dev-css`, `css-ownership` unit) | pass (`test-results/p01/p05c-c9`) |
| Legacy specs guarding P05 gates | `nexus-b63` + `arenas` (all three Rush arena-picker tests) 22/22; `controller` (mocked pad) 5/5; `convergence-b60` SHORT TOURNAMENT pass; `b23-victory` pass; `convergence-b59` records pass |
| Closeout specs (`playwright.p05c.config.ts`, 9 files) | all green on their final runs: districts, film, residents (incl. every-hero Walk), rush-coop (couch 4 sizes + online), legends-fit, legends-result, cv-records, cv-probe |
| P04 deep flows rerun | Tactics fresh + mature 3/3; Legends online + reactive 2/2; Beasts flows + online (fresh journey passes alone; once timed out under Blender load); Arena flows + online 2/2 idle, goals 1/1 |

Server, network protocol 6, save IDs/formats, content hashes and `src/content/handAnchors.ts` are unchanged since `6d3f3d2` (`git diff 6d3f3d2 -- src/server src/*/net src/content/handAnchors.ts` empty apart from client-side handling in `MatchScreen.tsx`).

### Performance (production, RTX 3070 Ti, ANGLE D3D11, vsync off, medians of 3)

The first comparison against the archived P05 numbers (`p05/m8-perf`) looked slower across the board (title 237 → 305 ms, homes +30-220 ms). The P05 build `6d3f3d2` was therefore rebuilt in a scratch worktree and measured under the same conditions as the closeout build (`p04-closeout/perf/p05-base-now` vs `p05c-c9`, `compare-same-conditions.txt`). It measured 271 ms title and homes within ±100 ms of the closeout, so most of the gap was machine state, not code. Two modes still differed (Legends frame p95 3.1 → 4.3 ms; Arena long frames 6.5 → 12.2 per 1000). Each was then A/B tested with runs interleaved and only that mode's source reverted to P05:

| Interleaved A/B (3 + 3 runs) | P05 code | Closeout |
|---|---|---|
| Legends frame p95 | 3.0-3.5 ms | 3.1-3.3 ms |
| Legends frames in window | 18988-21387 | 20629-21650 |
| Arena frame p99 | 49-50 ms | 49.6-49.7 ms |
| Arena long frames | 96-140 | 95-128 |

There is no regression; the earlier differences were run-order drift. The title transfers 964 kB vs 954 kB (+10 kB in `index-*.js`, the city code) and still loads only the entry script. Heap and nodes after three cycles are unchanged in every mode (4.2-4.6 MB, 170/189 nodes). New art cost: 64 runtime Walk sheets (16 appearances x 4 facings: 52 Blender rig + 12 Astra) load only when the city needs that appearance; district layers load per space (C1). GPU memory is not certified from JS heap; other GPUs remain owner checks.

### Accessibility and responsive

The P05 a11y spec (inside the 117) re-ran the layout scan at 1280, 640, 125 % and 150 % zoom (no overflow, no cut text, 24 px targets), keyboard focus rings, reduced motion, touch and portrait notice. The closeout screens follow the same rules:
- Decorative art is `aria-hidden`: the Legends face-off cards, the Convergence dais badges and ghost ledger, the Rush stage sprites, and the Beasts silhouette.
- Every one of these keeps its text and actions in the DOM order.
- Reduced motion stops the new motions: face-off entrance, dais breath, ghost sheen, flask float, replay dock and ceremony.
- Compact layouts were measured at 640x360 (Rush, Convergence records, Legends fit) and 854x480 (Beasts, Rush).
- The city's nearest-target prompt stays on screen at 640x360 and 2560x1080 ultrawide (`c9-tours`).

### Films (normal speed, real input)

`test-results/p05-closeout/final/INDEX.md` is the curated playlist. The films include:
- seven district tours re-recorded on the final build, with the avatar walking on its new Walk art;
- avatar gait in every facing;
- every-hero Walk: Astra base and Form II, Vex Form I, Sora Form II, picked in the avatar picker;
- host dialogue;
- Rush couch co-op at 1280 and 640;
- the Tactics fresh journey with camp;
- a Legends duel through the opening hand into combat;
- Convergence records at 1280 and 640;
- Beasts bind and evolution at 1280 and 854;
- Arena goals and replay lower third, and Arena flows from end screen to Cup.

Frames were sampled from each film and inspected (`c9-films/samples/`).

## Gate matrix (original P05 wording; closeout evidence added)

| Gate | Before (`6d3f3d2`) | Closeout | Evidence |
|---|---|---|---|
| P05-01 census & direction | PARTIAL | **PASS** | C0 census (116 rows) and per-mode direction; every weak screen named in C0.4 got a visual pass or a reviewed preservation (Convergence end screen kept); before/after in C1-C8 runs |
| P05-02 primitives, tokens, isolation | PASS | **PASS** | CSS leak/scope suites, token and ownership unit tests |
| P05-03 input ownership & arena picker | PASS (pad hardware pending) | **PASS** (pad hardware: OWNER_VERIFICATION_PENDING) | `arenas` (three picker tests), `controller` 5/5, P05 select/overlay/a11y specs; dialogue Back/Next/Skip and closeout modals keep focus order |
| P05-04 title & utilities | PASS | **PASS** | `p05-dev-title`, `-launch`, `-backlabels` within 117/117; fast start untouched |
| P05-05 seven spaces | PARTIAL | **PASS** (subjective art approval pending) | C1: authored layers, 19 ImageGen originals, a moment per space, reduced effects; seven normal-speed tours (`c9-tours`) |
| P05-06 avatars, companions, residents | PARTIAL | **PASS** (subjective approval pending) | 16 appearances × 4 facings with authored Walk (C2, every-hero film), velocity-driven locomotion (11 unit tests), five companion families with species motion and grown sheets, hosts, resident patrol, Sanctuary visitors on the P04 rig, dialogue controls, Bond truthfulness, roster 5/8/12 (`p05-dev-roster`) |
| P05-07 travel & lifecycle | PASS | **PASS** | `nexus-b63` 22/22 incl. recovery, residents lifecycle test, production lifecycle flat |
| P05-08 Rush UI | PARTIAL | **PASS** | couch co-op at 4 sizes and online co-op in two browsers; results stage; P2 card; header fixes |
| P05-09 Tactics | PARTIAL | **PASS** | fresh + mature campaign journeys (camp, shop, rest, party, quests, battles won/lost, retry, world); camp supplies shelf |
| P05-10 Legends | PARTIAL | **PASS** | 325-card fit audit at 8 sizes + live screens; online and reactive-window specs; duel result face-off |
| P05-11 Convergence | PARTIAL | **PASS** | SHORT TOURNAMENT fixed at cause, original spec passes with end, receipt, rematch; records empty states; P04 replay/roster/online deep stills reused (screens unchanged) |
| P05-12 Beasts | PARTIAL | **PASS** | flows (world, binding, destination, evolution, echo, storage, journal), online duel; docked binding sheet and evolution ceremony |
| P05-13 Arena | PARTIAL | **PASS** | flows (drill, couch, pause, overtime, draw, rematch, Cup shootout), private room online, goals/replay truth; broadcast end screen, replay lower third, own-goal text |
| P05-14 responsive, a11y, perf, lifecycle | PASS (other GPUs pending) | **PASS** (other GPUs: OWNER_VERIFICATION_PENDING) | a11y spec, compact captures, same-conditions perf A/B with no regression, lifecycle |
| P05-15 tests, compatibility, evidence | PARTIAL | **PASS** | all required suites green, hashes/protocol/saves unchanged, old failure resolved, curated films; local commits only |

**15/15 implementation gates PASS.** Owner-only and still pending, not certified here:
- physical controllers on real hardware;
- other GPUs and drivers;
- audio perception;
- a real internet test (Render redeploy is Phase 07);
- installer and release;
- subjective artistic approval of every screen.

### Known issues and later work

- **Vex south Walk.** The dagger tip touches the left frame edge on a few frames, the same as the shipped Run (P04 frame box).
- **Beasts fresh-journey spec.** Its bind-retry branch can black out under heavy machine load (Blender). It passes on an idle machine.
- **Arena Cup overtime step.** Real-time, so it can time out under heavy load. It passes idle.
- **Phase 06.** D16 cold first-raster of the Rush hub art, atlases and compression, the broader animation asset pipeline, and Beasts cache/GPU lifetime.
- **Unwanted rebuild outputs.** The 484 incidental rebuild outputs from C2 are in `git stash` ("p05c-c2 rebuild side effects…"). They are not part of the closeout and can be dropped after review.
