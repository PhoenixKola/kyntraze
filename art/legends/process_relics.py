"""Cuts the relics sheets into public/art/legends/relics/*.webp (256 px, clear background). python art/legends/process_relics.py (repo root)."""
import os, numpy as np
from scipy import ndimage
from PIL import Image, ImageFilter
SRC, OUT = 'art/legends/source', 'public/art/legends/relics'
SHEETS = {'relics_a': ['spark_coil', 'glint_purse', 'campfire_kit', 'seal_ledger', 'scout_lens', 'steady_ward', 'ember_heart', 'bounty_mark', 'dial'],
          'relics_b': ['lantern', 'pawn', 'idol', 'gambler', 'pool', 'bedroll', 'temper', 'burn', 'potion']}
def keyed(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = np.clip(np.minimum(r, b) - g, 0, 255); al = 1 - np.clip((spill - 40) / 150, 0, 1)
    over = np.clip(np.minimum(r, b) - np.maximum(g, 0) * 1.05, 0, None) * (al < 0.999)
    rgb = np.stack([r - over, g, b - over], -1)
    o = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al * 255]).astype(np.uint8), 'RGBA')
    # a small piece touching the edge belongs to the neighbour
    lab, n = ndimage.label(al > 0.05); h, w = al.shape; size = np.bincount(lab.ravel())
    edge = set(np.unique(np.concatenate([lab[:6].ravel(), lab[-6:].ravel(), lab[:, :6].ravel(), lab[:, -6:].ravel()]))) - {0}
    for k in edge:
        if size[k] < 0.02 * h * w: al[lab == k] = 0
    o.putalpha(Image.fromarray((al * 255).astype(np.uint8)))
    o.putalpha(o.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))); return o
os.makedirs(OUT, exist_ok=True); made = []
for sheet, names in SHEETS.items():
    im = Image.open(f'{SRC}/{sheet}.png').convert('RGB')
    for i, nm in enumerate(names):
        r, c = divmod(i, 3); t = keyed(im.crop((round(c * im.width / 3), round(r * im.height / 3), round((c + 1) * im.width / 3), round((r + 1) * im.height / 3))))
        t = t.crop(t.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()); s = 248 / max(t.size); t = t.resize((round(t.width * s), round(t.height * s)), Image.LANCZOS)
        cv = Image.new('RGBA', (256, 256), (0, 0, 0, 0)); cv.paste(t, ((256 - t.width) // 2, (256 - t.height) // 2), t); cv.save(f'{OUT}/{nm}.webp', quality=92, method=6); made.append(cv)
os.makedirs('test-results/relics', exist_ok=True); sheet = Image.new('RGBA', (6 * 200, 3 * 200), (40, 26, 70, 255))
for i, t in enumerate(made): t = t.resize((190, 190), Image.LANCZOS); sheet.paste(t, (i % 6 * 200 + 5, i // 6 * 200 + 5), t)
sheet.convert('RGB').save('test-results/relics/contact.png'); print(len(made))
