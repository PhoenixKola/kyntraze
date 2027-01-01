# KYNTRAZE: Fracture Rush and the Living Nexus

> **Working title.** Six original games in one living world, for the browser and Windows desktop. This is a **release candidate pending owner sign-off**, not a final release. The title is not trademark-cleared; see [LICENSE-NOTICES.md](LICENSE-NOTICES.md).

## The games
**Enter the Nexus** from the title to walk the city and travel to each game through its district, or use **Quick Play** to open one directly.

| Game | What it is | Its save |
|---|---|---|
| **Fracture Rush** | Real-time horde survival, solo, local co-op or online co-op | `kyntraze-b00-v1` |
| **Fracture Tactics** | Turn-based party RPG with its own story, *The Far Side* | `kyntraze-tactics-v1` |
| **Fracture Legends** | Card duels with living projections, against the computer or a friend online | `kyntraze-legends-v1` |
| **Fracture Convergence** | Eight-seat auto-battler tournament, against bots or on a private online table | `kyntraze-convergence-v1` |
| **Fracture Beasts** | Creature RPG | `kyntraze-beasts-v1` |
| **Fracture Arena** | Arena ball matches (1v1 to 3v3), with bots, a cup and practice drills | `kyntraze-arena-v1` |

Each game keeps its own progress: clearing or resetting one leaves the others untouched.

**Leave and continue:** a Rush run, a Convergence tournament and a Legends duel (Fractured Paths too) can be left and continued later; Tactics and Beasts save as you go. Online matches cannot be left and continued this way. A kept run, tournament or duel is dropped when an update changes the rules it was played under.

**Display settings:** full screen, larger text and colours for colour-blind players are chosen once, in Settings or in any game's options, and hold in all six games.

**Everything unlocked:** add `?unlock=all` to the address for a play-for-fun mode in every game mode. It uses separate saves, so normal progress is never touched. In Tactics the story opens finished with every fight ready for a rematch, all four heroes at level 20, every form, Ultimate and item; New Game replays the story with all of it, and All Adventures reopens everything. Every future mode must support the same switch.

## Fracture Legends

A card duel where each unit rises from its card as a living projection. It has 156 cards, five starter decks (Kai, Ren, Sora, Vex, Astra), six mixed decks and one-against-the-computer duels at three difficulties (decks of 30 to 40 cards, up to three copies of each), an Academy of eight interactive lessons with a graduation duel, a set of puzzles (win the round from a given table), and a Practice Lab. From round 10 the Fracture Surge damages both Cores each round, so duels end in about a dozen rounds. Each champion awakens through its forms during a duel by meeting visible conditions, and at its highest form can fuse with its familiar for an Overdrive that lasts that round and three more. Collection and decks, the Fractured Paths adventure and online friend duels (a shared 6-character table code against a server, unranked, with a server-owned clock and reconnect) are built; see [B51-STATUS.md](docs/project/B51-STATUS.md) and the Legends section of [SERVER.md](docs/b22/SERVER.md) for hosting. Its save is `kyntraze-legends-v1`. Click a card, then its slot or target, then confirm; `1`–`8` pick a hand card, `A` attacks, `W` awakens, `F` fuses, `P` passes, `T` speaks to the opponent, `U` takes a move back (three times a duel against the computer), `S` skips, `Esc` cancels or opens the menu. Click any unit, field or listed card to read it in full. With `?unlock=all` the deck screen offers a showcase duel (full energy, champion and familiar in hand, no awakening conditions) for trying every transformation quickly. Starter decks are owned from the start; other cards are earned or crafted under **Collection & Decks**, and Practice duels use any card. Status: [B48-STATUS.md](docs/project/B48-STATUS.md).

## Fracture Convergence

Draft from 40 units, combine origins and roles, equip relics and outlast seven rivals. An Academy of six lessons teaches the rules. The **short tournament** plays the same game in at most 12 rounds, about ten minutes.

**Online:** host or join a private six-letter table for up to eight players from Convergence -> PLAY WITH FRIENDS. Run `npm run server` locally (see `docs/b22/SERVER.md`); the official server path is `/convergence`. Friend results are private, unranked notes.

## Fracture Tactics: The Far Side

A finite story of five chapters, set after Fracture Chronicles. Walk five realms and a sanctuary, recruit Kai, Ren, Sora and Vex, fight turn-based battles with timed dodges, parries and strikes, awaken every form, learn Ultimates and team Link techniques, and keep the seam.

