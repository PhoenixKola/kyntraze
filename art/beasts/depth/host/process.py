"""Cuts the painted Rift host creatures out of their green ground: python art/beasts/depth/host/process.py"""
import sys
import numpy as np
from PIL import Image, ImageFilter

IDS = ['pulsemender', 'cindermortar', 'shardling', 'shardbrood', 'chainwarden', 'riftburrow', 'nullherald']
D = 'art/beasts/depth/host/'


def cut(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    over = g - np.maximum(r, b)
    alpha = 1 - np.clip((over - 30) / 150, 0, 1)
    out = a.copy()
    out[..., 1] = np.where(over > 0, np.maximum(r, b) + np.minimum(over, 0), g)
    dark = (alpha > 0.02) & (alpha < 0.98)
    for c in range(3):
        out[..., c] = np.where(dark, np.clip(out[..., c], 0, 255), out[..., c])
    im = Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')
    solid = im.getchannel('A').filter(ImageFilter.MinFilter(3)).point(lambda v: 255 if v > 60 else 0)
    x0, y0, x1, y1 = solid.getbbox()
    pad = 6
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


for id in sys.argv[1:] or IDS:
    im = cut(f'{D}{id}.png')
    im = im.resize((round(im.width * 620 / im.height), 620), Image.LANCZOS)
    im.save(f'public/art/beasts/sp/{id}.webp', quality=88, method=6, alpha_quality=95)
    print(id, im.size)
