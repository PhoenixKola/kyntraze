"""B59: conductor portraits, badge / cosmetic / chapter sheets (sliced on their black gaps) and wide plates -> public/art/convergence/*."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC, OUT = 'art/legends/source', 'public/art/convergence'
for d in ('conductors', 'badges', 'cosmetics', 'academy', 'home', 'outcome', 'records'): os.makedirs(f'{OUT}/{d}', exist_ok=True)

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

for i in range(8):
    im = Image.open(f'{SRC}/b59_c{i}.png').convert('RGB').resize((512, 512), Image.LANCZOS); im.save(f'{OUT}/conductors/c{i}.webp', quality=88, method=6)
slice_sheet('b59_badges', 4, 3, 256, [f'b{i}' for i in range(12)], 'badges')
slice_sheet('b59_cosmetics', 3, 3, 320, ['dawn', 'gilded', 'ashen_wolf', 'ascendant', 'scholar', 'ember', 'verdant', 'bastion', 'veteran'], 'cosmetics')
slice_sheet('b59_chapters', 3, 2, 256, [f'chapter{i}' for i in range(1, 7)], 'academy')
def wide(src, dst, w=1600):
    im = Image.open(f'{SRC}/{src}.png').convert('RGB'); s = w / im.width; im.resize((w, round(im.height * s)), Image.LANCZOS).save(f'{OUT}/{dst}.webp', quality=84, method=6)
for i in range(1, 7): wide(f'b59_lesson{i}', f'academy/lesson{i}', 1200)
wide('b59_home_academy', 'academy/hall'); wide('b59_home_play', 'home/play'); wide('b59_home_practice', 'home/practice'); wide('b59_outcome_win', 'outcome/win'); wide('b59_outcome_loss', 'outcome/loss'); wide('b59_records', 'records/hall')
