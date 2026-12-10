# KYNTRAZE · Fracture Rush and Fracture Tactics (release candidate, owner review pending)

> **Working title.** Standalone, original horde-survival game. This is a **release candidate pending owner sign-off**, not a final release. Artistic, audio-by-ear, real-GPU and human-playtest sign-off are listed in [B20-STATUS.md](docs/project/B20-STATUS.md) and [B20-RELEASE-CANDIDATE-CHECKLIST.md](docs/project/B20-RELEASE-CANDIDATE-CHECKLIST.md). The title is not trademark-cleared; see [LICENSE-NOTICES.md](LICENSE-NOTICES.md).

## Two modes, one title screen

| Mode | What it is | Where to start | Its save |
|---|---|---|---|
| **Fracture Rush** | The real-time horde-survival game | ENTER THE FRACTURE | `kyntraze-b00-v1` |
| **Fracture Tactics** | A turn-based party RPG with its own story, *The Far Side* | FRACTURE TACTICS | `kyntraze-tactics-v1` (plus `.bak`) |

The two never read or write each other's progress: clearing, resetting or corrupting one leaves the other untouched. Both run from the same commands below (browser and Windows desktop).

**Everything unlocked:** add `?unlock=all` to the address for a play-for-fun mode in every game mode. It uses separate saves, so normal progress is never touched. In Tactics the story opens finished with every fight ready for a rematch, all four heroes at level 20, every form, Ultimate and item; New Game replays the story with all of it, and All Adventures reopens everything. Every future mode must support the same switch.

## Fracture Legends (in development)

A card duel where each unit rises from its card as a living projection. It has 120 cards, four starter decks (Kai, Ren, Sora, Vex), four mixed decks and one-against-the-computer duels at three difficulties, an Academy of eight interactive lessons with a graduation duel, and a Practice Lab. From round 10 the Fracture Surge damages both Cores each round, so duels end in about a dozen rounds. Each champion awakens through its forms during a duel by meeting visible conditions, and at its highest form can fuse with its familiar for a two-round Overdrive. Collection and decks, the Fractured Paths adventure and online friend duels (a shared 6-character table code against a server, unranked, with a server-owned clock and reconnect) are built; see [B51-STATUS.md](docs/project/B51-STATUS.md) and the Legends section of [SERVER.md](docs/b22/SERVER.md) for hosting. Its save is `kyntraze-legends-v1`. Click a card, then its slot or target, then confirm; `1`–`8` pick a hand card, `A` attacks, `W` awakens, `F` fuses, `P` passes, `S` skips, `Esc` cancels or opens the menu. With `?unlock=all` the deck screen offers a showcase duel (full energy, champion and familiar in hand, no awakening conditions) for trying every transformation quickly. Starter decks are owned from the start; other cards are earned or crafted under **Collection & Decks**, and Practice duels use any card. Status: [B48-STATUS.md](docs/project/B48-STATUS.md).

**Fracture Convergence online (B60):** host or join a private six-letter table for up to eight players from Convergence -> PLAY WITH FRIENDS. Run `npm run server` locally (see `docs/b22/SERVER.md`); the official server path is `/convergence`. Friend results are private, unranked notes.

## Fracture Tactics: The Far Side

A finite story of five chapters, set after Fracture Chronicles. Walk five realms and a sanctuary, recruit Kai, Ren, Sora and Vex, fight turn-based battles with timed dodges, parries and strikes, awaken every form, learn Ultimates and team Link techniques, and keep the seam.

- **Title:** Continue, New Game (asks before replacing progress), Practice (every encounter, every form, no rewards) and Options.
- **Exploring:** walk to keepers, finds, rest crystals, the world gate and encounter markers. Fights are never random. `M` opens the camp menu: party and equipment, shop and rest, encounter archive, quest log, codex and options.
- **Content:** 21 encounters (9 bosses, 2 of them optional trials), 8 side quests and discoveries, 26 equipment pieces with tempering, 3 supplies, 3 difficulties.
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

Status and what is still unverified: [B43-STATUS.md](docs/project/B43-STATUS.md).

## Fracture Rush

