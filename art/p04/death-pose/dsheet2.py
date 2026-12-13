"""numpy Death sheet from an anim-data json (directional rig): python dsheet.py <scripts_dir> <anim.json> <out.png> -> prints frame json"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, sys
sys.path.insert(0, sys.argv[1])
import numpy as np
from PIL import Image
import importlib; r = importlib.import_module(os.environ.get("RIGMOD", "drig"))
data = json.load(open(sys.argv[2])); clip = next(c for c in data["clips"] if c["name"] == "Death")
i1 = r.load_images(); i8 = r.load_images(prefilter=True); ids = [p["id"] for p in r.PARTS]; frs = []
for f in clip["frames"]:
    order = None
    if f.get("far_leg_front"):
        order = {p: n for n, p in enumerate(ids)}
        for a_, b_ in (("shin_f", "shin_n"), ("boot_f", "boot_n"), ("thigh_f", "thigh_n")): order[a_], order[b_] = order[b_], order[a_]
    frs.append(r.render_final(f["bones"], i1, i8, dict(f["slots"]), order))
yy, xx = np.nonzero(np.any(np.stack([f[..., 3] > 0 for f in frs]), 0))
cx0, cx1, cy0, cy1 = max(0, xx.min() - 2), min(r.CANVAS[0], xx.max() + 3), max(0, yy.min() - 2), min(r.CANVAS[1], yy.max() + 3)
if (cx1 - cx0) % 2: cx0 = max(0, cx0 - 1)
cw, chh = cx1 - cx0, cy1 - cy0; sheet = Image.new("RGBA", (cw * len(frs), chh))
for i, f in enumerate(frs): sheet.paste(Image.fromarray(f[cy0:cy1, cx0:cx1]), (i * cw, 0))
sheet.save(sys.argv[3])
_ly, _lx = np.nonzero(frs[-1][..., 3] > 0)
print(json.dumps({"last_x": [int(_lx.min()), int(_lx.max())], "last_y": [int(_ly.min()), int(_ly.max())], "canvas": list(r.CANVAS), "frame_width": int(cw), "frame_height": int(chh), "origin_px": [float(r.ROOT[0] - cx0), float(r.ROOT[1] - cy0)], "edge": bool(cx0 <= 0 or cx1 >= r.CANVAS[0] or cy0 <= 0 or cy1 >= r.CANVAS[1]), "touch": [bool(any((f[:, 0, 3] > 0).any() for f in frs)), bool(any((f[:, -1, 3] > 0).any() for f in frs)), bool(any((f[0, :, 3] > 0).any() for f in frs)), bool(any((f[-1, :, 3] > 0).any() for f in frs))]}))
