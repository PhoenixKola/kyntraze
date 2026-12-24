"""Cuts the nine battle command emblems out of cmds.png (black becomes transparency) into public/art/tactics/cmd. Run from the repository root."""
import os
import numpy as np
from PIL import Image
NAMES = ['attack', 'techs', 'guard', 'charge', 'form', 'revert', 'overdrive', 'items', 'link']
OUT = 'public/art/tactics/cmd'
os.makedirs(OUT, exist_ok=True)
src = np.asarray(Image.open('art/tactics/ui8/cmds.png').convert('RGB')).astype(float)
H, W = src.shape[:2]
for i, n in enumerate(NAMES):
    r, c = divmod(i, 3)
    t = src[r * H // 3:(r + 1) * H // 3, c * W // 3:(c + 1) * W // 3]
    peak = t.max(2)
    a = np.clip((peak - 10) / 70, 0, 1)
    rgb = np.clip(t / np.maximum(a, 1e-3)[..., None], 0, 255)
    im = Image.fromarray(np.dstack([np.where(a[..., None] > 0, rgb, 0), a * 255]).astype('uint8'), 'RGBA')
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
    s = max(im.size); sq = Image.new('RGBA', (s, s)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    sq.resize((128, 128), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=90)
