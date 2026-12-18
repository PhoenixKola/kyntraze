"""Cuts the Target C5 icon sheets (f1/f2/f3, 4x2 medallions on black) into 96 px HUD icons public/ui/icons/kai{1,2,3}_*.png. Masters are kept as webp q95."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from collections import deque
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..')); OUT = os.path.join(R, 'public/ui/icons')
NAMES = {'f1': ['kai1_q', 'kai1_e', 'kai1_r', 'kai1_f', 'kai1_v', 'kai1_od', None, None],
         'f2': ['kai2_q', 'kai2_e', 'kai2_r', 'kai2_f', 'kai2_v', 'kai2_od', None, None],
         'f3': ['kai3_q', 'kai3_e', 'kai3_r', 'kai3_f', 'kai3_v', 'kai3_od', 'kai3_evade', None]}
def flood(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); h, w, _ = a.shape; dark = a.max(axis=2) <= 26; out = np.zeros((h, w), bool); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dark[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if dark[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not out[ny, nx] and dark[ny, nx]: out[ny, nx] = True; q.append((ny, nx))
    al = Image.fromarray(np.where(out, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)); r = im.convert('RGBA'); r.putalpha(al); return r
for k, names in NAMES.items():
    png, webp = os.path.join(D, f'{k}.png'), os.path.join(D, f'{k}.webp')
    if os.path.exists(png): Image.open(png).convert('RGB').save(webp, 'WEBP', quality=95, method=6); os.remove(png)
    im = Image.open(webp); W, H = im.size
    for i, n in enumerate(names):
        if not n: continue
        c, r = i % 4, i // 4; s = flood(im.crop((c * W // 4, r * H // 2, (c + 1) * W // 4, (r + 1) * H // 2))); s = s.crop(s.getbbox())
        side = max(s.size); sq = Image.new('RGBA', (side, side)); sq.paste(s, ((side - s.width) // 2, (side - s.height) // 2)); sq.resize((96, 96), Image.LANCZOS).save(os.path.join(OUT, f'{n}.png'), optimize=True)
        print(n, s.size)
