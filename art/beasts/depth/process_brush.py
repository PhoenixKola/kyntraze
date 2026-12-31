"""Cuts the plant clumps that hide wild creatures. python art/beasts/depth/process_brush.py"""
import numpy as np
from PIL import Image, ImageFilter
IDS = 'canopy ashen basin spire quarry rift'.split()
im = Image.open('art/beasts/depth/brush.png').convert('RGB')
w, h = im.width / 3, im.height / 2
for i, n in enumerate(IDS):
    c, r = i % 3, i // 3
    t = np.asarray(im.crop((round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h)))).astype(float)
    R, G, B = t[..., 0], t[..., 1], t[..., 2]
    m = np.minimum(R, B) - G
    # painted magenta fern leaves stay: only strong, even magenta is the ground
    even = np.clip(1 - np.abs(R - B) / 90, 0, 1)
    k = np.clip((m - 95) / 110, 0, 1) * even
    a = 1 - k
    back = np.array([255.0, 0, 255.0])
    un = (t - back * k[..., None]) / np.maximum(a, 0.12)[..., None]
    un = np.clip(un, 0, 255)
    spill = np.clip(np.minimum(un[..., 0], un[..., 2]) - un[..., 1] - 26, 0, 255)
    if n not in ('rift',):
        soft = spill * (0.35 if n in ('spire', 'quarry') else 1) * (k > 0.02) + (spill * (n not in ('spire', 'quarry'))) * (k <= 0.02)
        un[..., 0] -= soft; un[..., 2] -= soft
    if n not in ('rift', 'quarry'):  # pink light on the tips; the violet thistles have more blue than red
        pink = (un[..., 2] > un[..., 1] + 4) & (un[..., 0] > un[..., 2] * (1.04 if n == 'spire' else 0.9))
        un[..., 2] = np.where(pink, un[..., 1] * 0.72, un[..., 2]); un[..., 1] = np.where(pink, np.maximum(un[..., 1], un[..., 0] * 0.72), un[..., 1])
    a = np.clip((a - 0.25) / 0.6, 0, 1)
    out = Image.fromarray(np.dstack([np.clip(un, 0, 255), a * 255]).astype('uint8'))
    out = out.crop(out.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
    out.thumbnail((300, 240), Image.LANCZOS)
    print(n, out.size); out.save(f'public/art/beasts/ui/brush_{n}.webp', quality=90, method=6)