- **Title:** Continue, New Game (asks before replacing progress), Practice (every encounter, every form, no rewards) and Options.
- **Exploring:** walk to keepers, finds, rest crystals, the world gate and encounter markers. Fights are never random. `M` opens the camp menu: party and equipment, shop and rest, encounter archive, quest log, codex and options.
- **Content:** 29 encounters (9 bosses, 10 optional contracts), 8 side quests and discoveries, 26 equipment pieces with tempering, 3 supplies, 3 difficulties.
- **Defeat:** retry, or wake at the last rest point. Levels, equipment and shards are kept; supplies used in the lost battle stay used.
- **Saving:** automatic at safe moments, including mid-battle between turns. A damaged save is restored from its backup. Saves from earlier Tactics builds are migrated.

| Action | Keyboard / mouse | Controller |
|---|---|---|
| Walk | WASD / arrows, or click the ground | Left stick / D-pad |
| Use / talk | E or Enter, or click | A |
| Camp menu | M or Esc | Start |
| Battle menus | Arrows, Enter, Esc; keys 1-8 pick a command | D-pad, A, B |
| Dodge / Parry | Space / F | A / X |
| Timed strike | Space | A |
| Skip a sequence / pause | Tab / Esc | Y / Start |

The Training ground has a **timing trainer** (one enemy attack again and again, with your error in milliseconds), and each hero can keep three gear sets.

The **Gauntlet** on the title page is fight after fight with one party. Health carries over, each win offers gear or a rest, and every fifth fight is a boss. It never touches the story.

Status and what is still unverified: [B43-STATUS.md](docs/project/B43-STATUS.md).

## Extras in Arena and Beasts

- **Arena, special rules** (offline quick matches): low gravity, a heavy core, two cores, everyone awakened or Rift guests.
- **Arena, two floors:** hold Space to fly. The sky has its own rings, and a goal through one counts 2 points. Slide in the air to dive on whoever stands below.
- **Arena, supersonic:** boost for about a second without braking. A supersonic hit knocks a rival out for a moment, and a well-timed magnet turns that hit round.
- **Arena, tricks:** 17 tricks that only good timing gives, such as the slide cancel, the wall kick, the sky dribble and the meteor. Each pays at once, and different ones in a row pay more. 26 drills with medals teach them.
- **Arena, wings and tails:** forms are drawn without their large pieces on the pitch. An option brings them back.
- **Arena, goal collection:** keep your goals from the replay and watch them again in the Records, up to 12.
- **Beasts, 39 creatures in 23 families.** Battles are one against one or two against two, with partner combinations, spread attacks and covering for each other.
- **Beasts, timing:** Space as the ring closes makes a strike land harder or blocks a blow; Shift dodges it.
- **Beasts, reading the foe:** its next move is announced. Break its stance to leave it open, and fill the shared Resonance bar for a joint attack.
- **Beasts, the wild:** creatures are visible on the map. Hold Shift to sneak up, or give chase.
- **Arena, Rift guests** (special rule, offline): the enemies of the other games visit the pitch and must be dodged, used or driven off.
- **Beasts, Echo Tower:** floor after floor against stronger teams with one team, with a prize every fifth floor. It does not train or cost your own creatures.
- **Beasts, rare colours:** one wild creature in forty has a different colour.

## Battle keys of the other games

| Game | Keys |
|---|---|
| **Arena** | WASD move, mouse aim, left button strike (hold to charge), **right button slide**, C pass, Shift boost, Space dash, **hold Space to fly**, **V lift the core** (again to keep it in the air), **X magnet** (hold to pull a free core, press as a shot arrives to send it back), pass while charging to fake, strike during a dash to flick, Q / E abilities, R signature, F awaken and then arm the finisher, G call. All of them are listed in the options, and older saves keep the keys you chose yourself. |
| **Beasts** | 1-4 techniques, B brace, R bind, Q switch, E bag, F flee, L battle log |

## Fracture Rush

A fast top-down survival game. Move, auto-attack, spend Q / E / R abilities, level up with 3-card choices and survive escalating waves.

| Mode | What it is |
|---|---|
| **Classic** | A 15-18 minute run in the Gloam Circuit or the Ashen Reliquary: the **Fracture Warden at ~8:00**, the **Null Seraph at ~15:00**. Defeating the Seraph wins. |
| **Endless** | Escalating five-minute cycles; extract at a milestone or push on. |
| **Fracture Odyssey** | One continuous journey through three realms to the Seam's Heart. |
| **Fracture Expedition** | Three acts through Aetherfall Citadel or the Paradox Expanse, about 20 minutes. |
| **Boss Rush** | Back-to-back bosses with a heal and a pick between fights. |
| **Daily Challenge** | The same seed, arena and rules for everyone on the same UTC day; records stay local. |
| **Rival Hunt** | Duels against three named rivals: Vaelor, Ilyra and Draeven. |

