"""Key the flat-magenta gallery renders to alpha and write runtime derivatives public/ui/gallery/<id>.webp (720 px tall).
Magenta distance drives alpha; edge pixels are despilled (magenta pulled out) so no pink fringe survives on dark art."""
import glob, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', '..', '..', 'public', 'ui', 'gallery')
os.makedirs(OUT, exist_ok=True)


def key(p):
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = np.clip(((r + b) / 2 - g) / 255.0, 0, 1) * np.clip(1 - np.abs(r - b) / 120.0, 0, 1)   # 1 on pure magenta
    alpha = np.clip((0.62 - mag) / 0.30, 0, 1)
    spill = np.clip(np.minimum(r, b) - g, 0, None) * (1 - alpha * 0.0) * np.clip(mag * 2.2, 0, 1)
    out = a.copy(); out[..., 0] -= spill; out[..., 2] -= spill
    rgba = np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop(bb)
    h = 720; im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    return im


for p in sorted(glob.glob(os.path.join(HERE, '*.png'))):
    n = os.path.basename(p)[:-4]
    if sys.argv[1:] and n not in sys.argv[1:]: continue
    im = key(p); dst = os.path.join(OUT, n + '.webp'); im.save(dst, 'WEBP', quality=86, method=6)
    print(n, im.size, os.path.getsize(dst) // 1024, 'KB')
