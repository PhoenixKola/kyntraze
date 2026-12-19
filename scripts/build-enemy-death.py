"""Builds the 8-frame, three-view enemy death sheets from art/enemies/motion/<kind>-<view>-death.png (4x2 cells on magenta, see make_death_prompts.py there).
  python scripts/build-enemy-death.py [kind...]      (after build-enemy-motion.py: each view is scaled to the body it replaces)
Output: public/art/enemies/motion/<kind>-death.webp (lossless, 8 columns, rows east / south / north) and <kind>-death.json."""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("motion", os.path.join(R, "scripts", "build-enemy-motion.py")); M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
ndi = M.ndi
COLS = 8


def area(im): return int((np.asarray(im)[..., 3] > 128).sum())


def build(kind):
    man = json.load(open(os.path.join(M.OUT, f"{kind}.json"))); live = Image.open(os.path.join(M.OUT, f"{kind}.webp")).convert("RGBA")
    fw, fh, cols, frames = man["frame_width"], man["frame_height"], man["columns"], []
    for vi, v in enumerate(M.VIEWS):
        p = os.path.join(M.SRC, f"{kind}-{v}-death.png")
        if not os.path.exists(p): print("missing", p); return False
        src = [M.despill(M.drop_spill(f)) for f in M.cells(p, 4, 2)]
        ref = vi * man["frames_per_view"] + man["clips"]["hurt"][1]; x, y = ref % cols * fw, ref // cols * fh
        k = float(np.sqrt(area(live.crop((x, y, x + fw, y + fh))) / area(src[0])))   # the struck body covers as many pixels as the live stagger pose
        for standing, row in ((True, src[:4]), (False, src[4:])):
            ground = max(f.getbbox()[3] for f in row)
            for f in row:
                al = np.asarray(f)[..., 3] > 0
                cx = M.anchors(f)[0] if standing else float(np.nonzero(al)[1].mean())
                sf = f.resize((round(f.size[0] * k), round(f.size[1] * k)), Image.LANCZOS); a = np.asarray(sf).copy(); t = a[..., 3].astype(int)
                a[..., 3] = np.where(t < 90, 0, np.minimum(255, t * 5 // 4)).astype(np.uint8); im = Image.fromarray(a, "RGBA")
                frames.append((im, cx * k, ground * k, im.getbbox()))
    up = int(max(g - b[1] for _, _, g, b in frames)) + 4; down = int(max(0, max(b[3] - g for _, _, g, b in frames))) + 4
    half = int(max(max(c - b[0], b[2] - c) for _, c, _, b in frames)) + 4; W, H = half * 2, up + down
    sheet = Image.new("RGBA", (W * COLS, H * len(M.VIEWS)), (0, 0, 0, 0))
    for i, (im, cx, g, _) in enumerate(frames):
        tile = Image.new("RGBA", (W, H), (0, 0, 0, 0)); tile.paste(im, (round(half - cx), round(up - g))); sheet.paste(tile, (i % COLS * W, i // COLS * H))
    arr = np.asarray(sheet).copy(); solid = arr[..., 3] > 0; arr[ndi.binary_dilation(solid) & ~solid] = (255, 150, 178, 150)
    Image.fromarray(arr, "RGBA").save(os.path.join(M.OUT, f"{kind}-death.webp"), lossless=True, quality=100, method=6)
    json.dump({"schema": "kyntraze.enemy-death/1", "enemy": kind, "frame_width": W, "frame_height": H, "origin_px": [half, up], "columns": COLS, "frames_per_view": COLS, "views": M.VIEWS,
               "source": [f"art/enemies/motion/{kind}-{v}-death.png" for v in M.VIEWS]}, open(os.path.join(M.OUT, f"{kind}-death.json"), "w"), indent=1)
    print(kind, "frame", W, H, "sheet", sheet.size)
    return True


if __name__ == "__main__":
    sys.exit(0 if all([build(k) for k in (sys.argv[1:] or M.SPEC)]) else 1)
