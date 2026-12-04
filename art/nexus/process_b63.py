"""B63: cut the ImageGen originals (art/legends/source/b63_*.png) into runtime assets under public/art/nexus/ and write public/art/nexus/manifest.json (provenance + sizes).
python art/nexus/process_b63.py   (run after run_b63.py, from the repo root). Launch panel art reuses each game's own accepted key art, resized."""
import os, json
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'art/legends/source', 'public/art/nexus'
os.makedirs(f'{OUT}/launch', exist_ok=True)
SPACES = ['plaza', 'rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena']
GAMES = SPACES[1:]
HOSTS = ['brann', 'teodra', 'lume', 'qell', 'maro', 'ilsa']
manifest = {'generator': 'ImageGen via scripts/gen-image.py (Codex bridge)', 'items': {}}


def save(im, path, q=84, kind='', src=''):
    im.save(path, format='WEBP', method=6, quality=q); manifest['items'][path.replace(OUT + '/', '')] = {'w': im.width, 'h': im.height, 'bytes': os.path.getsize(path), 'kind': kind, 'source': src}


def fit(im, h=None, w=None):
    s = (h / im.height) if h else (w / im.width)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


def bg_mask(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    return ((np.minimum(r, b) - g) > 90) & (r > 140) & (b > 140)


def keyed(im):
    a = np.asarray(im.convert('RGB')); solid = ~bg_mask(a)
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert('RGBA'); out.putalpha(alpha); return out


def largest(im):
    """Keep only the biggest connected shape (drops stray fragments left at the edge of a sheet cell)."""
    from scipy import ndimage as nd
    a = np.asarray(im.getchannel('A')) > 24; lab, n = nd.label(nd.binary_dilation(a, iterations=6))
    if n < 2: return im
    keep = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1); al = np.asarray(im.getchannel('A')).copy(); al[~keep] = 0
    out = im.copy(); out.putalpha(Image.fromarray(al)); return out


def trim(im, pad=2):
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def cells(path, cols, rows, single=False):
    im = Image.open(path).convert('RGB'); out = []
    for r in range(rows):
        for c in range(cols):
            cell = keyed(im.crop((round(c * im.width / cols), round(r * im.height / rows), round((c + 1) * im.width / cols), round((r + 1) * im.height / rows))))
            bb = cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); assert bb and (bb[2] - bb[0]) > 40, f'{path}: empty cell {r},{c}'
            out.append(trim(largest(cell) if single else cell))
    return out


for s in SPACES:
    save(Image.open(f'{SRC}/b63_plate_{s}.png').convert('RGB'), f'{OUT}/{s}.webp', 82, 'plate', f'b63_plate_{s}')
from scipy import ndimage as ndi


def hole_mask(im):
    """The see-through aperture of a gate: transparent areas that do not touch the top or the sides (arches open at the ground still count)."""
    t = np.asarray(im.getchannel('A')) < 40; lab, n = ndi.label(t); edge = set(np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]]))) - {0}
    m = (lab > 0) & ~np.isin(lab, list(edge)); m = ndi.binary_erosion(m, iterations=2)
    out = Image.new('RGBA', im.size, (255, 255, 255, 0)); out.putalpha(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))); return out


for g in GAMES:
    p = fit(trim(keyed(Image.open(f'{SRC}/b63_portal_{g}.png'))), h=760)
    save(p, f'{OUT}/portal-{g}.webp', 88, 'portal', f'b63_portal_{g}'); save(hole_mask(p), f'{OUT}/portal-{g}-hole.webp', 90, 'portal aperture mask', f'b63_portal_{g}')
for s in SPACES:
    for i, c in enumerate(cells(f'{SRC}/b63_decor_{s}.png', 3, 2)): save(fit(c, h=320), f'{OUT}/decor-{s}-{i}.webp', 88, 'decor', f'b63_decor_{s}')
for g, c in zip(GAMES, cells(f'{SRC}/b63_crests.png', 3, 2)): save(fit(c, h=256), f'{OUT}/crest-{g}.webp', 90, 'crest', 'b63_crests')
for h, c in zip(HOSTS, cells(f'{SRC}/b63_hosts.png', 3, 2, single=True)):
    save(fit(c, h=640), f'{OUT}/host-{h}.webp', 88, 'host', 'b63_hosts')
    w, hh = c.size; save(fit(c.crop((0, 0, w, round(hh * 0.46))), w=320), f'{OUT}/host-{h}-portrait.webp', 88, 'portrait', 'b63_hosts')
save(fit(Image.open(f'{SRC}/b63_title.png').convert('RGB'), w=1920), f'{OUT}/title.webp', 84, 'title', 'b63_title')
save(fit(Image.open(f'{SRC}/b63_map.png').convert('RGB'), w=1536), f'{OUT}/map.webp', 84, 'map', 'b63_map')
LAUNCH = {'rush': 'art/legends/source/b63_plate_rush.png', 'tactics': 'public/art/tactics/story/key_title.webp', 'legends': 'public/art/legends/ad_key.webp', 'convergence': 'public/art/convergence/key.webp', 'beasts': 'public/art/beasts/key/title.webp', 'arena': 'public/art/arena/home/key.webp'}
for g, p in LAUNCH.items(): save(fit(Image.open(p).convert('RGB'), w=1100), f'{OUT}/launch/{g}.webp', 82, 'launch (existing key art, resized)', p)
json.dump(manifest, open(f'{OUT}/manifest.json', 'w'), indent=1)
print(len(manifest['items']), 'assets,', sum(v['bytes'] for v in manifest['items'].values()) // 1024, 'KB')
