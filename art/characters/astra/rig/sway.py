"""Procedural secondary motion for ASTRA's looping clips (no rig): the outermost run of hair pixels on each row, and the coat hem's outer edge, stretch or shrink by a pixel or two along a travelling wave,
so hair and cloth keep moving while the drawn pose holds. Only those edge runs change; arms, face, outline and everything inside the silhouette stay exactly as drawn."""
import math
import numpy as np
from PIL import Image

SWAY = {"hair": {"from": 0.04, "to": 0.56, "amp": 2.0, "k": 2.6, "min_run": 3}, "hem": {"from": 0.6, "to": 0.8, "amp": 1.0, "k": 1.4, "lag": 1.3, "min_run": 4}, "core": 0.1}

def hair_colours(im):
    """the colours of the crown (top 10% of the figure): hair, plus at most a few ornament pixels"""
    a = np.array(im.convert("RGBA")); m = a[..., 3] > 0; ys = np.nonzero(m.any(1))[0]; top = ys[0]; h = ys[-1] - top
    px = a[top:top + max(3, int(0.1 * h))][m[top:top + max(3, int(0.1 * h))]][:, :3]
    cols, n = np.unique(px, axis=0, return_counts=True); keep = n >= max(3, 0.03 * len(px))
    return {tuple(int(v) for v in c) for c in cols[keep]}

def _edge(a, y, side, lim, ok):
    row = a[y]; op = np.nonzero(row[:, 3] > 0)[0]
    if not len(op): return None
    if side == "l":
        x0 = int(op[0]); x = x0
        while x < lim and row[x, 3] > 0 and ok(row[x]): x += 1
        return x0, x
    x1 = int(op[-1]) + 1; x = x1
    while x > lim and row[x - 1, 3] > 0 and ok(row[x - 1]): x -= 1
    return x, x1

def _restretch(out, a, y, lo, hi, side, s):
    """the run a[y, lo:hi] is resampled to grow outward by s px (s < 0 shrinks it); its inner end stays put"""
    n = hi - lo; W = a.shape[1]
    if side == "l":
        nlo = max(0, lo - s); m = hi - nlo
        if m < 1: return
        src = a[y, lo:hi][np.minimum(n - 1, (np.arange(m) * n) // m)]; out[y, min(lo, nlo):hi] = 0; out[y, nlo:hi] = src
    else:
        nhi = min(W, hi + s); m = nhi - lo
        if m < 1: return
        src = a[y, lo:hi][np.minimum(n - 1, (np.arange(m) * n) // m)]; out[y, lo:max(hi, nhi)] = 0; out[y, lo:nhi] = src

def sway(im, anchor, phase, view, hair, strength=1.0, hair_from=None):
    a = np.array(im.convert("RGBA")); m = a[..., 3] > 0; ys = np.nonzero(m.any(1))[0]
    if len(ys) < 20: return im
    top, bot = int(ys[0]), int(round(anchor[1])); H = max(1, bot - top); W = a.shape[1]; out = a.copy(); c = int(round(SWAY["core"] * H))
    head = m[top:top + max(2, int(0.12 * H))]; hx = np.nonzero(head.any(0))[0]; hc = int(hx.mean()) if len(hx) else int(anchor[0])
    is_hair = lambda p: (int(p[0]), int(p[1]), int(p[2])) in hair
    def zone(z, centre, sides, ph, ok):
        y0, y1 = top + int(z["from"] * H), top + int(z["to"] * H)
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0); s = int(round(strength * z["amp"] * math.sin(math.pi * t) * math.sin(ph + z["k"] * t)))
            if not s: continue
            for side in sides:
                r = _edge(a, y, side, centre - c if side == "l" else centre + c, ok)
                if r and r[1] - r[0] >= z["min_run"]: _restretch(out, a, y, r[0], r[1], side, s if side == "l" else -s)
    zone(dict(SWAY["hair"], **({"from": hair_from} if hair_from is not None else {})), hc, "lr", phase, is_hair)
    zone(SWAY["hem"], int(anchor[0]), "lr", phase + SWAY["hem"]["lag"], lambda p: True)
    return Image.fromarray(out)
