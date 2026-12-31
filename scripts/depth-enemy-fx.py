"""Slices art/enemies/depth/x_fx.png (4x2 on green) -> public/art/b22/rift_*.png. The three fire poses share a canvas and a ground line."""
import importlib.util, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "depth-enemy-art.py"), encoding="utf8").read().replace("\nmain()\n", "\n")
g = {"__file__": os.path.join(HERE, "depth-enemy-art.py")}
exec(compile(src, "depth-enemy-art", "exec"), g)
a = g["key"](os.path.join(g["SRC"], "x_fx.png"))
a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]))
c = g["cells"](a, 4, 2)
box = lambda x: Image.fromarray(x, "RGBA").getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox()


def put(name, arr, b, w):
    im = Image.fromarray(arr, "RGBA").crop(b).convert("RGBa")
    q = w / im.width
    im.resize((w, max(1, round(im.height * q))), Image.LANCZOS).convert("RGBA").save(os.path.join(g["DST"], name + ".png"), optimize=True)


for n, i, w in [("rift_shell", 0, 110), ("rift_hook", 4, 96), ("rift_link", 5, 64), ("rift_mound", 6, 150), ("rift_crater", 7, 170)]:
    put(n, c[i], box(c[i]), w)
fires = [c[1], c[2], c[3]]
bs = [box(f) for f in fires]
floor = max(b[3] for b in bs)
W = a.shape[1] // 4
top = min(b[1] for b in bs)
for i, (f, b) in enumerate(zip(fires, bs)):
    mid = i * W + W + W // 2
    put(f"rift_fire{i}", f, (mid - 205, top, mid + 205, floor), 150)
