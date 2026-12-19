"""Astra's final form wears a floating crown, but ImageGen left it out of many drawings, so it blinked on and off between clips. crowned() puts her own crown (cut from an approved drawing of the same view)
behind the figure in every drawing listed in MISSING. The head is found as the top of the golden hair; NUDGE corrects the low, fast poses whose streaming hair is higher than the head."""
import numpy as np
from PIL import Image, ImageDraw
# donor drawing, the head top under the crown in it, and the outline of the crown pieces
DONOR = {
 "south": ("p8_1", (58, 15), [[(25, 12), (36, 0), (52, 0), (52, 2), (43, 8), (38, 14), (38, 24), (41, 30), (44, 39), (38, 39), (30, 31), (26, 22)], [(49, 15), (49, 4), (56, 0), (61, 0), (69, 4), (69, 15)]]),
 "east": ("p14_1", (50, 18), [[(14, 18), (21, 5), (32, 0), (44, 0), (44, 2), (33, 8), (26, 17), (26, 27), (32, 38), (36, 44), (30, 47), (19, 38), (14, 28)], [(42, 18), (42, 6), (46, 0), (51, 0), (58, 6), (58, 18)]]),
 "north": ("p8_1", (49, 15), [[(17, 20), (23, 6), (34, 0), (41, 0), (40, 3), (29, 10), (25, 20), (26, 30), (41, 45), (36, 49), (22, 36), (17, 26)], [(41, 15), (41, 4), (46, 0), (52, 0), (57, 4), (57, 15)], [(79, 20), (74, 6), (63, 0), (57, 0), (58, 3), (69, 10), (73, 20), (72, 30), (57, 45), (62, 49), (76, 36), (80, 26)]]),
}
R = lambda s, a, b: [f"p{s}_{i}" for i in range(a, b + 1)]
MISSING = {
 "south": R(1, 1, 8) + R(2, 1, 8) + R(10, 1, 8) + R(13, 1, 8),
 "east": R(5, 1, 7) + R(6, 1, 8) + R(7, 1, 8) + R(13, 1, 8) + R(15, 1, 8),
 "north": R(3, 1, 8) + R(5, 5, 7) + R(11, 1, 8) + R(15, 1, 8),
}
NUDGE = {("south", "p1_5"): (14, 3), ("south", "p1_6"): (17, 4), ("south", "p10_6"): (7, 1), ("south", "p10_7"): (5, 0), ("east", "p5_4"): (48, 16), ("east", "p15_6"): (30, 28), ("east", "p15_7"): (34, 6)}

def crown(lib, view):
    k, top, polys = DONOR[view]; im = lib[k][0]; m = Image.new("L", im.size, 0); d = ImageDraw.Draw(m)
    for p in polys: d.polygon(p, fill=255)
    a = np.array(im); a[np.array(m) == 0] = 0; return Image.fromarray(a), top

def head_top(im):
    a = np.array(im).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]; gold = (a[..., 3] > 0) & (r > 215) & (g > 140) & (b < 125) & (r - b > 110)
    n = gold.sum(1); y = next((y for y in range(im.height - 12) if n[y:y + 12].sum() > 70 and n[y] >= 3), 0)
    xs = np.nonzero(gold[y:y + 10])[1]; return int(round(np.median(xs))), y

def crowned(lib, view):
    piece, (tx, ty) = crown(lib, view); out = dict(lib)
    for k in MISSING[view]:
        if k not in lib: continue
        im, (ax, ay) = lib[k]; (hx, hy), (nx, ny) = head_top(im), NUDGE.get((view, k), (0, 0)); x, y = hx + nx - tx, hy + ny + 1 - ty
        l, u = max(0, -x), max(0, -y); w, h = max(im.width, x + piece.width) + l, im.height + u
        c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); c.alpha_composite(piece.crop((0, 0, piece.width, min(piece.height, h - y - u))), (x + l, y + u)); c.alpha_composite(im, (l, u)); out[k] = (c, (ax + l, ay + u))
    return out
