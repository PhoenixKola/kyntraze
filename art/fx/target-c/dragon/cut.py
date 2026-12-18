"""Key the dragon-look sprites, crop them and write the runtime images (public/art/fx/kai-inc/dragon-*.webp, longest side 512) plus webp q95 masters.
Prints each image's size and the anchor measurements used in incDragon.ts.  python art/fx/target-c/dragon/cut.py"""
import os, sys
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..')); OUT = os.path.join(R, 'public/art/fx/kai-inc')
sys.path.insert(0, os.path.join(R, 'art/fam/forms'))
from cut import keymag

for n in ('wing', 'hood-front', 'hood-side', 'hood-back', 'tail-band'):
    src = os.path.join(D, n + '.png')
    if os.path.exists(src): im = Image.open(src).convert('RGB'); im.save(os.path.join(D, n + '.webp'), 'WEBP', quality=95, method=6); os.remove(src)
    a = keymag(Image.open(os.path.join(D, n + '.webp')).convert('RGB'))
    # violet fringes (magenta spill and the painted refractions) become the silver-blue of the procedural tail
    hsv = np.array(Image.fromarray(a[..., :3]).convert('HSV')).astype(float); hh = hsv[..., 0] * 360 / 255; vi = (hh > 232) & (hh < 335)
    hsv[..., 0] = np.where(vi, 222 * 255 / 360, hsv[..., 0]); hsv[..., 1] = np.where(vi, hsv[..., 1] * 0.5, hsv[..., 1])
    a[..., :3] = np.array(Image.fromarray(hsv.clip(0, 255).astype(np.uint8), 'HSV').convert('RGB')); m = a[..., 3] > 24; ys, xs = np.where(m)
    pad = 6; x0, y0, x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad), min(a.shape[1], xs.max() + 1 + pad), min(a.shape[0], ys.max() + 1 + pad)
    if n == 'tail-band': x0, x1 = 0, a.shape[1]   # the band runs the full tail length: keep its width, trim only above and below
    c = Image.fromarray(a[y0:y1, x0:x1], 'RGBA'); k = 512 / max(c.size); c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    c.save(os.path.join(OUT, 'dragon-tail.webp' if n == 'tail-band' else f'dragon-{n}.webp'), 'WEBP', quality=90, method=6, exact=True)
    al = np.array(c)[..., 3] > 40; h, w = al.shape
    info = f'{n}: {w}x{h}'
    if n == 'wing':   # root: the lowest-left solid pixels
        ys2, xs2 = np.where(al); sc = xs2 - ys2 * 1.0; i = sc.argmin(); info += f' root=({xs2[i] / w:.3f},{ys2[i] / h:.3f})'
    else:             # opening: for each row from the bottom, the empty run around the centre column
        cx = w // 2
        for y in range(h - 1, 0, -1):
            if al[y, cx]: info += f' solid-centre-from-bottom y={y / h:.3f}'; break
        row = al[int(h * 0.85)]; xs3 = np.where(row)[0]; info += f' row85 xs={xs3.min() / w:.2f}..{xs3.max() / w:.2f}' if len(xs3) else ''
    print(info)
