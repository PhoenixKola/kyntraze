"""Builds the 32-pose, three-view boss sheets from art/bosses/motion/<boss>-<view>-{move,atk1,atk2,death}.png (4x2 cells on magenta, see make_prompts.py there).
  python scripts/build-boss-motion.py [boss...]
Output per boss and view: public/art/bosses/<boss>-<view>.webp (quality 93 with a lossless alpha, tightly packed) and <boss>-<view>.json, a Phaser atlas (frames "0".."31", trimmed
out of one shared frame so the origin stays put), plus <boss>.json: the shared frame, the origin, the named poses and the core point of every frame.
Poses: move 0-7, atk1 8-15, atk2 16-23, death 24-31. Stored at 2x the size shown in game, like the enemy sheets (scripts/build-enemy-motion.py)."""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("motion", os.path.join(R, "scripts", "build-enemy-motion.py")); M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
ndi = M.ndi
SRC, OUT, VIEWS = os.path.join(R, "art", "bosses", "motion"), os.path.join(R, "public", "art", "bosses"), M.VIEWS
SHEETS = ("move", "atk1", "atk2", "death")
# h: stored height of the standing (hovering) body, matched to the B08 sheets this replaces; fps of the 8-frame loop
SPEC = {
    "warden": dict(h=300, fps=8, named={"rupture_windup": [8, 9, 10], "rupture_release": [11, 12], "recover": 13, "roar": [14, 15], "sweep_windup": [16, 17], "sweep_strike": [18, 19],
                                        "charge_windup": 20, "charge_strike": [21, 22], "hurt": 23, "death": list(range(24, 32))}),
    "seraph": dict(h=281, fps=8, hover=39, named={"volley_windup": [8, 9, 10], "volley_release": [11, 12], "recover": 13, "phase": [14, 15], "ring_windup": [16, 17], "ring_release": [18, 19],
                                                    "blink_out": [20, 21], "blink_in": 22, "hurt": 23, "death": list(range(24, 32))}),
}


def area(im): return int((np.asarray(im)[..., 3] > 128).sum())


def core(im, boss):
    """The glowing chest: centroid of the brightest crimson (Warden) or white-violet (Seraph) near the middle of the upper body."""
    a = np.asarray(im).astype(int); al = a[..., 3] > 128; ys, xs = np.nonzero(al); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    w = np.clip(a[..., 0] - (110 if boss == "warden" else 0), 0, 255) * (a[..., 0] > (200 if boss == "warden" else 999)) * al if boss == "warden" else np.zeros(al.shape)
    yy, xx = np.mgrid[0:al.shape[0], 0:al.shape[1]]; cx, cy = xs.mean(), y0 + (y1 - y0) * 0.42
    w = w * np.exp(-(((xx - cx) / ((x1 - x0) * 0.2)) ** 2 + ((yy - cy) / ((y1 - y0) * 0.2)) ** 2))
    return (float((xx * w).sum() / w.sum()), float((yy * w).sum() / w.sum())) if w.sum() > 5000 else (float(cx), float(cy))


