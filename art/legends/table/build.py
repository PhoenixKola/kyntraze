"""The Legends duel table: masters in this folder -> public/art/legends/table. Usage: python art/legends/table/build.py [folder with new PNGs]
table_* and pt_* are plain paintings; tb_* sit on flat green, which is cut out, despilled and trimmed."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "..", "..", "public", "art", "legends", "table"); os.makedirs(OUT, exist_ok=True)
SIZE = {"tb_turn": 420, "tb_slot": 300, "tb_slot_foe": 300, "tb_ring": 360, "tb_ring_foe": 360, "tb_gem": 64, "tb_attack": 200, "tb_awaken": 200, "tb_fuse": 200, "tb_skull": 200}
if len(sys.argv) > 1 and sys.argv[1]:
    for f in sorted(os.listdir(sys.argv[1])):
        if f.endswith(".png") and not f.startswith("ref"): Image.open(os.path.join(sys.argv[1], f)).convert("RGB").save(os.path.join(HERE, f[:-4] + ".webp"), quality=94, method=6)

def cut(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    key = np.clip((g - np.maximum(r, b) - 24) / 90, 0, 1); alpha = 1 - key
    g2 = np.minimum(g, np.maximum(r, b) + 6)
    out = np.dstack([r, np.where(key > 0, g2, g), b, alpha * 255]).clip(0, 255).astype(np.uint8)
    img = Image.fromarray(out, "RGBA"); m = img.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8)); img.putalpha(m)
    return img.crop(m.point(lambda v: 255 if v > 40 else 0).getbbox())

only = [a for a in sys.argv[2:]]
for f in sorted(os.listdir(HERE)):
    if not f.endswith(".webp") or (only and f[:-5] not in only): continue
    n = f[:-5]; im = Image.open(os.path.join(HERE, f)).convert("RGB")
    if n.startswith("table_"): im = im.resize((1600, 900), Image.LANCZOS); q = 82
    elif n.startswith("pt_"): im = im.resize((256, 256), Image.LANCZOS); q = 86
    else:
        im = cut(im); w = SIZE[n]; im = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS); q = 90
    im.save(os.path.join(OUT, f), quality=q, method=6); print(n, im.size, os.path.getsize(os.path.join(OUT, f)) // 1024, "KB")
