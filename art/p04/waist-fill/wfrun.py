import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, subprocess, sys
import sys as _sys; _sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "death-pose"))
from rigs import rigs
S = WORK; D = os.path.dirname(os.path.abspath(__file__)); P = f"{ROOT}/public/art"; wf = json.load(open(f"{S}/wf.json")); allrep = {}
only = sys.argv[1:]
for pub, d, mod, sd, env, anim in rigs():
    k = f"{pub}/{d}"
    if k not in wf or (only and k not in only): continue
    od = f"{S}/wfout/{pub}/{d}"; os.makedirs(od, exist_ok=True); json.dump(wf[k], open(f"{od}/hits.json", "w"))
    r = subprocess.run([sys.executable, f"{D}/wfpatch.py", sd, anim, f"{P}/{pub}/{d}", f"{od}/hits.json", od], env=dict(os.environ, RIGMOD=mod, **env), capture_output=True, text=True, cwd=sd)
    if r.returncode: print(k, "ERR", r.stderr[-400:]); continue
    rep = json.loads(r.stdout.strip().splitlines()[-1]); allrep[k] = rep
    print(k, {c: (len(v["patched"]), len(v["mismatch"]), v["open"]) for c, v in rep.items()}, flush=True)
json.dump(allrep, open(f"{S}/wfreport.json", "w"), indent=1)