Chronicles (hero stories) and the Mastery Dojo (evades, links and chains) are in the Rush hub.

### Heroes and transformations

| Hero | Style | Transformations | How each is earned |
|---|---|---|---|
| **Kai** | Versatile fighter | Flarebound, Cometheart, Stillfire Apex | Flarebound: always (65% Drive). Cometheart: defeat the Warden. Stillfire Apex: defeat the Seraph. |
| **Ren** | Aggressive melee | Crimson Ascendant, Ashen Eclipse | Defeat the Warden; defeat the Seraph. |
| **Sora** | Ranged precision | Azure Sovereign, Eventide Seraph | Defeat the Warden; defeat the Seraph. |
| **Vex** | Blade, parry and marks | Riftbound, Voidheart Exile | Defeat the Warden or clear chapter 2 of the Trial of the Oathbroken; clear chapter 3. |
| **Astra** | Gravity control | Astral Dominion, Singularity Empress | Defeat the Warden; defeat the Seraph. |

Unlocks are per hero: play that hero to earn them. Every form except Flarebound needs full Drive.

A transformation burns Drive until the bar is empty. From a full bar:

| Form | Lasts about |
|---|---|
| Flarebound | 25 s (16 s from 65% Drive) |
| Cometheart | 30 s |
| Ashen Eclipse, Eventide Seraph | 34-37 s |
| Crimson Ascendant, Azure Sovereign, Riftbound, Astral Dominion | 40 s |
| Stillfire Apex, Singularity Empress, Voidheart Exile | 42-43 s |

Flying burns extra Drive, so a form ends sooner the longer you fly. Flareheart cards slow the drain.

After a transformation ends, the next one is ready quickly for every hero, before any upgrades:

| Form that ended | Cooldown |
|---|---|
| Flarebound, Crimson Ascendant, Azure Sovereign, both Vex forms, both Astra forms | 6 s |
| Cometheart, Ashen Eclipse, Eventide Seraph | 8 s |
| Stillfire Apex | 10 s |

**Upgrade cards:** 37 in eight groups. The **Technique** cards reward how you play rather than raise a number: the dash cuts, the strike after it lands harder, different abilities in a row build damage, a shot that just misses fills Drive, standing still arms a shockwave. A row under the health bar shows what each has built up.

**The Rift host:** six enemies with a rule of their own appear in all six games: the Pulse Mender (cut its healing thread), the Cinder Mortar, the Shard Brood (it hatches when it falls), the Rift Burrower, the Chain Warden and the Null Herald.

In solo runs every hero has a **perfect dodge**: dash through an attack at the last moment to answer with that hero's own counter.

### Progression (local only)

Fracture Marks are earned at the end of every run (once per run, never duplicated) and spent in the Armory: 5 starting boons, Reroll and Banish modules, 3 crests. 4 optional Contracts, 16 Feats and per-arena mastery objectives are tracked in the Archives. Boss timings and telegraphs never change with contracts.

## Fracture Rush controls

| Action | Keyboard / mouse | Controller |
|---|---|---|
| Move | WASD / arrows | Left stick / D-pad |
| Aim | Mouse | Right stick |
| Dash | Shift / Space | A |
| Q ability | Q | X |
| E ability (Sora: hold to charge, release to fire) | E | RB |
| R ability | R | LB / LT |
| Transformation / form selector (tap or hold) | F, then 1 / 2 / 3 or click | Y |
| Signature move (transformed) | V | RT |
| Overdrive (transformed) | G | B |
| Fly (transformed) | Left Alt (Ctrl in local co-op) | Back |
| Level-up: pick / reroll / banish | click or 1-3; R rerolls; Shift+1-3 banishes (modules from the Armory) | D-pad + A |
| Pause | Esc | Start |

The hero screen also leads to the **practice room**: any form, card, path and legend of that hero against targets that never fall, with the damage per second and what it comes from. `T` opens its setup, nothing is earned there.

Settings (Master / Music / Effects / Interface volume, Mute, Reduced Effects, Effect strength, Pause on blur) are stored locally.

**On a phone or tablet:** all six games can be played with fingers, held sideways. Rush and Arena draw a stick under the left thumb and the abilities under the right one; hold an ability and slide to aim it. In Arena, pushing the stick past its edge boosts. The other four games are played by tapping. Add the page to the home screen to play without the address bar.

## Requirements and running

