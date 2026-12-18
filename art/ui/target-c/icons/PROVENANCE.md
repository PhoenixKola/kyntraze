# Target C5 — Kai transformed HUD icons

- Source: original ImageGen sheets made by `gen.py` (prompts in `f1/f2/f3-prompt.txt`), with Kai's own form portraits and the B34 medallion icons as style references.
- Masters: `f1.webp`, `f2.webp`, `f3.webp` (webp q95, 4x2 medallions on black).
- `cut.py` floods the black ground into alpha and writes the 96 px icons `public/ui/icons/kai{1,2,3}_*.png`.
- Rejected first takes of F2/F3 drew anime-style hero figures; they were replaced with emblem-only sheets (no faces or characters).

## Image generation log (reconstructed)

The generator's own PROVENANCE log for this folder was overwritten by mistake; this section restores it from the session output. Codex thread ids are not recoverable.
Codex 0.174.0-alpha.17 (model gpt-6.1-sol) via scripts/gen-image.py, 1774x887 per sheet. Reference images: public/ui/kai-portrait-f{1,2,3}.png, public/ui/icons/ren2_q.png, public/ui/icons/sora2_e.png. Prompts: the current f*-prompt.txt (the rejected takes used the earlier text that still allowed figures).

| Sheet | When | Seconds | Outcome |
|---|---|---|---|
| f1 | 2026-12-18 ~03:02 local | 59.4 | kept |
| f2 | 2026-12-18 ~03:02 local | 54.4 | rejected (drew an anime hero figure in tile 3) |
| f3 | 2026-12-18 ~03:02 local | 64.4 | rejected (anime hero figures, too purple) |
| f2 | 2026-12-18 ~03:04 local | 44.4 | kept |
| f3 | 2026-12-18 ~03:04 local | 64.3 | kept |
