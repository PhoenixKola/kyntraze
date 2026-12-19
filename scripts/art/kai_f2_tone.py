"""Form II Kai's own colours: white-flame hair and glowing gold wraps and trim, so he never reads as Form I. A last step over the built sheets (rigged and painted clips alike).
Run after any change to public/art/kai-f2 and before outfits.py --publish. Safe to run again: sheets it already toned are recorded and skipped.
  python scripts/art/kai_f2_tone.py            tone every new sheet
  python scripts/art/kai_f2_tone.py --preview <out.png> [view]   before/after contact sheet, writes nothing else"""
import glob, hashlib, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOCK = os.path.join(ROOT, 'art/characters/kai/form-ii/tone.lock.json')
HAIR = [(0, '#5a1200'), (.18, '#a83a00'), (.36, '#f08400'), (.55, '#ffc928'), (.72, '#fff08a'), (.85, '#ffffff')]
WRAP = [(.5, '#d07a10'), (.75, '#ffc637'), (.9, '#ffe98c'), (1, '#fffbe0')]


def ramp(t, stops):
    xs = [s[0] for s in stops]
    cs = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], float)
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)


def hsv(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    mx, mn = c.max(-1), c.min(-1)
    d = mx - mn + 1e-9
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / (mx + 1e-9), mx


def tone(im):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    solid = a[..., 3] > 8
    c = a[..., :3] / 255
    h, s, v = hsv(c)
    light = (c * [.3, .59, .11]).sum(-1)
    gold = solid & (h > 18) & (h < 64) & (s > .6)
    # hair and sash are both gold; only hair carries lemon highlights, so a gold patch is hair when enough of it is lemon
    lemon = gold & (h > 42) & (v > .8)
    lab, n = ndimage.label(gold, np.ones((3, 3)))
    hair = np.zeros_like(gold)
    if n:
        idx = np.arange(1, n + 1)
        size, lem = ndimage.sum(gold, lab, idx), ndimage.sum(lemon, lab, idx)
        hair = np.isin(lab, idx[(lem >= 3) & (lem / size > .1)])
    cream = solid & ~hair & (h > 15) & (h < 55) & (s < .32) & (v > .72)
    out = a[..., :3].copy()
    out = np.where(hair[..., None], ramp(light, HAIR), out)
    out = np.where(cream[..., None], ramp(light, WRAP), out)
    return Image.fromarray(np.dstack([out, a[..., 3]]).clip(0, 255).astype(np.uint8), 'RGBA')


def sheets():
    return sorted(p.replace('\\', '/') for p in glob.glob(os.path.join(ROOT, 'public/art/kai-f2/*/sheets/*.png')))


def digest(p):
    return hashlib.sha1(open(p, 'rb').read()).hexdigest()


def main():
    lock = json.load(open(LOCK)) if os.path.exists(LOCK) else {}
    done = 0
    for p in sheets():
        key = os.path.relpath(p, os.path.join(ROOT, 'public/art/kai-f2')).replace('\\', '/')
        if lock.get(key) == digest(p):
            continue
        tone(Image.open(p)).quantize(colors=255, method=Image.FASTOCTREE, dither=Image.NONE).convert('RGBA').save(p, optimize=True)
        lock[key] = digest(p)
        done += 1
    json.dump(lock, open(LOCK, 'w', newline='\n'), indent=0, sort_keys=True)
    print(done, 'sheets toned,', len(lock), 'recorded')


def preview(out, view):
    rows = []
    for p in [p for p in sheets() if f'/kai-f2/{view}/' in p]:
        m = json.load(open(os.path.join(os.path.dirname(os.path.dirname(p)), 'manifest.json')))['animations']
        e = next((e for e in m.values() if e['sheet'].endswith(os.path.basename(p))), None)
        if not e: continue
        im = Image.open(p).convert('RGBA'); fw, fh, n = e.get('frame_width', 152), e.get('frame_height', 176), e['frames']
        for f in {n // 3, (2 * n) // 3}:
            fr = im.crop((f * fw, 0, (f + 1) * fw, fh)); rows += [fr, tone(fr)]
    W = 16; o = Image.new('RGB', (W * 150, ((len(rows) + W - 1) // W) * 170), (70, 74, 90))
    for i, r in enumerate(rows):
        r = r.crop(r.getbbox()); o.paste(r, ((i % W) * 150, (i // W) * 170), r)
    o.save(out)


if __name__ == '__main__':
    if '--preview' in sys.argv: preview(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'east')
    else: main()
