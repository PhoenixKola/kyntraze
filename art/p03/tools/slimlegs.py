"""Cut a slim back-view legs sheet (thigh_n, thigh_f, shin_n, shin_f, left to right) into native parts with the direction extractor.
python slimlegs.py <dir-root e.g. art/characters/kai/base/production-other-directions-candidate/north> <sheet.png> [tn_h tf_h sn_h sf_h] [--pal=palette.json]"""
import importlib.util, os, sys
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
spec = importlib.util.spec_from_file_location("ex", os.path.join(ROOT, "art", "characters", "kai", "base", "production-south-candidate", "tools", "extract.py"))
ex = importlib.util.module_from_spec(spec); spec.loader.exec_module(ex)
args = [a for a in sys.argv[1:] if not a.startswith("--pal=")]; palp = [a[6:] for a in sys.argv[1:] if a.startswith("--pal=")]
d, sheet = args[0], args[1]; hs = [float(v) for v in args[2:6]] or [50, 48, 28, 27]
rgb = np.array(Image.open(sheet).convert("RGB")); boxes = sorted(ex.components(~ex.background(rgb)), key=lambda b: b[0])
boxes = [b for b in boxes if (b[2] - b[0]) * (b[3] - b[1]) > 4000]
assert len(boxes) == 4, [b[:4] for b in boxes]
import json
if palp: pal = np.array(json.load(open(palp[0])), np.int32)
else: pal = ex.ref_palette(); pal = np.array([c for c in pal if not (c[0] > 200 and 130 < c[1] < 200 and c[2] < 110)], np.int32)
for name, b, h in zip(("thigh_n", "thigh_f", "shin_n", "shin_f"), boxes, hs):
    scale = (b[3] - b[1]) / h; pad = 8; x0, y0, x1, y1 = max(0, b[0] - pad), max(0, b[1] - pad), b[2] + pad, b[3] + pad
    nat = ex.trim(ex.to_native(rgb[y0:y1, x0:x1].copy(), scale, pal)); Image.fromarray(nat).save(os.path.join(d, "parts", name + ".png")); print(name, nat.shape[1], "x", nat.shape[0])
