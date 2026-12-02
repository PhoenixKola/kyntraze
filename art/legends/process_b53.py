"""Cuts the B53 ImageGen sheets into game assets under public/art/legends/b53/ and writes the card-frame inset table.
python art/legends/process_b53.py   (run after run_b53.py)"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SRC, OUT = 'art/legends/source', 'public/art/legends/b53'
os.makedirs(OUT, exist_ok=True)
total = 0


def save(im, name, **kw):
    global total
    p = f'{OUT}/{name}.webp'; im.save(p, format='WEBP', method=6, **({'quality': 90} | kw)); total += os.path.getsize(p)


def bg_mask(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    return ((np.minimum(r, b) - g) > 90) & (r > 140) & (b > 140)


def keyed(path):
    """Magenta background to alpha, one pixel eroded so the pink halo goes, edges softened."""
    im = Image.open(path).convert('RGB'); a = np.asarray(im)
    solid = ~bg_mask(a)
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert('RGBA'); out.putalpha(alpha); return out


def crop_bbox(im, pad=0):
    bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


# ---------------------------------------------------------------- card backs
for name in ('you', 'foe'):
    im = crop_bbox(keyed(f'{SRC}/b53_back_{name}.png'))
    save(im.resize((420, round(420 * im.height / im.width)), Image.LANCZOS), f'back_{name}')

# ---------------------------------------------------------------- card frames (cut to the box, window insets measured)
insets = {}
for kind in ('champion', 'unit', 'familiar', 'deliberate', 'reactive', 'relic', 'field', 'awakened', 'overdrive'):
    im = crop_bbox(keyed(f'{SRC}/b53_fr_{kind}.png')); W, H = im.size
    fixed = im.resize((600, 840), Image.LANCZOS)
    al = np.asarray(fixed.getchannel('A')) > 40
    # the window is the transparent area connected to the centre
    lab, _ = ndimage.label(~al); centre = lab[420, 300]
    win = lab == centre if centre else np.zeros_like(al)
    ys, xs = np.nonzero(win)
    if len(xs): insets[kind] = {'l': round(xs.min() / 600 * 100, 1), 'r': round((599 - xs.max()) / 600 * 100, 1), 't': round(ys.min() / 840 * 100, 1), 'b': round((839 - ys.max()) / 840 * 100, 1)}
    else: insets[kind] = {'l': 10, 'r': 10, 't': 14, 'b': 8}
    save(fixed, f'fr_{kind}', quality=92)
json.dump(insets, open('src/legends/content/frameInsets.json', 'w'), indent=1)

# ---------------------------------------------------------------- Core vessels: the glass dome is made see-through so a light can rise inside it
for name in ('you', 'foe'):
    im = crop_bbox(keyed(f'{SRC}/b53_core_{name}.png')); s = max(im.size)
    sq = Image.new('RGBA', (s, s), (0, 0, 0, 0)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2)); sq = sq.resize((384, 384), Image.LANCZOS)
    a = np.asarray(sq).copy(); dark = (a[..., :3].max(axis=2) < 70) & (a[..., 3] > 0)
    lab, _ = ndimage.label(dark); c = lab[192, 192]
    if c:
        hole = ndimage.binary_dilation(lab == c, iterations=1)
        a[..., 3] = np.where(hole, (a[..., 3] * 0.0).astype(np.uint8), a[..., 3])
    save(Image.fromarray(a), f'core_{name}')


def medallions(sheet, cols, rows, names, side=128):
    """One round emblem per grid cell of a magenta sheet."""
    im = Image.open(f'{SRC}/{sheet}.png').convert('RGB'); a = np.asarray(im); H, W = a.shape[:2]; cw, ch = W / cols, H / rows
    for i, name in enumerate(names):
        x0, y0 = int((i % cols) * cw), int((i // cols) * ch); cell = a[y0:int(y0 + ch), x0:int(x0 + cw)]
        solid = ~bg_mask(cell); xs = np.nonzero(solid.sum(axis=0) > 10)[0]; ys = np.nonzero(solid.sum(axis=1) > 10)[0]
        if not len(xs) or not len(ys): continue
        cx, cy, r = x0 + (xs[0] + xs[-1]) / 2, y0 + (ys[0] + ys[-1]) / 2, min(xs[-1] - xs[0], ys[-1] - ys[0]) / 2 - 1
        crop = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((384, 384), Image.LANCZOS).convert('RGBA')
        mask = Image.new('L', (384, 384), 0); ImageDraw.Draw(mask).ellipse((1, 1, 382, 382), fill=255); crop.putalpha(mask)
        save(crop.resize((side, side), Image.LANCZOS), name)


medallions('b53_status', 5, 2, [f'st_{n}' for n in ('barrier', 'ward', 'breach', 'guard', 'ash', 'trace', 'oath', 'tired', 'relic', 'overdrive')], 96)
medallions('b53_resource', 3, 2, [f'rs_{n}' for n in ('energy', 'reserve', 'shard', 'glint', 'socket', 'core')], 96)
medallions('b53_actions', 3, 2, [f'ac_{n}' for n in ('attack', 'block', 'react', 'pass', 'confirm', 'cancel')], 128)
medallions('b53_rarity', 4, 1, [f'ra_{n}' for n in ('common', 'rare', 'epic', 'champion')], 96)
medallions('b53_nodes', 4, 2, [f'nd_{n}' for n in ('duel', 'elite', 'cache', 'shrine', 'rest', 'boss', 'shop', 'unknown')], 160)

# ---------------------------------------------------------------- slot sigils: cut each from the 2x2 magenta sheet
sl = keyed(f'{SRC}/b53_slots.png'); W, H = sl.size
for i, name in enumerate(('unit', 'relic', 'field', 'fused')):
    cell = sl.crop((int((i % 2) * W / 2), int((i // 2) * H / 2), int((i % 2 + 1) * W / 2), int((i // 2 + 1) * H / 2)))
    c = crop_bbox(cell); s = max(c.size); sq = Image.new('RGBA', (s, s), (0, 0, 0, 0)); sq.paste(c, ((s - c.width) // 2, (s - c.height) // 2)); save(sq.resize((256, 256), Image.LANCZOS), f'sl_{name}')

# ---------------------------------------------------------------- title tiles and additive layers
for n in ('duel', 'paths', 'online', 'workshop'):
    p = f'{SRC}/b53_tile_{n}.png'
    if os.path.exists(p): save(Image.open(p).convert('RGB').resize((960, 640), Image.LANCZOS), f'tile_{n}', quality=84)
for n, size in (('clouds', (1920, 1080)), ('runes', (1200, 800))):
    p = f'{SRC}/b53_{n}.png'
    if os.path.exists(p): save(Image.open(p).convert('RGB').resize(size, Image.LANCZOS), f'ly_{n}', quality=80)
p = f'{SRC}/b53_motes.png'
if os.path.exists(p):
    im = Image.open(p).convert('RGB'); W, H = im.size
    for i in range(8):
        cell = im.crop((int((i % 4) * W / 4), int((i // 4) * H / 2), int((i % 4 + 1) * W / 4), int((i // 4 + 1) * H / 2)))
        save(cell.resize((128, 128), Image.LANCZOS), f'mote_{i}', quality=85)
print(f'{total / 1024:.0f} KB written to {OUT}')
