"""Recolour an additive element set onto another ramp (brightness kept, hue replaced): python recolor_set.py <src-folder> <dst-folder> <dark-hex> <mid-hex> <hot-hex>
Folders are under public/art/fx/p03/. Used for form variants of a core set (e.g. Astra's gold set -> her silver-teal Form I)."""
import json, os, shutil, sys
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..")); P = os.path.join(ROOT, "public", "art", "fx", "p03")
src, dst = os.path.join(P, sys.argv[1]), os.path.join(P, sys.argv[2]); os.makedirs(dst, exist_ok=True)
ramp = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in sys.argv[3:6]], np.float32)
for f in os.listdir(src):
    if not f.endswith(".png"): continue
    a = np.array(Image.open(os.path.join(src, f)).convert("RGBA")).astype(np.float32); rgb = a[..., :3]
    lum = (rgb.max(-1) * 0.6 + rgb.mean(-1) * 0.4) / 255.0; t = np.clip(lum, 0, 1) * 2; i = np.clip(np.floor(t).astype(int), 0, 1); u = (t - i)[..., None]
    out = ramp[i] * (1 - u) + ramp[i + 1] * u; a[..., :3] = np.clip(out, 0, 255)
    Image.fromarray(a.astype(np.uint8), "RGBA").save(os.path.join(dst, f), optimize=True)
shutil.copyfile(os.path.join(src, "elements.json"), os.path.join(dst, "elements.json")); print("recoloured", sys.argv[1], "->", sys.argv[2])
