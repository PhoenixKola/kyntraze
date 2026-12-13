import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, os, subprocess, sys, time
import sys as _sys; _sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "death-pose"))
from rigs import rigs
S = WORK; D = os.path.dirname(os.path.abspath(__file__)); res = {}; t0 = time.time()
for pub, d, mod, sd, env, anim in rigs():
    if not pub.startswith(("ren", "vex")): continue
    r = subprocess.run([sys.executable, f"{D}/wfscan.py", sd, anim], env=dict(os.environ, RIGMOD=mod, **env), capture_output=True, text=True, cwd=sd)
    if r.returncode: print(pub, d, "ERR", r.stderr[-300:]); continue
    res[f"{pub}/{d}"] = json.loads(r.stdout.strip().splitlines()[-1])
    print(pub, d, {k: (len(v), max(x[1] for x in v), max(x[2] for x in v)) for k, v in res[f"{pub}/{d}"].items() if max(x[2] for x in v)}, f"{time.time()-t0:.0f}s", flush=True)
json.dump(res, open(f"{S}/wf.json", "w"))
