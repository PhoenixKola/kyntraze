"""Trim the waist filler (parts/waist_fill.png) of the Ren and Vex side views where a deep bend swings it out of the body.

The filler is rigid on the spine and hides the gap between torso and hips. In flight, in the Sphere recovery and in the low dash its front corner sticks out as a flat flap.
In the front view the arm and waist linings (one maroon colour, behind every part) stick out beside the waist in the same way when the near arm leaves its guard.
The part that bridges torso and hips stays and gets the normal dark outline; the rest goes. Safe to repeat. Run after a re-render is published.

    python scripts/art/waist_trim.py            report
    python scripts/art/waist_trim.py --apply    write
"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CLIPS = ("Takeoff", "Glide", "Dive", "Sphere", "Dash", "Victory")
OUTLINE = (29, 17, 21, 255)
LINING = [(48, 29, 37)] * 3
MIN_FLAP = 12


def disk(r): return np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3


def trim(X, cols):
    al = X[..., 3] > 0
    like = lambda c: al & (np.abs(X[..., :3].astype(int) - c).max(-1) <= 1)
    main = like(cols[0]); lab, k = nd.label(main); big = np.zeros_like(main)
    for j in range(1, k + 1):
        q = lab == j
        if nd.binary_erosion(q, np.ones((3, 3))).sum() >= 6: big |= q
    if not big.any(): return 0
    near = nd.binary_dilation(big, iterations=4)
    fill = big | (near & (like(cols[1]) | like(cols[2])) & ~nd.binary_dilation(al & ~near))
    body = nd.binary_opening(al & ~fill, np.ones((2, 2)))
    closed = nd.binary_closing(np.pad(body, 12), disk(6))[12:-12, 12:-12]
    drop = fill & ~closed
    if drop.sum() < MIN_FLAP: return 0
    X[drop] = 0
    X[fill & closed & nd.binary_dilation(X[..., 3] == 0)] = OUTLINE
    return int(drop.sum())


def one(job):
    hero, form, d, clip, apply = job
    base = os.path.join(ROOT, "art/characters", hero, *([] if form == "base" else [form]), d, "parts/waist_fill.png")
    pub = os.path.join(ROOT, "public/art", hero if form == "base" else f"{hero}-{form}", d)
    if d == "south": cols = LINING
    elif os.path.exists(base): cols = [c[1][:3] for c in sorted(Image.open(base).convert("RGBA").getcolors(), reverse=True)]
    else: return None
    man = json.load(open(os.path.join(pub, "manifest.json"), encoding="utf8"))
    a = man["animations"].get(clip)
    if not a or not os.path.exists(os.path.join(pub, a["sheet"])): return None
    path = os.path.join(pub, a["sheet"]); A = np.array(Image.open(path).convert("RGBA")); w = a.get("frame_width", man["frame_width"])
    out = {i: n for i in range(A.shape[1] // w) if (n := trim(A[:, i * w:i * w + w], cols))}
    if out and apply: Image.fromarray(A).save(path, optimize=True)
    return f"{hero}-{form}-{d} {clip} {out}" if out else None


if __name__ == "__main__":
    sets = [(h, f) for h in ("ren", "vex") for f in ("base", "f1", "f2")]
    front = lambda h, f: json.load(open(os.path.join(ROOT, "public/art", h if f == "base" else f"{h}-{f}", "south/manifest.json"), encoding="utf8"))["animations"]
    jobs = [(h, f, d, c, "--apply" in sys.argv) for h, f in sets for d in ("east", "west") for c in CLIPS]
    jobs += [(h, f, "south", c, "--apply" in sys.argv) for h, f in sets for c in front(h, f) if not c.startswith("Fly")]
    with ProcessPoolExecutor(6) as ex:
        for line in ex.map(one, jobs):
            if line: print(line)
