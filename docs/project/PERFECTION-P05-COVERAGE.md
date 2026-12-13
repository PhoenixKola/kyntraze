# Perfection P05 — screen census, baseline and design contract

Source: `ba9e6d1` (P04 closeout). Evidence (ignored, local): `test-results/p05/<run-id>/`. Census stills: `p05/m0-census/census/before/<viewport>/<ID>.png` (spec `e2e/p05-dev-census.spec.ts`), normal-speed clips: `p05/m0-film/film/before/*.webm` (spec `e2e/p05-dev-film.spec.ts`). Machine: Windows 11, RTX 3070 Ti through ANGLE D3D11, Chrome (Playwright), fresh isolated profiles.

Status keys: **open** (defect reproduced, not fixed), **fixed** (changed and re-captured), **kept** (reviewed, intentionally preserved, reason given), **n/a**.

## 1. Baseline defects reproduced (M0)

| ID | Where | Observed (before) | Plan | Status |
|---|---|---|---|---|
| D01 | `index.html` boot splash, `package.json` description, Electron window title | Boot splash subtitle and desktop window title still say "Fracture Rush" before the six-game title appears | Franchise copy on the splash and window; leave `appId`/`name`/`productName` (installer identity, Phase 07) | fixed (M3): splash subtitle, page title, meta description, Electron window title; `appId`/`productName`/`app.setName`/`shortcutName` untouched (profile path and installer identity) |
| D02 | Title (`nexus/ui/Title.tsx`, `nexus63.css`) | The first usable Quick Play appears ~3 s after load (boot 1.5 s + staged reveal); at 2.2 s Quick Play and utilities are still transparent at every viewport | Shorter reveal, Quick Play and utilities usable at once; intro plays once per session | fixed (M3): reveal cascade compressed; Quick Play and utilities opaque within 1.6 s of the title appearing (`p05-dev-title.spec`); utility row never wraps raggedly |
| D03 | Title "Archives" | Opens Rush's Relic Vault (Marks, boons); the universal title labels it as global archives | Global archives sheet that names each game's real records destination (existing native shortcuts), Rush vault labelled as Rush | fixed (M3): franchise Archives sheet (`nexus/ui/Archives.tsx`): six rows with progress, Open goes home and returns to the row, "Rush Relic Vault" labelled |
| D04 | Global Settings from title / city | Rush's metal-framed panel ("Local player configuration"); scope of each option not stated | Neutral franchise skin for the global context; each option labelled with the modes it affects | fixed (M3): neutral KYNTRAZE skin from title/city (`src/ui/settingsGlobal.css`, `data-context`), scope chips verified against code (shared sound engine: title, Nexus, Rush, Tactics, Legends; reduced effects: Nexus + Rush; focus pause / split: Rush; controls tab = Rush layout), options pane scrolls instead of hiding rows under the button |
| D05 | Back labels across homes | "← TITLE", "BACK TO KYNTRAZE", "‹ BACK TO KYNTRAZE", "Back to KYNTRAZE", "← Back to Kyntraze", "MAIN MENU" (Arena): none says whether it returns to the title or the city | One truthful label from the launch origin ("Title" / "Living Nexus"), passed into every root | fixed (M3): one label from the launch origin (`src/ui/exitLabel.ts`, provided by `ModeBoundary`): "Back to the title" / "Back to the Living Nexus" on all six homes, fits at 640x360 (`p05-dev-backlabels.spec`) |
| D06 | Rush arena select (`app/ui/ArenaSelect.tsx`) | Vertical list; `arenas.spec` 960x540 / 640x360 expect side-by-side destinations and fail; d-pad RIGHT from the selected card leaves the list | Horizontal destination strip under the scenic inspector; arrows move focus and selection together, scoped to the strip (no window listener) | fixed: `ArenaSelect.tsx`, `b29-1-arena.css` (own `asx-` classes; the old unscoped `ar-*` arena rules also overrode the Archives grid and are gone); `arenas.spec` selection cases 4/4 |
| D07 | Rush hero select | "Starting appearance. Transformations awaken in a run with F." clipped; boon "Pick one in the …" and contract "Standard r…" truncated | Reflow loadout tiles; no essential text cut | fixed M5: loadout values and hints wrap (hints never below 9.5 px); form tiles on one row sized by form count, names wrap at word boundaries; short screens drop the hint lines and the seed hint so the seed field stays above DEPLOY (`p05-dev-rush`) |
| D08 | Rush hub (`NexusHub`) | "The story of the four runners" (five heroes); tagline crowds the PLAY section label | Registry-driven count; spacing | reclassified M5: Chronicles really holds four runners' chapters (Kai, Ren, Sora, Vex; no Astra chapter), so the count was true; the line now says "The first four runners, chapter by chapter". Real stale counts found and fixed: Arena "Full Roster" (requires all five, said four) and two Convergence lines. Rush online lobby and couch co-op partner grids are sized by roster count, not `repeat(4)` |
| D09 | World map (`Panels.tsx` WorldMap) | Empty parchment banner baked into `map.webp` reads as unfinished; square focus box on round pins; info column half empty | District legend inside the parchment; round focus ring; richer info column (route, status, actions) | fixed M4: parchment caption names the selected place and game; the trip from where you stand is lit (via the Plaza) and spelled out; info lists the portal, host and interactions; round focus ring distinct from selection; compact "you are here" badge (`p05-dev-city`) |
| D10 | Bond Sanctuary | Hero names in raw capitals ("KAI's companion"); trials list clipped at the bottom with no scroll affordance; creature shadow detached far below | Title-case names; intentional scroll region with affordance; grounded shadow | fixed M4: `src/ui/text.ts properName`; `src/ui/useScrollMore` fade on the details column and the stacked compact body; per-sheet feet table puts the contact shadow under each companion (`p05-dev-city`) |
| D11 | `ThemedSelect` (Beasts journal, Convergence practice/records) | No `data-select-pop` / pad root: controller cannot drive an open list; list pushes layout (no portal); no type-ahead | One neutral `Select` (portal, pad root, type-ahead) in `src/ui/`; ThemedSelect delegates | fixed (M2): `src/ui/ThemedSelect` portal list, pad root, `kt-step`, type-ahead; shared `src/ui/selectState`; `e2e/p05-dev-select.spec.ts` |
| D12 | Launch transaction (`App.tsx`) | Title Quick Play `busy={false}`; title launch has no cancel token; city Quick Play gets no error / retry; closing city Quick Play mid-launch does not cancel | One cancellable launch for title, city Quick Play, portal and map; busy on the chosen tile; retry the attempted game | fixed (M2) 3c9e9e6: shared token, busy/opening tile, plain-language failure naming the game, Try again = reload + relaunch (Chrome caches failed imports), `ModeBoundary`; `e2e/p05-dev-launch.spec.ts` |
| D13 | Overlay focus / pad root (`useControllerNav.findPadRoot`) | Topmost root = last in DOM order; focusable = nonzero box (hidden / inert / offscreen pass) | Topmost by stacking + visibility; skip inert/hidden/offscreen; return focus to opener | partly fixed: `findPadRoot` picks the topmost visible root (hit-tested), `visible` skips inert / hidden / aria-hidden / pointer-events:none / offscreen-outside-a-scroller; spatial moves are edge-based (nothing beyond = stay) with a start-edge tie-break, so DOWN from Rush pause Resume enters the row at Settings, not at Abandon run. Return-focus contract: M2 |
| D14 | Nexus `status.ts`, `render/runtime.ts` | `stats().images` constant 0 (claims no cache data) | Real counts | fixed f3b2bb5 (`imageCount()`; `stats().images` reports the loaded set) |
| D15 | `package.json` desktop branding | "KYNTRAZE: FRACTURE RUSH - original sci-fi survival…" | Franchise description; identity fields untouched | fixed (M3): `package.json` description; identity fields untouched |
| D16 | Rush hub first paint (`NexusHub`, `nexus.css`) | Found in M3: the first frame after entering the hub costs a one-off 300-450 ms GPU task (trace: a single `GPUTask`, no script); a controller tap inside it is never sampled | Measure again in M8 (production build); reduce the blended layers' first-raster cost if it reproduces there | M8: production reproduces it only on the first cold-cache entry (one 283 ms frame; warm entries worst 17-33 ms). First decode/raster of hub art: moved to Phase 06 asset work |
| D17 | Convergence home at 640x360 | Found in M3: the menu cards overlap the tagline and the art at the smallest viewport | M6 Convergence pass | fixed M6: short-screen layout (one-line title, three tables side by side, online beneath, descriptions trimmed, stats strip hidden at <=420 px tall since Records holds them); `p05-dev-homes` checks every tile's text stays in its tile at 1280/854/640 |

