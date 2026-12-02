# Licensing, provenance and clearance status (B20)

**Status: working title, original project, NOT cleared for commercial distribution.** This page records what is shipped and where it came from. It is not legal advice and it does not clear anything by itself; a rights review is required before selling or publicly distributing the game.

## Code and packages
Project code is original. Runtime and build packages (exact versions in `package-lock.json`): Phaser 4.2.1 (MIT), React / React DOM 19.2.0 (MIT), Vite 7.1.12 (MIT), TypeScript 5.9.3 (Apache-2.0), Vitest 3.2.4 (MIT), Playwright 1.56.1 (Apache-2.0), `@vitejs/plugin-react` (MIT), `@types/*` (MIT). Their license texts must be reproduced in any distributed build per each license; this repository does not yet ship a generated third-party notices file.

## Art
- **Characters (Kai, Ren, Sora), enemies, bosses, arenas, UI, icons, portraits, VFX sprites:** generated with OpenAI Codex ImageGen (model `gpt-6.1-sol`) from original prompts, then cleaned, palette-quantised, rigged (Blender parts rigs) and exported by scripts in this repository. Prompts, logs and hashes sit beside the sources (`art/**/PROVENANCE.md`, `prompts/`, `art/fx-b20/`). Ownership and copyright status of AI-generated imagery depends on jurisdiction and on the generator's terms; **confirm this before commercial release.**
- Reference images passed to the generator are the project's own earlier outputs only.
- B20 hero VFX (Sora lance / charge / bolts / aura, Ren slashes / impacts / aura): ImageGen sheets on black, cut by `scripts/b20-extract-fx.py`; see `art/fx-b20/PROVENANCE-B20.md`.

## Fracture Legends (B44 to B51)
- **Code:** original. The online server and client add no new dependencies; the WebSocket server uses the same `ws` package as Rush co-op.
- **Art:** the 120 cards, the guardians, story scenes, realm maps, icons, portraits, backdrops and creature frames were generated with ImageGen from original prompts (`art/legends/run_b44.py` to `run_b50.py`, processed by `process_b44.py`; source PNGs are gitignored) and show only this project's own characters. No third-party reference art was used. Generated-image terms of use, and whether purely AI-generated art can be protected by copyright, have not been reviewed by a lawyer.
- **Sound:** every Legends cue (including the B51 interface cues) is synthesised in code on the shared audio graph; no samples.
- **Online play:** friend duels send only typed choices and a display name to the configured server. The server stores nothing: rooms live in memory and no account, address or result is kept. The display name is shown to the opponent and is the only personal text sent.
- **Not cleared:** the name, commercial use of the generated art and any use of the card game's mechanics against third-party games have not been reviewed.

## Audio
- **Music (10 cues) and SFX:** original, synthesised procedurally by scripts in `art/audio/` and `art/characters/*/audio` (numpy-style synthesis; no samples, no third-party recordings). B20 post-processed a subset (Ren punch layer, Sora softening); untouched originals are kept in `art/characters/heroes/audio/originals-b19/`.
- No third-party or copyrighted music or sound is included. Music ships as `.ogg`; the browser must support Ogg Vorbis (not verified in Safari).

## Fonts
No font files are bundled. The UI uses a system stack (Bahnschrift, Segoe UI, Inter, system-ui); the look differs by platform.

## Name
`KYNTRAZE: FRACTURE RUSH` is a working title only. No trademark search has been done beyond a preliminary check. Check WIPO / EUIPO / USPTO / UKIPO / Albanian DPPI and storefront collisions before launch. Hero names and likenesses are original; any resemblance to existing characters is unintended and should be reviewed.
