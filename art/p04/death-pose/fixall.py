"""patch Death in every rig's anim-data copy, build numpy sheets + a review grid of chosen frames. python fixall.py <dirs csv> <frames csv> <grid.png> [write]"""
import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, subprocess, sys
import numpy as np
from PIL import Image
from rigs import rigs
S = WORK; D = os.path.dirname(os.path.abspath(__file__)); POSES = json.load(open(f"{D}/poses.json")); SHIFT = json.load(open(f"{D}/shift.json")) if os.path.exists(f"{D}/shift.json") else {}
dirs = sys.argv[1].split(","); fidx = [int(x) for x in sys.argv[2].split(",")]; write = len(sys.argv) > 4 and sys.argv[4] == "write"
def mirror(p): return {(k[:-1] + ("f" if k.endswith("n") else "n") if k[-2:] in ("_n", "_f") else k): ({**v, **({"rot": -v["rot"]} if "rot" in v else {}), **({"dloc": [-v["dloc"][0], v["dloc"][1]]} if "dloc" in v else {})}) for k, v in p.items()}
def lerp(a, b, t): dd = (b - a + 180) % 360 - 180; return a + dd * t
cells = []
for pub, d, mod, sd, env, anim in rigs():
    if d not in dirs: continue
    if os.environ.get("ONLY") and pub not in os.environ["ONLY"].split(","): continue
    spec = POSES["east"] if d == "west" else POSES[d]; pose = json.loads(json.dumps(mirror(spec["pose"]) if d == "west" else spec["pose"])); start, full = spec["start"], spec["full"]
    ov = POSES.get("over", {}).get(pub.split("-")[0], {}).get(d, {})
    if ov: pose.update(json.loads(json.dumps(ov)))
    sx = SHIFT.get(f"{pub}/{d}", 0)
    if sx: pose.setdefault("root", {}).setdefault("dloc", [0, 0]); pose["root"]["dloc"] = [pose["root"]["dloc"][0] + sx, pose["root"]["dloc"][1]]
    data = json.load(open(anim)); clip = next(c for c in data["clips"] if c["name"] == "Death"); F = clip["frames"]
    def setp(fr, pz, t):
        fr = json.loads(json.dumps(fr))
        for b, v in pz.items():
            if b not in fr["bones"]: continue
            bo = fr["bones"][b]
            if "rot" in v: bo["rot"] = round(lerp(bo["rot"], v["rot"], t), 5)
            if "sy" in v: bo["sy"] = round(bo["sy"] + (v["sy"] - bo["sy"]) * t, 5)
            if "dloc" in v: bo["loc"] = [round(bo["loc"][k] + v["dloc"][k] * t, 3) for k in (0, 1)]
        return fr
    def mix(fa, fb, t, like):
        out = json.loads(json.dumps(like))
        for b in out["bones"]:
            if b not in fa["bones"] or b not in fb["bones"]: continue
            A, B = fa["bones"][b], fb["bones"][b]
            out["bones"][b] = {"rot": round(lerp(A["rot"], B["rot"], t), 5), "loc": [round(A["loc"][k] + (B["loc"][k] - A["loc"][k]) * t, 3) for k in (0, 1)], "sy": round(A["sy"] + (B["sy"] - A["sy"]) * t, 5)}
        return out
    SET = setp(F[-1], pose, 1.0); SET["far_leg_front"] = 0
    side = d in ("east", "west"); sg = -1 if d == "west" else 1
    if side:
        bk = {"thigh_n": {"rot": 22 * sg}, "shin_n": {"rot": -40 * sg}, "boot_n": {"rot": 18 * sg}, "thigh_f": {"rot": 16 * sg}, "shin_f": {"rot": -32 * sg}, "boot_f": {"rot": 16 * sg}, "root": {"dloc": [0, 6]}}
        if d == "west": bk = {(k[:-1] + ("f" if k.endswith("n") else "n") if k[-2:] in ("_n", "_f") else k): v for k, v in bk.items()}
        for k in ("thigh_n", "shin_n", "thigh_f", "shin_f"): bk[k]["sy"] = 1
        BK = setp(F[2], bk, 1.0); keep = 3; seq = [mix(F[2], BK, 0.6, F[3]), BK]
    else:
        bk = {"thigh_n": {"sy": 0.86}, "shin_n": {"sy": 0.9}, "thigh_f": {"sy": 0.86}, "shin_f": {"sy": 0.9}, "spine": {"rot": 0}, "root": {"dloc": [0, 8]}}
        BK = setp(F[0], bk, 1.0); keep = 1; seq = [mix(F[0], BK, 0.35, F[1]), mix(F[0], BK, 0.7, F[2]), BK, BK]
    for s_ in (0.1, 0.25, 0.45, 0.7, 0.9, 1.0): seq.append(mix(BK, SET, s_, SET))
    bounce = setp(SET, {"root": {"dloc": [0, -3], "rot": SET["bones"]["root"]["rot"] - 4 * (1 if SET["bones"]["root"]["rot"] > 0 else -1)}}, 1.0)
    seq += [bounce, mix(bounce, SET, 0.6, SET)]
    while keep + len(seq) < len(F): seq.append(SET)
    for i, fr in enumerate(seq):
        k = keep + i; fr["slots"] = F[k]["slots"] if k < 10 else {**F[-1]["slots"], **spec.get("slots", {})}; fr["planted_err"] = F[k].get("planted_err", {}); F[k] = fr
    tmp = f"{S}/fx/{pub}_{d}.json"; os.makedirs(f"{S}/fx", exist_ok=True); json.dump(data, open(tmp, "w"), indent=1)
    out = f"{S}/fx/{pub}_{d}.png"
    r = subprocess.run([sys.executable, f"{D}/dsheet2.py", sd, tmp, out], env=dict(os.environ, RIGMOD=mod, **env), capture_output=True, text=True, cwd=sd)
    if r.returncode: print(pub, d, "ERR", r.stderr[-400:]); continue
    info = json.loads(r.stdout.strip().splitlines()[-1]); json.dump(info, open(f"{S}/fx/{pub}_{d}.info.json", "w"))
    print("M", pub, d, info["last_x"][0], info["canvas"][0] - 1 - info["last_x"][1], info["last_y"], info["canvas"][1])
    sh = Image.open(out); fw = info["frame_width"]; n = sh.width // fw
    for i in fidx: cells.append(sh.crop(((i if i >= 0 else n + i) * fw, 0, ((i if i >= 0 else n + i) + 1) * fw, sh.height)))
    if write: json.dump(data, open(anim, "w"), indent=1)
cw = max(c.width for c in cells); ch = max(c.height for c in cells); per = int(os.environ.get("COLS", "6")); rows = (len(cells) + per - 1) // per
g = Image.new("RGBA", (cw * per, ch * rows), (70, 70, 82, 255))
for k, c in enumerate(cells): g.alpha_composite(c, ((k % per) * cw, (k // per) * ch + ch - c.height))
g.resize((g.width * 2, g.height * 2), Image.NEAREST).save(sys.argv[3]); print("ok", rows)
