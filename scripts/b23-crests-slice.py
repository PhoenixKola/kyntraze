"""Slices art/crests/source/crests.png (ImageGen, 4x2 sheet on magenta) into public/ui/crests/crest_<form>.png (256 px) + crest_<form>_s.png (96 px). Order = row-major. crests_b.png (2x2) holds the four newer forms."""
import os, sys
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, "public", "ui", "crests")
SHEETS = {"crests.png": (4, 2, ["flarebound", "cometheart", "stillfire", "crimson_ascendant", "azure_sovereign", "riftbound", "voidheart_exile"]),
          "crests_b.png": (2, 2, ["ashen_eclipse", "eventide_seraph", "astral_dominion", "singularity_empress"])}
os.makedirs(OUT, exist_ok=True)


def sliced(src, cols, rows, forms):
    a = np.array(Image.open(os.path.join(ROOT, "art", "crests", "source", src)).convert("RGBA")).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    key = (r > 170) & (b > 170) & (g < 110) & (np.abs(r - b) < 70)
    alpha = np.where(key, 0, 255).astype(np.uint8)
    # soften the 1 px fringe: pixels next to the key that are still pinkish lose their magenta tint
    near = np.zeros_like(key)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): near |= np.roll(np.roll(key, dy, 0), dx, 1)
    pink = near & ~key & (r > g + 40) & (b > g + 40)
    alpha[pink] = 120; r2, g2, b2 = r.copy(), g.copy(), b.copy(); r2[pink] = np.minimum(r2[pink], g2[pink] + 20); b2[pink] = np.minimum(b2[pink], g2[pink] + 20)
    img = np.dstack([r2, g2, b2, alpha]).astype(np.uint8); H, W = img.shape[:2]; cw, ch = W // cols, H // rows
    for i, f in enumerate(forms):
        cell = img[(i // cols) * ch:(i // cols + 1) * ch, (i % cols) * cw:(i % cols + 1) * cw]; im = Image.fromarray(cell, "RGBA"); bb = im.getbbox(); im = im.crop(bb)
        s = max(im.size); sq = Image.new("RGBA", (s, s), (0, 0, 0, 0)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
        sq.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"crest_{f}.png")); sq.resize((96, 96), Image.LANCZOS).save(os.path.join(OUT, f"crest_{f}_s.png")); print(f, bb)


for src, (cols, rows, forms) in SHEETS.items():
    if not sys.argv[1:] or src in sys.argv[1:]: sliced(src, cols, rows, forms)
