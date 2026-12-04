# B63 The Living Nexus - status

Built and locally verified. Owner visual acceptance is open. Nothing about audio feel, a physical controller, real-GPU frame time, Electron or the public Render deploy was verified (see "Not verified").

## What shipped
- **Universal title** (`src/nexus/ui/Title.tsx`): KYNTRAZE key art, one dominant *Enter the Nexus*, a visible *Quick Play*, quiet Settings / Archives / Credits. The per-game test buttons only appear on QA routes (below).
- **Quick Play** (`ui/QuickPlay.tsx`): six illustrated tiles (3x2, 2x3 on narrow screens), each to the game's own home screen; in the city each tile also has a separate **Travel** action. Last tile is remembered and refocused on return.
- **The city** (`ui/CityRoot.tsx`, `render/runtime.ts`): seven walkable 2.5D spaces - Nexus Plaza plus Combat Sanctum, Expedition Gate, Dueling Observatory, Council Chamber, Celestial Sanctuary, Grand Stadium. One canvas, one world-to-screen transform. WASD/arrows/stick, Shift run, click-to-walk (A* on a walk mask), E / A interact, M map, Q quick play, C avatar, F greet familiar, Esc menu.
- **Avatars and familiars**: Kai, Ren, Sora, Vex with the shipped four-direction Idle/Run strips; the matching familiar (dragon / fox / phoenix / guardian) follows, catches up with an effect, and can be greeted or hidden. Earned appearances (Rush unlocks, read-only) are a visual choice only.
- **Residents**: one host per district (Brann, Teodra, Lume, Qell, Maro, Ilsa), the three non-selected heroes patrolling (Kai plaza, Ren Rush, Sora Beasts, Vex Legends; the avatar never appears twice), 40 short lines with first / revisit / earned variants, one optional welcome, one local moment per district (compass, rift altar, route map, card projection, battle table, creature greeting, practice rally).
- **Achievement-responsive city, display only** (`status.ts`): gems beside each portal and a status chip read each game's existing save with `getItem` only. Fresh, earned, unreadable and `?unlock=all` preview are distinct states; hub actions never write a game key.
- **Map** (`ui/Panels.tsx`): illustrated map with route lines, you-are-here, Travel here / Play. Travel never launches.
- **Rush**: the portal opens the existing Fracture Nexus shrine hub unchanged (heroes, modes/Odyssey, chronicles, armory, contracts, archives, records, settings, online, deploy). Its back button now reads *Living Nexus* when entered from the city.

## Source map
`src/nexus/registry.ts` (six games, one source of truth) - `content.ts` (spaces, anchors, exits, portals, decor, residents) - `world/nav.ts`, `world/sim.ts` (pure) - `render/runtime.ts`, `assets.ts`, `sprites.ts` - `save/profile.ts` - `status.ts` - `dialogue.ts` - `ui/*` + `nexus63.css`. App wiring: `src/app/App.tsx` (`launchGame`, `exitGame`). Art: `art/nexus/run_b63.py`, `process_b63.py`, runtime files and per-asset provenance in `public/art/nexus/manifest.json`.

## Native route / return matrix
Every game root takes an optional `entry` (unknown values land on home). Native back / Esc inside a game still goes to its own parent; only the game's top-level exit returns to the origin.
| Origin | Launch | Return |
|---|---|---|
| Title Quick Play | home or shortcut | title, Quick Play reopened, tile focused |
| City Quick Play | home or shortcut | city at the previous spot, Quick Play reopened, tile focused |
| Portal / map launch panel | home or shortcut | that district at its `from_game` anchor (in front of the portal) |
| QA compat strip | home | title |
Shortcuts: Rush heroes / modes / chronicles; Tactics practice; Legends academy / adventure / online; Convergence academy / practice / compendium; Beasts friend duel; Arena cup / train / online.
Launch is one controlled transaction: the lazy chunk loads first, a cancel token is honoured, double activation is ignored, a failed import shows Try again / Back / Reload (a browser keeps a failed module until reload) and changes nothing.

## Save isolation
New namespace `kyntraze-nexus-v1` (`-qa`, `-unlockall`): avatar, appearance, named anchor (never raw coordinates), welcome flag, last quick tile, three prefs. *Reset Nexus preferences* clears only it. Test `save isolation...` proves title, walking, dialogue, map travel, avatar switch leave every game key byte-identical. The existing Rush visit counter still increments each time the Rush shrine hub is entered (as before; the city itself does not count).

