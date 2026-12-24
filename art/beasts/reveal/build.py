"""Batch 7 Beasts art: reveal paintings and evolution scenes to webp, map emblems cut from the magenta sheet, Brindle's portrait. Run from the repo root."""
import glob, os
import numpy as np
from PIL import Image
OUT = 'public/art/beasts/'; os.makedirs(OUT + 'reveal', exist_ok=True)
for f in sorted(glob.glob('art/beasts/reveal/*.png')):
    Image.open(f).convert('RGB').resize((1600, 900), Image.LANCZOS).save(f"{OUT}reveal/{os.path.basename(f)[:-4]}.webp", quality=82, method=6)
sheet = Image.open('art/beasts/ui7/markers.png').convert('RGB'); W, H = sheet.size
for k, n in enumerate(['shop', 'heart', 'sign', 'academy', 'crest', 'sigil', 'parcel', 'spark']):
    a = np.array(sheet.crop(((k % 4) * W // 4, (k // 4) * H // 2, (k % 4 + 1) * W // 4, (k // 4 + 1) * H // 2))).astype(float)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; m[np.abs(a[..., 0] - a[..., 2]) > 60] = 0; al = np.clip((235 - m) / 150, 0, 1)
    spill = al < 1; a[..., 0][spill] = np.minimum(a[..., 0], a[..., 1] + 40)[spill]; a[..., 2][spill] = np.minimum(a[..., 2], a[..., 1] + 40)[spill]
    im = Image.fromarray(np.dstack([a, al * 255]).clip(0, 255).astype('uint8'), 'RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
    s = max(im.size); sq = Image.new('RGBA', (s, s)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2)); sq.resize((192, 192), Image.LANCZOS).save(f'{OUT}ui/mark_{n}.webp', quality=92, method=6)
Image.open('art/beasts/ui7/shopkeeper.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(OUT + 'npc/shopkeeper.webp', quality=88, method=6)
