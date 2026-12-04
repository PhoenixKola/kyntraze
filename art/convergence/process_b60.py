"""B60: online lobby chamber, home online card and eight seat sigils -> public/art/convergence/*."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC, OUT = 'art/legends/source', 'public/art/convergence'
for d in ('online',): os.makedirs(f'{OUT}/{d}', exist_ok=True)

def runs(proj, thr):
    on, out, st = proj > thr, [], None
    for i, v in enumerate(on):
        if v and st is None: st = i
        if not v and st is not None: out.append((st, i)); st = None
    if st is not None: out.append((st, len(on)))
    return [r for r in out if r[1] - r[0] > 20]

def alpha_cut(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); dark = a.max(axis=2) < 26
    lab, n = ndi.label(dark); border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border)); bg = ndi.binary_dilation(bg, iterations=1) & dark
    al = np.where(bg, 0, 255).astype(np.uint8); al = ndi.gaussian_filter(al.astype(float), 0.8).clip(0, 255).astype(np.uint8)
    out = im.convert('RGBA'); out.putalpha(Image.fromarray(al)); return out

def slice_sheet(name, cols, rows, size, names, folder):
    im = Image.open(f'{SRC}/{name}.png').convert('RGB'); a = np.asarray(im).max(axis=2) > 40
    cx, ry = runs(a.sum(axis=0), 8), runs(a.sum(axis=1), 8)
    assert len(cx) == cols and len(ry) == rows, (name, len(cx), len(ry), cx, ry)
    k = 0
    for r in ry:
        for c in cx:
            pad = 6; box = (max(0, c[0] - pad), max(0, r[0] - pad), min(im.width, c[1] + pad), min(im.height, r[1] + pad)); tile = alpha_cut(im.crop(box))
            s = size / max(tile.size); tile = tile.resize((max(1, round(tile.width * s)), max(1, round(tile.height * s))), Image.LANCZOS)
            canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0)); canvas.paste(tile, ((size - tile.width) // 2, (size - tile.height) // 2), tile)
            canvas.save(f'{OUT}/{folder}/{names[k]}.webp', quality=90, method=6); k += 1
    print(name, k)

for n, out in (('b60_lobby', 'lobby'), ('b60_home_online', 'home')):
    im = Image.open(f'{SRC}/{n}.png').convert('RGB'); im.thumbnail((1920, 1280), Image.LANCZOS)
    dest = f'{OUT}/online/{out}.webp' if out == 'lobby' else f'{OUT}/home/online.webp'; im.save(dest, quality=84, method=6); print(dest, im.size)
slice_sheet('b60_seats', 4, 2, 256, [f's{i}' for i in range(8)], 'online')
