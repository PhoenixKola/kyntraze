"""Cuts the B55 ImageGen sources (art/legends/source/b55_*.png) into game assets under public/art/odyssey/ and the mode tile.
python art/odyssey/process_b55.py   (run after run_b55.py, from the repo root)"""
import os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

SRC, OUT = 'art/legends/source', 'public/art/odyssey'
for d in ('', '/props', '/lm', '/ico'): os.makedirs(OUT + d, exist_ok=True)
total = 0
report = {}


def save(im, path, fmt='WEBP', **kw):
    global total
    im.save(path, format=fmt, **({'method': 6, 'quality': 88} if fmt == 'WEBP' else {}) | kw); total += os.path.getsize(path)


def bg_mask(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    return ((np.minimum(r, b) - g) > 90) & (r > 140) & (b > 140)


def keyed(im):
    a = np.asarray(im.convert('RGB')); solid = ~bg_mask(a)
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert('RGBA'); out.putalpha(alpha); return out


def trim(im, pad=2):
    bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def cells(path, cols, rows, n=None):
    """The subjects of a magenta sheet laid out on an even grid: each grid cell is keyed and trimmed on its own (reading order)."""
    im = Image.open(path).convert('RGB'); out = []
    for r in range(rows):
        for c in range(cols):
            if n is not None and len(out) >= n: break
            cell = keyed(im.crop((round(c * im.width / cols), round(r * im.height / rows), round((c + 1) * im.width / cols), round((r + 1) * im.height / rows))))
            bb = cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); assert bb and (bb[2] - bb[0]) > 40, f'{path}: empty cell {r},{c}'
            out.append(trim(cell))
    return out


def fit(im, h=None, w=None):
    s = (h / im.height) if h else (w / im.width); return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


def scene(name, w, q=84, out=None):
    im = Image.open(f'{SRC}/b55_{name}.png').convert('RGB'); im = fit(im, w=w); save(im, f'{OUT}/{out or name}.webp', quality=q)


# key art, cartography frame, destinations, sanctuary
scene('key', 1600); scene('map', 1600, 86)
for n in ('gloam', 'ashen', 'aether', 'paradox', 'seam', 'archive'): scene(n, 1280, 84, f'dest-{n}')
scene('sanctuary', 1280)
# additive layers: black background, blended with ADD / screen
for n in ('seams', 'clouds', 'shafts'): scene(n, 1600, 80)
im = Image.open(f'{SRC}/b55_portal.png').convert('RGB'); save(fit(im, w=512), f'{OUT}/portal.webp', quality=86)

# playable floors (256 tiles, as the other realms) + prop sets
for n in ('seam', 'archive'):
    im = Image.open(f'{SRC}/b55_floor_{n}.png').convert('RGB'); save(im.resize((256, 256), Image.LANCZOS), f'{OUT}/floor_{n}.png', 'PNG', optimize=True)
for n in ('seam', 'archive'):
    for i, c in enumerate(cells(f'{SRC}/b55_props_{n}.png', 3, 2)): save(fit(c, h=220), f'{OUT}/props/{n}_{i}.png', 'PNG', optimize=True)
LM = ['relay_off', 'relay_on', 'escort', 'shrine', 'exit', 'fragment']
for nm, c in zip(LM, cells(f'{SRC}/b55_landmarks.png', 3, 2)): save(fit(c, h=240), f'{OUT}/lm/{nm}.png', 'PNG', optimize=True)
OBJ = ['breach', 'relay', 'escort', 'hunt', 'seal', 'sanctuary', 'risk', 'fragment', 'lore', 'archive']
for nm, c in zip(OBJ, cells(f'{SRC}/b55_icons_obj.png', 4, 3, 10)): save(fit(c, h=112), f'{OUT}/ico/{nm}.webp', quality=92)
RES = ['gloam', 'ashen', 'aetherfall', 'paradox', 'laurel', 'roads', 'archive', 'star']
for nm, c in zip(RES, cells(f'{SRC}/b55_icons_res.png', 4, 2)): save(fit(c, h=112), f'{OUT}/ico/res_{nm}.webp', quality=92)

# mode tile (same 320 x 320 square the other modes use): the key art, centre-cropped
k = Image.open(f'{SRC}/b55_key.png').convert('RGB'); w, h = k.size; s = min(w, h); cx = int(w * 0.5)
tile = k.crop((cx - s // 2, 0, cx + s // 2, s)).resize((320, 320), Image.LANCZOS); save(tile, 'public/art/menu/mode-odyssey.webp', quality=88)
print(f'ok: {total/1e6:.2f} MB written under {OUT}')
