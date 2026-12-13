import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import json, subprocess, sys, os
S = WORK; D = os.path.dirname(os.path.abspath(__file__)); d = sys.argv[1]
def run(): return [l.split() for l in subprocess.run([sys.executable, f"{D}/fixall.py", d, "-1", f"{S}/c_{d}.png"], capture_output=True, text=True, cwd=S).stdout.splitlines() if l.startswith("M ")]
sh = json.load(open(f"{D}/shift.json")) if os.path.exists(f"{D}/shift.json") else {}
for it in range(3):
    ch = False
    for _, pub, dd, L, R, *_ in run():
        L, R = int(L), int(R); k = f"{pub}/{dd}"
        if L == 0 and R > 1: sh[k] = sh.get(k, 0) + R - 1; ch = True
        elif R == 0 and L > 1: sh[k] = sh.get(k, 0) - (L - 1); ch = True
        elif L > 0 and R > 0 and abs(R - L) > 1: sh[k] = sh.get(k, 0) + (R - L) // 2; ch = True
    json.dump(sh, open(f"{D}/shift.json", "w"))
    if not ch: break
print(" ".join(f"{p}/{dd}:{L},{R}" for _, p, dd, L, R, *_ in run()))
