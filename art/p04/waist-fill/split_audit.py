"""frames whose silhouette breaks into 2+ large pieces (a body split): python split_audit.py <out.json>"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
P = "public/art"; res = {}; MIN = int(os.environ.get("MINPX", "120"))
sets = [s for s in sorted(os.listdir(P)) if s.split("-")[0] in ("kai", "ren", "sora", "vex", "astra")]
for s in sets:
    for d in ("east", "west", "north", "south"):
        mp = f"{P}/{s}/{d}/manifest.json"
        if not os.path.exists(mp): continue
        m = json.load(open(mp))
        for clip, a in m["animations"].items():
            fw = a.get("frame_width", m["frame_width"]); fh = a.get("frame_height", m["frame_height"])
            im = np.array(Image.open(f"{P}/{s}/{d}/{a['sheet']}").convert("RGBA")); cols = im.shape[1] // fw; bad = []
            for i in range(a["frames"]):
                f = im[(i // cols) * fh:(i // cols + 1) * fh, (i % cols) * fw:(i % cols + 1) * fw, 3] > 0
                lab, n = ndimage.label(f, structure=np.ones((3, 3)))
                if n < 2: continue
                sizes = sorted(ndimage.sum(f, lab, range(1, n + 1)), reverse=True)
                if len(sizes) > 1 and sizes[1] >= MIN: bad.append([i, int(sizes[0]), int(sizes[1])])
            if bad: res[f"{s}/{d}/{clip}"] = bad
json.dump(res, open(sys.argv[1], "w"), indent=0)
from collections import Counter
c = Counter(k.split("/")[0] for k in res); f = Counter(k.split("/")[0] for k, v in res.items() for _ in v)
print("clips:", dict(c)); print("frames:", dict(f))
