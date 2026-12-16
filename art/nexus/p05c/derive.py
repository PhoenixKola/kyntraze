"""P05 closeout: light layers derived from the existing district plates (no new painting): the glowing parts of a plate become additive layers that the runtime pulses locally.
Run from the repo root: python art/nexus/p05c/derive.py
rush-cracks-{0,1,2}: the lava cracks of the Combat Sanctum floor in three vertical bands (left, centre, right), each pulsed on its own rhythm.
legends-card-{back,kai,sora,vex}: the Dueling Observatory card projections, built from the real Legends card back and champion card art.
conv-holo-{0,1,2}: real Convergence badges re-lit as cyan holograms (additive, on black); conv-bloom: the lantern bloom re-tinted cool.
beasts-falls-{i}, beasts-ponds (and plaza-falls-{i}, plaza-ponds for the fountain): waterfall and pool highlights, scrolled and pulsed at runtime."""
import sys
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = 'public/art/nexus/p05c'
W, H = 1600, 900


def cracks(space, y0, bands, out, test, colour=(255, 120, 40)):
    plate = Image.open(f'public/art/nexus/{space}.webp').convert('RGB').resize((W, H), Image.LANCZOS)
    a = np.asarray(plate).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = test(r, g, b); m[:y0] = False
    mask = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(2.2))
    glow = Image.fromarray(np.dstack([np.full_like(r, colour[0]), np.full_like(r, colour[1]), np.full_like(r, colour[2])]).astype(np.uint8))
    lit = Image.composite(glow, Image.new('RGB', (W, H)), mask)
    man_path = f'{OUT}/manifest.json'; man = json.load(open(man_path)); items = []
    for i, (x0, x1) in enumerate(bands):
        part = lit.crop((x0, y0, x1, H)).resize(((x1 - x0) // 2, (H - y0) // 2), Image.LANCZOS)
        p = f'{OUT}/{out}-{i}.webp'; part.save(p, format='WEBP', method=6, quality=80)
        man['items'][f'{out}-{i}.webp'] = {'w': part.width, 'h': part.height, 'bytes': os.path.getsize(p), 'key': 'black', 'worldBox': [x0, y0, x1, H], 'source': f'derived from public/art/nexus/{space}.webp (bright crack pixels)'}
        items.append((p, part.size))
    json.dump(man, open(man_path, 'w'), indent=1, sort_keys=True); print(items)


def cards(names, size=(192, 288)):
    man_path = f'{OUT}/manifest.json'; man = json.load(open(man_path)); W2, H2 = size
    back = Image.open('public/art/legends/card_back.webp').convert('RGBA').resize(size, Image.LANCZOS)
    x0, y0, x1, y1 = round(W2 * 0.08), round(H2 * 0.06), round(W2 * 0.92), round(H2 * 0.94)
    for name in ['back'] + names:
        if name == 'back': card = back
        else:
            art = Image.open(f'public/art/legends/cards/{name}_champion.webp').convert('RGBA'); aw = round(art.height * (x1 - x0) / (y1 - y0))
            art = art.crop(((art.width - aw) // 2, 0, (art.width - aw) // 2 + aw, art.height)).resize((x1 - x0, y1 - y0), Image.LANCZOS)
            mask = Image.new('L', art.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, art.width - 1, art.height - 1), radius=8, fill=255)
            card = back.copy(); card.paste(art, (x0, y0), mask); ImageDraw.Draw(card).rounded_rectangle((x0 - 1, y0 - 1, x1, y1), radius=9, outline=(232, 190, 104, 255), width=3)
        p = f'{OUT}/legends-card-{name}.webp'; card.save(p, format='WEBP', method=6, quality=88)
        man['items'][f'legends-card-{name}.webp'] = {'w': W2, 'h': H2, 'bytes': os.path.getsize(p), 'key': 'none', 'source': 'public/art/legends/card_back.webp' + ('' if name == 'back' else f' framing public/art/legends/cards/{name}_champion.webp')}
    json.dump(man, open(man_path, 'w'), indent=1, sort_keys=True); print('cards', names)


def holo(badges, size=160):
    man_path = f'{OUT}/manifest.json'; man = json.load(open(man_path))
    for i, b in enumerate(badges):
        im = Image.open(f'public/art/convergence/badges/{b}.webp').convert('RGBA').resize((size, size), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255; lum = (0.3 * a[..., 0] + 0.55 * a[..., 1] + 0.15 * a[..., 2]) * a[..., 3]
        edge = np.asarray(im.getchannel('A').filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
        v = np.clip(lum * 0.85 + edge * 0.9, 0, 1); v[1::3] *= 0.62
        rgb = np.dstack([v * 120, v * 232, v * 255]).clip(0, 255).astype(np.uint8)
        p = f'{OUT}/conv-holo-{i}.webp'; Image.fromarray(rgb).save(p, format='WEBP', method=6, quality=86)
        man['items'][f'conv-holo-{i}.webp'] = {'w': size, 'h': size, 'bytes': os.path.getsize(p), 'key': 'black', 'source': f'hologram of public/art/convergence/badges/{b}.webp'}
    bl = np.asarray(Image.open(f'{OUT}/tactics-bloom.webp').convert('RGB')).astype(np.float32); l = bl.max(axis=2)
    cool = Image.fromarray(np.dstack([l * 0.45, l * 0.88, l]).clip(0, 255).astype(np.uint8)); p = f'{OUT}/conv-bloom.webp'; cool.save(p, format='WEBP', method=6, quality=84)
    man['items']['conv-bloom.webp'] = {'w': cool.width, 'h': cool.height, 'bytes': os.path.getsize(p), 'key': 'black', 'source': 'tactics-bloom.webp re-tinted cool'}
    json.dump(man, open(man_path, 'w'), indent=1, sort_keys=True); print('holo', badges)


def water(falls, ponds, space='beasts', prefix='beasts'):
    plate = Image.open(f'public/art/nexus/{space}.webp').convert('RGB').resize((W, H), Image.LANCZOS)
    a = np.asarray(plate).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = (r + g + b) / 3; hi = np.clip((lum - 175) / 80, 0, 1) ** 1.6 * ((b >= r) & (g >= r - 10))
    man_path = f'{OUT}/manifest.json'; man = json.load(open(man_path))
    def save(name, box, m):
        x0, y0, x1, y1 = box; sub = m[y0:y1, x0:x1]; v = Image.fromarray((sub * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))
        lit = Image.merge('RGB', [v.point(lambda q: q * 205 // 255), v.point(lambda q: q * 246 // 255), v])
        p = f'{OUT}/{name}.webp'; lit.save(p, format='WEBP', method=6, quality=84)
        man['items'][f'{name}.webp'] = {'w': lit.width, 'h': lit.height, 'bytes': os.path.getsize(p), 'key': 'black', 'worldBox': list(box), 'source': f'derived from public/art/nexus/{space}.webp (bright water pixels)'}
    for i, box in enumerate(falls): save(f'{prefix}-falls-{i}', box, hi)
    m = hi.copy(); m[:ponds[1]] = False; m[ponds[3]:] = False; save(f'{prefix}-ponds', ponds, m)
    json.dump(man, open(man_path, 'w'), indent=1, sort_keys=True); print('water', falls, ponds)


if __name__ == '__main__':
    only = set(sys.argv[1:])
    if not only or 'cracks' in only:
        cracks('rush', 380, [(0, 560), (520, 1080), (1040, 1600)], 'rush-cracks', lambda r, g, b: (r > 200) & (g > 70) & (g < 190) & (b < 110) & (r - b > 120))
        cracks('plaza', 370, [(0, 1600)], 'plaza-inlay', lambda r, g, b: (g > 120) & (b > 120) & (r < 110) & (g - r > 50), (90, 240, 225))
    if not only or 'cards' in only:
        cards(['kai', 'sora', 'vex'])
    if not only or 'holo' in only:
        holo(['b1', 'b2', 'b3'])
    if not only or 'water' in only:
        water([(796, 166, 866, 330), (362, 372, 422, 424), (1274, 368, 1326, 426)], (330, 372, 1340, 446))
        water([(700, 150, 920, 250), (610, 250, 1010, 326)], (530, 290, 1095, 336), 'plaza', 'plaza')
