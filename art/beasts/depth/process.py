"""Depth pass art: cuts the charm sheet into 160 px icons. python art/beasts/depth/process.py"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, 'art/beasts')
from process_b61 import cutout
IDS = 'ember shell seedling flint feather bell leaf anchor hammer guard spring tuning ribbon eye crown hunger'.split()
im = Image.open('art/beasts/depth/charms.png').convert('RGB')
w, h = im.width / 4, im.height / 4
for i, n in enumerate(IDS):
    c, r = i % 4, i // 4
    cell = cutout(im.crop((round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h))))
    a = np.asarray(cell).copy(); t = a.astype(int)  # small holes in cords and rings
    hole = (t[..., 0] > 120) & (t[..., 2] > 110) & (t[..., 1] < 0.42 * np.minimum(t[..., 0], t[..., 2])) & (abs(t[..., 0] - t[..., 2]) < 60)
    if n not in ('bell',): a[ndi.binary_dilation(hole) & (t[..., 1] < 110), 3] = 0
    cell = Image.fromarray(a)
    box = cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    print(n, box, cell.size)
    cell = cell.crop(box); cell.thumbnail((150, 150), Image.LANCZOS)
    out = Image.new('RGBA', (160, 160)); out.paste(cell, ((160 - cell.width) // 2, (160 - cell.height) // 2))
    out.save(f'public/art/beasts/ui/charm_{n}.webp', quality=90, method=6)
