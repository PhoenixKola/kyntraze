import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, hashlib, shutil, glob, re
from rigs import rigs
R = ROOT; P = f"{R}/public/art"; S = WORK; D = os.path.dirname(os.path.abspath(__file__))
h = lambda p: hashlib.sha1(open(p, "rb").read()).hexdigest()
art = {}
for p in glob.glob(f"{R}/art/**/*_death.png", recursive=True): art.setdefault(h(p), []).append(p.replace("\\", "/"))
def patch_manifest(mp, info):
    t = open(mp, "rb").read().decode(); m = json.loads(t)
    fmt = next(((ind, ea, tail, crlf) for ind in (1, 2) for ea in (True, False) for tail in ("", "\n") for crlf in (True, False)
                if (lambda s: s.replace("\n", "\r\n") if crlf else s)(json.dumps(m, indent=ind, ensure_ascii=ea) + tail) == t), None)
    if not fmt: print("  FORMAT?", mp); return
    a = m["animations"]["Death"]; a["frame_width"], a["frame_height"], a["origin_px"] = info["frame_width"], info["frame_height"], info["origin_px"]
    s = json.dumps(m, indent=fmt[0], ensure_ascii=fmt[1]) + fmt[2]
    open(mp, "wb").write((s.replace("\n", "\r\n") if fmt[3] else s).encode())
n = 0
for pub, d, mod, sd, env, anim in rigs():
    mp = f"{P}/{pub}/{d}/manifest.json"; m = json.load(open(mp)); sheet = f"{P}/{pub}/{d}/{m['animations']['Death']['sheet']}"
    info = json.load(open(f"{S}/fx/{pub}_{d}.info.json")); src = f"{S}/fx/{pub}_{d}.png"
    twins = art.get(h(sheet), [])
    for t in twins:
        shutil.copyfile(src, t); am = next((c for c in (os.path.join(os.path.dirname(t), "manifest.json"), os.path.join(os.path.dirname(os.path.dirname(t)), "manifest.json")) if os.path.exists(c)), "")
        if os.path.exists(am) and "Death" in json.load(open(am)).get("animations", {}): patch_manifest(am, info)
        else: print("  no art manifest for", t)
    shutil.copyfile(src, sheet); patch_manifest(mp, info); n += 1
    print(pub, d, "twins", len(twins))
print("published", n)
