"""Tactics copies of the Rush foe sheets with neighbour-frame spill removed (Rush's own sheets stay untouched).
A spill is a small island (<5% of the body) separated from the body by a clear gap, in the idle/move/telegraph frames."""
from PIL import Image
import numpy as np
from scipy import ndimage as ndi
SHEETS = [('public/art/enemies/pursuer.png', 'pursuer', 214, 155, 8, range(0, 7)),
          ('public/art/bosses/warden.png', 'warden', 436, 439, 4, [0, 1, 2, 3, 4, 6, 10])]
for src, name, fw, fh, cols, frames in SHEETS:
    im = Image.open(src).convert('RGBA'); a = np.array(im); removed = 0
    for i in frames:
        r, c = divmod(i, cols); view = a[r*fh:(r+1)*fh, c*fw:(c+1)*fw]
        mask = view[..., 3] > 0; lab, n = ndi.label(mask, structure=np.ones((3, 3)))
        if n < 2: continue
        sizes = ndi.sum(mask, lab, range(1, n + 1)); main = int(np.argmax(sizes)) + 1
        body = ndi.binary_dilation(lab == main, iterations=8)
        for k in range(1, n + 1):
            if k == main or sizes[k-1] > sizes[main-1] * 0.05: continue
            if (body & (lab == k)).any(): continue
            view[lab == k] = 0; removed += 1
    Image.fromarray(a).save(f'public/art/tactics/foe_{name}.webp', lossless=True, quality=100, method=6); print(name, 'removed islands:', removed)