def scaled(f, k):
    sf = f.resize((max(1, round(f.size[0] * k)), max(1, round(f.size[1] * k))), Image.LANCZOS); a = np.asarray(sf).copy(); t = a[..., 3].astype(int)
    a[..., 3] = np.where(t < 90, 0, np.minimum(255, t * 5 // 4)).astype(np.uint8); return Image.fromarray(a, "RGBA")


def poses(boss, view):
    sp, out = SPEC[boss], []; body = None
    for s in SHEETS:
        p = os.path.join(SRC, f"{boss}-{view}-{s}.png")
        if not os.path.exists(p): print("missing", p); return None
        fr = [M.strip_ground_line(M.despill(M.drop_spill(f))) for f in M.cells(p, 4, 2)]
        if s == "move":
            k = sp["h"] / float(np.median([f.getbbox()[3] - f.getbbox()[1] for f in fr])); body = float(np.median([area(f) for f in fr])) * k * k
        else: k = float(np.sqrt(body / np.median([area(fr[i]) for i in {"atk1": (0, 5, 6), "atk2": (0, 7), "death": (0,)}[s]])))   # each sheet is scaled so its calm poses cover as much as the walking body
        for first in (0, 4):
            row = fr[first:first + 4]; fallen = s == "death" and first == 4; bottoms = [f.getbbox()[3] for f in row]; hover = 0 if fallen else sp.get("hover", 0)
            ground = max(bottoms) if fallen or not hover else bottoms[0] if s == "death" else float(np.median(bottoms))
            for f, bottom in zip(row, bottoms):
                cx = float(np.nonzero(np.asarray(f)[..., 3] > 0)[1].mean()) if fallen or hover else M.anchors(f)[0]
                im = scaled(f, k); out.append((im, cx * k, (bottom if s == "move" and not hover else ground) * k + hover, im.getbbox()))
    return out


def rim(im):
    a = np.asarray(im).copy(); solid = a[..., 3] > 0; a[ndi.binary_dilation(solid) & ~solid] = (255, 150, 178, 150); return Image.fromarray(a, "RGBA")


def pack(tiles, width=2040):
    order = sorted(range(len(tiles)), key=lambda i: -tiles[i].height); pos, x, y, row = {}, 0, 0, 0
    for i in order:
        t = tiles[i]
        if x + t.width > width: x, y, row = 0, y + row + 2, 0
        pos[i] = (x, y); x += t.width + 2; row = max(row, t.height)
    return pos, (width, y + row)


def build(boss):
    sp = SPEC[boss]; views = {v: poses(boss, v) for v in VIEWS}
    if not all(views.values()): return False
    allf = [f for v in views.values() for f in v]
    up = int(max(g - b[1] for _, _, g, b in allf)) + 4; down = int(max(0, max(b[3] - g for _, _, g, b in allf))) + 4; half = int(max(max(c - b[0], b[2] - c) for _, c, _, b in allf)) + 4
    W, H = half * 2, up + down; cores = {}
    for v, fr in views.items():
        tiles, at, cores[v] = [], [], []
        for im, cx, g, _ in fr:
            full = Image.new("RGBA", (W, H), (0, 0, 0, 0)); full.paste(im, (round(half - cx), round(up - g))); full = rim(full); b = full.getbbox(); tiles.append(full.crop(b)); at.append(b)
            c = core(full, boss); cores[v].append([round(c[0] - half), round(c[1] - up)])
        pos, size = pack(tiles); sheet = Image.new("RGBA", size, (0, 0, 0, 0))
        for i, t in enumerate(tiles): sheet.paste(t, pos[i])
        sheet.save(os.path.join(OUT, f"{boss}-{v}.webp"), quality=93, alpha_quality=100, method=5)
        json.dump({"frames": {str(i): {"frame": {"x": pos[i][0], "y": pos[i][1], "w": t.width, "h": t.height}, "rotated": False, "trimmed": True,
                                       "spriteSourceSize": {"x": at[i][0], "y": at[i][1], "w": t.width, "h": t.height}, "sourceSize": {"w": W, "h": H}} for i, t in enumerate(tiles)},
                   "meta": {"image": f"{boss}-{v}.webp", "size": {"w": size[0], "h": size[1]}, "scale": "1"}}, open(os.path.join(OUT, f"{boss}-{v}.json"), "w"), separators=(",", ":"))
        print(boss, v, "frame", W, H, "sheet", size)
    json.dump({"schema": "kyntraze.boss-anim/2", "enemy": boss, "frame_width": W, "frame_height": H, "origin_px": [half, up], "frames": 32, "views": VIEWS, "fps": sp["fps"],
               "clips": {"idle": [0], "move": list(range(8))}, "named": sp["named"], "core": cores, "facing": "east mirrored for west; south toward the camera; north away",
               "source": [f"art/bosses/motion/{boss}-{v}-{s}.png" for v in VIEWS for s in SHEETS]}, open(os.path.join(OUT, f"{boss}.json"), "w"), indent=1)
    return True


if __name__ == "__main__":
    sys.exit(0 if all([build(b) for b in (sys.argv[1:] or SPEC)]) else 1)
