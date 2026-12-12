"""P04 owner fix: Ren Form II (Ashen Eclipse) Overdrive fox, whole-body views. Keys the flat magenta ImageGen backgrounds (soft edge + despill),
crops, and writes runtime WebP to public/art/b33/ef_{side,run,front,back}.webp.  python art/p04/eclipse-fox/process.py"""
import os
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(D, '..', '..', '..', 'public', 'art', 'b33')
for n in ('side', 'run', 'front', 'back'):
    a = np.asarray(Image.open(os.path.join(D, n + '.png')).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mag = (r + b) / 2 - g - np.abs(r - b) * 0.5
    al = np.clip((140 - mag) / 90, 0, 1)
    part = al < 1; r2 = np.where(part, np.minimum(r, g + 45), r); b2 = np.where(part, np.minimum(b, g + 25), b)
    b2 = np.minimum(b2, g + 0.3 * np.maximum(0, r2 - g))   # magenta bounce light in the fur -> back to ash-maroon
    im = Image.fromarray(np.dstack([r2, g, b2, al * 255]).astype(np.uint8), 'RGBA'); im = im.crop(im.getbbox())
    w = 720 if n in ('side', 'run') else 560; im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, f'ef_{n}.webp'), quality=88, method=6); print(n, im.size, os.path.getsize(os.path.join(OUT, f'ef_{n}.webp')))
