"""Key the Pass E plates (magenta or green background), crop them and write the runtime images public/art/fx/te-<hero>/<name>.webp (longest side 512,
round ground plates squared, bands kept full width) plus webp q95 masters. python art/fx/target-e/cut.py [hero...]"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../..'))
sys.path.insert(0, D)
from gen import ELEMENTS, PAL, TOP, BAND

def keymag(c):   # same key as art/fam/forms/cut.py (copied: that module imports its own gen.py)
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt((255 - a[..., 0]) ** 2 + a[..., 1] ** 2 + (255 - a[..., 2]) ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1)
    bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=3) & ~bgm
    sc = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; lim = a[..., 1] + 25
    for ch in (0, 2): a[..., ch] = np.where(band & (sc > 0), np.minimum(a[..., ch], np.maximum(lim, a[..., ch] - sc * 0.9)), a[..., ch])
    al = ndimage.gaussian_filter(al, 0.6); return np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)

def keygreen(c):
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt(a[..., 0] ** 2 + (255 - a[..., 1]) ** 2 + a[..., 2] ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1)
    bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=3) & ~bgm
    sc = a[..., 1] - np.maximum(a[..., 0], a[..., 2]); lim = np.maximum(a[..., 0], a[..., 2]) + 20
    a[..., 1] = np.where(band & (sc > 0), np.minimum(a[..., 1], np.maximum(lim, a[..., 1] - sc * 0.9)), a[..., 1])
    al = ndimage.gaussian_filter(al, 0.6); return np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)

def unmix(a, bg):
    """remove the key colour from semi-transparent pixels: observed = al*F + (1-al)*bg, so F = (observed - (1-al)*bg) / al"""
    f = a[..., :3].astype(float); al = a[..., 3:4].astype(float) / 255; m = (al > 0.04) & (al < 0.985)
    F = (f - (1 - al) * np.array(bg, float)) / np.maximum(al, 0.04); f = np.where(m, F, f)
    a[..., :3] = f.clip(0, 255).astype(np.uint8); return a

def depurple(a, grey):
    """Ren's and Astra's palettes have no violet: blue above green on a red pixel is painted-in magenta haze. Charcoal forms turn it to smoke grey, the others lose the blue."""
    f = a[..., :3].astype(float); r, g, b = f[..., 0], f[..., 1], f[..., 2]; m = (b > g + 12) & (r > g + 12)
    if grey:
        y = 0.3 * r + 0.59 * g + 0.11 * b; t = np.clip((b - g) / 60, 0, 1)
        for i, w in enumerate((1.06, 0.98, 0.9)): f[..., i] = np.where(m, f[..., i] * (1 - t) + y * w * t, f[..., i])
    else: f[..., 2] = np.where(m, g + (b - g) * 0.15, b)
    a[..., :3] = f.clip(0, 255).astype(np.uint8); return a

def cut(hero, n):
    d = os.path.join(D, hero); out = os.path.join(R, 'public/art/fx', f'te-{hero}'); os.makedirs(out, exist_ok=True)
    src = os.path.join(d, n + '.png')
    if os.path.exists(src): Image.open(src).convert('RGB').save(os.path.join(d, n + '.webp'), 'WEBP', quality=95, method=6); os.remove(src)
    m = os.path.join(d, n + '.webp')
    if not os.path.exists(m): print('missing', hero, n); return
    form, frame, _ = ELEMENTS[hero][n]; green = 'GREEN' in PAL[hero][form][1]
    a = unmix((keygreen if green else keymag)(Image.open(m).convert('RGB')), (0, 255, 0) if green else (255, 0, 255))
    if hero in ('ren', 'astra'): a = depurple(a, hero == 'ren' and form == 'f2')
    al = a[..., 3]; lab, k = ndimage.label(al > 24)   # drop specks: keep components larger than 0.4% of the main one
    if k > 1:
        sizes = ndimage.sum(np.ones_like(al), lab, range(1, k + 1)); keep = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v >= sizes.max() * 0.004])
        a[..., 3] = np.where(keep | (al <= 24), al, 0)
    msk = a[..., 3] > 24; ys, xs = np.where(msk)
    pad = 6; x0, y0, x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad), min(a.shape[1], xs.max() + 1 + pad), min(a.shape[0], ys.max() + 1 + pad)
    if frame == BAND: x0, x1 = 0, a.shape[1]
    c = Image.fromarray(a[y0:y1, x0:x1], 'RGBA')
    if frame == TOP:
        s = max(c.size); sq = Image.new('RGBA', (s, s)); sq.paste(c, ((s - c.width) // 2, (s - c.height) // 2)); c = sq
    if n.endswith(('crack', 'fracture')):   # ground scars: a soft outer rim, never a cut-out disk edge
        q = np.array(c).astype(float); h, w = q.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2))
        q[..., 3] *= np.clip((0.97 - r) / 0.22, 0, 1) ** 1.4; c = Image.fromarray(q.clip(0, 255).astype(np.uint8), 'RGBA')
    k = 512 / max(c.size); c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    c.save(os.path.join(out, n + '.webp'), 'WEBP', quality=90, method=6, exact=True); return c.size

if __name__ == '__main__':
    for hero in (sys.argv[1:] or list(ELEMENTS)):
        for n in ELEMENTS[hero]: print(hero, n, cut(hero, n))
