"""Cut the repainted companion sheets onto the shipped layout: key the magenta, then fit each pose to the bounding box of the same pose in the reference
sheet it was painted from, so frame size, pivot and manifest stay as they are.  python art/fam/forms/cut.py [name ...] [--dry]  (--dry writes previews only)"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import D, PUB, targets, master, ref as ref_sheet
import json
MAN = json.load(open(os.path.join(PUB, 'manifest.json')))

def keymag(c):
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt((255 - a[..., 0]) ** 2 + a[..., 1] ** 2 + (255 - a[..., 2]) ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1)
    bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=3) & ~bgm
    sc = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; lim = a[..., 1] + 25
    for ch in (0, 2): a[..., ch] = np.where(band & (sc > 0), np.minimum(a[..., ch], np.maximum(lim, a[..., ch] - sc * 0.9)), a[..., ch])
    al = ndimage.gaussian_filter(al, 0.6); return np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)

def bbox(al, t=40):
    ys, xs = np.where(al > t)
    return (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1) if len(xs) else None

def cut(name, src, dry=False):
    ref = Image.open(ref_sheet(src)).convert('RGBA'); RW, RH = ref.size; m = MAN[name.rsplit('_f', 1)[0]]; rows = m['rows']; assert m['cols'] == 4 and RH == rows * m['fh'], (name, m, ref.size)
    cw, ch = RW // 4, RH // rows; g = Image.open(master(name)).convert('RGB').resize((RW, RH), Image.LANCZOS)
    M = cw // 6; pad = Image.new('RGB', (RW + 2 * M, RH + 2 * M), (255, 0, 255)); pad.paste(g, (M, M)); out = Image.new('RGBA', (RW, RH), (0, 0, 0, 0)); worst = 1; low = 1
    for i in range(4 * rows):
        c, r = i % 4, i // 4
        a = keymag(pad.crop((c * cw, r * ch, (c + 1) * cw + 2 * M, (r + 1) * ch + 2 * M))); lab, n = ndimage.label(a[..., 3] > 20)
        if n:
            sz = ndimage.sum(a[..., 3] > 20, lab, range(1, n + 1))
            for j, (yy, xx) in enumerate(ndimage.center_of_mass(a[..., 3] > 20, lab, range(1, n + 1))):
                if not (M <= xx < M + cw and M <= yy < M + ch) or sz[j] < 0.003 * sz.max(): a[..., 3][lab == j + 1] = 0   # neighbour slivers and dust
        rc = np.array(ref.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)))[..., 3]; rb = bbox(rc); gb = bbox(a[..., 3])
        if rb is None or gb is None: continue
        sx, sy = (rb[2] - rb[0]) / (gb[2] - gb[0]), (rb[3] - rb[1]) / (gb[3] - gb[1]); s = (sx + sy) / 2; worst = min(worst, min(sx, sy) / max(sx, sy))
        # start from the bounding-box fit, then search a little scale and offset for the best overlap with the original silhouette
        # (a stray effect stroke in either drawing can skew the box)
        src_pose = Image.fromarray(a, 'RGBA').crop(gb); cx, cy = (rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2; rm = rc > 40; best = None
        for f in (0.88, 0.92, 0.96, 1.0, 1.04, 1.08, 1.12):
            pz = src_pose.resize((max(1, round(src_pose.width * s * f)), max(1, round(src_pose.height * s * f))), Image.LANCZOS); pm = np.array(pz)[..., 3] > 40
            for dy in range(-18, 19, 3):
                for dx in range(-18, 19, 3):
                    x0, y0 = round(cx - pz.width / 2) + dx, round(cy - pz.height / 2) + dy; m = np.zeros((ch, cw), bool)
                    sx0, sy0, ex, ey = max(0, -x0), max(0, -y0), min(pz.width, cw - x0), min(pz.height, ch - y0)
                    if ex <= sx0 or ey <= sy0: continue
                    m[y0 + sy0:y0 + ey, x0 + sx0:x0 + ex] = pm[sy0:ey, sx0:ex]; iou = (m & rm).sum() / max(1, (m | rm).sum())
                    if best is None or iou > best[0]: best = (iou, pz, x0, y0)
        iou, pose, x0, y0 = best; low = min(low, iou); cell = Image.new('RGBA', (cw, ch), (0, 0, 0, 0)); cell.paste(pose, (x0, y0), pose)
        out.paste(cell, (c * cw, r * ch))
    print(f'{name:16s} from {src:14s} {RW}x{RH} aspect-agreement {worst:.2f} worst-overlap {low:.2f}', flush=True)
    if dry: out.save(os.path.join(D, 'preview', name + '.png'))
    else: out.save(os.path.join(PUB, name + '.webp'), 'WEBP', quality=88, method=6, exact=True)
    return worst

if __name__ == '__main__':
    dry = '--dry' in sys.argv; want = {x for x in sys.argv[1:] if not x.startswith('--')}
    os.makedirs(os.path.join(D, 'preview'), exist_ok=True)
    for name, cid, st, f, src in targets():
        if (not want or name in want) and master(name): cut(name, src, dry)