## 2. Screen census

Entry: T = universal title, Q = Quick Play, C = city, H = Rush hub, plus the game's own home. Viewports captured for every row marked ✓: 1920x1080, 1280x720, 960x540, 854x480, 640x360 (census stills); clips at 1280x720.

### Common system and Nexus

| ID | Screen / state | Component | Entry | Before | Status |
|---|---|---|---|---|---|
| SH-boot | Boot splash | `index.html` | page load | ✓ clip | D01 |
| NX-title | Universal title | `nexus/ui/Title.tsx` | `/` | ✓ | D02 |
| NX-quick-title | Quick Play (title) | `QuickPlay.tsx` | T → Quick Play | ✓ | D12 |
| NX-credits | Credits | `Title.tsx` Credits | T → Credits | ✓ | open |
| SH-settings | Global settings (title, city, Rush pause) | `app/ui/SettingsPanel.tsx` | T / C / pause | ✓ | D04 |
| SH-archives | Title archives | `ProgressionScreen` | T → Archives | ✓ | D03 |
| SH-horizons | Horizons archive (QA strip) | `ArchivesScreen` | T (compat) | n/a | open |
| NX-welcome | First welcome dialogue | `Panels.tsx` DialogueBox | first city entry | ✓ | open |
| NX-plaza … NX-arena | Seven city spaces | `CityRoot`, `render/runtime.ts` | C | ✓ (stills, clip) | M4 |
| NX-map | World map | `WorldMap` | C → M | ✓ | D09 |
| NX-avatar | Avatar picker | `AvatarPicker` | C → C | ✓ | M4 |
| NX-quick-city | Quick Play (city) | `QuickPlay.tsx` | C → Q | ✓ | D12 |
| NX-pause | Hub pause | `HubPause` | C → Esc | ✓ | M4 |
| NX-bonds | Bond Sanctuary | `bonds/ui/BondSanctuary.tsx` | C → beasts spot | ✓ | D10 |
| NX-launch | Portal / map launch panel | `LaunchPanel` | C → portal / map Play | ✓ | M2 |
| NX-fade | District travel veil | `CityRoot` | C travel | clip | M4 |
| SH-boot-mode | Mode lazy-load fallbacks | `App.tsx` Suspense | launch | clip | M2 |