- Node.js **22.12+**, npm 10+. Developed and automatically tested on Windows with **Chromium**; other browsers are not verified.
- No account, no analytics and no hotlinked assets. Everything except online play works offline when served (opening `dist/index.html` over `file://` is unsupported).

```powershell
npm ci
npm run dev          # http://127.0.0.1:5173
npm run typecheck
npm run lint         # Biome: likely mistakes, no style opinions
npm run format       # Biome: one layout for every file
npm test             # Vitest
npm run test:e2e     # Playwright (starts its own dev and game servers)
npm run server       # local game server for online play, ws://127.0.0.1:2567
npm run build
npm run preview      # production build, http://127.0.0.1:4173
```

Progress lives in the browser's `localStorage` under the keys listed above. To host online play, see [SERVER.md](docs/b22/SERVER.md). The `?qa=1` developer route only works on the dev server and writes a **separate** save (`kyntraze-b00-v1-qa`); production builds contain no QA hooks. Production smoke check: `PROD_URL=http://127.0.0.1:4173 npx playwright test e2e/prod-smoke.spec.ts`. Balance probe (relative evidence, not a player): `BALANCE=1 npx vitest run src/tests/balance.bot.test.ts`.

### Windows desktop (Electron, B21)

The same React + Phaser build runs in a locked-down Electron window (`electron/main.cjs`; its preload exposes only reading and setting the online server address over IPC, validated in the main process; `nodeIntegration` off, `contextIsolation` and `sandbox` on, all permissions denied, navigation and window-open blocked, every remote request cancelled except the chosen game server, CSP on every response). The packaged app serves `dist/` from a private `app://kyntraze` origin so the game's absolute `/art` and `/audio` URLs and `localStorage` behave exactly as on a web server, with one stable save profile (`%APPDATA%\KYNTRAZE FRACTURE RUSH`). The desktop save is **separate** from any browser save; there is no import/export and no updater, and the only network use is online play with the chosen game server.

```powershell
npm run desktop:dev        # Vite on 127.0.0.1:5174 + Electron window, Vite stopped on exit
npm run desktop:build      # = npm run build (the dist/ the desktop app serves)
npm run desktop:smoke      # run dist/ in Electron twice on a throw-away profile: zero failed requests, no Node in the page, no QA hook, save marker persists
npm run desktop:pack       # unpacked app in release\win-unpacked
npm run desktop:dist:win   # NSIS installer: release\KYNTRAZE-FRACTURE-RUSH-Setup-<version>.exe
```

`F11` / `Alt+Enter` toggle fullscreen; `Esc` stays the game's pause key. The installer is **unsigned** (Windows SmartScreen may warn; do not bypass it for public distribution). The game is not commercially cleared: see `LICENSE-NOTICES.md`.

## Folder map

- `src/tactics/`: Fracture Tactics (pure `core/`, `content/`, `campaign/`, `progression/`; `presentation/`, `world/` and `ui/`), art pipeline in `art/tactics/`.
- `src/nexus/`, `src/legends/`, `src/convergence/`, `src/beasts/`, `src/arena/`: the Living Nexus city and the other games. `src/characters/`: the hero registry.
- `src/server/`, `src/net/`: the game server and its protocol. `src/net/config.ts` holds every online address, port and waiting time; `src/net/link.ts` is the one connection (waking, reconnecting, giving up) all online games share.
- `src/core/`: what the games share: random numbers, maths, text formatting and safe saves (`saveSlot.ts`, `valid.ts`, `profileStore.ts`).
- `src/sim/`: the authoritative seeded Rush simulation, independent of React/Phaser.
- `src/game/`: Phaser scenes, rendering, input, audio. `src/bridge/`: UI snapshot bridge. `src/app/`: React shell and screens.
- `src/content/`: heroes, kits, upgrades, enemies, arenas, meta economy.
- `src/tests/`, `e2e/`: Vitest and Playwright suites. Browser tests that play online start their own server with `e2e/gameServer.ts`.
- House rules the tests enforce (`src/tests/p07/sourceHygiene.test.ts`): no file over 1,000 lines, no import loops, and each game lists its stylesheets in its own `styles.ts`, because the order of that list decides which rule wins.
- `art/`, `art-source/`, `prompts/`: source art, rigs, reviews and generation records (not part of the shipped `dist/`). `public/`: runtime assets.
- Status and history: `docs/project/` (latest: [PERFECTION-ROADMAP-COMPLETE.md](docs/project/PERFECTION-ROADMAP-COMPLETE.md), [AUDIT-2-STATUS.md](docs/project/AUDIT-2-STATUS.md), [FEEL-PASS-STATUS.md](docs/project/FEEL-PASS-STATUS.md)); older pages describe earlier batches.