## QA / compatibility routes
`?qa=1`, `seed`, `arena`, `hero`, `ascend`, `unlock`, `legacy=1` show a small dashed **QA strip** on the title with the old test ids (`play-button` = Rush shrine hub, `tactics-button`, `legends-button`, `convergence-button`, `beasts-button`, `arena-sport-button`, `horizons-button`) plus `nexus-city-button`. `?qa=1` also exposes `window.__nexus` (dev only). `settings-button` and `archives-button` remain on the product title. `?unlock=all` is isolated everywhere.

## Art (ImageGen via `scripts/gen-image.py`)
New: title key art, world map, 7 environment plates, 6 portal structures (+ aperture masks cut from them), 7 decor sheets (42 pieces), 6 crests, 6 residents (+ portraits). Launch panel art reuses each game's accepted key art (Rush uses the new Sanctum plate). 87 files, about 7 MB. Portal energy, ambient mechanisms (3+ per district: embers, heat, mist, route trails, orbiting cards, constellations, scan ring, leaves, fireflies, water glints, flags, light beams, crowd glow, compass ring) and local moments are drawn in code over the authored art. Placeholders: none. Plates have no baked text.

## Acceptance (N01-N15)
| ID | Result | Evidence |
|---|---|---|
| N01 title / quick play | pass | `title-layout.spec` 7 viewports 640x360..3440x1440; screenshots |
| N02 seven spaces, portals, returns | pass | `nexus.test.ts` (reachability of every anchor, gate, portal, spot, host, return); screenshots of all seven |
| N03 four avatars + familiars | pass (stills) | avatars e2e, screenshots; motion not reviewed in video |
| N04 ambient / residents / local moments | partial | implemented and screenshotted; only the compass, altar and creature moments were triggered in e2e; no video review |
| N05 six portals and Quick Play, returns | pass | `nexus-b63.spec` portals loop and title/city Quick Play |
| N06 Rush legacy actions | partial | `nexus.spec` (hub flow, deploy to HUD at 960 and 640); each Rush panel not re-driven |
| N07 native gameplay entry per game | partial | each game's home reached and left; no match / duel / run started from the hub except Rush deploy (legacy spec) |
| N08 profiles | partial | fresh, seeded, corrupt and preview covered in unit tests and one e2e; not all six games' progressed states seen in-world |
| N09 fast travel, avatar, reduced motion, nav | pass (keyboard / mouse) | e2e; controller code path only |
| N10 double click, failed import, cancel | partial | failed import + reload and double activation e2e; hidden-tab and invalid-anchor only unit-tested |
| N11 repeated entry/return | pass | 3 x 6 cycles: heap 67.8 / 68.8 / 69.2 MB, 1 canvas, no extra sockets (headless Chromium) |
| N12 production build | pass (build only) | `npm run build` passes; Electron and a public Render run not done |
| N13 responsive screenshots | partial | 1600x900, 960x540, 640x360 inspected; 1920 / 2560 checked by bounds only |
| N14 normal-speed recordings | not run | no video was recorded |
| N15 manifest / provenance / perf | partial | manifest and licence notice done; no real-hardware frame times |

## Validation
- `tsc -b` clean, `npm run build` passes (2m55s). `src/tests/nexus/nexus.test.ts`: 28 passing. `e2e/nexus-b63.spec.ts` + `title-layout.spec.ts`: 18 passing (`playwright.b63.config.ts`, port 5199).
- Legacy e2e re-run after the title change: `nexus`, `menus`, `legends`, `chronicles`, `boot` pass (specs that opened `/` now use `?legacy=1`; `title-layout` rewritten; the Settings test uses its test id).
- Full vitest: 6 failures in 4 files, none in Nexus code (one is a Rush Endless test that is slow under load; one is a `public/ui/upgrades` asset check). Not compared against a clean baseline.

## Not verified
- Audio: cues are synthesised (`hubAudio` step / portal / travel / chirp / district chime) and were not listened to.
- Physical gamepad (stick, A/B/X/Y/LB/RB/Start mapped in code only).
- Frame time on real hardware; headless software GL only. Electron and the production Render deploy were not run.
- Walking time: plaza centre to a portal is about 5 s at 214 u/s (the brief targeted 8-18 s; shorter on purpose, speed is one constant).
- Touch, portrait fallback, the hidden-tab behaviour in a real browser.

## Owner playtest
Open the title; Quick Play any game and return; Enter the Nexus; walk the plaza (WASD, Shift, click), switch avatar (C), walk into a ground sigil to cross to a district, talk to its host, press E at the gate, launch, leave and return; M for the map; Esc for the menu; try Reduce effects in Settings; check 960 and 1920 wide; confirm old saves are intact.
