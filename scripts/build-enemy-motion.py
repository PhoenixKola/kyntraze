"""Builds the 16-pose, three-view enemy motion sheets from art/enemies/motion/<kind>-<view>.png (4x4 cells on magenta, see make_prompts.py there).
  python scripts/build-enemy-motion.py [kind...]
Output per enemy: public/art/enemies/motion/<kind>.webp (lossless) as an 8 x 6 grid: rows 0-1 east, 2-3 south, 4-5 north, 16 frames per view
(walk 0-7, anticipation 8, wind-up 9, release 10, follow-through 11, recover 12, hurt 13, stagger 14, idle 15) and <kind>.json.
Same extractor as B07 (scripts/build-enemy-art.py): key flood-filled from the cell border, 2x authored size, baked pale-rose rim.
Anchoring: x on the centroid of the lower body (feet stay planted while the torso lunges), y on the feet; hovering casters keep their drawn bob."""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("b07", os.path.join(R, "scripts", "build-enemy-art.py")); b07 = importlib.util.module_from_spec(spec); spec.loader.exec_module(b07)
ndi, cells = b07.ndi, b07.cells
SRC = os.path.join(R, "art", "enemies", "motion")
OUT = os.path.join(R, "public", "art", "enemies", "motion")
OLD = os.path.join(R, "public", "art", "enemies")
VIEWS = ["east", "south", "north"]
# stored walk height (2x authored, displayed at 0.5) matches the B07/B08 sheets; fps of the 8-frame walk
SPEC = {"pursuer": dict(h=136, fps=12), "flanker": dict(h=124, fps=16), "bruiser": dict(h=206, fps=9),
        "ranged": dict(h=170, fps=10, hover=True), "aegis": dict(h=164, fps=9), "cantor": dict(h=144, fps=10, hover=True)}
CLIPS = {"move": list(range(8)), "windup": [8, 9], "strike": [10, 11], "recover": [12], "hurt": [13, 14], "idle": [15]}
COLS, PER = 8, 16


def body_mask(al):
    lab, n = ndi.label(ndi.binary_dilation(al, iterations=6))
    if n == 0: return al
    sizes = ndi.sum(al, lab, range(1, n + 1)); return (lab == (int(np.argmax(sizes)) + 1)) & al


def strip_ground_line(frame):
    """Some sheets draw a thin dark ground line under the feet despite the prompt: drop dark pixels in the lowest rows that have nothing solid just above them."""
    a = np.asarray(frame).copy(); al = a[..., 3] > 0
    if not al.any(): return frame
    ys = np.nonzero(al.any(axis=1))[0]; bot = ys.max(); lum = a[..., :3].astype(int).sum(axis=2)
    ref = al[max(0, bot - 16):max(0, bot - 9)].any(axis=0)   # the columns the feet stand in, above any ground line
    ref = ndi.binary_dilation(ref[None, :], iterations=2)[0]
    for y in range(max(0, bot - 8), bot + 1):
        kill = al[y] & ~ref & (lum[y] < 200)
        a[y, kill, 3] = 0
    return Image.fromarray(a, "RGBA")


def despill(frame):
    """Key fringe: outline pixels within 3 px of the background that still carry the magenta cast (red ~ blue, both well above green) become outline-dark.
    The art's own crimson (#ff3a6e) and violet (#c13bff) are not red ~ blue, so they survive."""
    a = np.asarray(frame).copy(); al = a[..., 3] > 0; rgb = a[..., :3].astype(int); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    edge = ndi.binary_dilation(~al, iterations=3) & al
    cast = (np.abs(r - b) < 55) & (np.minimum(r, b) - g > 70)
    a[edge & cast, :3] = (24, 12, 28)
    return Image.fromarray(a, "RGBA")


