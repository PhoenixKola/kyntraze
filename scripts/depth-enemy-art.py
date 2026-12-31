"""Slices the enemies of the depth overhaul (art/enemies/depth) for every game that shows them.
  c_<kind>.png  8 cells on green: move x4, windup, strike, hurt, spent
  d_<kind>.png  6 cells on green: the death strip
All 14 frames of one enemy share a canvas, a scale and a ground line, so a change of state never moves the body.
  -> public/art/b22/<kind>_f0..7.png, <kind>_d0..5.png, <kind>.png (the first move frame), and art/enemies/depth/cut.json (canvas and body height in px)
  python scripts/depth-enemy-art.py <dir> <scale> writes the same frames larger into <dir> instead (Tactics shows them at full height)"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art", "enemies", "depth")
DST = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "public", "art", "b22")
BIG = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
BODY = {"cinder_mortar": 150, "chain_warden": 160, "shard_brood": 140, "rift_burrower": 92, "pulse_mender": 140, "null_herald": 176, "shardling": 72}


def key(path):
    a = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    hi = np.maximum(r, b)
    excess = g - hi
    alpha = 1 - np.clip((excess - 14) / 60, 0, 1)
    alpha[(excess > 0.35 * g) & (hi < 90)] = 0
    a[..., 1] = np.minimum(g, hi + 6)
    a[..., 3] = alpha * 255
    a[a[..., 3] < 10] = 0
    return a.astype(np.uint8)


def cells(a, cols, rows):
    """Every connected piece goes to the cell that holds its centre, so a wide swing is never cut at a cell line."""
    H, W = a.shape[:2]
    lab, n = ndi.label(a[..., 3] > 24, np.ones((3, 3)))
    out = [np.zeros_like(a) for _ in range(cols * rows)]
    near = ndi.distance_transform_edt(lab == 0, return_distances=False, return_indices=True)
    owner = np.zeros(n + 1, int)
    for i, (cy, cx) in enumerate(ndi.center_of_mass(np.ones_like(lab), lab, range(1, n + 1)), 1):
        owner[i] = min(rows - 1, int(cy * rows / H)) * cols + min(cols - 1, int(cx * cols / W))
    soft = lab[near[0], near[1]]
    for c in range(cols * rows):
        m = owner[soft] == c
        out[c][m] = a[m]
    return out


def measure(c):
    m = c[..., 3] > 60
    ys, xs = np.where(m)
    body = ndi.binary_opening(m, iterations=3)
    bx = np.where(body)[1] if body.any() else xs
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, float(bx.mean())


def main():
    cut = {}
    for k, body in BODY.items():
        body = round(body * BIG)
        sheet = cells(key(os.path.join(SRC, f"c_{k}.png")), 4, 2)
        strip = cells(key(os.path.join(SRC, f"d_{k}.png")), 6, 1)
        ms, md = [measure(c) for c in sheet], [measure(c) for c in strip]
        s = body / float(np.median([m[3] - m[1] for m in ms[:4]]))
        sd = body / float(md[1][3] - md[1][1])
        row = [float(np.median([m[3] for m in ms[:4]])), float(np.median([m[3] for m in ms[4:]]))]
        jobs = [(c, m, s, row[i // 4]) for i, (c, m) in enumerate(zip(sheet, ms))] + [(c, m, sd, float(md[1][3])) for c, m in zip(strip, md)]
        half = max(max(m[4] - m[0], m[2] - m[4]) * q for _, m, q, _ in jobs) + 3
        up = max((g - m[1]) * q for _, m, q, g in jobs) + 3
        down = max(0.0, max((m[3] - g) * q for _, m, q, g in jobs)) + 3
        W, H = 2 * round(half), round(up + down)
        ground = round(up)
        for i, (c, m, q, g) in enumerate(jobs):
            pad = 2
            x0, y0, x1, y1 = max(0, m[0] - pad), max(0, m[1] - pad), m[2] + pad, m[3] + pad
            im = Image.fromarray(c[y0:y1, x0:x1], "RGBA")
            im = im.convert("RGBa").resize((max(1, round(im.width * q)), max(1, round(im.height * q))), Image.LANCZOS).convert("RGBA")
            cv = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            cv.alpha_composite(im, (max(0, min(W - im.width, round(W / 2 - (m[4] - x0) * q))), max(0, min(H - im.height, round(ground - (g - y0) * q)))))
            name = f"{k}_f{i}" if i < 8 else f"{k}_d{i - 8}"
            cv.save(os.path.join(DST, name + ".png"), optimize=True)
            if i == 0:
                cv.save(os.path.join(DST, k + ".png"), optimize=True)
        cut[k] = {"w": W, "h": H, "ground": ground, "body": body}
        print(k, cut[k])
    if BIG != 1.0:
        return
    json.dump(cut, open(os.path.join(SRC, "cut.json"), "w"), indent=1)


main()
