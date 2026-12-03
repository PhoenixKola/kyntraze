"""Cuts art/fam/fuse.png (3x4: wrap, crest, flare per species) into public/art/fam/fuse_<id>_<kind>.webp (black keyed to alpha for additive blending)."""
import numpy as np
from PIL import Image
im = Image.open('art/fam/fuse.png').convert('RGB'); W, H = im.size
for r, sp in enumerate(['dragon', 'fox', 'phoenix', 'guardian']):
    for c, kind in enumerate(['wrap', 'crest', 'flare']):
        a = np.asarray(im.crop((c * W // 3, r * H // 4, (c + 1) * W // 3, (r + 1) * H // 4))).astype(np.float32)
        al = np.clip(a.max(2) * 1.35 - 12, 0, 255); rgba = np.dstack([a, al]).astype(np.uint8); s = Image.fromarray(rgba, 'RGBA'); s = s.crop(s.getbbox())
        k = 360 / s.width; s = s.resize((360, max(1, round(s.height * k))), Image.LANCZOS); s.save(f'public/art/fam/fuse_{sp}_{kind}.webp', 'WEBP', quality=88, method=6, exact=True); print(sp, kind, s.size)
