"""Cuts the Sky Arena art out of its generated originals and writes the shipped files. python art/arena/sky/build.py
 sky-<arena>.png  -> public/art/arena/sky/<arena>.webp   the clouds around the border; what is dark in the picture is clear
 ring.png         -> public/art/arena/sky/ring.webp      the sky ring, opening to the left
 pad.png          -> public/art/arena/sky/pad.webp       the launch pad
 emblems-*.png    -> public/art/arena/icons/mv-<name>.webp"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(H)))
OUT = os.path.join(ROOT, 'public', 'art', 'arena', 'sky'); ICONS = os.path.join(ROOT, 'public', 'art', 'arena', 'icons')
sys.path.insert(0, os.path.join(ROOT, 'art', 'forms'))
from build import key, biggest
NAMES = {'a': ['slide', 'sonic', 'ko', 'fly', 'dive', 'skygoal', 'perfect', 'cancel', 'wallkick'],
         'b': ['snatch', 'ground', 'launch', 'dribble', 'reset', 'double', 'meteor', 'chain', 'full'],
         'c': ['parry', 'over', 'wallpass', 'spike', 'flip', 'fake']}
def save(im, *path, size=None, q=88):
    if size: im = im.resize(size, Image.LANCZOS)
    f = os.path.join(*path); os.makedirs(os.path.dirname(f), exist_ok=True); im.save(f, 'WEBP', quality=q, method=6, alpha_quality=92); print(os.path.relpath(f, ROOT), im.size, os.path.getsize(f) // 1024, 'KB')
def clouds(n):
    a = np.asarray(Image.open(os.path.join(H, f'sky-{n}.png')).convert('RGB')).astype(np.float32) / 255
    top = a.max(2); al = np.clip((top - 0.035) / 0.34, 0, 1) ** 0.85
    rgb = np.clip(a / np.maximum(al, 1e-3)[..., None], 0, 1)
    save(Image.fromarray((np.dstack([rgb, al]) * 255).astype(np.uint8), 'RGBA'), OUT, n + '.webp', q=80)
def trimmed(im, pad=6):
    l, t, r, b = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); w, h = im.size
    return im.crop((max(0, l - pad), max(0, t - pad), min(w, r + pad), min(h, b + pad)))
def magenta(im):
    """plain magenta key with the spill taken out of the edge"""
    a = np.asarray(im.convert('RGB')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.minimum(r, b) - g; al = np.clip(1 - (m - 60) / 120, 0, 1); e = np.clip(m, 0, None) * (al < 1)
    out = np.dstack([r - e * .9, g, b - e * .9, al * 255]); return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
if __name__ == '__main__':
    for n in ('aetherfall', 'gloam', 'ashen', 'paradox'): clouds(n)
    ring = trimmed(key(Image.open(os.path.join(H, 'ring.png')))); save(ring, OUT, 'ring.webp', size=(round(ring.width * 640 / ring.height), 640))
    pad = trimmed(biggest(key(Image.open(os.path.join(H, 'pad.png'))))); save(pad, OUT, 'pad.webp', size=(256, round(pad.height * 256 / pad.width)))
    for s, names in NAMES.items():
        im = magenta(Image.open(os.path.join(H, f'emblems-{s}.png'))); w = im.width / 3; h = im.height / 3
        for i, n in enumerate(names):
            c = trimmed(im.crop((round(i % 3 * w), round(i // 3 * h), round((i % 3 + 1) * w), round((i // 3 + 1) * h)))); d = max(c.size)
            q = Image.new('RGBA', (d, d)); q.paste(c, ((d - c.width) // 2, (d - c.height) // 2)); save(q, ICONS, f'mv-{n}.webp', size=(192, 192))
