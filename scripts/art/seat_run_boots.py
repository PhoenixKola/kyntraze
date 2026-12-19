"""Seat Kai's boots under the trouser cuffs through the side-view run (clips Run and RunLower): a fixed boot offset fits the standing pose only, so a
tilted shin leaves the shaft beside its cuff. Writes a per-frame boot loc / rot into the committed anim-data.json; idempotent.

  python scripts/art/seat_run_boots.py base|f1|f2 east|west [--apply] [--preview out.png]
Then: clipstage.py render-rig kai FORM --dir DIR --only Run RunLower, and publish --pixels replace."""
import argparse, json, math, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); K = os.path.join(ROOT, "art", "characters", "kai")
TREES = {"base": os.path.join(K, "base", "production-other-directions-candidate"), "f1": os.path.join(K, "form-i"), "f2": os.path.join(K, "form-ii")}
CODE = os.path.join(TREES["base"], "scripts")
SINK = 5.0        # px of boot shaft hidden inside the cuff
TILT = 0.45       # share of the shin's backward tilt past 20 degrees that a lifted trailing boot follows (heel up, toe down)
PLANT = 1.5       # a sole this close to the lowest sole of the clip stays at its height

ap = argparse.ArgumentParser(); ap.add_argument("form", choices=TREES); ap.add_argument("dir", choices=["east", "west"]); ap.add_argument("--apply", action="store_true"); ap.add_argument("--preview"); a = ap.parse_args()
os.environ.update(KAI_ROOT=TREES[a.form], KAI_DIR=a.dir); sys.dont_write_bytecode = True; sys.path.insert(0, CODE)
import drig as r  # noqa: E402

PATH = os.path.join(TREES[a.form], a.dir, "rig", "anim-data.json"); data = json.load(open(PATH)); imgs = r.load_images(); part = {p["id"]: p for p in r.PARTS}

def points(W, pid):
    A0, t0 = r.part_rest(part[pid]); A, t, _ = W[part[pid]["bone"]]; ys, xs = np.nonzero(imgs[pid][0][..., 3] > 127)
    return (A @ (A0 @ np.stack([xs + .5, ys + .5]) + t0[:, None]) + t[:, None]).T

def cuff(W, s):
    q = points(W, f"shin_{s}"); ang = math.radians(r.world_angle(W, f"shin_{s}")); ax = np.array([math.sin(ang), math.cos(ang)]); u = q @ ax
    return q[u > u.max() - 4].mean(0), ax

def shaft(W, s):
    """centre of the boot's opening (top rows of its art) in world px"""
    im = imgs[f"boot_{s}"][0][..., 3] > 127; y0 = np.nonzero(im.any(1))[0][0]; xs = np.nonzero(im[y0 + 2])[0]
    A0, t0 = r.part_rest(part[f"boot_{s}"]); A, t, _ = W[f"boot_{s}"]; return A @ (A0 @ np.array([xs.mean() + .5, y0 + .5]) + t0) + t

for clip in (c for c in data["clips"] if c["name"] in ("Run", "RunLower")):
    for f in clip["frames"]:
        for s in "nf":
            b = f["bones"][f"boot_{s}"]; b["loc"] = [0, 0]; b["rot"] = round(-r.world_angle(r.fk(f["bones"]), f"shin_{s}"), 5)
    low = max(r.fk(f["bones"])[f"boot_{s}"][0].dot(r.BONES[f"boot_{s}"][1])[1] + r.fk(f["bones"])[f"boot_{s}"][1][1] for f in clip["frames"] for s in "nf")
    for i, f in enumerate(clip["frames"]):
        for s in "nf":
            ch = f["bones"]; b = ch[f"boot_{s}"]; W = r.fk(ch); head = r.apply(W, f"boot_{s}", r.BONES[f"boot_{s}"][1]); planted = head[1] > low - 4 - PLANT
            sh = r.world_angle(W, f"shin_{s}"); back = -1 if a.dir == "east" else 1
            if not planted and sh * back > 20: b["rot"] = round(b["rot"] + back * (sh * back - 20) * TILT, 5); W = r.fk(ch)
            end, ax = cuff(W, s); d = end - ax * SINK - shaft(W, s)
            if planted: d[1] = 0.0
            else: d[1] = float(np.clip(d[1], -8, 2))
            d = np.round(d); P = W[f"shin_{s}"][0]; b["loc"] = [round(float(v), 4) for v in np.linalg.inv(P) @ d]
            if clip["name"] == "Run": print(i, s, "shin", round(sh), "planted" if planted else "lifted", "move", d.tolist())

if a.preview:
    clip = next(c for c in data["clips"] if c["name"] == "Run"); i8 = r.load_images(True); cells = []
    for f in clip["frames"]:
        order = None
        if f.get("far_leg_front"):
            ids = [p["id"] for p in r.PARTS]; order = {i: k for k, i in enumerate(ids)}
            for p_, q_ in (("shin_f", "shin_n"), ("boot_f", "boot_n"), ("thigh_f", "thigh_n")): order[p_], order[q_] = order[q_], order[p_]
        im = Image.fromarray(r.render_final(f["bones"], r.load_images(), i8, f.get("slots"), order)); cx = int(r.ROOT[0]); cells.append(im.crop((cx - 45, r.CANVAS[1] - 100, cx + 55, r.CANVAS[1])).resize((400, 400), 0))
    W = Image.new("RGB", (1640, 820), (0, 190, 170))
    for i, c in enumerate(cells): W.paste(c, (i % 4 * 410, i // 4 * 410), c)
    W.save(a.preview)
if a.apply: json.dump(data, open(PATH, "w"), indent=1); print("wrote", os.path.relpath(PATH, ROOT))