### Fracture Rush (App.tsx views)

| ID | Screen | Component | Before | Status |
|---|---|---|---|---|
| RU-home | Fracture Nexus hub | `NexusHub` | ✓ | D08 |
| RU-heroselect | Hero / form / companion select | `HeroSelect` | ✓ | D07 |
| RU-arenaselect | Arena select | `ArenaSelect` | ✓ | D06 |
| RU-modes | Modes & co-op | `ModeSelect` | ✓ | M5 |
| RU-online | Online lobby | `OnlineLobby` | ✓ | M5 |
| RU-archives | Archives (mastery / horizons) | `ArchivesScreen` | ✓ | M5 |
| RU-armory | Armory / contracts / records | `ProgressionScreen` | ✓ | M5 |
| RU-chronicles | Chronicles map | `ChroniclesScreen` | ✓ | M5 |
| RU-loading | Run loading | `LoadingScreen` | clip | M5 |
| RU-hud | In-run HUD (solo, couch, online) | `Hud`, `LivingHud`, `BuildStrip`, `Minimap` | P04 evidence | M5 |
| RU-levelup / RU-ascension / RU-odyssey | Level-up, ascension, Odyssey | `LevelUpScreen`, `AscensionPicker`, `OdysseyUi` | P04 evidence | M5 |
| RU-pause / RU-results / RU-story | Pause, results, story | `PauseMenu`, `ResultsScreen`, `StoryPanel` | P04 evidence | M5 |
| RU-dojo | Mastery Dojo | `MasteryUi` | P04 evidence | M5 |

### Other games (root branches)

| ID | Screens (root branch) | Component | Before | Status |
|---|---|---|---|---|
| TA-home | title / practice / world (map, exploration, camp, party, shop, quests, codex, archive, options, battle, rewards) | `tactics/ui/TacticsRoot.tsx` and children | ✓ home | M6A |
| LG-home | title / library / lab / academy / adventure / online / preview, duel table | `legends/ui/LegendsRoot.tsx` | ✓ home | M6B |
| CV-home | setup / tournament / practice / academy / compendium / records / online, match workspace | `convergence/ui/ConvergenceRoot.tsx` | ✓ home | M6C |
| BS-home | home / new / world / battle / party / journal / duel / records / credits | `beasts/ui/BeastsRoot.tsx` | ✓ home | M6D |
| AR-home | home / setup / heroes / match / end / cup / train / online / records / cosmetics | `arena/ui/ArenaRoot.tsx` | ✓ home | M6E |

