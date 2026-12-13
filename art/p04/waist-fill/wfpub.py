import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, hashlib, shutil, glob
R = ROOT; P = f"{R}/public/art"; S = WORK; D = os.path.dirname(os.path.abspath(__file__))
h = lambda p: hashlib.sha1(open(p, "rb").read()).hexdigest()
idx = {}
for p in glob.glob(f"{R}/art/**/*.png", recursive=True) + glob.glob(f"{P}/**/*.png", recursive=True):
    if "/outfits/" in p.replace("\\", "/"): continue
    idx.setdefault(h(p), []).append(p.replace("\\", "/"))
done = []; names = set()
for src in glob.glob(f"{S}/wfout/**/*.png", recursive=True):
    src = src.replace("\\", "/"); rel = src.split("/wfout/")[1]; pub, d, name = rel.split("/")[0], rel.split("/")[1], rel.split("/")[-1]
    m = json.load(open(f"{P}/{pub}/{d}/manifest.json")); sheet = next(f"{P}/{pub}/{d}/{a['sheet']}" for a in m["animations"].values() if os.path.basename(a["sheet"]) == name)
    for t in idx.get(h(sheet), [sheet]): shutil.copyfile(src, t); done.append(t)
    names.add(name)
print(len(done), "files"); json.dump(sorted(names), open(f"{S}/wfnames.json", "w"))
