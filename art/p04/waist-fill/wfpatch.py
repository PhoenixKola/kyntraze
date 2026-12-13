"""P04 waist gaps: patch the shipped Ren/Vex sheets in place. For each frame the rig shows the waist filler in, render the rig with and
without it; keep only filler regions sandwiched between body (a gap, not a block hanging into open air), and paint them beneath the shipped pixels where the
shipped frame is transparent. Frames whose shipped silhouette does not match the rig render are left untouched and reported.
python wfpatch.py <scripts_dir> <anim.json> <public_dir> <hits.json> <out_dir>  (RIGMOD env) -> json report"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, sys
sys.path.insert(0, sys.argv[1])
import numpy as np, importlib
from PIL import Image
from scipy import ndimage
r = importlib.import_module(os.environ.get("RIGMOD", "drig"))
data = json.load(open(sys.argv[2])); pubdir = sys.argv[3]; hits = json.load(open(sys.argv[4])); outd = sys.argv[5]
man = json.load(open(os.path.join(pubdir, "manifest.json"))); i1 = r.load_images(); i8 = r.load_images(prefilter=True); ids = [p["id"] for p in r.PARTS]
SKIP = {"RunPunchUpper", "RunLower"}; rep = {}
def sandwiched(m, body, reach=24, need=0.6):
    """a gap: most of the region's columns (or rows) have body both before and after it within reach px; a block hanging into air does not"""
    def frac(mm, bb):
        ok = tot = 0
        for j in np.nonzero(mm.any(0))[0]:
            ys = np.nonzero(mm[:, j])[0]; a0, a1 = ys.min(), ys.max(); tot += 1
            ok += bb[max(0, a0 - reach):a0, j].any() and bb[a1 + 1:a1 + 1 + reach, j].any()
        return ok / max(1, tot)
    return max(frac(m, body), frac(m.T, body.T)) >= need
for cn, fl in hits.items():
    if cn in SKIP or cn not in man["animations"]: continue
    a_ = man["animations"][cn]; fw = a_.get("frame_width", man["frame_width"]); fh = a_.get("frame_height", man["frame_height"]); ox, oy = a_.get("origin_px", man["origin_px"])
    sp = os.path.join(pubdir, a_["sheet"]); bp = sp.replace(os.environ.get("WF_PUB", "\0"), os.environ.get("WF_BASE", "\0")); sheet = np.array(Image.open(bp if os.path.exists(bp) else sp).convert("RGBA")); cols = sheet.shape[1] // fw
    clip = next(c for c in data["clips"] if c["name"] == cn); x0 = int(round(r.ROOT[0] - ox)); y0 = int(round(r.ROOT[1] - oy)); st = {"patched": [], "mismatch": [], "open": 0}
    for k, *_ in fl:
        if k >= a_["frames"]: continue
        f = clip["frames"][k]; order = None
        if f.get("far_leg_front"):
            order = {p: n for n, p in enumerate(ids)}
            for p_, q_ in (("shin_f", "shin_n"), ("boot_f", "boot_n"), ("thigh_f", "thigh_n")): order[p_], order[q_] = order[q_], order[p_]
        s0 = dict(f["slots"]); s0["_hide"] = list(s0.get("_hide", [])) + ["waist_fill"]
        A = r.render_final(f["bones"], i1, i8, dict(f["slots"]), order); B = r.render_final(f["bones"], i1, i8, s0, order)
        pad = np.zeros((A.shape[0] + 2 * fh, A.shape[1] + 2 * fw, 4), np.uint8)
        def box(im): p = pad.copy(); p[fh:fh + im.shape[0], fw:fw + im.shape[1]] = im; return p[fh + y0:fh + y0 + fh, fw + x0:fw + x0 + fw]
        A, B = box(A), box(B); fx, fy = (k % cols) * fw, (k // cols) * fh; F = sheet[fy:fy + fh, fx:fx + fw]
        sa, ba = F[..., 3] > 0, B[..., 3] > 0; iou = (sa & ba).sum() / max(1, (sa | ba).sum())
        if iou < 0.95: st["mismatch"].append([k, round(float(iou), 3)]); continue
        D = (np.abs(A.astype(int) - B.astype(int)).sum(-1) > 0) & (A[..., 3] > 0); lab, n = ndimage.label(D, np.ones((3, 3)))
        keep = np.zeros_like(D)
        for c in range(1, n + 1):
            m = lab == c
            if sandwiched(m, B[..., 3] > 0): keep |= m
            else: st["open"] += 1
        tgt = keep & (F[..., 3] < 255)
        if not tgt.any(): continue
        al = F[..., 3:4].astype(float) / 255; out = F.copy()
        out[..., :3] = np.where(tgt[..., None], (F[..., :3] * al + A[..., :3] * (1 - al)).round(), F[..., :3]); out[..., 3] = np.where(tgt, 255, F[..., 3])
        sheet[fy:fy + fh, fx:fx + fw] = out; st["patched"].append([k, int(tgt.sum())])
    if st["patched"]: Image.fromarray(sheet).save(os.path.join(outd, os.path.basename(sp)))
    rep[cn] = st
print(json.dumps(rep))
