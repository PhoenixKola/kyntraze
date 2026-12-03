"""Cuts the lgfix sheets into public/art/legends/ui/*.webp (96 px medallions). python art/legends/process_lgfix.py (repo root)."""
import os, numpy as np
from PIL import Image, ImageFilter
SRC, OUT = 'art/legends/source', 'public/art/legends/ui'
A = ['speed', 'calm', 'sound', 'volume', 'pass', 'coach', 'difficulty', 'goal', 'surge', 'energy', 'turns', 'attack', 'card', 'champ', 'keywords', 'controls']
B = ['profile', 'export', 'import', 'reset', 'host', 'join', 'server', 'deck', 'milestone', 'template', 'play', 'preview', 'filter', 'search', 'travel', 'log']
def keyed(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    solid = ~(((np.minimum(r, b) - g) > 70) & (r > 130) & (b > 130))
    al = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    o = im.convert('RGBA'); o.putalpha(al); return o
def trim(im):
    bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); return im.crop(bb) if bb else im
os.makedirs(OUT, exist_ok=True)
for sheet, names in (('lgfix_a', A), ('lgfix_b', B)):
    im = Image.open(f'{SRC}/{sheet}.png').convert('RGB')
    for i, nm in enumerate(names):
        r, c = divmod(i, 4); box = (round(c * im.width / 4), round(r * im.height / 4), round((c + 1) * im.width / 4), round((r + 1) * im.height / 4))
        t = trim(keyed(im.crop(box))); s = 96 / max(t.size); t = t.resize((max(1, round(t.width * s)), max(1, round(t.height * s))), Image.LANCZOS)
        cv = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); cv.paste(t, ((96 - t.width) // 2, (96 - t.height) // 2), t); cv.save(f'{OUT}/{nm}.webp', quality=92, method=6)
# contact sheet for review
names = A + B; sheet = Image.new('RGBA', (8 * 100, 4 * 100), (20, 20, 40, 255))
for i, nm in enumerate(names):
    t = Image.open(f'{OUT}/{nm}.webp'); sheet.paste(t, ((i % 8) * 100 + 2, (i // 8) * 100 + 2), t)
os.makedirs('test-results/lgfix', exist_ok=True); sheet.convert('RGB').save('test-results/lgfix/contact.png')
print(len(names))
