# Ren Form II (Ashen Eclipse) Overdrive aura — P04 owner fix

Replaces the P04 painted whole-fox (art/p04/eclipse-fox, removed): the owner wants Form II's Overdrive to be a contour aura around Ren built
like Form I's Crimson fox, not a separate beast.

- Generator: OpenAI image generation via `scripts/gen-image.py` (owner-authorised Codex ImageGen workflow), run by `prompts.py`.
- Style reference: `art/fx-b26/tails_rest.png` (Form I's own ImageGen sheet, original project art).
- Prompts: `eclipse_<view>-prompt.txt` (rest, stream, flare, back); each sheet holds four loop frames on pure black.
- Processing: `cut.py` (same component cut as `scripts/b26-cut.py`; front/back frames re-centred on the paws; `head<i>` cut from `flare<i>`)
  -> `public/art/fx/ren-eclipse/{rest,stream,flare,back,head}{0..3}.png` + manifest.json. Drawn with ADD blend.
- Original design; no third-party artwork.
