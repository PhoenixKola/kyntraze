"""Cut the ImageGen pose sheets into game flipbooks: python art/nemesis/process_b67.py [rival ...]
Each 4-wide pose grid is keyed on magenta, split into poses by connected components (a weapon tip that crosses a cell boundary stays with its pose), aligned on a feet anchor and packed into public/art/rivals/<id>/<sheet>.webp plus manifest.json."""
import sys, os, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
SRC = 'art/nemesis'; PUB = 'public/art/rivals'
SHEETS = {'body0': ('base', 4, 4), 'body1': ('f1', 4, 4), 'body2': ('f2', 4, 4), 'comp': ('companion', 4, 4), 'fusion': ('fusion', 4, 4), 'trans': ('transform', 4, 2)}
BODY_STAND = 210; COMP_STAND = 120

def keymag(c):
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt((255 - a[..., 0]) ** 2 + a[..., 1] ** 2 + (255 - a[..., 2]) ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1); bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=5) & ~bgm
    sc = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; lim = a[..., 1] + 6
    for ch in (0, 2): a[..., ch] = np.where(band & (sc > 0), np.minimum(a[..., ch], np.maximum(lim, a[..., ch] - sc * 1.0)), a[..., ch])
    al = ndimage.gaussian_filter(al, 0.6)
    return np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)

def poses(rgba, cols, rows):
    H, W = rgba.shape[:2]; cw, ch = W / cols, H / rows
    lab, n = ndimage.label(rgba[..., 3] > 24)
    cells = [np.zeros((H, W), bool) for _ in range(cols * rows)]
    objs = ndimage.find_objects(lab); areas = ndimage.sum(rgba[..., 3] > 24, lab, range(1, n + 1))
    for i, sl in enumerate(objs):
        if areas[i] < 40: continue
        m = lab[sl] == i + 1; ys, xs = np.nonzero(m); cx = (xs.mean() + sl[1].start) / cw; cy = (ys.mean() + sl[0].start) / ch
        idx = min(rows - 1, int(cy)) * cols + min(cols - 1, int(cx)); cells[idx][sl] |= m
    out = []
    for m in cells:
        ys, xs = np.nonzero(m)
        if not len(ys): out.append(None); continue
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        c = rgba[y0:y1, x0:x1].copy(); c[..., 3] = np.where(m[y0:y1, x0:x1], c[..., 3], 0)
        low = c[int(c.shape[0] * 0.88):, :, 3] > 40; fx = (np.nonzero(low)[1].mean() if low.any() else c.shape[1] / 2)
        out.append((Image.fromarray(c, 'RGBA'), fx))
    return out

def main(rid):
    man = {'sheets': {}}; K0 = None; K0c = None
    for name, (src, cols, rows) in SHEETS.items():
        p = f'{SRC}/{rid}_{src}.png'
        if not os.path.exists(p): print('missing', p); continue
        rgba = keymag(Image.open(p)); ps = poses(rgba, cols, rows)
        if any(x is None for x in ps): print('WARN empty pose in', p, [i for i, x in enumerate(ps) if x is None])
        idle = [x[0].height for x in ps[:4 if cols * rows == 16 else 2] if x]
        cellh = rgba.shape[0] / rows
        if name == 'body0': K0 = BODY_STAND / float(np.median(idle)) * cellh
        if name == 'comp': K0c = COMP_STAND / float(np.median(idle)) * cellh
        k = (K0c if name == 'comp' else K0) / cellh   # ImageGen draws each sheet at its own scale; the cell height is the stable yardstick across sheets of one rival
        print('   ', name, 'idle height after scale', round(float(np.median(idle)) * k))
        L = []
        for x in ps:
            if x is None: L.append(None); continue
            im, fx = x; w, h = max(1, round(im.width * k)), max(1, round(im.height * k)); L.append((im.resize((w, h), Image.LANCZOS), fx * k))
        lw = max(f[1] for f in L if f); rw = max(f[0].width - f[1] for f in L if f); th = max(f[0].height for f in L if f)
        fw = int(2 * max(lw, rw)) + 12; fh = th + 10; fw += fw % 2; fh += fh % 2
        sheet = Image.new('RGBA', (fw * cols, fh * rows), (0, 0, 0, 0))
        for i, f in enumerate(L):
            if not f: continue
            im, ax = f; ox = (i % cols) * fw + int(round(fw / 2 - ax)); oy = (i // cols) * fh + fh - 6 - im.height
            sheet.alpha_composite(im, (ox, oy))
        os.makedirs(f'{PUB}/{rid}', exist_ok=True); sheet.save(f'{PUB}/{rid}/{name}.webp', quality=88, method=6)
        man['sheets'][name] = {'frame_width': fw, 'frame_height': fh, 'origin_px': [fw // 2, fh - 6], 'frames': cols * rows, 'columns': cols, 'stand_px': round(COMP_STAND if name == 'comp' else BODY_STAND)}
        print(rid, name, fw, fh, os.path.getsize(f'{PUB}/{rid}/{name}.webp') // 1024, 'KB')
    json.dump(man, open(f'{PUB}/{rid}/manifest.json', 'w'), indent=1)
if __name__ == '__main__':
    for r in sys.argv[1:] or ['vaelor', 'ilyra', 'draeven']: main(r)
