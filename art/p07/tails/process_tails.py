"""P07: Ren's Eclipse tail art redrawn crisp and opaque (ImageGen on magenta, art/p07/tails/<name>.png): the nine-tail fan ef_tails and the
single tail sweep af_tail (public/art/b33/). Keyed with the B68 magenta rule, fitted into the shipped image's canvas and content box (anchored
at the lower left) so every consumer keeps its placement, and colour-matched to the first version's palette.
Usage: python art/p07/tails/process_tails.py [ef_tails] [af_tail]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage


def keymag(c):
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt((255 - a[..., 0]) ** 2 + a[..., 1] ** 2 + (255 - a[..., 2]) ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1)
    bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=3) & ~bgm
    sc = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; lim = a[..., 1] + 25
    for ch in (0, 2): a[..., ch] = np.where(band & (sc > 0), np.minimum(a[..., ch], np.maximum(lim, a[..., ch] - sc * 0.9)), a[..., ch])
    al = ndimage.gaussian_filter(al, 0.6); out = np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)
    lab, n = ndimage.label(out[..., 3] > 20)
    if n > 1:
        sz = ndimage.sum(out[..., 3] > 20, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, z in enumerate(sz) if z >= 40]); out[..., 3] = np.where(keep, out[..., 3], 0)
    return Image.fromarray(out, 'RGBA')

def build(name):
  SRC, OUT, REF, SHIP = f'art/p07/tails/{name}.png', f'public/art/b33/{name}.webp', f'art/p07/tails/ref_box{"" if name == "ef_tails" else "_af"}.txt', f'art/p07/tails/{name}.shipped.webp'
  W, H, x0, y0, x1, y1 = map(int, open(REF).read().split()); M = 6; x0, y0, x1, y1 = max(x0, M), max(y0, M), min(x1, W - M), min(y1, H - M)   # keep the tips off the canvas edge
  k = keymag(Image.open(SRC)); bb = k.getbbox(); k = k.crop(bb)
  s = min((x1 - x0) / k.width, (y1 - y0) / k.height); k = k.resize((max(1, round(k.width * s)), max(1, round(k.height * s))), Image.LANCZOS)
  canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0)); canvas.alpha_composite(k, (x0, y1 - k.height))
  a = np.array(canvas); a[a[..., 3] < 8] = 0
  # keep the shipped palette: match each colour channel's mean and spread over opaque pixels to the first version (the redraw leaned magenta)
  ref = np.array(Image.open(SHIP).convert('RGBA')).astype(float); ro, no = ref[..., 3] > 200, a[..., 3] > 200
  f = a[..., :3].astype(float)
  for ch in range(3): f[..., ch] = (f[..., ch] - f[..., ch][no].mean()) / (f[..., ch][no].std() + 1e-6) * ref[..., ch][ro].std() + ref[..., ch][ro].mean()
  a[..., :3] = f.clip(0, 255).astype(np.uint8); canvas = Image.fromarray(a, 'RGBA')
  canvas.save(OUT, 'WEBP', quality=92, method=6); print(OUT, canvas.size, canvas.getbbox())

for n in sys.argv[1:] or ['ef_tails', 'af_tail']: build(n)
