"""B68 spirit armour (fuse_s2 / fuse_s3: 5 rows x 2 cols -> public/art/fam/spirit_<id>_s<N>_<armor|wrap>.webp), the sanctuary shrine (magenta key -> public/art/nexus/decor-beasts-6.webp) and the ten Bond Art icons (public/art/bonds/art_<id>.webp). python art/fam/b68/process_extras.py"""
import os, numpy as np
from PIL import Image
src = open('art/fam/process.py', encoding='utf-8').read().split('manifest = {}')[0]; ns = {}; exec(compile(src, 'h', 'exec'), ns); flood, tidy = ns['flood'], ns['tidy']
B = 'art/fam/b68'; PUB = 'public/art/fam'; IDS = ['dragon', 'fox', 'phoenix', 'guardian', 'orvath']
for st in (2, 3):
    p = f'{B}/fuse_s{st}.png'
    if not os.path.exists(p): continue
    im = Image.open(p).convert('RGB'); W, H = im.size
    for r, cid in enumerate(IDS):
        for c, (kind, w) in enumerate((('armor', 420), ('wrap', 320))):
            a = np.asarray(im.crop((c * W // 2, r * H // 5, (c + 1) * W // 2, (r + 1) * H // 5))).astype(np.float32)
            al = np.clip(a.max(2) * 1.35 - 12, 0, 255); s = Image.fromarray(np.dstack([a, al]).astype(np.uint8), 'RGBA'); s = s.crop(s.getbbox()); k = w / s.width
            s.resize((w, max(1, round(s.height * k))), Image.LANCZOS).save(f'{PUB}/spirit_{cid}_s{st}_{kind}.webp', 'WEBP', quality=88, method=6, exact=True)
    print('spirit', st)
p = f'{B}/shrine.png'
if os.path.exists(p):
    a = np.array(Image.open(p).convert('RGBA')); r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    key = (r > 150) & (b > 150) & (g < 120) | ((r - g > 90) & (b - g > 90)); a[..., 3] = np.where(key, 0, 255)
    # despill magenta fringes
    sp = (r - g > 40) & (b - g > 40) & ~key; a[..., 0] = np.where(sp, np.minimum(r, g + 20), r); a[..., 2] = np.where(sp, np.minimum(b, g + 20), b)
    im = Image.fromarray(a, 'RGBA'); im = im.crop(im.getbbox()); k = 320 / im.height; im.resize((round(im.width * k), 320), Image.LANCZOS).save('public/art/nexus/decor-beasts-6.webp', 'WEBP', quality=90, method=6, exact=True); print('shrine', im.size)
p = f'{B}/icons.png'
if os.path.exists(p):
    from importlib import import_module
    im = Image.open(p); W, H = im.size; names = ['dragon_intercept', 'fox_pounce', 'phoenix_lance', 'guardian_guard', 'orvath_coil', 'dragon_ring', 'fox_relay', 'phoenix_wing', 'guardian_pulse', 'orvath_sweep']
    for i, n in enumerate(names):
        c, r = i % 5, i // 5; s = tidy(flood(im.crop((c * W // 5, r * H // 2, (c + 1) * W // 5, (r + 1) * H // 2)), thr=14)); s = s.crop(s.getbbox()); s = s.resize((128, 128), Image.LANCZOS); s.save(f'public/art/bonds/art_{n}.webp', 'WEBP', quality=90, method=6, exact=True)
    print('icons')
