"""which clips show the waist filler: 1x render with and without it, per frame. python wfscan.py <scripts_dir> <anim.json>  (RIGMOD env) -> json {clip: [[frame, px], ...]}"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, sys
sys.path.insert(0, sys.argv[1])
import numpy as np, importlib
r = importlib.import_module(os.environ.get("RIGMOD", "drig"))
data = json.load(open(sys.argv[2])); i1 = r.load_images(); ids = [p["id"] for p in r.PARTS]; out = {}
for c in data["clips"]:
    hits = []
    for k, f in enumerate(c["frames"]):
        order = None
        if f.get("far_leg_front"):
            order = {p: n for n, p in enumerate(ids)}
            for a_, b_ in (("shin_f", "shin_n"), ("boot_f", "boot_n"), ("thigh_f", "thigh_n")): order[a_], order[b_] = order[b_], order[a_]
        s1 = dict(f["slots"]); s0 = dict(f["slots"]); s0["_hide"] = list(s0.get("_hide", [])) + ["waist_fill"]
        a = r.render(f["bones"], i1, 1, s1, order); b = r.render(f["bones"], i1, 1, s0, order)
        dm = np.abs(a.astype(int) - b.astype(int)).sum(-1) > 0; n = int(dm.sum())
        tr = np.pad(a[..., 3] == 0, 1, constant_values=True); nb = tr[:-2, 1:-1] | tr[2:, 1:-1] | tr[1:-1, :-2] | tr[1:-1, 2:]
        if n: hits.append([k, n, int((dm & nb).sum())])
    if hits: out[c["name"]] = hits
print(json.dumps(out))
