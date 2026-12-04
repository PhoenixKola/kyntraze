"""B62: process ImageGen originals (art/legends/source/b62_*.png) into public/art/arena/*. Writes stadium surface rectangles to public/art/arena/plates.json."""
import os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
SRC, OUT = 'art/legends/source', 'public/art/arena'
for d in ('stad', 'home', 'crest', 'cosm', 'fx'): os.makedirs(f'{OUT}/{d}', exist_ok=True)

def save(im, path, q=84, w=None):
    im = im.copy()
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(path, quality=q, method=6); print(path, im.size)

def surface_rect(im):
    a = np.asarray(im.convert('RGB').filter(ImageFilter.GaussianBlur(6))).astype(np.int16); h, w, _ = a.shape
    ref = np.median(a[h // 2 - 40:h // 2 + 40, w // 2 - 80:w // 2 + 80].reshape(-1, 3), axis=0)
    d = np.abs(a - ref).sum(axis=2) < 42
    lab, n = ndi.label(d); k = lab[h // 2, w // 2]; ys, xs = np.where(lab == k)
    return [float(xs.min() / w), float(ys.min() / h), float((xs.max() + 1) / w), float((ys.max() + 1) / h)]

# hand-measured play rectangles (fraction of the plate) inside each generated surface; the surface detector is unreliable on low-contrast plates
plates = {'aetherfall': [0.206, 0.216, 0.790, 0.785], 'gloam': [0.192, 0.206, 0.808, 0.792], 'ashen': [0.208, 0.202, 0.798, 0.795], 'paradox': [0.206, 0.212, 0.794, 0.789]}
for n in ('aetherfall', 'gloam', 'ashen', 'paradox'):
    im = Image.open(f'{SRC}/b62_stad_{n}.png').convert('RGB'); save(im, f'{OUT}/stad/{n}.webp', 84, 1920)
json.dump(plates, open(f'{OUT}/plates.json', 'w'), indent=1); print(plates)
save(Image.open(f'{SRC}/b62_key.png').convert('RGB'), f'{OUT}/home/key.webp', 84, 1920)
for n in ('quick', 'cup', 'online', 'train', 'heroes', 'records'): save(Image.open(f'{SRC}/b62_home_{n}.png').convert('RGB'), f'{OUT}/home/{n}.webp', 82, 1100)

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

def circle_cut(im):
    a = np.asarray(im.convert('RGB')).max(axis=2) > 40; ys, xs = np.where(a)
    cx, cy, r = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, min(xs.max() - xs.min(), ys.max() - ys.min()) / 2
    yy, xx = np.mgrid[:im.height, :im.width]; d = np.hypot(xx - cx, yy - cy); al = np.clip((r * 0.985 - d) * 3, 0, 1) * 255
    out = im.convert('RGBA'); out.putalpha(Image.fromarray(al.astype(np.uint8))); return out.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r)))

def slice_sheet(name, cols, rows, size, names, folder, mode='cut', w_h=None):
    im = Image.open(f'{SRC}/{name}.png').convert('RGB'); a = np.asarray(im).max(axis=2) > 40
    cx, ry = runs(a.sum(axis=0), 8), runs(a.sum(axis=1), 8); assert len(cx) == cols and len(ry) == rows, (name, len(cx), len(ry))
    k = 0
    for r in ry:
        for c in cx:
            pad = 6; box = (max(0, c[0] - pad), max(0, r[0] - pad), min(im.width, c[1] + pad), min(im.height, r[1] + pad)); crop = im.crop(box)
            tile = circle_cut(crop) if mode == 'circle' else alpha_cut(crop) if mode == 'cut' else crop.convert('RGBA')
            tw, th = (size, size) if not w_h else w_h; s = min(tw / tile.width, th / tile.height); tile = tile.resize((max(1, round(tile.width * s)), max(1, round(tile.height * s))), Image.LANCZOS)
            if mode == 'add': tile.convert('RGB').save(f'{OUT}/{folder}/{names[k]}.webp', quality=88, method=6)
            else:
                canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); canvas.paste(tile, ((tw - tile.width) // 2, (th - tile.height) // 2), tile); canvas.save(f'{OUT}/{folder}/{names[k]}.webp', quality=90, method=6)
            k += 1
    print(name, k)
slice_sheet('b62_crests', 4, 2, 256, [f'c{i}' for i in range(8)], 'crest', 'circle')
slice_sheet('b62_cosm_banners', 2, 2, 0, [f'banner{i}' for i in range(4)], 'cosm', 'cut', (256, 400))
slice_sheet('b62_cosm_emblems', 2, 2, 192, [f'emblem{i}' for i in range(4)], 'cosm', 'circle')
slice_sheet('b62_cosm_cores', 2, 2, 256, [f'core{i}' for i in range(4)], 'cosm', 'circle')
slice_sheet('b62_cosm_trails', 2, 2, 0, [f'trail{i}' for i in range(4)], 'cosm', 'add', (512, 200))
slice_sheet('b62_cosm_celebs', 2, 2, 384, [f'celeb{i}' for i in range(4)], 'cosm', 'add')
core = circle_cut(Image.open(f'{SRC}/b62_core.png').convert('RGB')); core = core.resize((256, 256), Image.LANCZOS); core.save(f'{OUT}/fx/core.webp', quality=92, method=6)
Image.open(f'{SRC}/b62_goalburst.png').convert('RGB').resize((768, 768), Image.LANCZOS).save(f'{OUT}/fx/goalburst.webp', quality=86, method=6)
t = alpha_cut(Image.open(f'{SRC}/b62_trophy.png').convert('RGB')); t.thumbnail((640, 640), Image.LANCZOS); t.save(f'{OUT}/home/trophy.webp', quality=90, method=6)
os.makedirs(f'{OUT}/icons', exist_ok=True)
slice_sheet('b62_icons_ab', 3, 4, 192, [f'ab{i}' for i in range(12)], 'icons', 'circle')
slice_sheet('b62_icons_base', 3, 2, 192, [f'base{i}' for i in range(6)], 'icons', 'circle')
