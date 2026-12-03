"""Cuts the B56 ImageGen sources (art/legends/source/b56_*.png) into game assets under public/art/convergence/.
python art/convergence/process_b56.py   (run after run_b56.py, from the repo root)"""
import os
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'art/legends/source', 'public/art/convergence'
os.makedirs(OUT + '/ico', exist_ok=True); os.makedirs(OUT + '/fore', exist_ok=True)
total = 0


def save(im, path, **kw):
    global total
    im.save(path, format='WEBP', method=6, **({'quality': 88} | kw)); total += os.path.getsize(path)


def keyed(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    solid = ~(((np.minimum(r, b) - g) > 90) & (r > 140) & (b > 140))
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert('RGBA'); out.putalpha(alpha); return out


def trim(im, pad=2):
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def cells(path, cols, rows):
    im = Image.open(path).convert('RGB'); out = []
    for r in range(rows):
        for c in range(cols):
            out.append(trim(keyed(im.crop((round(c * im.width / cols), round(r * im.height / rows), round((c + 1) * im.width / cols), round((r + 1) * im.height / rows))))))
    return out


def fit(im, h=None, w=None):
    s = (h / im.height) if h else (w / im.width); return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


for n, w, q in (('key', 1920, 84), ('arena', 2048, 86)):
    save(fit(Image.open(f'{SRC}/b56_{n}.png').convert('RGB'), w=w), f'{OUT}/{n}.webp', quality=q)
ICO = ['aether', 'integrity', 'level', 'reroll', 'lock', 'role_tank', 'role_ranged', 'role_caster', 'role_support', 'hero', 'timer', 'combat']
for nm, c in zip(ICO, cells(f'{SRC}/b56_icons.png', 4, 3)): save(fit(c, h=128), f'{OUT}/ico/{nm}.webp', quality=92)
for nm, c in zip(['pillar', 'shards', 'brazier', 'vine'], cells(f'{SRC}/b56_fore.png', 2, 2)): save(fit(c, h=560), f'{OUT}/fore/{nm}.webp', quality=90)
# the mode tile on the title and mode hub: the key art cropped to the right-hand scene
k = Image.open(f'{SRC}/b56_key.png').convert('RGB'); w, h = k.size; tile = k.crop((int(w * 0.34), 0, w, h)); save(fit(tile, w=960), 'public/art/menu/mode-convergence.webp', quality=84)
print('convergence art bytes', total)
