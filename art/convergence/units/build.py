"""Unit paintings of Convergence. Masters <id>.png (1536x1024, local) -> public/art/convergence/units/<id>.webp (16:10 card) and <id>-face.webp (square).
The trait hexes: ../panels/badges.png -> public/art/convergence/ui/hex-0..4.webp (unlit, bronze, silver, gold, prismatic).  Usage: python art/convergence/units/build.py [id ...]"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, "..", "..", "..", "public", "art", "convergence"); OUT = os.path.join(PUB, "units"); UI = os.path.join(PUB, "ui"); os.makedirs(OUT, exist_ok=True); os.makedirs(UI, exist_ok=True)
# the face square of each painting: centre x, centre y, side, as shares of the picture's width, height, height
FACE = {}
exec(open(os.path.join(HERE, "faces.py")).read()) if os.path.exists(os.path.join(HERE, "faces.py")) else None
ids = sys.argv[1:] or [os.path.basename(p)[:-4] for p in sorted(glob.glob(os.path.join(HERE, "*.png")))]
for i in ids:
    im = Image.open(os.path.join(HERE, i + ".png")).convert("RGB").resize((1536, 1024), Image.LANCZOS); x, y, s = FACE.get(i, (.5, .32, .5))
    top = int(np.clip(y * 1024 - 400, 0, 64)); im.crop((0, top, 1536, top + 960)).resize((768, 480), Image.LANCZOS).save(os.path.join(OUT, i + ".webp"), quality=84, method=6)
    h = s * 512; cx, cy = np.clip(x * 1536, h, 1536 - h), np.clip(y * 1024, h, 1024 - h); im.crop((int(cx - h), int(cy - h), int(cx + h), int(cy + h))).resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, i + "-face.webp"), quality=84, method=6)
b = os.path.join(HERE, "..", "panels", "badges.png")
if os.path.exists(b) and not sys.argv[1:]:
    a = np.asarray(Image.open(b).convert("RGB")).astype(np.float32); r, g, bl = a[..., 0], a[..., 1], a[..., 2]; key = np.clip((g - np.maximum(r, bl) - 30) / 110, 0, 1); al = ndimage.gaussian_filter(ndimage.minimum_filter(1 - key, 3), .7); g = np.minimum(g, np.maximum(r, bl) * 1.02 + 255 * (al > .98) * (key < .02))
    lab, n = ndimage.label(al > .5); box = [s for s in ndimage.find_objects(lab) if s[1].stop - s[1].start > 200]; box.sort(key=lambda s: s[1].start); assert len(box) == 5
    for k, (sy, sx) in enumerate(box):
        cx, cy, h = (sx.start + sx.stop) / 2, (box[0][0].start + box[0][0].stop) / 2, 246; cr = (int(cx - h), int(cy - h), int(cx + h), int(cy + h))
        Image.merge("RGBA", [Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).crop(cr) for c in (r, g, bl, al * 255 * (ndimage.maximum_filter(lab == lab[int(cy), int(cx)], 5)))]).resize((160, 160), Image.LANCZOS).save(os.path.join(UI, f"hex-{k}.webp"), quality=90, method=6)
print(len(ids), "units", sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, "*.webp"))) // 1024, "KB")
f = os.path.join(HERE, "..", "panels", "frames.png")
if os.path.exists(f) and not sys.argv[1:]:
    a = np.asarray(Image.open(f).convert("RGB")).astype(np.float32); r, g, bl = a[..., 0], a[..., 1], a[..., 2]; m = np.maximum(r, bl); hard = (g - m) > 150; al = 1 - ndimage.gaussian_filter(ndimage.maximum_filter(hard, 3).astype(np.float32), .6)
    lab, n = ndimage.label(~hard); box = [s for s in ndimage.find_objects(lab) if s[1].stop - s[1].start > 300]; box.sort(key=lambda s: (s[0].start > 512, s[1].start)); assert len(box) == 6, len(box)
    for k, (sy, sx) in enumerate(box):
        near = ndimage.maximum_filter(hard, 7); gg = np.where(near, np.minimum(g, m * (1.0 if k != 1 else 1.25)), g); cr = (sx.start, sy.start, sx.stop, sy.stop)
        Image.merge("RGBA", [Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).crop(cr) for c in (r, gg, bl, al * 255)]).save(os.path.join(UI, "ready.webp" if k == 5 else f"frame-{k + 1}.webp"), quality=90, method=6); print(k, cr)
