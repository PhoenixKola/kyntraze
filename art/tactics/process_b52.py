"""Cuts the B52 crest sheet into round menu icons (public/ui/icons/menu_*.png). python art/tactics/process_b52.py"""
import numpy as np
from PIL import Image, ImageDraw

SRC, ICONS = 'art/tactics', 'public/ui/icons'
NAMES = ['lessons', 'keepers', 'bestiary', 'story', 'controls', 'equipment', 'sell', 'rest']

im = Image.open(f'{SRC}/b52_crests.png').convert('RGB'); a = np.asarray(im).astype(np.int16); H, W = a.shape[:2]; cw, ch = W / 4, H / 2
for i, name in enumerate(NAMES):
    x0, y0 = int((i % 4) * cw), int((i // 4) * ch); cell = a[y0:int(y0 + ch), x0:int(x0 + cw)]
    lit = cell.max(axis=2) > 60; col = np.nonzero(lit.sum(axis=0) > 12)[0]; row = np.nonzero(lit.sum(axis=1) > 12)[0]
    cx, cy, r = x0 + (col[0] + col[-1]) / 2, y0 + (row[0] + row[-1]) / 2, min(col[-1] - col[0], row[-1] - row[0]) / 2 - 2
    crop = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((384, 384), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (384, 384), 0); ImageDraw.Draw(mask).ellipse((1, 1, 382, 382), fill=255); crop.putalpha(mask)
    crop.resize((160, 160), Image.LANCZOS).save(f'{ICONS}/menu_{name}.png', optimize=True)
    print(name)
