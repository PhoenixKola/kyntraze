"""B61: cut the flat-magenta creature renders out and write WebP files to public/art/beasts/{sp,gd,zone,bg,...}. python art/beasts/process_b61.py"""
import os, glob, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC, OUT = 'art/legends/source', 'public/art/beasts'
for d in ('sp', 'gd', 'zone', 'bg', 'npc', 'ui', 'key'): os.makedirs(f'{OUT}/{d}', exist_ok=True)

def cutout(im, tol=70):
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    mag = (a[..., 0] > 255 - tol - 40) & (a[..., 2] > 255 - tol - 40) & (a[..., 1] < tol + 40)
    lab, n = ndi.label(mag); border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    strict = (a[..., 0] > 205) & (a[..., 2] > 205) & (a[..., 1] < 90)  # enclosed holes (between legs, under arms) that the border flood cannot reach
    sl, sn = ndi.label(strict)
    if sn:
        sizes = ndi.sum(strict, sl, range(1, sn + 1)); keep = [i + 1 for i, z in enumerate(sizes) if z >= 120]
        bg = bg | np.isin(sl, keep)
    bg = ndi.binary_dilation(bg, iterations=2) & (mag | ndi.binary_dilation(mag, iterations=2))
    al = np.where(bg, 0, 255).astype(np.uint8); al = ndi.gaussian_filter(al.astype(float), 0.9).clip(0, 255).astype(np.uint8)
    rgb = a.copy(); edge = (al > 0) & (al < 255)
    # despill: pull magenta fringes toward the local colour
    rgb[edge, 0] = np.minimum(rgb[edge, 0], rgb[edge, 1] + 90); rgb[edge, 2] = np.minimum(rgb[edge, 2], rgb[edge, 1] + 90)
    out = Image.fromarray(rgb.clip(0, 255).astype(np.uint8)).convert('RGBA'); out.putalpha(Image.fromarray(al)); return out

def creature(name, folder, height=620):
    p = f'{SRC}/{name}.png'
    if not os.path.exists(p): return False
    im = cutout(Image.open(p)); box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box: print('empty', name); return False
    im = im.crop((max(0, box[0] - 8), max(0, box[1] - 8), min(im.width, box[2] + 8), min(im.height, box[3] + 8)))
    s = height / im.height; im = im.resize((max(1, round(im.width * s)), height), Image.LANCZOS)
    dest = f'{OUT}/{folder}/{name.split("_", 2)[2]}.webp'; im.save(dest, quality=88, method=6); return True

def scene(name, folder, w):
    p = f'{SRC}/{name}.png'
    if not os.path.exists(p): return False
    im = Image.open(p).convert('RGB'); im.thumbnail((w, w), Image.LANCZOS); im.save(f'{OUT}/{folder}/{name.split("_", 2)[2]}.webp', quality=84, method=6); return True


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
    p = f'{SRC}/{name}.png'
    if not os.path.exists(p): return 0
    im = Image.open(p).convert('RGB'); a = np.asarray(im).max(axis=2) > 40
    cx, ry = runs(a.sum(axis=0), 8), runs(a.sum(axis=1), 8)
    if len(cx) != cols or len(ry) != rows: print('SLICE MISMATCH', name, len(cx), len(ry), cx, ry); return 0
    k = 0
    for r in ry:
        for c in cx:
            pad = 6; box = (max(0, c[0] - pad), max(0, r[0] - pad), min(im.width, c[1] + pad), min(im.height, r[1] + pad)); tile = alpha_cut(im.crop(box))
            s = size / max(tile.size); tile = tile.resize((max(1, round(tile.width * s)), max(1, round(tile.height * s))), Image.LANCZOS)
            canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0)); canvas.paste(tile, ((size - tile.width) // 2, (size - tile.height) // 2), tile)
            canvas.save(f'{OUT}/{folder}/{names[k]}.webp', quality=90, method=6); k += 1
    return k

def bust(name):
    p = f'{SRC}/{name}.png'
    if not os.path.exists(p): return False
    im = Image.open(p).convert('RGB'); w, h = im.size; s = min(w, h); im = im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2)).resize((512, 512), Image.LANCZOS)
    im.save(f'{OUT}/npc/{name.split("_", 2)[2]}.webp', quality=86, method=6); return True

if __name__ == '__main__':
    n = 0
    for f in sorted(glob.glob(f'{SRC}/b61_sp_*.png')): n += creature(os.path.basename(f)[:-4], 'sp')
    for f in sorted(glob.glob(f'{SRC}/b61_gd_*.png')): n += creature(os.path.basename(f)[:-4], 'gd', 700)
    for f in sorted(glob.glob(f'{SRC}/b61_zone_*.png')): n += scene(os.path.basename(f)[:-4], 'zone', 1600)
    for f in sorted(glob.glob(f'{SRC}/b61_bg_*.png')): n += scene(os.path.basename(f)[:-4], 'bg', 1600)
    for f in sorted(glob.glob(f'{SRC}/b61_npc_keeper*.png')): n += creature(os.path.basename(f)[:-4], 'npc', 520)
    for f in sorted(glob.glob(f'{SRC}/b61_npc_*.png')):
        b = os.path.basename(f)[:-4]
        if 'keeper' not in b: n += bust(b)
    n += scene('b61_key_title', 'key', 1800)
    n += slice_sheet('b61_icons_items', 4, 3, 160, ['item_seal', 'item_seal_great', 'item_seal_aff', 'item_tonic', 'item_draught', 'item_seed', 'item_nectar', 'item_salve', 'item_berry', 'item_lens', 'item_charm', 'item_coins'], 'ui')
    n += slice_sheet('b61_icons_seals', 4, 1, 200, ['seal_canopy', 'seal_ashen', 'seal_basin', 'seal_spire'], 'ui')
    print('written', n)
