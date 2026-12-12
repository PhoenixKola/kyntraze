"""Cuts each P04 boss pose sheet (2x4 cells on magenta) into eight RGBA frames at the scale of the boss's existing B22 frames, so
art/tactics/pack_foes.py can append them to the boss strip. Output: art/p04/tx-bosses/cut/<boss>_p0..7.png.
Cells: windup2, strike2, windup3, strike3, recover, roar, defeat1, defeat2.  python art/p04/tx-bosses/cut.py [boss...]"""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
D = 'art/p04/tx-bosses'; OUT = f'{D}/cut'; os.makedirs(OUT, exist_ok=True)
BOSSES = sys.argv[1:] or ['castellan', 'regent', 'oathkeeper', 'mirror_tyrant', 'chronophage', 'hollow_choir', 'sovereign']

def key(rgb):
    """alpha from the distance to pure magenta (violet bosses stay opaque; a hue test would eat them), then unmix:
    foreground = (observed - (1 - a) * magenta) / a, so soft edges keep their own colour"""
    a = rgb.astype(np.float32); M = np.array([255, 0, 255], np.float32)
    d = np.sqrt(((a - M) ** 2).sum(-1)); al = np.clip((d - 35) / 45, 0, 1)
    safe = np.maximum(al, 0.05)[..., None]
    fg = np.clip((a - (1 - al)[..., None] * M) / safe, 0, 255)
    fg = np.where((al >= 0.999)[..., None], a, fg)
    return np.dstack([fg, al * 255]).astype(np.uint8)

def clean(cell):
    """drop specks and the thin dark ground line drawn under the feet"""
    a = cell.copy(); m = a[..., 3] > 30
    lum = a[..., :3].astype(np.float32).mean(-1); ys = np.where(m.any(1))[0]
    if len(ys):
        bottom = ys.max()
        for y in range(bottom, max(bottom - 14, 0), -1):
            row = m[y]; dark = row & (lum[y] < 70)
            if row.sum() and dark.sum() / row.sum() > 0.8: a[y, dark] = 0
            else: break
    m = a[..., 3] > 30; lab, n = ndi.label(m, structure=np.ones((3, 3)))
    if n:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        for k, s in enumerate(sizes, 1):
            if s < 40: a[lab == k] = 0
    return a

for b in BOSSES:
    src = f'{D}/{b}.png'
    if not os.path.exists(src): print('missing', b); continue
    rgba = key(np.asarray(Image.open(src).convert('RGB')))
    H, W = rgba.shape[:2]; cw, ch = W / 4, H / 2
    cells = []
    for i in range(8):
        c = rgba[int((i // 4) * ch):int((i // 4 + 1) * ch), int((i % 4) * cw):int((i % 4 + 1) * cw)]
        im = Image.fromarray(clean(c)); cells.append(im.crop(im.getbbox()))
    # scale by body mass: the largest connected body's area is nearly constant across poses, unlike height (a raised sword, a crouch)
    def body(im):
        m = np.asarray(im)[..., 3] > 128; lab, n = ndi.label(m)
        return float(ndi.sum(m, lab, range(1, n + 1)).max()) if n else 1.0
    old_area = float(np.median([body(Image.open(f'public/art/b22/{b}_f{i}.png').convert('RGBA')) for i in range(4)]))
    k = float(np.sqrt(old_area / np.median([body(c) for c in cells[:6]])))
    for i, im in enumerate(cells):
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        im.save(f'{OUT}/{b}_p{i}.png')
    print(b, 'scale', round(k, 3), [c.size for c in cells][:2])
