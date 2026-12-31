"""Every missing pose sheet of the Arena sets, four at a time: python art/p03/tools/arena_gen.py [folder/view/set ...]   (CODEX_BIN names the installed codex.exe; delete a sheet to draw it again)"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
BASE = ("kai", "ren", "sora", "vex", "astra")
FORMS = BASE + ("kai-f1", "kai-f2", "kai-f3", "ren-f1", "ren-f2", "sora-f1", "sora-f2", "vex-f1", "vex-f2", "astra-f1", "astra-f2")
JOBS = [(f, v, s) for s in ("arena", "sky") for f in (FORMS if s == "arena" else BASE) for v in ("south", "east", "north")]
def run(j):
    f, v, s = j; d = f"art/p03/poses/{f}/{v}"; name = f"{f}-{v}-{s}1"
    if os.path.exists(os.path.join(ROOT, d, name + ".png")): return
    subprocess.run([sys.executable, "art/p03/tools/posekit.py", "prompts", f, v, s], cwd=ROOT, capture_output=True)
    if not os.path.exists(os.path.join(ROOT, d, "ref.png")): subprocess.run([sys.executable, "art/p03/tools/posekit.py", "ref", f, v], cwd=ROOT, capture_output=True)
    for _ in range(3):
        r = subprocess.run([sys.executable, "scripts/gen-image.py", d, name, "--img", d + "/ref.png"], cwd=ROOT, capture_output=True, text=True)
        if r.returncode == 0: print("ok", name, flush=True); return
    print("FAILED", name, r.stdout[-200:], r.stderr[-200:], flush=True)
want = sys.argv[1:]
with ThreadPoolExecutor(4) as ex: list(ex.map(run, [j for j in JOBS if not want or "/".join(j) in want]))
