"""B66 Beasts art: Orvath echo creature (magenta key -> public/art/beasts/sp) and Astra's mentor portrait (npc). python art/beasts/b66/process_b66.py"""
import os, sys
sys.path.insert(0, 'art/beasts')
import importlib.util
src = open('art/beasts/process_b61.py', encoding='utf-8').read().split("def runs(")[0]   # cutout() helper only
ns = {'__file__': 'art/beasts/process_b61.py'}; exec(compile(src, 'p61', 'exec'), ns); cutout = ns['cutout']
from PIL import Image
import numpy as np
im = cutout(Image.open('art/beasts/b66/orvath_echo.png')); a = np.array(im); m = (a[..., 0].astype(int) - a[..., 1] > 55) & (a[..., 2].astype(int) - a[..., 1] > 55) & (np.abs(a[..., 0].astype(int) - a[..., 2]) < 70); a[m, 3] = 0; im = Image.fromarray(a); box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
im = im.crop((max(0, box[0] - 8), max(0, box[1] - 8), min(im.width, box[2] + 8), min(im.height, box[3] + 8))); s = 620 / im.height; im = im.resize((max(1, round(im.width * s)), 620), Image.LANCZOS); im.save('public/art/beasts/sp/orvath_echo.webp', quality=88, method=6); print('sp', im.size)
if os.path.exists('art/beasts/b66/astra_npc.png'):
    p = Image.open('art/beasts/b66/astra_npc.png').convert('RGB'); w, h = p.size; k = min(w, h); p = p.crop(((w - k) // 2, 0, (w - k) // 2 + k, k)).resize((512, 512), Image.LANCZOS); p.save('public/art/beasts/npc/astra.webp', quality=86, method=6); print('npc ok')
