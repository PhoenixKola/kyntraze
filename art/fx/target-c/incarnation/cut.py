"""Keys the C6 component sheet (parts.webp, 4x2 on flat magenta) into public/art/fx/kai-inc/<name>.webp and parts.json { name: { w, h, ox, oy } } where (ox, oy) is the measured ROOT (0..1) the runtime pins to a body socket."""
import json, os
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..')); OUT = os.path.join(R, 'public/art/fx/kai-inc'); os.makedirs(OUT, exist_ok=True)
# name, root side (where the thick root sits), longest side in px
P = [('crest', 'bl', 160), ('ridge', 'l', 200), ('ridge2', 'l', 170), ('backpair', 'b', 200), ('stream', 'l', 256), ('talon', 'l', 140), ('dorsal', 'b', 150), ('scale', 'c', 48)]
PAD = 6
SHIP = {'crest', 'ridge', 'ridge2', 'backpair', 'stream', 'talon'}
def key(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = np.clip(((r + b) / 2 - g) / 255.0, 0, 1) * np.clip(1 - np.abs(r - b) / 120.0, 0, 1); al = np.clip((0.62 - mag) / 0.30, 0, 1)
    spill = np.clip(np.minimum(r, b) - g, 0, None) * np.clip(mag * 2.2, 0, 1); a[..., 0] -= spill; a[..., 2] -= spill
    return Image.fromarray(np.dstack([np.clip(a, 0, 255), al * 255]).astype(np.uint8), 'RGBA')
src = os.path.join(D, 'parts.png'); mst = os.path.join(D, 'parts.webp')
if os.path.exists(src): Image.open(src).convert('RGB').save(mst, 'WEBP', quality=95, method=6); os.remove(src)
sheet = Image.open(mst); W, H = sheet.size; meta = {}
for i, (n, side, L) in enumerate(P):
    c, r = i % 4, i // 4; im = key(sheet.crop((c * W // 4 + 4, r * H // 2 + 4, (c + 1) * W // 4 - 4, (r + 1) * H // 2 - 4)))
    from scipy import ndimage
    arr = np.array(im); lab, nl = ndimage.label(arr[..., 3] > 40); sz = ndimage.sum(np.ones_like(lab), lab, range(1, nl + 1)); keep = [j + 1 for j, v in enumerate(sz) if v >= 0.03 * max(sz)]
    arr[..., 3] = np.where(np.isin(lab, keep), arr[..., 3], 0)
    lum = (0.3 * arr[..., 0] + 0.55 * arr[..., 1] + 0.15 * arr[..., 2])[..., None]; cool = np.array([0.92, 0.97, 1.08]); arr[..., :3] = np.clip(arr[..., :3] * 0.45 + lum * cool * 0.55, 0, 255)   # half-way to cool platinum: the runtime tint carries the form colour
    im = Image.fromarray(arr, 'RGBA')
    al = np.asarray(im)[..., 3]; ys, xs = np.nonzero(al > 40); im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); al = np.asarray(im)[..., 3] > 40; h, w = al.shape
    yy, xx = np.nonzero(al)
    if side == 'l': m = xx <= xx.min() + 0.07 * w
    elif side == 'b': m = yy >= yy.max() - 0.07 * h
    elif side == 'bl': m = (xx - xx.min()) / w + (yy.max() - yy) / h <= 0.1
    else: m = np.ones_like(xx, bool)
    ox, oy = float(np.mean(xx[m])) / w, float(np.mean(yy[m])) / h
    if n not in SHIP: continue   # cut but not drawn by the runtime: kept only in the master sheet
    k = L / max(w, h); im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS); cw, ch = im.width, im.height; pd = 0 if n == 'stream' else PAD   # soft art keeps a clear border; the streamer is a seamless tile
    if pd: pad = Image.new('RGBA', (cw + 2 * pd, ch + 2 * pd), (0, 0, 0, 0)); pad.paste(im, (pd, pd)); im = pad
    im.save(os.path.join(OUT, f'{n}.webp'), 'WEBP', quality=90, method=6)
    meta[n] = {'w': cw, 'h': ch, 'ox': round((ox * cw + pd) / im.width, 4), 'oy': round((oy * ch + pd) / im.height, 4)}   # w, h = drawn content (the runtime sizes by it); print(n, meta[n])
json.dump(meta, open(os.path.join(OUT, 'parts.json'), 'w'), indent=1)
