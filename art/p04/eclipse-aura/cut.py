"""Cuts the four Eclipse aura sheets (art/p04/eclipse-aura/eclipse_<view>.png, four sprites on pure black) into public/art/fx/ren-eclipse/<view><i>.png
with the same method as Form I's scripts/b26-cut.py (largest connected components after dilation, own pixels only, bbox + 3 px, 160-colour quantize; drawn with ADD blend).
python art/p04/eclipse-aura/cut.py"""
import os, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(D, '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'art', 'fx', 'ren-eclipse'); os.makedirs(OUT, exist_ok=True)
VIEWS = {'rest': 'side loop, root of the tails at the rump (left), faces right', 'stream': 'side moving loop, faces right', 'flare': 'front: gathered, snap, open, fanned; bottom centre = paws', 'back': 'back: gathered, sway, flared, sway; bottom centre = hind paws'}
def cut(stem, n=4, dil=8):
    im = Image.open(os.path.join(D, stem + '.png')).convert('RGB'); a = np.asarray(im); luma = a.max(axis=2)
    for d in (dil, 4, 2):
        lab, k = ndi.label(ndi.binary_dilation(luma > 40, iterations=d)); sizes = ndi.sum(lab > 0, lab, range(1, k + 1)); big = [i + 1 for i in np.argsort(sizes)[::-1] if sizes[i] > 1500][:n]
        if len(big) == n: break
    out = []
    for l in sorted(big, key=lambda l: ndi.center_of_mass(lab == l)[1]):
        m = lab == l; ys, xs = np.where(m); x0, y0, x1, y1 = max(0, xs.min() - 3), max(0, ys.min() - 3), min(im.width, xs.max() + 4), min(im.height, ys.max() + 4)
        crop = a.copy(); crop[~m] = 0; out.append(Image.fromarray(crop[y0:y1, x0:x1]))
    return out
man = {}
for v, anchor in VIEWS.items():
    parts = cut('eclipse_' + v); assert len(parts) == 4, (v, len(parts))
    if v in ('flare', 'back'):   # front/back views are drawn centred on Ren: pad each frame so the paws (bottom 12% of the body) sit at the image centre, whatever the tails do
        cen = []
        for img in parts:
            m = np.asarray(img).max(axis=2) > 40; ys = np.where(m.any(axis=1))[0]; band = m[ys.max() - int((ys.max() - ys.min()) * 0.12):ys.max() + 1]; xs = np.where(band.any(axis=0))[0]; cen.append((xs.min() + xs.max()) / 2)
        out = []
        for img, c in zip(parts, cen):
            half = int(max(c, img.width - c)) + 1; canvas = Image.new('RGB', (half * 2, img.height)); canvas.paste(img, (half - int(round(c)), 0)); out.append(canvas)
        parts = out
    for i, img in enumerate(parts): img.quantize(160, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(OUT, f'{v}{i}.png'), optimize=True)
    man[v] = {'frames': 4, 'sizes': [list(p.size) for p in parts], 'blend': 'add', 'anchor': anchor, 'source': f'art/p04/eclipse-aura/eclipse_{v}.png'}
# head: the front fox's face and mane cut from each flare frame with an elliptical falloff (no hard crop edge under ADD), drawn above Ren's head
# in Tactics the way Form I's head_front is, since Ren's body covers the face of the full front view
for i in range(4):
    im = np.asarray(Image.open(os.path.join(OUT, f'flare{i}.png')).convert('RGB')).astype(np.float32); H, W = im.shape[:2]; cx = W / 2; y0, y1 = int(H * 0.36), int(H * 0.72); hw = int(H * 0.22)
    c = im[y0:y1, int(cx - hw):int(cx + hw)]; h, w = c.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h * 0.45) / (h * 0.58)) ** 2)
    c = c * np.clip((1.0 - r) / 0.25, 0, 1)[..., None]; Image.fromarray(c.astype(np.uint8)).quantize(160, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(OUT, f'head{i}.png'), optimize=True)
man['head'] = {'frames': 4, 'blend': 'add', 'anchor': 'front face + mane cut from flare<i>; centre = face', 'source': 'flare<i>'}
json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1); print(json.dumps({k: v.get('sizes') for k, v in man.items()}))
