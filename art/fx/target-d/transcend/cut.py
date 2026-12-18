"""Key the Transcendence plates, crop them and write the runtime images (public/art/fx/kai-trans/<name>.webp, longest side 512) plus webp q95 masters. python art/fx/target-d/transcend/cut.py"""
import os, sys
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..')); OUT = os.path.join(R, 'public/art/fx/kai-trans')
sys.path.insert(0, os.path.join(R, 'art/fam/forms'))
from cut import keymag
os.makedirs(OUT, exist_ok=True)
BANDS = ('stream', 'filament', 'seam')   # horizontal strips: keep the full width so they tile / span edge to edge
for n in ('stream', 'filament', 'seam', 'lens1', 'lens2', 'emblem'):
    src = os.path.join(D, n + '.png')
    if os.path.exists(src): Image.open(src).convert('RGB').save(os.path.join(D, n + '.webp'), 'WEBP', quality=95, method=6); os.remove(src)
    a = keymag(Image.open(os.path.join(D, n + '.webp')).convert('RGB')); m = a[..., 3] > 24; ys, xs = np.where(m)
    pad = 4; x0, y0, x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad), min(a.shape[1], xs.max() + 1 + pad), min(a.shape[0], ys.max() + 1 + pad)
    if n in BANDS and n != 'seam': x0, x1 = 0, a.shape[1]
    c = Image.fromarray(a[y0:y1, x0:x1], 'RGBA')
    if n in ('lens1', 'lens2', 'emblem'): s = max(c.size); sq = Image.new('RGBA', (s, s)); sq.paste(c, ((s - c.width) // 2, (s - c.height) // 2)); c = sq
    k = 512 / max(c.size); c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    c.save(os.path.join(OUT, n + '.webp'), 'WEBP', quality=90, method=6, exact=True); print(n, c.size)