A fast top-down survival run of about **15-18 minutes**. Move, auto-attack, spend Q / E / R abilities, level up with 3-card choices (25 upgrades, Common / Rare / Epic), survive escalating waves in one of **two arenas** (The Gloam Circuit, The Ashen Reliquary), beat the **Fracture Warden at ~8:00** and the **Null Seraph at ~15:00** (final warning at ~14:30). Defeating the Seraph wins the run after a staged death sequence.

### Heroes and transformations

| Hero | Style | Transformations | How each is earned |
|---|---|---|---|
| **Kai** | Versatile fighter | Flarebound (Drive 65+), Cometheart, Stillfire Apex | Cometheart: defeat the Warden as Kai. Stillfire Apex: defeat the Seraph as Kai; in later runs it can be chosen whenever Drive is full. |
| **Ren** | Aggressive melee | Crimson Ascendant | Defeat the Fracture Warden as Ren. |
| **Sora** | Ranged precision | Azure Sovereign | Defeat the Fracture Warden as Sora. |

Unlocks are per hero: a Ren or Sora milestone never unlocks Kai's forms, and Ren and Sora never unlock each other.

### Progression (local only)

Fracture Marks are earned at the end of every run (once per run, never duplicated) and spent in the Armory: 5 starting boons, Reroll and Banish modules, 3 crests. 4 optional Contracts, 16 Feats and per-arena mastery objectives are tracked in the Archives. Boss timings and telegraphs never change with contracts.

## Fracture Rush controls

| Action | Keyboard / mouse | Controller |
|---|---|---|
| Move | WASD / arrows | Left stick / D-pad |
| Aim | Mouse | Right stick |
| Dash | Shift / Space | A |
| Q ability | Q | X |
| E ability (Sora: hold to charge, release to fire) | E | RB / RT |
| R ability | R | LB / LT |
| Transformation / Kai form selector (tap or hold) | F, then 1 / 2 / 3 or click | Y |
| Level-up: pick / reroll / banish | click or 1-3; R rerolls; Shift+1-3 banishes (modules from the Armory) | D-pad + A |
| Pause | Esc | Start |

Settings (Master / Music / Effects / Interface volume, Mute, Reduced Effects, Pause on blur) are stored locally. Touch-screen play is **not** a supported input.

## Requirements and running

- Node.js **20.19+** (22 LTS recommended), npm 10+. Developed and automatically tested on Windows with **Chromium**; other browsers are not verified.
- The built game has no backend, no account, no analytics and no hotlinked assets; it works offline when served (opening `dist/index.html` over `file://` is unsupported).

```powershell
npm ci
npm run dev          # http://127.0.0.1:5173
npm run typecheck
npm test             # Vitest
npm run test:e2e     # Playwright (starts the dev server)
npm run build
npm run preview      # production build, http://127.0.0.1:4173
```

Rush progress lives in the browser's `localStorage` (key `kyntraze-b00-v1`), Tactics progress under `kyntraze-tactics-v1`. The `?qa=1` developer route only works on the dev server and writes a **separate** save (`kyntraze-b00-v1-qa`); production builds contain no QA hooks. Production smoke check: `PROD_URL=http://127.0.0.1:4173 npx playwright test e2e/prod-smoke.spec.ts`. Balance probe (relative evidence, not a player): `BALANCE=1 npx vitest run src/tests/balance.bot.test.ts`.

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
- `src/sim/`: authoritative seeded simulation, independent of React/Phaser.
- `src/game/`: Phaser scenes, rendering, input, audio. `src/bridge/`: UI snapshot bridge. `src/app/`: React shell and screens.
- `src/content/`: heroes, kits, upgrades, enemies, arenas, meta economy.
- `src/tests/`, `e2e/`: Vitest and Playwright suites.
- `art/`, `art-source/`, `prompts/`: source art, rigs, reviews and generation records (not part of the shipped `dist/`). `public/`: runtime assets.
- Batch history: `docs/project/B06-STATUS.md` ... `docs/project/B20-STATUS.md`; older `docs/` pages describe earlier batches and are labelled where stale.
