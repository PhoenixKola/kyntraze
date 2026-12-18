# Target C5 — Kai transformed HUD icons

- Source: original ImageGen sheets made by `gen.py` (prompts in `f1/f2/f3-prompt.txt`), with Kai's own form portraits and the B34 medallion icons as style references.
- Masters: `f1.webp`, `f2.webp`, `f3.webp` (webp q95, 4x2 medallions on black).
- `cut.py` floods the black ground into alpha and writes the 96 px icons `public/ui/icons/kai{1,2,3}_*.png`.
- Rejected first takes of F2/F3 drew anime-style hero figures; they were replaced with emblem-only sheets (no faces or characters).
