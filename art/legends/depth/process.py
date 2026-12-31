"""Rift host cards. Originals here -> art/legends/living/{paint,mask}, then run art/legends/living/build.py paint figure. Usage: python art/legends/depth/process.py"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
H = os.path.dirname(os.path.abspath(__file__)); L = os.path.join(H, "..", "living")
for f in sorted(os.listdir(H)):
    if f.endswith(".png"): Image.open(os.path.join(H, f)).convert("RGB").resize((1024, 1024), Image.LANCZOS).save(os.path.join(L, "paint", f[:-4] + ".webp"), quality=92, method=6)
def grey(p, blur): return ndimage.gaussian_filter(np.asarray(Image.open(p).convert("L").resize((512, 512), Image.LANCZOS), np.float32), blur)
for f in sorted(os.listdir(os.path.join(H, "cut"))):
    if not f.endswith(".png"): continue
    a = np.asarray(Image.open(os.path.join(H, "cut", f)).convert("RGB").resize((512, 512), Image.LANCZOS), np.float32); k = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    m = 1 - np.clip((k - 25) / 90, 0, 1); lab, n = ndimage.label(m > .5); size = ndimage.sum(m > .5, lab, range(1, n + 1)); m = m * np.isin(lab, 1 + np.flatnonzero(size > max(size) * .01))
    # how well the cutout lies on its painting, inside the figure: the best shift and how alike they are there
    p, q = grey(os.path.join(H, f), 1.5), a.mean(2); on = m > .9; best = max((float(np.corrcoef(p[on], np.roll(ndimage.gaussian_filter(q, 1.5), (y, x), (0, 1))[on])[0, 1]), y, x) for y in range(-6, 7, 2) for x in range(-6, 7, 2))
    m = np.roll(m, best[1:], (0, 1)); print(f, "alike %.3f shift %d %d" % best, "area %.2f" % m.mean())
    Image.fromarray((ndimage.gaussian_filter(m, .7) * 255).astype(np.uint8)).save(os.path.join(L, "mask", f[:-4] + ".webp"), quality=90, method=6)
