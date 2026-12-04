# Fracture Arena (B62) - design

A physics-driven, top-down celestial arena sport inside KYNTRAZE. Fracture Rush and every other mode are unchanged; Arena has its own root, save key (`kyntraze-arena-v1`) and server route (`/arena`).

## Rules
- Field 1600x900, team 0 attacks right. 3v3, 2v2, 1v1 and practice. Core (ball) physics, walls, goals, boost pads and zones are identical in all four stadiums (Aetherfall, Gloam Circuit, Ashen Coliseum, Paradox Pavilion); stadiums differ only in art.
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
- **Practice Academy:** eight state-checked drills with gold/silver/limit medals, plus freeplay. Practice never records match stats.
- **Online private rooms:** 2-6 humans, bots fill the rest.
- **Heroes, Records (16 milestones), Cosmetics** (emblems, banners, cores, trails, celebrations; equipped items appear in matches).

## Online protocol (version 1)
- Server runs the real `Match` at 60 Hz with a fixed accumulator and sends compact 20 Hz snapshots with events and the last acknowledged input sequence.
- Client sends input frames (monotonic sequence). Server queues, merges when more than 10 are waiting and neutralises input that is older than 250 ms. A disconnected player is replaced by a bot after a grace period and gets their seat back with a 48-hex reconnect token held in memory only.
- Client renders remote players and the core about 100 ms behind (interpolation) and predicts only its own movement with a decaying correction offset. Goals, score and clock are never predicted.
- Handshake checks protocol version and a hash of the tuning data (`contentHash()`), so mismatched builds refuse to play together.
- Abuse limits: per-connection rate buckets, room-code guess lockout, room, connection and per-IP caps, size-limited frames, health at `/arena/health`.
- Host leaving migrates host. Rooms live in memory only; nothing about players is stored.

## Accessibility and options
Reduced motion and reduced effects, colour-blind palette, replay toggle, aim assist, UI/music/effects volume, rebindable controls. All menus are keyboard reachable.