def drop_spill(frame):
    """A long blade or bolt in one source cell can poke into its neighbour: small pieces touching the cell border belong to the next pose, not this one."""
    a = np.asarray(frame).copy(); al = a[..., 3] > 0; lab, n = ndi.label(al)
    if n < 2: return frame
    sizes = ndi.sum(al, lab, range(1, n + 1)); big = sizes.max(); h, w = al.shape
    for i in range(1, n + 1):
        if sizes[i - 1] >= big * 0.08: continue
        ys, xs = np.nonzero(lab == i)
        if xs.min() <= 2 or xs.max() >= w - 3 or ys.min() <= 2 or ys.max() >= h - 3: a[lab == i, 3] = 0
    return Image.fromarray(a, "RGBA")


def anchors(frame):
    al = np.asarray(frame)[..., 3] > 0; m = body_mask(al); ys, xs = np.nonzero(m)
    top, bot = ys.min(), ys.max() + 1; low = ys >= bot - (bot - top) * 0.3
    return xs[low].mean(), bot, top


def build(kind):
    sp = SPEC[kind]; views = []
    for v in VIEWS:
        p = os.path.join(SRC, f"{kind}-{v}.png")
        if not os.path.exists(p): print("missing", p); return False
        fr = [strip_ground_line(despill(drop_spill(f))) for f in cells(p, 4, 4)]
        an = [anchors(f) for f in fr]
        walk_h = float(np.median([an[i][1] - an[i][2] for i in range(8)])); k = sp["h"] / walk_h
        ground = float(np.median([an[i][1] for i in range(8)]))
        out = []
        for f, (cx, bot, top) in zip(fr, an):
            sf = f.resize((max(1, round(f.size[0] * k)), max(1, round(f.size[1] * k))), Image.LANCZOS)
            arr = np.asarray(sf).copy(); a = arr[..., 3].astype(int); arr[..., 3] = np.where(a < 90, 0, np.minimum(255, a * 5 // 4)).astype(np.uint8)
            im = Image.fromarray(arr, "RGBA"); bb = im.getbbox()
            feet = (ground + max(-14.0, min(14.0, bot - ground))) * k if sp.get("hover") else bot * k   # casters keep their drawn bob (clamped)
            out.append((im, cx * k, feet, bb[1], bb[3], bb[0], bb[2]))
        views.append(out)
    allf = [f for v in views for f in v]
    up = int(max(i[2] - i[3] for i in allf)) + 4
    down = int(max(0, max(i[4] - i[2] for i in allf))) + 4
    half = int(max(max(i[1] - i[5], i[6] - i[1]) for i in allf)) + 4
    FW, FH = half * 2, up + down
    rows = len(VIEWS) * PER // COLS
    sheet = Image.new("RGBA", (FW * COLS, FH * rows), (0, 0, 0, 0))
    for idx, (im, cx, feet, *_rest) in enumerate(allf):
        c, r = idx % COLS, idx // COLS
        sheet.alpha_composite(im, (c * FW + int(round(half - cx)), r * FH + int(round(up - feet))))
    arr = np.asarray(sheet).copy(); solid = arr[..., 3] > 0; ring = ndi.binary_dilation(solid, iterations=1) & ~solid
    arr[ring] = (255, 150, 178, 150)
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(arr, "RGBA").save(os.path.join(OUT, f"{kind}.webp"), lossless=True, quality=100, method=6)
    old = json.load(open(os.path.join(OLD, f"{kind}.json")))
    manifest = {"schema": "kyntraze.enemy-motion/1", "enemy": kind, "frame_width": FW, "frame_height": FH, "origin_px": [half, up], "columns": COLS,
                "frames_per_view": PER, "views": VIEWS, "fps": sp["fps"], "clips": CLIPS, "facing": "east mirrored for west; south toward the camera; north away",
                "events": {"telegraph_frame": 9, "release_frame": 10, "hurt_frame": 13}, "walk_height": sp["h"], "b07_frame_height": old["frame_height"],
                "source": [f"art/enemies/motion/{kind}-{v}.png" for v in VIEWS]}
    json.dump(manifest, open(os.path.join(OUT, f"{kind}.json"), "w"), indent=1)
    print(kind, "frame", FW, FH, "sheet", sheet.size, "origin", half, up)
    return True


if __name__ == "__main__":
    ok = [build(k) for k in (sys.argv[1:] or SPEC)]
    sys.exit(0 if all(ok) else 1)
