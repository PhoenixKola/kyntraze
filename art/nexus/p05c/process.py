"""P05 closeout: cut ImageGen originals (art/nexus/p05c/source/<space>/<name>.png) into runtime layers under public/art/nexus/p05c/ and write public/art/nexus/p05c/manifest.json (size, key, crop, provenance).
Run from the repo root: python art/nexus/p05c/process.py [name ...]
key 'magenta': flat #FF00FF background keyed to alpha (despilled edges); key 'black': additive light on black, kept as RGB (drawn with 'lighter'); key 'luma': a light element on black turned into RGBA (alpha from brightness, optional flat tint and gain) so it reads on bright floors; key 'none': opaque.
Runtime height is about twice the drawn world height (zoom 1.1 x DPR 2 at 1080p), never upscaled."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'art/nexus/p05c/source', 'public/art/nexus/p05c'
# name: (space, key, world height drawn, extra) ; extra: crop=(x0,y0,x1,y1) fractions of the source, largest=True keeps the biggest shape only
SPEC = {
    'rush-anchor': ('rush', 'magenta', 190, {}),
    'rush-blade': ('rush', 'magenta', 54, {'src': 'c0-check-blade'}),
    'rush-altar': ('rush', 'magenta', 120, {}),
    'rush-flame': ('rush', 'black', 120, {}),
    'rush-riftglow': ('rush', 'black', 120, {}),
    'plaza-glyphring': ('plaza', 'luma', 640, {}),
    'plaza-lightfall': ('plaza', 'black', 335, {}),
    'plaza-planter': ('plaza', 'magenta', 300, {}),
    'tactics-mist': ('tactics', 'luma', 80, {}),
    'tactics-post': ('tactics', 'magenta', 200, {}),
    'tactics-lantern': ('tactics', 'magenta', 60, {}),
    'tactics-bloom': ('tactics', 'black', 120, {}),
    'legends-orrery-base': ('legends', 'magenta', 175, {}),
    'legends-orrery-ring': ('legends', 'magenta', 140, {}),
    'conv-holoring': ('convergence', 'black', 170, {}),
    'beasts-fern': ('beasts', 'magenta', 220, {}),
    'arena-scoreboard': ('arena', 'magenta', 100, {}),
    'arena-barrier': ('arena', 'magenta', 120, {}),
    'tactics-smoke': ('tactics', 'luma', 150, {'tint': (128, 120, 116), 'gain': 2.2}),
}


def magenta(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    return ((np.minimum(r, b) - g) > 70) & (r > 120) & (b > 120)


def keyed(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); bg = magenta(a)
    alpha = Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    # despill: pull magenta out of the edge pixels (green up to the lower of red/blue where they exceed it)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; spill = np.clip(np.minimum(r, b) - g, 0, None); edge = np.asarray(alpha) < 250
    r2 = np.where(edge, r - spill * 0.6, r); b2 = np.where(edge, b - spill * 0.6, b)
    out = Image.fromarray(np.dstack([r2, g, b2]).clip(0, 255).astype(np.uint8)).convert('RGBA'); out.putalpha(alpha); return out


def largest(im):
    from scipy import ndimage as nd
    a = np.asarray(im.getchannel('A')) > 24; lab, n = nd.label(nd.binary_dilation(a, iterations=4))
    if n < 2: return im
    keep = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1); al = np.asarray(im.getchannel('A')).copy(); al[~keep] = 0
    out = im.copy(); out.putalpha(Image.fromarray(al)); return out


def bbox_alpha(im):
    return im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()


def bbox_light(im):
    return Image.fromarray((np.asarray(im.convert('L')) > 14).astype(np.uint8) * 255).getbbox()


def main(only):
    os.makedirs(OUT, exist_ok=True); mpath = f'{OUT}/manifest.json'
    man = json.load(open(mpath)) if os.path.exists(mpath) else {'generator': 'ImageGen via scripts/gen-image.py (Codex bridge); originals and prompts in art/nexus/p05c/source/<space>/', 'items': {}}
    for name, (space, key, wh, x) in SPEC.items():
        if only and name not in only: continue
        src = f"{SRC}/{space}/{x.get('src', name)}.png"; im = Image.open(src)
        if 'crop' in x: c = x['crop']; im = im.crop((round(c[0] * im.width), round(c[1] * im.height), round(c[2] * im.width), round(c[3] * im.height)))
        if key == 'magenta':
            im = keyed(im); im = largest(im) if x.get('largest', True) else im; bb = bbox_alpha(im)
        elif key == 'luma':
            a = np.asarray(im.convert('RGB')).astype(np.float32); al = a.max(axis=2); al = np.clip((al - 10) * x.get('gain', 1.25), 0, 255)
            rgb = np.where(al[..., None] > 0, np.clip(a * 255 / np.maximum(al[..., None], 1), 0, 255), 0)
            if 'tint' in x: rgb = np.broadcast_to(np.array(x['tint'], np.float32), rgb.shape)
            im = Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA'); bb = bbox_alpha(im)
        elif key == 'black':
            im = im.convert('RGB'); bb = bbox_light(im)
        else:
            im = im.convert('RGB'); bb = (0, 0, im.width, im.height)
        pad = 3; im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
        th = min(im.height, round(wh * 2)); im = im.resize((max(1, round(im.width * th / im.height)), th), Image.LANCZOS)
        path = f'{OUT}/{name}.webp'; im.save(path, format='WEBP', method=6, quality=88 if key != 'black' else 84, exact=key == 'luma')
        man['items'][f'{name}.webp'] = {'w': im.width, 'h': im.height, 'bytes': os.path.getsize(path), 'key': key, 'worldHeight': wh, 'source': src, 'crop': bb}
        print(name, im.size, os.path.getsize(path))
    json.dump(man, open(mpath, 'w'), indent=1, sort_keys=True)


if __name__ == '__main__':
    main(set(sys.argv[1:]))
