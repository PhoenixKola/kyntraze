# Fracture Arena (B62) - design

A physics-driven, top-down celestial arena sport inside KYNTRAZE. Fracture Rush and every other mode are unchanged; Arena has its own root, save key (`kyntraze-arena-v1`) and server route (`/arena`).

## Rules
- Field 2400x1350 with a camera that follows the player and a small map, team 0 attacks right. 3v3, 2v2, 1v1 and practice. Core (ball) physics, walls, goals, boost pads and zones are identical in all four stadiums (Aetherfall, Gloam Circuit, Ashen Coliseum, Paradox Pavilion); stadiums differ only in art.
- Match: 5:00 default, overtime 2:00 then a shoot-out. Optional goal limit.
- Heroes: Kai (Striker), Ren (Interceptor), Sora (Playmaker), Vex (Defender). 13 kits across 9 awakening forms. Resonance builds from passes, saves and strikes and unlocks forms mid-match. Each hero has a bound celestial familiar.
- Controls: move, aim, boost, strike (tap or charge), dash, three abilities. Keyboard/mouse, gamepad, split keyboard for local 2P. All bindings are remappable.

## Architecture
- `src/arena/core/`: pure deterministic TypeScript, 60 Hz fixed step, seeded RNG. `Match` has serialize/restore. No DOM, no clocks. Bots (`bot.ts`, three difficulties) only produce `Input`.
- `src/arena/presentation/`: canvas `ArenaView`, `Presenter` (feed, goal banner, sound cues, replay ring buffer) shared by offline and online sessions, input devices, audio.
- `src/arena/ui/`: React screens (Home, Setup, Match, End, Cup, Train, Heroes, Records, Options, Online) wired by `ArenaRoot` through a small `ModeApi`/`MatchCtx` contract so every mode shares one match screen and one results screen.
- `src/arena/save/`: versioned profile with backup and quarantine, export/import, reset. `?unlock=all` uses a separate key and never writes the real save.
- `src/arena/net/` + `src/server/arena/`: authoritative online play.

## Modes
- **Quick Play** with setup (format, hero, teammates, stadium, difficulty, rules, local second player).
- **Fracture Cup:** six clubs, five fixtures (circle-method schedule). CPU fixtures use a seeded strength model. 3 points for a win, 2 for a shoot-out win, 1 for a shoot-out loss. Ties: goal difference, goals for, name. Cup state persists and resumes.
- **Practice Academy:** 26 state-checked drills in three groups (the last one asks for a whole chain) with gold/silver/limit medals, plus freeplay. Practice never records match stats.
- **Online private rooms:** 2-6 humans, bots fill the rest.
- **Heroes, Records (16 milestones), Cosmetics** (emblems, banners, cores, trails, celebrations; equipped items appear in matches).

## Feel rules (rules version 2)

- A press that comes up to 0.15 s too early is remembered and fires as soon as it can (strike, pass, dash, abilities, awakening).
- A strike pressed during a dash, or up to 0.08 s after it, is a dash strike: no wind-up, more power, a wide arc.
- The core leaves exactly along the aim. Passes look for a teammate near the aim and lead them.
- Light aim help (option, on by default) only turns a strike that would just miss into the goal mouth. It travels with the input, so the server judges the same strike.
- The goal mouth is 210 units. A shot that brushes a defender still belongs to the shooter. Bots keep one player home in 3v3.
- Hit pauses and slow motion exist only offline and never change the rules.

## The sky and the skill moves (rules version 8)

- **Two floors.** A tap on dash is a dash; holding it takes off (20 boost, then 20 per second). Letting go comes down. Players and core only touch what is on their own floor. Launch pads send players and core up. The sky rings above the goals count 2 points.
- **Dive.** Slide while flying: a dive with a slam that stuns whoever stands below. Through a core in the sky it is a meteor, the fastest shot of all.
- **Slide** (right mouse button). Costs 12 boost, wins the core from its owner, and costs a moment when it misses.
- **Supersonic.** About a second of boost without braking. It steers wide, a wall ends it, and it knocks a rival out for 1.2 s; that rival is then safe for 3 s. A dash or a slide gets out of the way, and a magnet tapped at the hit turns it round.
- **Tricks** (`core/chain.ts`). Each has a condition, a counter, a cost and a reward. A new trick in a chain pays more resonance, a repeated one 30 %. The chain ends 3.5 s after the last trick.
- **Bots** (`core/botSkill.ts`) use the same inputs; how often and how well depends on the difficulty.
- **Pictures.** Slide and knockout have clips of their own in every form. The base heroes also have their own sky clips; the forms use their flight clips. `CLIP_ALIAS` in `presentation/assets.ts` decides, and `keys-clips.test.ts` checks that nobody falls back.
- **Regalia** (wings, tails, cloaks) is off on the pitch unless the option is on.
- Layers: `core/levels.ts` (floors), `core/moves.ts` (supersonic, slide, flight), `presentation/sky.ts` (clouds and rings), `presentation/minimap.ts`, `core/lessons.ts` (drills for the new moves).

## Online protocol (version 5)
- Server runs the real `Match` at 60 Hz with a fixed accumulator and sends compact 20 Hz snapshots with events and the last acknowledged input sequence.
- Client sends input frames (monotonic sequence). Server queues, merges when more than 10 are waiting and neutralises input that is older than 250 ms. A disconnected player is replaced by a bot after a grace period and gets their seat back with a 48-hex reconnect token held in memory only.
- Client renders remote players and the core about 100 ms behind (interpolation) and predicts only its own movement with a decaying correction offset. Goals, score and clock are never predicted.
- Handshake checks protocol version and a hash of the tuning data (`contentHash()`), so mismatched builds refuse to play together.
- Abuse limits: per-connection rate buckets, room-code guess lockout, room, connection and per-IP caps, size-limited frames, health at `/arena/health`.
- Host leaving migrates host. Rooms live in memory only; nothing about players is stored.

## Accessibility and options
Reduced motion and reduced effects, colour-blind palette, replay toggle, aim assist, UI/music/effects volume, rebindable controls. All menus are keyboard reachable.
