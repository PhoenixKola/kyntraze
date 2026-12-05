"""ASTRA pose sheets -> native-scale key-pose PNGs with ground anchors.
python extract_poses.py <form> <view> [sheet numbers...]. Output: poses/<form>/<view>/frames/p<S>_<N>.png + frames.json {name: {"anchor": [ax, ay], "size": [w, h]}} (anchor = ground point between the feet in the PNG)."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import extract_parts as ep
kx, HERE = ep.kx, ep.HERE
SCALE = 2.8
def run(form, view, sheets=range(1, 7)):
    pal = ep.palette(form); d = os.path.join(HERE, "poses", form, view); od = os.path.join(d, "frames"); os.makedirs(od, exist_ok=True)
    jp = os.path.join(od, "frames.json"); info = json.load(open(jp)) if os.path.exists(jp) else {}
    for s in sheets:
        path = os.path.join(d, f"astra-{form}-{view}-p{s}.png")
        if not os.path.exists(path): print("missing", path); continue
        rgb = np.array(Image.open(path).convert("RGB")); H, W = rgb.shape[:2]; cw, ch = W / 4, H / 2; mask = ~kx.background(rgb); cells = {}
        gs = ep.groups(mask, 11); big = [b for b in gs if (b[2] - b[0]) * (b[3] - b[1]) >= 2500]; small = [b for b in gs if (b[2] - b[0]) * (b[3] - b[1]) < 2500]
        def dist(a, b): return max(0, max(a[0], b[0]) - min(a[2], b[2]), 0) + max(0, max(a[1], b[1]) - min(a[3], b[3]))
        for sm in small:   # loose strands and hands join the nearest figure
            if not big: break
            j = min(range(len(big)), key=lambda i: dist(sm, big[i])); b = big[j]; big[j] = (min(b[0], sm[0]), min(b[1], sm[1]), max(b[2], sm[2]), max(b[3], sm[3]))
        for b in big:
            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; k = int(cy // ch) * 4 + int(cx // cw)
            cells[k] = b if k not in cells else (min(cells[k][0], b[0]), min(cells[k][1], b[1]), max(cells[k][2], b[2]), max(cells[k][3], b[3]))
        if len(cells) != 8: print(f"!! {form} {view} p{s}: {len(cells)} figures")
        bottoms = [(b[3] - int(k // 4) * ch) for k, b in cells.items()]; ground = float(np.median(bottoms))   # cell-relative ground line
        for k in sorted(cells):
            b = cells[k]; pad = 4; x0, y0, x1, y1 = max(0, b[0] - pad), max(0, b[1] - pad), min(W, b[2] + pad), min(H, b[3] + pad)
            crop = rgb[y0:y1, x0:x1].copy(); nat = kx.to_native(crop, (SCALE, SCALE), pal)
            m = nat[..., 3] > 0; ys, xs = np.nonzero(m); ny0, nx0 = ys.min(), xs.min(); nat = nat[ny0:ys.max() + 1, nx0:xs.max() + 1]
            band = mask[int(b[1] + (b[3] - b[1]) * .35):int(b[1] + (b[3] - b[1]) * .75), b[0]:b[2]]; bx = np.nonzero(band.any(0))[0]; cxw = b[0] + (bx.mean() if len(bx) else (b[2] - b[0]) / 2)
            ay_src = (int(k // 4) * ch + ground) - y0   # ground row in the crop's source px
            ax = (cxw - x0) / SCALE - nx0; ay = ay_src / SCALE - ny0
            name = f"p{s}_{k + 1}"; Image.fromarray(nat).save(os.path.join(od, name + ".png")); info[name] = {"anchor": [round(float(ax), 1), round(float(ay), 1)], "size": [nat.shape[1], nat.shape[0]]}
    json.dump(info, open(jp, "w"), indent=1); print(form, view, len(info), "frames")
if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3:]] or range(1, 7))
