"""P04: a hidden waist filler for a directional rig: the torso's own bottom cloth carried EXT px further down, bound to the spine and drawn
beneath every part, so a torso that lifts or tilts off the hips shows jacket instead of a hole. python waist_fill_south.py <south_root> [ext]; the south rig.py places it from the torso pivot"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, sys, os
import numpy as np
from PIL import Image
dp = sys.argv[1]; EXT = int(sys.argv[2]) if len(sys.argv) > 2 else 12
tor = {"img": "torso.png"}; img = np.array(Image.open(os.path.join(dp, "parts", tor["img"])).convert("RGBA"))
ys = np.nonzero(img[..., 3].max(1))[0]; yb = int(ys.max())
hem = next(y for y in range(yb, -1, -1) if (img[y, :, 3] > 0).sum() > 12)   # the last full-width cloth row
row = hem - 2                                                                # a cloth row just above the outline
xs = np.nonzero(img[row, :, 3])[0]; x0, x1 = int(xs.min()) + 2, int(xs.max()) - 2
band = img[row:row + 1, x0:x1 + 1].copy(); band[..., 3] = 255
h = (hem - row + 1) + EXT; out = np.zeros((h, x1 - x0 + 1, 4), np.uint8)
op = img[..., 3] > 0; px = img[op][:, :3].astype(int); lum = px.sum(1)
mid = px[(lum > np.percentile(lum, 20)) & (lum < np.percentile(lum, 60))]                  # the body cloth, not outline or highlights
vals, cnt = np.unique(mid, axis=0, return_counts=True); cloth = vals[cnt.argmax()]
dark = (cloth * 0.72).astype(int); dk = px[lum <= np.percentile(lum, 10)]; dv, dc = np.unique(dk, axis=0, return_counts=True); line = dv[dc.argmax()]   # the torso's own outline colour
out[..., :3] = cloth; out[:3, :, :3] = dark; out[:, 0, :3] = out[:, -1, :3] = line; out[..., 3] = 255
Image.fromarray(out).save(os.path.join(dp, "parts", "waist_fill.png"))
json.dump({"origin": [x0, row]}, open(os.path.join(dp, "parts", "waist_fill.json"), "w"))
print(dp, "fill", out.shape, "origin", [x0, row])