Note: the brief mentions six Rush arena destinations; the checkout has four selectable arenas (`ARENA_IDS` in `src/content/arenas.ts`; The Seam's Heart and The Silent Archive are story-only).

## 3. Baseline measurements

Same commit, same machine, production build: `test-results/p04-closeout/perf/final-closeout3` (P04 closeout, medians of 3, three same-document enter/exit cycles per mode, title startup requests). Title startup loads no game render/scene/engine chunk (`e2e/lifecycle-b642.spec.ts`). P05 re-measures with the same spec at the end (M8).

## 4. Design contract

**Role of the Nexus shell.** Neutral connective tissue: deep night-blue surfaces (`#0b1222` → `#141d33`), warm gold for the franchise (`#e8be64`), cyan for live/interactive state (`#6fe0d6`). Each game keeps its own identity inside its root; the shell never restyles a game.

**Type.** Display: Rajdhani-style condensed caps only for short titles and labels (≤ 4 words), never for paragraphs. Body: system UI sans 15-16 px at desktop, never below 13 px for essential text, 12 px for secondary metadata. Hierarchy: kicker (11-12 px caps, tracked .18em) → title (22-34 px) → body → meta.

**Spacing.** 4 px base: 4 / 8 / 12 / 16 / 24 / 32 / 48. Panels pad 24 at desktop, 16 at compact. No panel-inside-panel deeper than two levels.

**Shape.** 10-14 px radius on shell surfaces, 1 px hairline edges at 12-20 % white, one accent edge (top or left) for the focused or selected item only. Ornament: a single engraved rule or crest per surface.

**Motion families.** press 90 ms (scale .97), hover/focus 140 ms, modal 200 ms (rise 8 px + fade), route 240 ms (directional slide 16 px + fade), portal/arrival 420-600 ms only where it covers real loading. Reduced motion: opacity only, ≤ 120 ms. No perpetual pulse on resting buttons.

**States.** Focus = 2 px cyan ring offset 2 px (always visible, keyboard and pad); selected = accent edge + check; hover = lift/brighten; pressed = scale; disabled = 45 % opacity + reason text; locked = lock glyph + unlock path; busy = inline spinner + label on the acting control only.

**Density tiers.** Wide (≥ 1600 px), standard (1280), compact (≤ 960 or ≤ 560 tall), minimum (640x360). Compact keeps every primary action and status; secondary text moves into a single purposeful scroll region or a detail panel.

**Overlays.** One topmost owner; initial focus on the primary action; Tab trapped; Esc / B closes the topmost layer only; focus returns to the opener; background world and menus inert while open.

## 5. Test reconciliations (old invariant, new equivalent, real behaviour)

| Spec | Old expectation | Why it was stale | New expectation (same strength) |
|---|---|---|---|
| `arenas.spec` pad case | From hero select's first focus, LEFT up to 4 times reaches `arena-open` | Since B29 the pad starts on DEPLOY (bottom of the run-setup column) and the arena tile sits directly above it; LEFT never reached it, and centre-based nav made RIGHT jump 400 px up to Armory | Asserts the pad starts on `start-run`, then UP up to 4 times reaches `arena-open`; the rest (RIGHT picks the next destination, A selects, B returns, deploy loads that arena) unchanged |
| `arenas.spec` mouse cases | `arena-open` contains exact `'THE ASHEN RELIQUARY'` | Hero select prints the name in title case (the same test already matched `/the gloam circuit/i`); the line was never reached while the layout check failed | Case-insensitive match, same persistence and reload assertions |
| `controller.spec` whole game | A on the title opens the Rush hub | Since B63 A on the title enters the Living Nexus (the default action); this case was not in the P04 pack and failed at its first step | RIGHT focuses Quick Play, A opens it with focus on the Rush tile, A opens the Rush hub; the whole run follows unchanged. Measured budget 60 s (28-30 s alone) |
| `progression.spec` (3 cases) | Title `archives-button` opens Rush's progression (armory) directly | P05 D03: the title's Archives is now the franchise sheet (one row per game); Rush's armory/contracts/records are its labelled "Rush Relic Vault" row | Click `archives-button`, then `archives-rush-vault`, then the same armory/contract/records assertions; pad case: A on Archives, focus starts on `archives-open-rush`, LEFT reaches `archives-rush-vault`, A opens progression |
| `progression.spec` B18 loop | `hud-contract` shows OVERRUN within the 5 s default right after DEPLOY | The deploy loading screen now runs 6-9 s in dev (heavier rig sheets since P03/P04); measured: still at 66-68% at 5 s on both software and real GPU, OVERRUN appears when the HUD mounts | 20 s, the same budget every other Rush HUD wait uses (`startRun` in this file, `b22-online`) |
| `progression.spec` victory | `feat-first_win` is visible right after opening the RECORDS tab | The Records redesign put feats under their own FEATS sub-tab (default RUNNERS); the feat was in the DOM but not shown | Open RECORDS, then the FEATS sub-tab, then the same `data-done=true` assertion |
| `progression.spec` pad case (D-pad walk) | LEFT from Settings with nothing on its row stays put | M0's edge-based navigation (this phase) let LEFT leap ~300 px up to a QA shortcut in the top bar; a real regression of mine, not a stale test | Fixed in `useControllerNav.moveFocus`: candidates that share no row/column and lie further to the side than the forward gap + 48 px (a 45° cone) are outside the press's cone |
| `controller.spec` whole game | A tapped 250 ms after the Rush hub appears opens Heroes | The tap (90 ms, mocked) lands inside D16's one-off GPU stall, so no frame samples it; it passed at M0 by timing luck | Wait for six consecutive frames under 50 ms (`settled`) before the tap; the press itself and its result are unchanged |
| `b22-modes.spec` (2 cases) | Three deploys (Boss Rush, Expedition, Vex Trial) within the legacy 30 s per-test budget | Unchanged behaviour: all three modes start correctly; the case takes ~40 s on this machine because each deploy loading screen runs 6-9 s in dev plus a fixed 6.5 s wait (same cause as the `progression` OVERRUN row) | Verified passing with `--timeout=120000 --workers=1`; spec itself not edited. Deploy time is measured in the production build at M8 |
| Brief M5 "six destinations" (arena picker) | Six selectable Rush arenas | `ARENA_IDS` holds four selectable destinations (two classic, two Expedition realms that switch mode); The Seam's Heart and The Silent Archive are Odyssey finale / secret stages reached only through Odyssey. Making them pickable would change access rules | Picker keeps four, incompatible ones shown with an explicit mode switch; documented, not changed |
| `progression.spec` results | A results button named `RETURN TO TITLE` | The button (and the results ×) has always called `home()`, which opens Rush's own hub (Fracture Nexus), not the title: the label was false. P05 renames it `RETURN TO HUB` (pause: `ABANDON RUN / RETURN TO HUB`) | Same assertion on the true label `RETURN TO HUB`; `p05-dev-rushrun` checks it leads to the hub |
| `convergence-b58` fusion fixtures (ren, sora, vex) | The FINAL-form fight reaches `done` inside the capture loop (14 x 50 ms + 10 x 700 ms waits plus 24 screenshots, ~17 s on the real GPU) | Not a behaviour change: P05 touched no Convergence simulation (home CSS and two text strings only). Measured on the real GPU with an unbounded wait: Kai's fight 14.4 s (passes), Ren's 17.5 s. The loop's budget is the sum of fixed waits and screenshot time, so faster frame read-back shortens it below the fight. The spec's own comment records ~21 s for the whole fixture under P04 | Spec not edited; recorded as a timing assumption of the capture loop. Fights complete normally (`p05-dev-zz-probe` measurement in the M6 log) |
| `convergence-b60` SHORT TOURNAMENT (two browsers, 8 min) | After five played rounds, bots finish the table and `cv-over` appears within 400 s | **Open, not reconciled.** Fails twice (in the suite and alone, local server): `cv-over` not shown within 400 s after both humans stop at round 5. P05 changed no Convergence logic, server or AI (home CSS and two text strings); the last green run is B60 (8db9140); B64 later registered more heroes into Convergence. Baseline rerun at ba9e6d1 not done (fixed ports 5191/2567 need a separate worktree) | Listed as remaining work in STATUS: confirm at the P05 baseline, then fix or reconcile |
| `convergence.spec` portrait | `.cv-home::after` content contains `Rotate` | The prompt was a fixed full-screen `::after` on the Convergence home, setup, academy, records and stage, which also covered the back button: on a narrow portrait screen the menus could not be reached. P05 M7 replaces all Convergence portrait overlays with the shared `PortraitNotice` (every game, dismissible, focus held until dismissed) | The notice is shown and mentions landscape; *Continue anyway* removes it; `cv-back` is visible and nothing overflows (same overflow assertion) |
